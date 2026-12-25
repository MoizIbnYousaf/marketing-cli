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
#include <sys/stat.h>
#include <sys/types.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>
#include <zlib.h>
#if defined(__aarch64__) && defined(__ARM_NEON)
#include <arm_neon.h>
#endif

#define RX_SLOTS 16
#define RX_INITIAL 65536U
#define RX_LIMIT (64U * 1024U * 1024U)
#define RX_SHM 1
#define RX_TEMP 2
#define RX_STEM "mktg-rx-"
#define RX_TEMP_STEM "tty-graphics-protocol-mktg-"

typedef struct {
    int fd;
    size_t cap;
    uint8_t *base;
    char name[96];
    char alias[160];
    char tmp[192];
} RxSlot;

typedef struct {
    RxSlot slots[RX_SLOTS];
    unsigned cursor, used;
    bool tty, shm;
    struct termios saved;
    struct sigaction old[4];
    int sigs, wake[2];
    uint64_t serial;
    size_t page;
    uint8_t *rgb, *previous, *draft;
    size_t rgb_cap;
    uint32_t width, height;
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
    s->cap = 0;
}

static bool rx_grow(RexIo *r, RxSlot *s, size_t need) {
    if (s->cap >= need) return true;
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
        if (fcntl(s->fd, F_SETFD, FD_CLOEXEC)) return false;
    }
    if (ftruncate(s->fd, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#ifdef __linux__
    // Reserve backing first. Touching an overcommitted tmpfs page risks SIGBUS.
    if (posix_fallocate(s->fd, 0, (off_t)size)) { if (!s->base) rx_free_slot(s); return false; }
#endif
    uint8_t *base = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, s->fd, 0);
    if (base == MAP_FAILED) { if (!s->base) rx_free_slot(s); return false; }
    if (s->base) munmap(s->base, s->cap);
    for (size_t j = 0; j < size; j += r->page) base[j] = 0;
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

int32_t studio_rex_close(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r) return 0;
    int ok = 1;
    if (r->tty && tcsetattr(0, TCSANOW, &r->saved)) ok = 0;
    if (r->wake[1] >= 0 && r->wake[1] == rx_wake) rx_wake = -1;
    for (int i = r->sigs-1; i >= 0; --i)
        if (sigaction(rx_signals[i], &r->old[i], NULL)) ok = 0;
    for (int i = 0; i < 2; ++i) if (r->wake[i] >= 0) close(r->wake[i]);
    for (int i = 0; i < RX_SLOTS; ++i) rx_free_slot(&r->slots[i]);
    if (r->zinit) deflateEnd(&r->stream);
    free(r->previous); free(r->draft); free(r->rgb); free(r->hashes); free(r->index); free(r->next);
    free(r);
    return ok;
}

uint64_t studio_rex_open(int32_t terminal) {
    RexIo *r = calloc(1, sizeof *r);
    if (!r) return 0;
    uint64_t handle = (uint64_t)(uintptr_t)r;
    r->wake[0] = r->wake[1] = -1;
    for (int i = 0; i < RX_SLOTS; ++i) r->slots[i].fd = -1;
    if (terminal && !rx_tty(r)) { studio_rex_close(handle); return 0; }
    // An explicit text-only pane needs raw input and a resize pipe, no pool.
    if (terminal == 2) return handle;
    struct timespec t = {0};
    clock_gettime(CLOCK_MONOTONIC, &t);
    r->serial = (uint64_t)t.tv_sec * 1000000000u + (unsigned)t.tv_nsec;
    long page = sysconf(_SC_PAGESIZE);
    r->page = page > 0 ? (size_t)page : 4096;
    if (terminal) {
#ifdef __linux__
        rx_reap("/dev/shm", RX_STEM);
#endif
        rx_reap("/tmp", RX_TEMP_STEM);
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
    return handle;
}

int32_t studio_rex_size(uint64_t handle, uint32_t *out, uint64_t len) {
    struct winsize w = {0};
    if (!handle || !out || len < 4 || ioctl(0, TIOCGWINSZ, &w)) return 0;
    out[0] = w.ws_col; out[1] = w.ws_row; out[2] = w.ws_xpixel; out[3] = w.ws_ypixel;
    return 1;
}

int32_t studio_rex_wake(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    return r && r->tty ? r->wake[0] : -1;
}

// Nonnegative is a byte count. -1 is hangup, -2 a resize, -3 a shutdown.
int32_t studio_rex_read(uint64_t handle, int32_t ms, uint8_t *out, uint64_t len) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !r->tty || !out || !len || len > INT_MAX) return -1;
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
    return r && r->tty && bytes && rx_all(1, bytes, (size_t)len);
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
#endif
    while (n--) { *out++ = p[2]; *out++ = p[1]; *out++ = p[0]; p += 4; }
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
uint64_t studio_rex_band(uint64_t handle, const uint8_t *bgra, uint64_t len,
                         int32_t mode, uint8_t *out, uint64_t cap) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !bgra || !len || len % 4 || len/4 > RX_LIMIT || !out || cap < 192 ||
        r->used >= RX_SLOTS || (mode != RX_SHM && mode != RX_TEMP)) return 0;
    size_t n = (size_t)(len / 4) * 3;
    size_t work = n * 2u;
    if (work > r->rgb_cap) {
        uint8_t *p = realloc(r->rgb, work);
        if (!p) return 0;
        r->rgb = p;
        r->rgb_cap = work;
    }
    rx_rgb24(bgra, r->rgb, (size_t)(len/4));
    size_t bytes = rx_pack(r, r->rgb, n, r->rgb + n);
    RxSlot *s = &r->slots[(r->cursor + r->used) % RX_SLOTS];
    if (mode == RX_SHM) {
        if (!r->shm || !rx_grow(r, s, bytes)) return 0;
        memcpy(s->base, r->rgb + n, bytes);
        if (!rx_alias(r, s, (char *)out)) return 0;
    } else {
        snprintf(s->tmp, sizeof s->tmp, "/tmp/" RX_TEMP_STEM "%d-XXXXXX", (int)getpid());
        int fd = mkstemp(s->tmp);
        if (fd < 0) { s->tmp[0] = 0; return 0; }
        bool ok = fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 && rx_all(fd, r->rgb + n, bytes);
        if (close(fd) || !ok) { rx_release(s); return 0; }
        strcpy((char *)out, s->tmp);
    }
    ++r->used;
    return bytes;
}

