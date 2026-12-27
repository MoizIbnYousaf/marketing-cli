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
    for (int i = 0; i < RX_SLOTS; ++i) rx_free_slot(&r->slots[i]);
    if (r->fprobe[0]) { unlink(r->fprobe); r->fprobe[0] = 0; }
    if (r->zinit) deflateEnd(&r->stream);
    rx_clear_history(r);
    free(r->rgb);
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
