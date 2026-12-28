// Terminal I/O and pixel memory for Marketing Studio. All protocol, input
// routing, image ownership, pressure and frame decisions live in Blood.
#if !defined(_GNU_SOURCE) && defined(__linux__)
#define _GNU_SOURCE
#endif
#include <errno.h>
#include <dirent.h>
#include <fcntl.h>
#include <limits.h>
#include <poll.h>
#include <signal.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>
#include <zlib.h>
#if defined(__aarch64__) && defined(__ARM_NEON)
#include <arm_neon.h>
#elif defined(__x86_64__)
#include <tmmintrin.h>
#if defined(__AVX2__)
#include <immintrin.h>
#endif
#endif

#define RX_SLOTS 16
#define RX_INITIAL 65536U
#define RX_LIMIT (64U * 1024U * 1024U)
#define RX_SHM 1
#define RX_TEMP 2
#define RX_FILE 3
#define RX_RAW 4
#define RX_ALPHA 8
#define RX_PROBE_FLAG 16
#define RX_STEM "mktg-rx-"
#define RX_TEMP_STEM "tty-graphics-protocol-mktg-"
#define RX_FILE_STEM "mktg-rxf-"
#define RX_WIRE_MAX (2U * 1024U * 1024U)
#define RX_CTRL_CAP 65536U
#define RX_CTRL_MAX_FDS 16U
#define RX_CTRL_SLOTS 8U

typedef struct {
    size_t pos;
    int fd;
} RxCtrlFd;

typedef struct {
    bool used;
    int fd;
    size_t len;
    uint8_t buf[RX_CTRL_CAP];
    RxCtrlFd fds[RX_CTRL_MAX_FDS];
    size_t fd_count;
} RxCtrlBuf;

static RxCtrlBuf rx_ctrl_slots[RX_CTRL_SLOTS];

typedef struct {
    int fd;
    size_t cap;
    uint8_t *base;
    bool pinned_file;
    char name[96];
    char alias[160];
    char tmp[192];
    char fpath[192];
} RxSlot;

typedef struct {
    uint8_t *visible, *draft;
    bool changed;
} RxColumn;

typedef struct {
    RxSlot slots[RX_SLOTS];
    unsigned cursor, used;
    bool tty, shm, draft_ready;
    bool stream_mode, stream_detached_pending;
    int in_fd, out_fd;
    uint32_t stream_cols, stream_rows, stream_px_w, stream_px_h;
    uint64_t stream_bytes_written;
    uint8_t *wire_buf;
    size_t wire_len, wire_cap, wire_pending_kind1;
    char fprobe[192];
    struct termios saved;
    struct sigaction old[4];
    int sigs, wake[2];
    uint64_t serial;
    size_t page;
    uint8_t *rgb;
    RxColumn history[3];
    size_t rgb_cap;
    uint32_t width, height, left, right;
    uint32_t patch_cols;
    uint32_t patch_box[3][5]; // [col, x, y, w, h] for each in-place dirty column
    uint64_t *hashes;
    int32_t *index, *next;
    size_t buckets;
    z_stream stream;
    bool zinit;
} RexIo;

static volatile sig_atomic_t rx_wake = -1;
static const int rx_signals[] = {SIGWINCH, SIGHUP, SIGTERM, SIGINT};

static void rx_signal(int sig) {
    int error = errno;
    char c = sig == SIGWINCH ? 'w' : 'q';
    if (rx_wake >= 0) {
        // Nonblocking. A full pipe has already woken the reader.
        ssize_t n = write(rx_wake, &c, 1);
        (void)n;
    }
    errno = error;
}

static bool rx_all(int fd, const uint8_t *p, size_t len) {
    while (len) {
        ssize_t n = write(fd, p, len);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return false;
        p += n;
        len -= (size_t)n;
    }
    return true;
}

static void rx_no_sigpipe(int fd) {
#ifdef SO_NOSIGPIPE
    int one = 1;
    (void)setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof one);
#else
    (void)fd;
#endif
}

static bool rx_set_nonblock_cloexec(int fd) {
    if (fd < 0) return false;
    if (fcntl(fd, F_SETFD, FD_CLOEXEC) != 0) return false;
    int fl = fcntl(fd, F_GETFL, 0);
    if (fl < 0) return false;
    if ((fl & O_NONBLOCK) == 0 && fcntl(fd, F_SETFL, fl | O_NONBLOCK) != 0) return false;
    rx_no_sigpipe(fd);
    return true;
}

static bool rx_write_nonblock(int fd, const uint8_t *p, size_t len, uint64_t *written) {
    if (fd < 0) return false;
    rx_no_sigpipe(fd);
    while (len) {
        ssize_t n;
#ifdef MSG_NOSIGNAL
        n = send(fd, p, len, MSG_NOSIGNAL);
        if (n < 0 && errno == ENOTSOCK) n = write(fd, p, len);
#else
        n = write(fd, p, len);
#endif
        if (n > 0) {
            p += (size_t)n;
            len -= (size_t)n;
            if (written) *written += (uint64_t)n;
            continue;
        }
        if (n < 0 && errno == EINTR) continue;
        if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) {
            struct pollfd pf = { fd, POLLOUT, 0 };
            int pr;
            do { pr = poll(&pf, 1, 2000); } while (pr < 0 && errno == EINTR);
            if (pr <= 0 || (pf.revents & (POLLERR | POLLHUP | POLLNVAL))) return false;
            continue;
        }
        return false;
    }
    return true;
}

static uint32_t rx_be32(const uint8_t *p) {
    return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | (uint32_t)p[3];
}

static void rx_close_stream_fds(RexIo *r) {
    if (r->in_fd >= 0) {
        close(r->in_fd);
        if (r->out_fd == r->in_fd) r->out_fd = -1;
        r->in_fd = -1;
    }
    if (r->out_fd >= 0) {
        close(r->out_fd);
        r->out_fd = -1;
    }
    r->wire_len = 0;
    r->wire_pending_kind1 = 0;
}

static void rx_set_stream_dims(RexIo *r, uint32_t cols, uint32_t rows, uint32_t cell_w, uint32_t cell_h) {
    uint32_t c = cols ? (cols > 65535U ? 65535U : cols) : 80U;
    uint32_t rw = rows ? (rows > 65535U ? 65535U : rows) : 24U;
    r->stream_cols = c;
    r->stream_rows = rw;
    uint64_t px_w = (uint64_t)c * (uint64_t)cell_w;
    uint64_t px_h = (uint64_t)rw * (uint64_t)cell_h;
    r->stream_px_w = (cell_w > 0U && px_w <= 32768U) ? (uint32_t)px_w : 0U;
    r->stream_px_h = (cell_h > 0U && px_h <= 32768U) ? (uint32_t)px_h : 0U;
}

static void rx_retire(RexIo *r, unsigned n, bool tail);

// Reap only this uid's private allocations left by a dead process. Never
// delete by age: another long-lived Studio can be waiting in a hidden pane.
static void rx_reap(const char *dir, const char *stem) {
    DIR *d = opendir(dir);
    if (!d) return;
    struct dirent *e;
    size_t n = strlen(stem);
    while ((e = readdir(d))) {
        if (strncmp(e->d_name, stem, n)) continue;
        char *end;
        long pid = strtol(e->d_name + n, &end, 10);
        if (pid <= 1 || pid > INT_MAX || end == e->d_name + n || *end != '-') continue;
        struct stat st;
        if (fstatat(dirfd(d), e->d_name, &st, AT_SYMLINK_NOFOLLOW) ||
            st.st_uid != geteuid() || !S_ISREG(st.st_mode) || (st.st_mode & 0077)) continue;
        if (kill((pid_t)pid, 0) < 0 && errno == ESRCH) unlinkat(dirfd(d), e->d_name, 0);
    }
    closedir(d);
}

static void rx_release(RxSlot *s) {
    if (s->alias[0]) { unlink(s->alias); s->alias[0] = 0; }
    if (s->tmp[0]) { unlink(s->tmp); s->tmp[0] = 0; }
}

static void rx_free_slot(RxSlot *s) {
    rx_release(s);
    if (s->base) { munmap(s->base, s->cap); s->base = NULL; }
    if (s->fd >= 0) { close(s->fd); s->fd = -1; }
    if (s->name[0]) { shm_unlink(s->name); s->name[0] = 0; }
    if (s->fpath[0]) { unlink(s->fpath); s->fpath[0] = 0; }
    s->pinned_file = false;
    s->cap = 0;
}