static void rx_retire(RexIo *r, unsigned n, bool tail) {
    if (!r || n > r->used) return;
    unsigned start = r->cursor + (tail ? r->used - n : 0);
    for (unsigned i = 0; i < n; ++i) {
        RxSlot *s = &r->slots[(start + i) % RX_SLOTS];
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
    rx_retire((RexIo *)(uintptr_t)handle, n, true);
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

// Match 1-row strips. A hash is only an index: every reused row must compare
// equal. Prefer a continuation while scrolling across repeated blank lines.
static int32_t rx_rows(uint64_t handle, uint32_t w, uint32_t h, const uint8_t *p,
                       uint64_t len, int32_t *out, uint64_t cap, bool tentative) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !w || !h || h > 32768 || (uint64_t)w*h > RX_LIMIT ||
        !p || len != (uint64_t)w*h*4 || !out || cap < h) return 0;
    size_t stride = (size_t)w * 4;
    bool fresh = r->width != w || r->height != h;
    if (tentative && fresh) return 0;
    if (fresh) {
        free(r->draft); r->draft = NULL;
        size_t buckets = 1;
        while (buckets < h * 2) buckets *= 2;
        free(r->previous); free(r->hashes); free(r->index); free(r->next);
        r->width = r->height = 0;
        r->previous = malloc((size_t)len);
        r->hashes = malloc(h * sizeof *r->hashes);
        r->index = malloc(buckets * sizeof *r->index);
        r->next = malloc(h * sizeof *r->next);
        if (!r->previous || !r->hashes || !r->index || !r->next) return 0;
        r->width = w; r->height = h; r->buckets = buckets;
    }
    int32_t following = -1;
    for (uint32_t y = 0; y < h; ++y) {
        const uint8_t *row = p + y * stride;
        uint64_t hash = rx_hash(row, stride);
        int32_t found = -1;
        if (!fresh) {
            if (r->hashes[y] == hash && !memcmp(row, r->previous + y * stride, stride)) {
                found = (int32_t)y;
            } else if (following >= 0 && following < (int32_t)h &&
                       r->hashes[following] == hash && !memcmp(row, r->previous + following * stride, stride)) {
                found = following;
            } else {
                int tries = 0;
                for (int32_t j = r->index[rx_bucket(hash, r->buckets)]; j >= 0 && tries++ < 16; j = r->next[j]) {
                    if (r->hashes[j] == hash && !memcmp(row, r->previous + j * stride, stride)) {
                        found = j;
                        break;
                    }
                }
            }
        }
        out[y] = found;
        following = found < 0 ? -1 : found + 1;
    }
    // One unsent CPU buffer for a busy link. Compare each new wheel
    // event against the last transmitted rows, never against this buffer.
    if (tentative) {
        if (!r->draft) r->draft = malloc((size_t)len);
        if (!r->draft) return 0;
        memcpy(r->draft, p, (size_t)len);
        return 1;
    }
    // Compare with the last ordered write. Its slots remain reserved until
    // the frame ACK, even while planning a second set of placements.
    memset(r->index, 0xff, r->buckets * sizeof *r->index);
    for (uint32_t y = 0; y < h; ++y) {
        if (out[y] != (int32_t)y) {
            const uint8_t *row = p + y * stride;
            r->hashes[y] = rx_hash(row, stride);
            memcpy(r->previous + y * stride, row, stride);
        }
        size_t slot = rx_bucket(r->hashes[y], r->buckets);
        r->next[y] = r->index[slot];
        r->index[slot] = (int32_t)y;
    }
    return 1;
}

int32_t studio_rex_rows(uint64_t handle, uint32_t w, uint32_t h, const uint8_t *p,
                        uint64_t len, int32_t *out, uint64_t cap) {
    return rx_rows(handle, w, h, p, len, out, cap, false);
}

int32_t studio_rex_draft(uint64_t handle, uint32_t w, uint32_t h, const uint8_t *p,
                         uint64_t len, int32_t *out, uint64_t cap) {
    return rx_rows(handle, w, h, p, len, out, cap, true);
}

int32_t studio_rex_commit(uint64_t handle) {
    RexIo *r = (RexIo *)(uintptr_t)handle;
    if (!r || !r->draft || !r->previous) return 0;
    uint8_t *prev = r->previous;
    r->previous = r->draft;
    r->draft = prev;
    size_t stride = (size_t)r->width * 4;
    memset(r->index, 0xff, r->buckets * sizeof *r->index);
    for (uint32_t y = 0; y < r->height; ++y) {
        r->hashes[y] = rx_hash(r->previous + stride * y, stride);
        size_t slot = rx_bucket(r->hashes[y], r->buckets);
        r->next[y] = r->index[slot];
        r->index[slot] = (int32_t)y;
    }
    return 1;
}