static bool rx_grow(RexIo *r, RxSlot *s, size_t need) {
    if (s->pinned_file) rx_free_slot(s);
    if (s->cap >= need && s->base && s->fd >= 0) return true;
    size_t size = ((need + r->page - 1) / r->page) * r->page;
#ifndef __linux__
    // Darwin/BSD POSIX shared memory objects reject a second ftruncate() with EINVAL.
    if (s->fd >= 0) rx_free_slot(s);
#endif
    if (s->fd < 0) {
        char name[sizeof s->name];
        // Keep Darwin's POSIX shared memory name below 31 bytes.
#ifdef __APPLE__
        snprintf(name, sizeof name, "/mrx-%d-%08x", (int)getpid(), (unsigned)++r->serial);
#else
        snprintf(name, sizeof name, "/" RX_STEM "%d-%llx", (int)getpid(), (unsigned long long)++r->serial);
#endif
        s->fd = shm_open(name, O_CREAT | O_EXCL | O_RDWR, 0600);
        if (s->fd < 0) return false;
        strcpy(s->name, name);
        if (fcntl(s->fd, F_SETFD, FD_CLOEXEC)) { rx_free_slot(s); return false; }
    }
    if (ftruncate(s->fd, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#ifdef __linux__
    // Reserve backing first. Touching an overcommitted tmpfs page risks SIGBUS.
    if (posix_fallocate(s->fd, 0, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#endif
    uint8_t *base = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, s->fd, 0);
    if (base == MAP_FAILED) { if (!s->base) rx_free_slot(s); return false; }
    if (s->base) munmap(s->base, s->cap);
    s->base = base;
    s->cap = size;
    return true;
}

// Pinned regular-file ring slot for Kitty t=f: stays mapped across ACKs on macOS
// with zero per-frame munmap/shm_open/ftruncate or page-zero-fault storms.
static bool rx_grow_file(RexIo *r, RxSlot *s, size_t need) {
    if (s->fd >= 0 && !s->pinned_file) rx_free_slot(s);
    if (s->pinned_file && s->base && s->fd >= 0 && s->cap >= need) return true;
    size_t size = ((need + r->page - 1) / r->page) * r->page;
    if (s->fd < 0) {
        char path[sizeof s->fpath];
        snprintf(path, sizeof path, "/tmp/" RX_FILE_STEM "%d-%llx", (int)getpid(), (unsigned long long)++r->serial);
        s->fd = open(path, O_CREAT | O_EXCL | O_RDWR, 0600);
        if (s->fd < 0) return false;
        strcpy(s->fpath, path);
        s->pinned_file = true;
        if (fcntl(s->fd, F_SETFD, FD_CLOEXEC)) { rx_free_slot(s); return false; }
    }
    if (ftruncate(s->fd, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#ifdef __linux__
    if (posix_fallocate(s->fd, 0, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#endif
    uint8_t *base = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, s->fd, 0);
    if (base == MAP_FAILED) { if (!s->base) rx_free_slot(s); return false; }
    if (s->base) munmap(s->base, s->cap);
    s->base = base;
    s->cap = size;
    return true;
}

static bool rx_tty(RexIo *r) {
    if (rx_wake >= 0 || !isatty(0) || !isatty(1) || tcgetattr(0, &r->saved)) return false;
    if (pipe(r->wake)) return false;
    for (int i = 0; i < 2; ++i) {
        int fd = r->wake[i];
        if (fcntl(fd, F_SETFD, FD_CLOEXEC) || fcntl(fd, F_SETFL, O_NONBLOCK)) return false;
    }
    struct sigaction action = {0};
    action.sa_handler = rx_signal;
    sigemptyset(&action.sa_mask);
    rx_wake = r->wake[1];
    for (unsigned i = 0; i < sizeof(rx_signals)/sizeof(*rx_signals); ++i) {
        if (sigaction(rx_signals[i], &action, &r->old[i])) return false;
        ++r->sigs;
    }
    struct termios raw = r->saved;
    cfmakeraw(&raw);
    raw.c_cc[VMIN] = 1;
    raw.c_cc[VTIME] = 0;
    if (tcsetattr(STDIN_FILENO, TCSANOW, &raw)) return false;
    r->tty = true;
    return true;
}

static void rx_clear_history(RexIo *r) {
    for (int i = 0; i < 3; ++i) {
        free(r->history[i].visible);
        free(r->history[i].draft);
        r->history[i] = (RxColumn){0};
    }
    free(r->hashes);
    free(r->index);
    free(r->next);
    r->hashes = NULL;
    r->index = NULL;
    r->next = NULL;
    r->width = r->height = 0;
}

int32_t studio_rex_close(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r) return 0;
    int ok = 1;
    if (r->tty && tcsetattr(0, TCSANOW, &r->saved)) ok = 0;
    if (r->wake[1] >= 0 && r->wake[1] == rx_wake) rx_wake = -1;
    for (int i = r->sigs-1; i >= 0; --i)
        if (sigaction(rx_signals[i], &r->old[i], NULL)) ok = 0;
    for (int i = 0; i < 2; ++i) if (r->wake[i] >= 0) close(r->wake[i]);
    if (r->stream_mode) rx_close_stream_fds(r);
    free(r->wire_buf);
    for (int i = 0; i < RX_SLOTS; ++i) rx_free_slot(&r->slots[i]);
    if (r->fprobe[0]) { unlink(r->fprobe); r->fprobe[0] = 0; }
    if (r->zinit) deflateEnd(&r->stream);
    rx_clear_history(r);
    free(r->rgb);
    free(r);
    return ok;
}

static void rx_init_pool(RexIo *r, bool reap) {
    struct timespec t = {0};
    clock_gettime(CLOCK_MONOTONIC, &t);
    r->serial = (uint64_t)t.tv_sec * 1000000000u + (unsigned)t.tv_nsec;
    long page = sysconf(_SC_PAGESIZE);
    r->page = page > 0 ? (size_t)page : 4096;
    if (reap) {
#ifdef __linux__
        rx_reap("/dev/shm", RX_STEM);
#endif
        rx_reap("/tmp", RX_TEMP_STEM);
        rx_reap("/tmp", RX_FILE_STEM);
    }
    r->shm = true;
    for (int i = 0; i < RX_SLOTS; ++i) {
        if (!rx_grow(r, &r->slots[i], RX_INITIAL)) {
            r->shm = false;
            for (int j = 0; j <= i; ++j) rx_free_slot(&r->slots[j]);
            break;
        }
    }
    r->zinit = deflateInit(&r->stream, Z_BEST_SPEED) == Z_OK;
}

uint64_t studio_rex_open(int32_t terminal) {
    RexIo *r = calloc(1, sizeof *r);
    if (!r) return 0;
    uint64_t handle = (uint64_t)(uintptr_t)r;
    r->wake[0] = r->wake[1] = -1;
    r->in_fd = r->out_fd = -1;
    for (int i = 0; i < RX_SLOTS; ++i) r->slots[i].fd = -1;
    if (terminal && !rx_tty(r)) { studio_rex_close(handle); return 0; }
    // An explicit text-only pane needs raw input and a resize pipe, no pool.
    if (terminal == 2) return handle;
    rx_init_pool(r, terminal != 0);
    return handle;
}

// Opens RexIo in direct Rex 1.1 stream mode without touching termios, stdio, or SIGWINCH.
// Accepts sock_fd == -1 so Studio can boot detached and attach when a viewer connects.
uint64_t studio_rex_open_stream(int32_t sock_fd, uint32_t cols, uint32_t rows,
                                uint32_t cell_w, uint32_t cell_h) {
    RexIo *r = calloc(1, sizeof *r);
    if (!r) return 0;
    uint64_t handle = (uint64_t)(uintptr_t)r;
    r->wake[0] = r->wake[1] = -1;
    r->in_fd = r->out_fd = -1;
    r->stream_mode = true;
    for (int i = 0; i < RX_SLOTS; ++i) r->slots[i].fd = -1;
    rx_set_stream_dims(r, cols, rows, cell_w, cell_h);
    if (sock_fd >= 0) {
        if (!rx_set_nonblock_cloexec(sock_fd)) {
            studio_rex_close(handle);
            return 0;
        }
        r->in_fd = r->out_fd = sock_fd;
    }
    rx_init_pool(r, true);
    return handle;
}

int32_t studio_rex_swap_stream(uint64_t handle, int32_t new_sock_fd, uint32_t cols,
                               uint32_t rows, uint32_t cell_w, uint32_t cell_h) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !r->stream_mode) return 0;
    rx_close_stream_fds(r);
    r->stream_detached_pending = false;
    if (r->used > 0) rx_retire(r, r->used, false);
    rx_clear_history(r);
    r->draft_ready = false;
    r->patch_cols = 0;
    if (new_sock_fd >= 0) {
        if (!rx_set_nonblock_cloexec(new_sock_fd)) return 0;
        r->in_fd = r->out_fd = new_sock_fd;
        r->stream_bytes_written = 0;
        rx_set_stream_dims(r, cols, rows, cell_w, cell_h);
    }
    return 1;
}

uint64_t studio_rex_stream_bytes(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    return (r && r->stream_mode) ? r->stream_bytes_written : 0ULL;
}

int32_t studio_rex_set_stream_px(uint64_t handle, uint32_t px_w, uint32_t px_h) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !r->stream_mode || px_w == 0 || px_h == 0 || px_w > 32768U || px_h > 32768U) return 0;
    r->stream_px_w = px_w;
    r->stream_px_h = px_h;
    return 1;
}

int32_t studio_rex_stream_fd(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    return (r && r->stream_mode) ? r->in_fd : -1;
}

void studio_rex_close_fd(int32_t fd) {
    if (fd >= 0) close(fd);
}

int32_t studio_rex_size(uint64_t handle, uint32_t *out, uint64_t len) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !out || len < 4) return 0;
    if (r->stream_mode) {
        out[0] = r->stream_cols;
        out[1] = r->stream_rows;
        out[2] = r->stream_px_w;
        out[3] = r->stream_px_h;
        return 1;
    }
    struct winsize w = {0};
    if (ioctl(0, TIOCGWINSZ, &w)) return 0;
    out[0] = w.ws_col; out[1] = w.ws_row; out[2] = w.ws_xpixel; out[3] = w.ws_ypixel;
    return 1;
}

int32_t studio_rex_wake(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    return r && r->tty ? r->wake[0] : -1;
}

static bool rx_wire_append(RexIo *r, const uint8_t *src, size_t n) {
    if (n == 0) return true;
    size_t need = r->wire_len + n;
    if (need < r->wire_len || need > RX_WIRE_MAX + 65536U + 5U) return false;
    if (need > r->wire_cap) {
        size_t next_cap = r->wire_cap ? r->wire_cap : 8192U;
        while (next_cap < need) {
            if (next_cap > (SIZE_MAX / 2U)) { next_cap = need; break; }
            next_cap *= 2U;
        }
        uint8_t *nb = realloc(r->wire_buf, next_cap);
        if (!nb) return false;
        r->wire_buf = nb;
        r->wire_cap = next_cap;
    }
    memcpy(r->wire_buf + r->wire_len, src, n);
    r->wire_len += n;
    return true;
}

static void rx_wire_consume(RexIo *r, size_t n) {
    if (n >= r->wire_len) {
        r->wire_len = 0;
        return;
    }
    memmove(r->wire_buf, r->wire_buf + n, r->wire_len - n);
    r->wire_len -= n;
}

// Decodes one queued Rex [u8 kind][u32be len][payload] frame from wire_buf.
// Returns >0 for kind=1 bytes, -2 for kind=2 resize, -4 on malformed/oversized frame, 0 if incomplete.
static int32_t rx_wire_pop(RexIo *r, uint8_t *out, size_t cap) {
    if (r->wire_pending_kind1 > 0) {
        size_t avail = r->wire_pending_kind1 < r->wire_len ? r->wire_pending_kind1 : r->wire_len;
        size_t take = avail < cap ? avail : cap;
        if (take == 0) return 0;
        memcpy(out, r->wire_buf, take);
        rx_wire_consume(r, take);
        r->wire_pending_kind1 -= take;
        return (int32_t)take;
    }
    while (r->wire_len >= 5) {
        uint8_t kind = r->wire_buf[0];
        uint32_t plen = rx_be32(r->wire_buf + 1);
        if (plen > RX_WIRE_MAX) {
            rx_close_stream_fds(r);
            return -4;
        }
        if (r->wire_len < 5U + (size_t)plen) return 0;
        const uint8_t *payload = r->wire_buf + 5;
        if (kind == 2) {
            if (plen >= 16U) {
                uint32_t cols = rx_be32(payload + 0);
                uint32_t rows = rx_be32(payload + 4);
                uint32_t cell_w = rx_be32(payload + 8);
                uint32_t cell_h = rx_be32(payload + 12);
                if (cols > 0U && rows > 0U) {
                    rx_set_stream_dims(r, cols, rows, cell_w, cell_h);
                    rx_wire_consume(r, 5U + (size_t)plen);
                    return -2;
                }
            }
            rx_wire_consume(r, 5U + (size_t)plen);
            continue;
        }
        if (kind == 1) {
            if (plen == 0U) {
                rx_wire_consume(r, 5U);
                continue;
            }
            size_t take = (size_t)plen < cap ? (size_t)plen : cap;
            memcpy(out, payload, take);
            rx_wire_consume(r, 5U + take);
            r->wire_pending_kind1 = (size_t)plen - take;
            return (int32_t)take;
        }
        rx_wire_consume(r, 5U + (size_t)plen);
    }
    return 0;
}

// Nonnegative is a byte count. -1 is hangup, -2 a resize, -3 a shutdown, -4 stream detached.
int32_t studio_rex_read(uint64_t handle, int32_t ms, uint8_t *out, uint64_t len) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !out || !len || len > INT_MAX) return -1;
    if (r->stream_mode) {
        if (r->stream_detached_pending) {
            r->stream_detached_pending = false;
            return -4;
        }
        int32_t queued = rx_wire_pop(r, out, (size_t)len);
        if (queued != 0) return queued;
        if (r->in_fd < 0) return 0;
        if (ms != 0) {
            struct pollfd pf = { r->in_fd, POLLIN, 0 };
            int pn;
            do { pn = poll(&pf, 1, ms); } while (pn < 0 && errno == EINTR);
            if (pn <= 0) return pn;
            if (!(pf.revents & POLLIN) && (pf.revents & (POLLHUP | POLLERR | POLLNVAL))) {
                rx_close_stream_fds(r);
                return -4;
            }
        }
        uint8_t tmp[8192];
        for (int tries = 0; tries < 16; ++tries) {
            ssize_t got = read(r->in_fd, tmp, sizeof tmp);
            if (got < 0 && errno == EINTR) continue;
            if (got < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) return 0;
            if (got <= 0) {
                rx_close_stream_fds(r);
                return -4;
            }
            if (!rx_wire_append(r, tmp, (size_t)got)) {
                rx_close_stream_fds(r);
                return -4;
            }
            int32_t parsed = rx_wire_pop(r, out, (size_t)len);
            if (parsed != 0) return parsed;
        }
        return 0;
    }
    if (!r->tty) return -1;
    struct pollfd p[] = {{0,POLLIN,0}, {r->wake[0],POLLIN,0}};
    int n;
    do { n = poll(p, 2, ms); } while (n < 0 && errno == EINTR);
    if (n <= 0) return n;
    if (p[1].revents & POLLIN) {
        uint8_t events[256];
        ssize_t k;
        while ((k = read(r->wake[0], events, sizeof events)) > 0)
            if (memchr(events, 'q', (size_t)k)) return -3;
        return -2;
    }
    if (!(p[0].revents & POLLIN)) return -1;
    ssize_t got = read(0, out, (size_t)len);
    if (got < 0 && (errno == EINTR || errno == EAGAIN)) return 0;
    return got > 0 ? (int32_t)got : -1;
}

int32_t studio_rex_write(uint64_t handle, const uint8_t *bytes, uint64_t len) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || (!bytes && len > 0)) return 0;
    if (r->stream_mode) {
        if (r->out_fd < 0 || len == 0) return 1;
        if (!rx_write_nonblock(r->out_fd, bytes, (size_t)len, &r->stream_bytes_written)) {
            rx_close_stream_fds(r);
            r->stream_detached_pending = true;
        }
        return 1;
    }
    return r->tty && rx_all(1, bytes, (size_t)len);
}

static RxCtrlBuf *rx_ctrl_slot(int fd) {
    RxCtrlBuf *empty = NULL;
    for (size_t i = 0; i < RX_CTRL_SLOTS; ++i) {
        if (rx_ctrl_slots[i].used && rx_ctrl_slots[i].fd == fd) return &rx_ctrl_slots[i];
        if (!rx_ctrl_slots[i].used && !empty) empty = &rx_ctrl_slots[i];
    }
    if (!empty) return NULL;
    memset(empty, 0, sizeof *empty);
    empty->used = true;
    empty->fd = fd;
    return empty;
}

static void rx_ctrl_reset(RxCtrlBuf *cb) {
    if (!cb) return;
    for (size_t i = 0; i < cb->fd_count; ++i) {
        if (cb->fds[i].fd >= 0) close(cb->fds[i].fd);
    }
    memset(cb, 0, sizeof *cb);
}

// Pops one complete newline-terminated line from cb, delivering any SCM_RIGHTS FD attached
// within that line to *out_fd (or closing extra FDs). Returns >0 line length, 0 if incomplete, -1 on cap error.
static int32_t rx_ctrl_pop_line(RxCtrlBuf *cb, uint8_t *out, uint64_t cap, int32_t *out_fd) {
    while (cb->len > 0) {
        uint8_t *nl_ptr = memchr(cb->buf, '\n', cb->len);
        if (!nl_ptr) return 0;
        size_t nl = (size_t)(nl_ptr - cb->buf);
        int attached = -1;
        size_t keep = 0;
        for (size_t i = 0; i < cb->fd_count; ++i) {
            if (cb->fds[i].pos <= nl) {
                if (attached < 0) attached = cb->fds[i].fd;
                else if (cb->fds[i].fd >= 0) close(cb->fds[i].fd);
            } else {
                cb->fds[keep] = cb->fds[i];
                cb->fds[keep].pos -= (nl + 1U);
                keep++;
            }
        }
        cb->fd_count = keep;
        size_t copy_len = nl;
        if (copy_len > 0 && cb->buf[copy_len - 1] == '\r') copy_len--;
        if (copy_len == 0) {
            if (attached >= 0) close(attached);
            size_t rem = cb->len - (nl + 1U);
            if (rem > 0) memmove(cb->buf, cb->buf + nl + 1U, rem);
            cb->len = rem;
            continue;
        }
        if (copy_len > cap || copy_len > INT_MAX) {
            if (attached >= 0) close(attached);
            size_t rem = cb->len - (nl + 1U);
            if (rem > 0) memmove(cb->buf, cb->buf + nl + 1U, rem);
            cb->len = rem;
            return -1;
        }
        memcpy(out, cb->buf, copy_len);
        size_t rem = cb->len - (nl + 1U);
        if (rem > 0) memmove(cb->buf, cb->buf + nl + 1U, rem);
        cb->len = rem;
        if (out_fd) *out_fd = attached;
        else if (attached >= 0) close(attached);
        return (int32_t)copy_len;
    }
    return 0;
}

// Receives one newline-terminated UTF-8 JSON line plus optional SCM_RIGHTS FD from ctrl_fd.
// Returns >0 line length (excluding '\n'), 0 would-block, -1 EOF/error.
int32_t studio_rex_recv_ctrl(int32_t ctrl_fd, uint8_t *out, uint64_t cap, int32_t *out_fd) {
    if (out_fd) *out_fd = -1;
    if (ctrl_fd < 0 || !out || cap == 0) return -1;
    RxCtrlBuf *cb = rx_ctrl_slot(ctrl_fd);
    if (!cb) return -1;
    int32_t ready = rx_ctrl_pop_line(cb, out, cap, out_fd);
    if (ready != 0) return ready;
    if (!rx_set_nonblock_cloexec(ctrl_fd)) {
        rx_ctrl_reset(cb);
        return -1;
    }
    for (;;) {
        if (cb->len >= RX_CTRL_CAP) {
            rx_ctrl_reset(cb);
            return -1;
        }
        struct iovec iov = { cb->buf + cb->len, RX_CTRL_CAP - cb->len };
        union {
            struct cmsghdr align;
            unsigned char data[CMSG_SPACE(sizeof(int) * 8)];
        } cbuf;
        memset(&cbuf, 0, sizeof cbuf);
        struct msghdr msg;
        memset(&msg, 0, sizeof msg);
        msg.msg_iov = &iov;
        msg.msg_iovlen = 1;
        msg.msg_control = cbuf.data;
        msg.msg_controllen = sizeof cbuf.data;
        int flags = 0;
#ifdef MSG_CMSG_CLOEXEC
        flags |= MSG_CMSG_CLOEXEC;
#endif
        ssize_t n = recvmsg(ctrl_fd, &msg, flags);
        if (n < 0 && errno == EINTR) continue;
        if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) return 0;
        if (n <= 0) {
            rx_ctrl_reset(cb);
            return -1;
        }
        size_t chunk_start = cb->len;
        for (struct cmsghdr *cm = CMSG_FIRSTHDR(&msg); cm != NULL; cm = CMSG_NXTHDR(&msg, cm)) {
            if (cm->cmsg_level == SOL_SOCKET && cm->cmsg_type == SCM_RIGHTS) {
                size_t data_len = (size_t)cm->cmsg_len - (size_t)(CMSG_DATA(cm) - (unsigned char *)cm);
                size_t count = data_len / sizeof(int);
                for (size_t k = 0; k < count; ++k) {
                    int rfd = -1;
                    memcpy(&rfd, CMSG_DATA(cm) + k * sizeof(int), sizeof(int));
                    if (rfd < 0) continue;
                    (void)fcntl(rfd, F_SETFD, FD_CLOEXEC);
                    if (cb->fd_count < RX_CTRL_MAX_FDS) {
                        cb->fds[cb->fd_count++] = (RxCtrlFd){ chunk_start, rfd };
                    } else {
                        close(rfd);
                    }
                }
            }
        }
        cb->len += (size_t)n;
        ready = rx_ctrl_pop_line(cb, out, cap, out_fd);
        if (ready != 0) return ready;
    }
}

int32_t studio_rex_write_ctrl(int32_t ctrl_fd, const uint8_t *bytes, uint64_t len) {
    if (ctrl_fd < 0 || (!bytes && len > 0)) return 0;
    if (len == 0) return 1;
    return rx_write_nonblock(ctrl_fd, bytes, (size_t)len, NULL) ? 1 : 0;
}

int32_t studio_rex_send_fd_test(int32_t sock, int32_t fd, const uint8_t *msg, uint64_t len) {
    if (sock < 0 || !msg || len == 0) return 0;
    rx_no_sigpipe(sock);
    struct iovec iov = { (void *)(uintptr_t)msg, (size_t)len };
    union {
        struct cmsghdr align;
        unsigned char data[CMSG_SPACE(sizeof(int))];
    } cbuf;
    memset(&cbuf, 0, sizeof cbuf);
    struct msghdr hdr;
    memset(&hdr, 0, sizeof hdr);
    hdr.msg_iov = &iov;
    hdr.msg_iovlen = 1;
    if (fd >= 0) {
        hdr.msg_control = cbuf.data;
        hdr.msg_controllen = CMSG_SPACE(sizeof(int));
        struct cmsghdr *cm = CMSG_FIRSTHDR(&hdr);
        cm->cmsg_level = SOL_SOCKET;
        cm->cmsg_type = SCM_RIGHTS;
        cm->cmsg_len = CMSG_LEN(sizeof(int));
        memcpy(CMSG_DATA(cm), &fd, sizeof(int));
    }
    int flags = 0;
#ifdef MSG_NOSIGNAL
    flags |= MSG_NOSIGNAL;
#endif
    size_t sent = 0;
    while (sent < (size_t)len) {
        iov.iov_base = (void *)(uintptr_t)(msg + sent);
        iov.iov_len = (size_t)len - sent;
        if (sent > 0) {
            hdr.msg_control = NULL;
            hdr.msg_controllen = 0;
        }
        ssize_t n = sendmsg(sock, &hdr, flags);
        if (n > 0) {
            sent += (size_t)n;
            continue;
        }
        if (n < 0 && errno == EINTR) continue;
        if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) {
            struct pollfd pf = { sock, POLLOUT, 0 };
            int pr;
            do { pr = poll(&pf, 1, 2000); } while (pr < 0 && errno == EINTR);
            if (pr <= 0 || (pf.revents & (POLLERR | POLLHUP | POLLNVAL))) return 0;
            continue;
        }
        return 0;
    }
    return 1;
}

int32_t studio_rex_socketpair_test(int32_t *out_fds) {
    if (!out_fds) return 0;
    int fds[2] = { -1, -1 };
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, fds) != 0) return 0;
    if (!rx_set_nonblock_cloexec(fds[0]) || !rx_set_nonblock_cloexec(fds[1])) {
        close(fds[0]);
        close(fds[1]);
        return 0;
    }
    int buf_sz = 262144;
    (void)setsockopt(fds[0], SOL_SOCKET, SO_SNDBUF, &buf_sz, sizeof buf_sz);
    (void)setsockopt(fds[0], SOL_SOCKET, SO_RCVBUF, &buf_sz, sizeof buf_sz);
    (void)setsockopt(fds[1], SOL_SOCKET, SO_SNDBUF, &buf_sz, sizeof buf_sz);
    (void)setsockopt(fds[1], SOL_SOCKET, SO_RCVBUF, &buf_sz, sizeof buf_sz);
    out_fds[0] = fds[0];
    out_fds[1] = fds[1];
    return 1;
}

// A terminal normally unlinks a shared object after reading it. Keep its
// storage and mapping, and give each transmission a one-use link. Portable
// systems without /dev/shm recreate consumed objects at the ACK boundary.
static bool rx_alias(RexIo *r, RxSlot *s, char *out) {
#ifdef __linux__
    char base[128];
    snprintf(base, sizeof base, "/dev/shm%s", s->name);
    snprintf(out, 160, "/" RX_STEM "%d-%llx", (int)getpid(), (unsigned long long)++r->serial);
    snprintf(s->alias, sizeof s->alias, "/dev/shm%.140s", out);
    if (link(base, s->alias)) { s->alias[0] = 0; return false; }
#else
    (void)r;
    strcpy(out, s->name);
#endif
    return true;
}

static void rx_rgb24(const uint8_t *p, uint8_t *out, size_t n) {
#if defined(__aarch64__) && defined(__ARM_NEON)
    while (n >= 16) {
        uint8x16x4_t a = vld4q_u8(p);
        uint8x16x3_t rgb = {{ a.val[2], a.val[1], a.val[0] }};
        vst3q_u8(out, rgb);
        p += 64; out += 48; n -= 16;
    }
#elif defined(__x86_64__)
#if defined(__AVX2__)
    const __m256i shuf256 = _mm256_setr_epi8(
        2, 1, 0, 6, 5, 4, 10, 9, 8, 14, 13, 12, -1, -1, -1, -1,
        2, 1, 0, 6, 5, 4, 10, 9, 8, 14, 13, 12, -1, -1, -1, -1
    );
    // Two overlapping 16B stores cover bytes [0..27], safe whenever 3*n >= 28 (n >= 10).
    while (n >= 10) {
        __m256i v = _mm256_loadu_si256((const __m256i *)p);
        __m256i s = _mm256_shuffle_epi8(v, shuf256);
        _mm_storeu_si128((__m128i *)out, _mm256_castsi256_si128(s));
        _mm_storeu_si128((__m128i *)(out + 12), _mm256_extracti128_si256(s, 1));
        p += 32; out += 24; n -= 8;
    }
#endif
#if defined(__SSSE3__)
    const __m128i shuf128 = _mm_setr_epi8(
        2, 1, 0, 6, 5, 4, 10, 9, 8, 14, 13, 12, -1, -1, -1, -1
    );
    // One 16B store covers bytes [0..15], safe whenever 3*n >= 16 (n >= 6).
    while (n >= 6) {
        __m128i v = _mm_loadu_si128((const __m128i *)p);
        __m128i s = _mm_shuffle_epi8(v, shuf128);
        _mm_storeu_si128((__m128i *)out, s);
        p += 16; out += 12; n -= 4;
    }
#endif
#endif
    while (n--) { *out++ = p[2]; *out++ = p[1]; *out++ = p[0]; p += 4; }
}

void studio_rex_bgra_to_rgb24(const uint8_t *bgra, uint8_t *rgb, size_t pixels) {
    if (!bgra || !rgb || pixels == 0) return;
    rx_rgb24(bgra, rgb, pixels);
}

void studio_rex_rgba_to_rgb24(const uint8_t *rgba, uint8_t *rgb, size_t pixels) {
    if (!rgba || !rgb || pixels == 0) return;
    const uint8_t *p = rgba;
    uint8_t *out = rgb;
    size_t n = pixels;
#if defined(__aarch64__) && defined(__ARM_NEON)
    while (n >= 16) {
        uint8x16x4_t a = vld4q_u8(p);
        uint8x16x3_t packed = {{ a.val[0], a.val[1], a.val[2] }};
        vst3q_u8(out, packed);
        p += 64; out += 48; n -= 16;
    }
#elif defined(__x86_64__)
#if defined(__AVX2__)
    const __m256i shuf256 = _mm256_setr_epi8(
        0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, -1, -1, -1, -1,
        0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, -1, -1, -1, -1
    );
    while (n >= 10) {
        __m256i v = _mm256_loadu_si256((const __m256i *)p);
        __m256i s = _mm256_shuffle_epi8(v, shuf256);
        _mm_storeu_si128((__m128i *)out, _mm256_castsi256_si128(s));
        _mm_storeu_si128((__m128i *)(out + 12), _mm256_extracti128_si256(s, 1));
        p += 32; out += 24; n -= 8;
    }
#endif
#if defined(__SSSE3__)
    const __m128i shuf128 = _mm_setr_epi8(
        0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, -1, -1, -1, -1
    );
    while (n >= 6) {
        __m128i v = _mm_loadu_si128((const __m128i *)p);
        __m128i s = _mm_shuffle_epi8(v, shuf128);
        _mm_storeu_si128((__m128i *)out, s);
        p += 16; out += 12; n -= 4;
    }
#endif
#endif
    while (n--) { *out++ = p[0]; *out++ = p[1]; *out++ = p[2]; p += 4; }
}

static size_t rx_pack(RexIo *r, const uint8_t *src, size_t len, uint8_t *dst) {
    if (len >= 1024 && r->zinit && deflateReset(&r->stream) == Z_OK) {
        r->stream.next_in = (Bytef *)src;
        r->stream.avail_in = (uInt)len;
        r->stream.next_out = dst;
        r->stream.avail_out = (uInt)len;
        if (deflate(&r->stream, Z_FINISH) == Z_STREAM_END && r->stream.total_out < len)
            return r->stream.total_out;
    }
    // A tiny band or incompressible picture costs less as raw RGB24.
    memcpy(dst, src, len);
    return len;
}

// Return only the actual number of bytes, never the rounded mapping size.
// A shorter payload than 3 * pixels means we selected zlib. out is the
// NUL-terminated transfer name, base64 encoded only by the Blood protocol.
uint64_t studio_rex_strip(uint64_t handle, const uint8_t *bgra, uint64_t len,
                          uint32_t stride, uint32_t left, uint32_t width,
                          int32_t mode, uint8_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    int medium = mode & 3;
    bool raw = (mode & RX_RAW) != 0;
    if (!r || !bgra || !len || len % 4 || len/4 > RX_LIMIT || !out || cap < 192 ||
        r->used >= RX_SLOTS || (medium != RX_SHM && medium != RX_TEMP && medium != RX_FILE)) return 0;
    if (!stride || !width || width > stride || left > stride - width || (len/4) % stride) return 0;
    size_t rows = (size_t)(len / 4) / stride;
    size_t n = rows * width * 3;
    if ((mode & RX_PROBE_FLAG) && medium == RX_FILE) {
        if (r->fprobe[0]) { unlink(r->fprobe); r->fprobe[0] = 0; }
        snprintf(r->fprobe, sizeof r->fprobe, "/tmp/" RX_FILE_STEM "%d-%llx", (int)getpid(), (unsigned long long)++r->serial);
        int fd = open(r->fprobe, O_CREAT | O_EXCL | O_RDWR, 0600);
        if (fd < 0) { r->fprobe[0] = 0; return 0; }
        uint8_t tiny[12];
        if (n > sizeof tiny) { close(fd); unlink(r->fprobe); r->fprobe[0] = 0; return 0; }
        rx_rgb24(bgra, tiny, (size_t)(len / 4));
        bool ok = fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 && rx_all(fd, tiny, n);
        if (close(fd) || !ok) { unlink(r->fprobe); r->fprobe[0] = 0; return 0; }
        strcpy((char *)out, r->fprobe);
        return n;
    }
    RxSlot *s = &r->slots[(r->cursor + r->used) % RX_SLOTS];
    if (raw && (medium == RX_SHM || medium == RX_FILE)) {
        // Fast local video path: SIMD BGRA->RGB24 directly into mapped SHM/pinned file, zero zlib or extra copy.
        if (medium == RX_FILE) {
            if (!rx_grow_file(r, s, n)) return 0;
        } else {
            if (!r->shm || !rx_grow(r, s, n)) return 0;
        }
        if (stride == width) rx_rgb24(bgra, s->base, (size_t)(len/4));
        else for (size_t y = 0; y < rows; ++y)
            rx_rgb24(bgra + 4 * (y * stride + left), s->base + 3 * y * width, width);
        if (medium == RX_FILE) {
            strcpy((char *)out, s->fpath);
        } else if (!rx_alias(r, s, (char *)out)) {
            return 0;
        }
        ++r->used;
        return n;
    }
    size_t work = raw ? n : (n * 2u);
    if (work > r->rgb_cap) {
        uint8_t *p = realloc(r->rgb, work);
        if (!p) return 0;
        r->rgb = p;
        r->rgb_cap = work;
    }
    if (stride == width) rx_rgb24(bgra, r->rgb, (size_t)(len/4));
    else for (size_t y = 0; y < rows; ++y)
        rx_rgb24(bgra + 4 * (y * stride + left), r->rgb + 3 * y * width, width);
    const uint8_t *payload = raw ? r->rgb : (r->rgb + n);
    size_t bytes = raw ? n : rx_pack(r, r->rgb, n, r->rgb + n);
    if (medium == RX_FILE) {
        if (!rx_grow_file(r, s, bytes)) return 0;
        memcpy(s->base, payload, bytes);
        strcpy((char *)out, s->fpath);
    } else if (medium == RX_SHM) {
        if (!r->shm || !rx_grow(r, s, bytes)) return 0;
        memcpy(s->base, payload, bytes);
        if (!rx_alias(r, s, (char *)out)) return 0;
    } else {
        snprintf(s->tmp, sizeof s->tmp, "/tmp/" RX_TEMP_STEM "%d-XXXXXX", (int)getpid());
        int fd = mkstemp(s->tmp);
        if (fd < 0) { s->tmp[0] = 0; return 0; }
        bool ok = fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 && rx_all(fd, payload, bytes);
        if (close(fd) || !ok) { rx_release(s); return 0; }
        strcpy((char *)out, s->tmp);
    }
    ++r->used;
    return bytes;
}

// Acquires a direct writable buffer backed by the next free ring slot (RX_FILE pinned mmap
// on macOS, RX_SHM on Linux, or staging buffer on RX_TEMP) for zero-copy decoder writes.
uint8_t *studio_rex_slot_begin(uint64_t handle, size_t bytes, int32_t mode) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    int medium = mode & 3;
    if (!r || bytes == 0 || bytes > (size_t)RX_LIMIT * 4u || r->used >= RX_SLOTS) return NULL;
    RxSlot *s = &r->slots[(r->cursor + r->used) % RX_SLOTS];
    if (medium == RX_FILE) {
        return rx_grow_file(r, s, bytes) ? s->base : NULL;
    }
    if (medium == RX_SHM) {
        return (r->shm && rx_grow(r, s, bytes)) ? s->base : NULL;
    }
    if (medium == RX_TEMP) {
        if (bytes > r->rgb_cap) {
            uint8_t *p = realloc(r->rgb, bytes);
            if (!p) return NULL;
            r->rgb = p;
            r->rgb_cap = bytes;
        }
        return r->rgb;
    }
    return NULL;
}

// Publishes a buffer previously obtained from studio_rex_slot_begin() with zero extra copies
// for RX_FILE and RX_SHM (and writes the temp file on RX_TEMP).
uint64_t studio_rex_slot_finish(uint64_t handle, size_t bytes, int32_t mode,
                                uint8_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    int medium = mode & 3;
    if (!r || bytes == 0 || bytes > (size_t)RX_LIMIT * 4u || !out || cap < 192 ||
        r->used >= RX_SLOTS) return 0;
    RxSlot *s = &r->slots[(r->cursor + r->used) % RX_SLOTS];
    if (medium == RX_FILE) {
        if (!s->pinned_file || !s->base || s->cap < bytes || !s->fpath[0]) return 0;
        strcpy((char *)out, s->fpath);
        ++r->used;
        return bytes;
    }
    if (medium == RX_SHM) {
        if (!r->shm || !s->base || s->cap < bytes || !s->name[0]) return 0;
        if (!rx_alias(r, s, (char *)out)) return 0;
        ++r->used;
        return bytes;
    }
    if (medium == RX_TEMP) {
        if (!r->rgb || r->rgb_cap < bytes) return 0;
        snprintf(s->tmp, sizeof s->tmp, "/tmp/" RX_TEMP_STEM "%d-XXXXXX", (int)getpid());
        int fd = mkstemp(s->tmp);
        if (fd < 0) { s->tmp[0] = 0; return 0; }
        bool ok = fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 && rx_all(fd, r->rgb, bytes);
        if (close(fd) || !ok) { rx_release(s); return 0; }
        strcpy((char *)out, s->tmp);
        ++r->used;
        return bytes;
    }
    return 0;
}

static bool rx_inside_rounded_rect(uint32_t px, uint32_t py,
                                   uint32_t cx, uint32_t cy, uint32_t cw, uint32_t ch,
                                   uint32_t rad) {
    if (px < cx || px >= cx + cw || py < cy || py >= cy + ch) return false;
    if (rad == 0u) return true;
    uint32_t max_r = (cw < ch ? cw : ch) / 2u;
    uint32_t r = rad < max_r ? rad : max_r;
    if (r == 0u) return true;
    uint32_t lx = px - cx;
    uint32_t ly = py - cy;
    int64_t dx = 0, dy = 0;
    if (lx < r) dx = (int64_t)r - (int64_t)lx - 1;
    else if (lx >= cw - r) dx = (int64_t)lx - (int64_t)(cw - r);
    if (ly < r) dy = (int64_t)r - (int64_t)ly - 1;
    else if (ly >= ch - r) dy = (int64_t)ly - (int64_t)(ch - r);
    if (dx == 0 || dy == 0) return true;
    return (dx * dx + dy * dy) <= (int64_t)r * (int64_t)r;
}

// Encodes BGRA8 UI pixels to Kitty f=32 RGBA32 (with optional zlib) for z=1 cutout UI
// and z=2 atomic HUD strips. Inside (cx, cy, cw, ch) with rounded corners radius_px,
// pixels matching the chroma-key sentinel RGB(1, 2, 3) get alpha=0 so the z=0 video shows
// cleanly while rounded corners, Review callout boxes/pins, and overlays stay opaque.
uint64_t studio_rex_strip_cutout(uint64_t handle, const uint8_t *bgra, uint64_t len,
                                 uint32_t stride, uint32_t left, uint32_t width,
                                 uint32_t row_off,
                                 uint32_t cx, uint32_t cy, uint32_t cw, uint32_t ch,
                                 uint32_t radius_px,
                                 int32_t mode, uint8_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    int medium = mode & 3;
    bool raw = (mode & RX_RAW) != 0;
    bool keep_alpha = (mode & RX_ALPHA) != 0;
    if (!r || !bgra || !len || len % 4 || len / 4 > RX_LIMIT || !out || cap < 192 ||
        r->used >= RX_SLOTS || (medium != RX_SHM && medium != RX_TEMP && medium != RX_FILE)) return 0;
    if (!stride || !width || width > stride || left > stride - width || (len / 4) % stride) return 0;
    size_t rows = (size_t)(len / 4) / stride;
    size_t n = rows * width * 4u;
    size_t work = raw ? n : (n * 2u);
    if (work > r->rgb_cap) {
        uint8_t *p = realloc(r->rgb, work);
        if (!p) return 0;
        r->rgb = p;
        r->rgb_cap = work;
    }
    bool has_cutout = (cw > 0u && ch > 0u);
    for (size_t y = 0; y < rows; ++y) {
        const uint8_t *srow = bgra + 4u * (y * stride + left);
        uint8_t *drow = r->rgb + 4u * (y * width);
        uint32_t py = row_off + (uint32_t)y;
        bool row_in_cut = has_cutout && py >= cy && py < cy + ch;
        for (size_t x = 0; x < width; ++x) {
            uint8_t b = srow[x * 4u + 0u];
            uint8_t g = srow[x * 4u + 1u];
            uint8_t red = srow[x * 4u + 2u];
            uint8_t a = keep_alpha ? srow[x * 4u + 3u] : 255u;
            if (row_in_cut && red == 1u && g == 2u && b == 3u) {
                uint32_t px = left + (uint32_t)x;
                if (rx_inside_rounded_rect(px, py, cx, cy, cw, ch, radius_px)) {
                    drow[x * 4u + 0u] = 0u;
                    drow[x * 4u + 1u] = 0u;
                    drow[x * 4u + 2u] = 0u;
                    drow[x * 4u + 3u] = 0u;
                    continue;
                }
            }
            drow[x * 4u + 0u] = red;
            drow[x * 4u + 1u] = g;
            drow[x * 4u + 2u] = b;
            drow[x * 4u + 3u] = a;
        }
    }
    const uint8_t *payload = raw ? r->rgb : (r->rgb + n);
    size_t bytes = raw ? n : rx_pack(r, r->rgb, n, r->rgb + n);
    RxSlot *s = &r->slots[(r->cursor + r->used) % RX_SLOTS];
    if (medium == RX_FILE) {
        if (!rx_grow_file(r, s, bytes)) return 0;
        memcpy(s->base, payload, bytes);
        strcpy((char *)out, s->fpath);
    } else if (medium == RX_SHM) {
        if (!r->shm || !rx_grow(r, s, bytes)) return 0;
        memcpy(s->base, payload, bytes);
        if (!rx_alias(r, s, (char *)out)) return 0;
    } else {
        snprintf(s->tmp, sizeof s->tmp, "/tmp/" RX_TEMP_STEM "%d-XXXXXX", (int)getpid());
        int fd = mkstemp(s->tmp);
        if (fd < 0) { s->tmp[0] = 0; return 0; }
        bool ok = fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 && rx_all(fd, payload, bytes);
        if (close(fd) || !ok) { rx_release(s); return 0; }
        strcpy((char *)out, s->tmp);
    }
    ++r->used;
    return bytes;
}

// Packs a BGRA strip directly into caller-owned `out` as zlib-compressed (or raw) RGB24
// for Kitty `t=d` inline transmission on remote/iOS/iPad clients without consuming a ring slot.
uint64_t studio_rex_pack_inline(uint64_t handle, const uint8_t *bgra, uint64_t len,
                                uint32_t stride, uint32_t left, uint32_t width,
                                uint8_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !bgra || !len || len % 4 || len / 4 > RX_LIMIT || !out) return 0;
    if (!stride || !width || width > stride || left > stride - width || (len / 4) % stride) return 0;
    size_t rows = (size_t)(len / 4) / stride;
    size_t n = rows * width * 3u;
    if (n == 0 || cap < n) return 0;
    if (n > r->rgb_cap) {
        uint8_t *p = realloc(r->rgb, n);
        if (!p) return 0;
        r->rgb = p;
        r->rgb_cap = n;
    }
    if (stride == width) rx_rgb24(bgra, r->rgb, (size_t)(len / 4));
    else for (size_t y = 0; y < rows; ++y)
        rx_rgb24(bgra + 4u * (y * stride + left), r->rgb + 3u * y * width, width);
    return (uint64_t)rx_pack(r, r->rgb, n, out);
}

uint64_t studio_rex_band(uint64_t handle, const uint8_t *bgra, uint64_t len,
                         int32_t mode, uint8_t *out, uint64_t cap) {
    return studio_rex_strip(handle, bgra, len, 1, 0, 1, mode, out, cap);
}

static void rx_retire(RexIo *r, unsigned n, bool tail) {
    if (!r || n > r->used) return;
    unsigned start = r->cursor + (tail ? r->used - n : 0);
    for (unsigned i = 0; i < n; ++i) {
        RxSlot *s = &r->slots[(start + i) % RX_SLOTS];
        if (s->pinned_file) {
            // Pinned t=f ring slots remain mapped across frames (0 munmap/open/faults).
            rx_release(s);
            continue;
        }
#ifdef __linux__
        rx_release(s);
#else
        rx_free_slot(s);
#endif
    }
    if (!tail) r->cursor = (r->cursor + n) % RX_SLOTS;
    r->used -= n;
}

// A completed frame owns exactly its prefix of the ring. An unsent
// transaction only owns the suffix, even if the ring has wrapped around.
void studio_rex_release(uint64_t handle, uint32_t n) {
    rx_retire((RexIo *)(uintptr_t)handle, n, false);
}
void studio_rex_abort(uint64_t handle, uint32_t n) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (r) r->draft_ready = false;
    rx_retire(r, n, true);
}
void studio_rex_acked(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (r) rx_retire(r, r->used, false);
}

static uint64_t rx_hash(const uint8_t *p, size_t n) {
    uint64_t h = UINT64_C(14695981039346656037);
    while (n >= 8) {
        uint64_t word;
        memcpy(&word, p, sizeof word);
        h = (h ^ word) * UINT64_C(1099511628211);
        p += 8;
        n -= 8;
    }
    while (n--) h = (h ^ *p++) * UINT64_C(1099511628211);
    return h;
}

static size_t rx_bucket(uint64_t hash, size_t count) {
    return (size_t)(hash ^ (hash >> 32)) & (count - 1);
}

// Keep the current and proposed indexes apart. A delayed, unsent image
// must never become the source for another frame.
static void rx_publish_rows(RexIo *r) {
    r->draft_ready = false;
    size_t columns = r->left ? 3 : 1;
    size_t count = columns * r->height;
    memcpy(r->hashes, r->hashes + count, count * sizeof *r->hashes);
    memset(r->index, 0xff, columns * r->buckets * sizeof *r->index);
    for (size_t col = 0; col < columns; ++col) {
        int32_t *index = r->index + col * r->buckets;
        for (uint32_t y = 0; y < r->height; ++y) {
            size_t at = col * r->height + y;
            size_t slot = rx_bucket(r->hashes[at], r->buckets);
            r->next[at] = index[slot];
            index[slot] = (int32_t)y;
        }
    }
}

// Each column compares only to that column in the last ordered write. A
// matching row can borrow its hash. Always compare the actual bytes too.
static void rx_match_column(RexIo *r, const uint8_t *pixels, size_t stride, int32_t *rows,
                            size_t col, size_t columns, size_t left, size_t width, bool fresh) {
    size_t h = r->height, bytes = width * 4;
    RxColumn *history = &r->history[col];
    const uint8_t *previous = history->visible;
    history->changed = false;
    const int32_t *index = r->index + col * r->buckets;
    const int32_t *next = r->next + col * h;
    uint64_t *old = r->hashes + col * h, *candidate = old + columns * h;
    int32_t following = -1;
    for (size_t y = 0; y < h; ++y) {
        const uint8_t *row = pixels + y * stride + left * 4;
        int32_t found = -1;
        // Keep moving through equal blank lines. A fixed match here
        // would take a source row needed by the next line of the feed.
        if (following >= 0 && following < (int32_t)h && following != (int32_t)y &&
            !memcmp(row, previous + following * bytes, bytes)) {
            found = following;
            candidate[y] = old[following];
        } else if (!fresh && !memcmp(row, previous + y * bytes, bytes)) {
            found = (int32_t)y;
            candidate[y] = old[y];
        } else {
            uint64_t hash = candidate[y] = rx_hash(row, bytes);
            if (!fresh) {
                int tries = 0;
                for (int32_t j = index[rx_bucket(hash, r->buckets)]; j >= 0 && tries++ < 16; j = next[j]) {
                    if (old[j] == hash && !memcmp(row, previous + j * bytes, bytes)) {
                        found = j;
                        break;
                    }
                }
            }
        }
        rows[y] = found;
        if (found != (int32_t)y) history->changed = true;
        following = found < 0 ? -1 : found + 1;
    }
}

// A single viewport-wide column uses left = right = 0. On wide windows
// Blood can request three columns, with cell-aligned cuts at left and right.
// Only the input can have padding. Keep history tightly packed in each column.
int32_t studio_rex_columns(uint64_t handle, uint32_t w, uint32_t h, uint32_t pitch, const uint8_t *p,
                           uint64_t len, uint32_t left, uint32_t right, int32_t tentative,
                           int32_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    size_t columns = left ? 3 : 1;
    if (!r || !w || !h || h > 32768 || pitch < w || (uint64_t)pitch*h > RX_LIMIT ||
        !p || len != (uint64_t)pitch*h*4 || !out || cap < columns*h ||
        (left ? right <= left || right >= w : right != 0)) return 0;
    size_t stride = (size_t)pitch * 4;
    bool fresh = r->width != w || r->height != h || r->left != left || r->right != right;
    if (tentative && fresh) return 0;
    r->draft_ready = false;
    size_t cuts[4] = {0, left ? left : w, right, w};
    if (fresh) {
        size_t buckets = 1;
        while (buckets < h * 2) buckets *= 2;
        rx_clear_history(r);
        r->hashes = malloc(2 * columns * h * sizeof *r->hashes);
        r->index = malloc(columns * buckets * sizeof *r->index);
        r->next = malloc(columns * h * sizeof *r->next);
        if (!r->hashes || !r->index || !r->next) return 0;
        for (size_t col = 0; col < columns; ++col) {
            r->history[col].visible = malloc(4 * (cuts[col+1] - cuts[col]) * h);
            if (!r->history[col].visible) return 0;
        }
        r->width = w; r->height = h; r->buckets = buckets;
        r->left = left; r->right = right;
    }
    // Fixed margins need neither a staged copy nor a second allocation.
    // Pack the moving column contiguously so swapping it costs one pointer.
    r->patch_cols = 0;
    bool can_patch = !fresh && !tentative;
    uint32_t pcount = 0;
    for (size_t col = 0; col < columns; ++col) {
        size_t span = cuts[col+1] - cuts[col], bytes = 4 * span;
        RxColumn *history = &r->history[col];
        rx_match_column(r, p, stride, out + col*h, col, columns, cuts[col], span, fresh);
        if (!history->changed) continue;
        if (can_patch) {
            uint32_t dmin_x = (uint32_t)span, dmax_x = 0, dmin_y = h, dmax_y = 0;
            for (size_t y = 0; y < h; ++y) {
                int32_t m = out[col*h + y];
                if (m == (int32_t)y) continue;
                if (m >= 0) { can_patch = false; break; }
                const uint32_t *cur = (const uint32_t *)(p + y * stride + cuts[col] * 4);
                const uint32_t *prev = (const uint32_t *)(history->visible + y * bytes);
                size_t lx = 0;
                while (lx < span && cur[lx] == prev[lx]) ++lx;
                if (lx < span) {
                    size_t rx = span - 1;
                    while (rx > lx && cur[rx] == prev[rx]) --rx;
                    if ((uint32_t)lx < dmin_x) dmin_x = (uint32_t)lx;
                    if ((uint32_t)rx > dmax_x) dmax_x = (uint32_t)rx;
                    if ((uint32_t)y < dmin_y) dmin_y = (uint32_t)y;
                    if ((uint32_t)y > dmax_y) dmax_y = (uint32_t)y;
                }
            }
            if (can_patch && dmin_x <= dmax_x && dmin_y <= dmax_y && pcount < 3u) {
                r->patch_box[pcount][0] = (uint32_t)col;
                r->patch_box[pcount][1] = dmin_x;
                r->patch_box[pcount][2] = dmin_y;
                r->patch_box[pcount][3] = dmax_x - dmin_x + 1u;
                r->patch_box[pcount][4] = dmax_y - dmin_y + 1u;
                pcount++;
            } else {
                can_patch = false;
            }
        }
        if (tentative && !history->draft) {
            history->draft = malloc(h * bytes);
            if (!history->draft) return 0;
        }
        uint8_t *dest = tentative ? history->draft : history->visible;
        for (size_t y = 0; y < h; ++y) {
            if (!tentative && out[col*h+y] == (int32_t)y) continue;
            memcpy(dest + y * bytes, p + y * stride + cuts[col] * 4, bytes);
        }
    }
    if (can_patch && pcount > 0u) r->patch_cols = pcount;
    if (tentative) r->draft_ready = true;
    else rx_publish_rows(r);
    return 1;
}

// Returns the number of in-place dirty columns (0..3) and packs [col, x, y, w, h] * count
// into `out` when the last non-tentative columns() call had pure in-place changes (no scroll shift).
int32_t studio_rex_dirty_box(uint64_t handle, uint32_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || r->patch_cols == 0u || !out || cap < (uint64_t)r->patch_cols * 5u) return 0;
    for (uint32_t i = 0; i < r->patch_cols; ++i) {
        for (uint32_t k = 0; k < 5u; ++k) out[i * 5u + k] = r->patch_box[i][k];
    }
    return (int32_t)r->patch_cols;
}

int32_t studio_rex_rows(uint64_t handle, uint32_t w, uint32_t h, const uint8_t *p,
                        uint64_t len, int32_t *out, uint64_t cap) {
    return studio_rex_columns(handle, w, h, w, p, len, 0, 0, false, out, cap);
}

int32_t studio_rex_draft(uint64_t handle, uint32_t w, uint32_t h, const uint8_t *p,
                         uint64_t len, int32_t *out, uint64_t cap) {
    return studio_rex_columns(handle, w, h, w, p, len, 0, 0, true, out, cap);
}

int32_t studio_rex_commit(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !r->draft_ready) return 0;
    for (int i = 0; i < 3; ++i) {
        RxColumn *c = &r->history[i];
        if (!c->changed) continue;
        uint8_t *prev = c->visible;
        c->visible = c->draft;
        c->draft = prev;
    }
    rx_publish_rows(r);
    return 1;
}

static void rx_put_be32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v >> 24);
    p[1] = (uint8_t)(v >> 16);
    p[2] = (uint8_t)(v >> 8);
    p[3] = (uint8_t)(v & 0xFFU);
}

static bool rx_png_path_safe(const char *path) {
    if (!path || !path[0]) return false;
    size_t len = strlen(path);
    if (len >= PATH_MAX - 32u) return false;
    const char *seg = path;
    for (size_t i = 0; i <= len; ++i) {
        unsigned char c = (unsigned char)path[i];
        if (i < len && (c < 32u || c == 127u || c == '\\')) return false;
        if (i == len || c == '/') {
            size_t slen = (size_t)(path + i - seg);
            if (slen == 2u && seg[0] == '.' && seg[1] == '.') return false;
            seg = path + i + 1u;
        }
    }
    return true;
}

static bool rx_png_chunk(int fd, const char type[4], const uint8_t *data, uint32_t len, uint64_t *written) {
    uint8_t hdr[8];
    rx_put_be32(hdr, len);
    memcpy(hdr + 4, type, 4);
    if (!rx_all(fd, hdr, sizeof hdr)) return false;
    if (len > 0u && !rx_all(fd, data, len)) return false;
    uLong crc = crc32(0L, Z_NULL, 0);
    crc = crc32(crc, (const Bytef *)type, 4u);
    if (len > 0u) crc = crc32(crc, (const Bytef *)data, (uInt)len);
    uint8_t crc_be[4];
    rx_put_be32(crc_be, (uint32_t)crc);
    if (!rx_all(fd, crc_be, sizeof crc_be)) return false;
    *written += 12u + (uint64_t)len;
    return true;
}

// Encodes a BGRA8 framebuffer (width x height, row pitch `stride` pixels) as a valid RGB24 PNG
// using zlib deflate/crc32 + SIMD rx_rgb24, writing atomically via a 0600 temp file + rename.
// Returns total PNG bytes written (> 0) on success, or 0 on error / unsafe target path.
uint64_t studio_rex_write_png(const char *path, const uint8_t *bgra,
                              uint32_t width, uint32_t height, uint32_t stride) {
    if (!rx_png_path_safe(path) || !bgra || width == 0u || height == 0u ||
        width > 32768u || height > 32768u || stride < width ||
        (uint64_t)stride * (uint64_t)height > RX_LIMIT) {
        return 0;
    }
    struct stat st;
    if (lstat(path, &st) == 0 && !S_ISREG(st.st_mode)) return 0;

    char tmp_path[PATH_MAX];
    const char *slash = strrchr(path, '/');
    int tn;
    if (slash) {
        size_t dir_len = (size_t)(slash - path);
        if (dir_len == 0u) tn = snprintf(tmp_path, sizeof tmp_path, "/.mktg-png-XXXXXX");
        else tn = snprintf(tmp_path, sizeof tmp_path, "%.*s/.mktg-png-XXXXXX", (int)dir_len, path);
    } else {
        tn = snprintf(tmp_path, sizeof tmp_path, ".mktg-png-XXXXXX");
    }
    if (tn < 0 || (size_t)tn >= sizeof tmp_path) return 0;

    int fd = mkstemp(tmp_path);
    if (fd < 0) return 0;
    (void)fcntl(fd, F_SETFD, FD_CLOEXEC);
    if (fchmod(fd, 0600) != 0) {
        close(fd);
        unlink(tmp_path);
        return 0;
    }

    size_t row_len = 1u + (size_t)width * 3u;
    uint8_t *row = malloc(row_len);
    uint8_t *out_buf = malloc(65536u);
    z_stream zs;
    memset(&zs, 0, sizeof zs);
    bool z_ok = false;
    bool ok = (row != NULL && out_buf != NULL && deflateInit(&zs, Z_BEST_SPEED) == Z_OK);
    if (ok) z_ok = true;

    uint64_t total = 0;
    static const uint8_t png_sig[8] = {0x89u, 'P', 'N', 'G', '\r', '\n', 0x1Au, '\n'};
    if (ok) {
        ok = rx_all(fd, png_sig, sizeof png_sig);
        if (ok) total += sizeof png_sig;
    }
    if (ok) {
        uint8_t ihdr[13];
        rx_put_be32(ihdr + 0, width);
        rx_put_be32(ihdr + 4, height);
        ihdr[8] = 8u;  // 8-bit depth
        ihdr[9] = 2u;  // RGB24
        ihdr[10] = 0u; // deflate
        ihdr[11] = 0u; // standard filter
        ihdr[12] = 0u; // non-interlaced
        ok = rx_png_chunk(fd, "IHDR", ihdr, sizeof ihdr, &total);
    }
    for (uint32_t y = 0; ok && y < height; ++y) {
        row[0] = 0u; // PNG filter: None
        rx_rgb24(bgra + 4u * ((size_t)y * (size_t)stride), row + 1, width);
        zs.next_in = row;
        zs.avail_in = (uInt)row_len;
        int flush = (y + 1u == height) ? Z_FINISH : Z_NO_FLUSH;
        for (;;) {
            zs.next_out = out_buf;
            zs.avail_out = 65536u;
            int ret = deflate(&zs, flush);
            if (ret == Z_STREAM_ERROR) { ok = false; break; }
            uint32_t have = 65536u - (uint32_t)zs.avail_out;
            if (have > 0u && !rx_png_chunk(fd, "IDAT", out_buf, have, &total)) { ok = false; break; }
            if (flush == Z_FINISH) {
                if (ret == Z_STREAM_END) break;
                if (have == 0u && ret != Z_OK) { ok = false; break; }
            } else if (zs.avail_in == 0u) {
                break;
            }
        }
    }
    if (ok) ok = rx_png_chunk(fd, "IEND", NULL, 0u, &total);

    if (z_ok) deflateEnd(&zs);
    free(out_buf);
    free(row);
    if (close(fd) != 0) ok = false;
    if (ok && lstat(path, &st) == 0 && !S_ISREG(st.st_mode)) ok = false;
    if (!ok || rename(tmp_path, path) != 0) {
        unlink(tmp_path);
        return 0;
    }
    return total;
}

uint64_t studio_rex_write_png_slice(const uint8_t *path, uint64_t path_len,
                                    const uint8_t *bgra, uint64_t bgra_len,
                                    uint32_t width, uint32_t height, uint32_t stride) {
    if (!path || path_len == 0u || path_len >= PATH_MAX - 32u || !bgra) return 0;
    if (width == 0u || height == 0u || width > 32768u || height > 32768u || stride < width) return 0;
    if ((uint64_t)stride * (uint64_t)height > RX_LIMIT) return 0;
    if (bgra_len < (uint64_t)stride * (uint64_t)height * 4u) return 0;
    if (memchr(path, '\0', (size_t)path_len) != NULL) return 0;
    char cpath[PATH_MAX];
    memcpy(cpath, path, (size_t)path_len);
    cpath[path_len] = '\0';
    return studio_rex_write_png(cpath, bgra, width, height, stride);
}
