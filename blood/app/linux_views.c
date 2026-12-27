// Headless Linux implementation of all studio_* platform view hooks (replacing the 9 macOS .m files):
// - Pipe wake & theme/clipboard (views.m)
// - Async image/SVG/video-thumbnail decoder via libpng, libjpeg, libwebp, Cairo, ffmpeg (pictures.m)
// - ICU company-name normalization matching idOfName & headless file picker (leads.m)
// - Headless Pango-measured text editor state (editor.m)
// - Date/colour/browse hooks with strict https/mailto scheme guard + OSC 8 (date.m, brand.m)
// - Seekable inline ffmpeg + ffprobe video decoder uploading RGBA8 frames into ui.Scene (video_inline.m)
// - Local HTML, CSS and Point (P) hit testing (made.m)
// - Judge unseen hooks (made.m)
#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "headless_ui_abi.h"
#include "page_linux.h"
#include <json-c/json.h>
#include <curl/curl.h>

#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>
#include <strings.h>
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <cairo/cairo.h>
#include <jpeglib.h>
#include <nanosvg/nanosvg.h>
#include <nanosvg/nanosvgrast.h>
#include <pango/pangocairo.h>
#include <png.h>
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unicode/uchar.h>
#include <unicode/unorm2.h>
#include <unicode/uregex.h>
#include <unicode/ustring.h>
#include <unistd.h>
#include <webp/decode.h>

// --- Wake Pipe & Views Core (views.m equivalent)

static int g_ends[2] = { -1, -1 };
static atomic_bool g_rung = false;
static pthread_mutex_t g_pipe_mu = PTHREAD_MUTEX_INITIALIZER;

int studio_views_open(void) {
    pthread_mutex_lock(&g_pipe_mu);
    if (g_ends[0] < 0) {
        if (pipe(g_ends) != 0 || fcntl(g_ends[0], F_SETFL, O_NONBLOCK) != 0) {
            g_ends[0] = g_ends[1] = -1;
            pthread_mutex_unlock(&g_pipe_mu);
            return -1;
        }
        (void)fcntl(g_ends[0], F_SETFD, FD_CLOEXEC);
        (void)fcntl(g_ends[1], F_SETFD, FD_CLOEXEC);
    }
    int fd = g_ends[0];
    pthread_mutex_unlock(&g_pipe_mu);
    return fd;
}

void studio_ring(void) {
    if (g_ends[1] < 0) return;
    if (!atomic_exchange(&g_rung, true)) {
        ssize_t r;
        do { r = write(g_ends[1], "\n", 1); } while (r < 0 && errno == EINTR);
    }
}

ssize_t studio_views_hear(uint8_t *into, size_t room) {
    atomic_store(&g_rung, false);
    if (g_ends[0] < 0 || !into || room == 0) return -1;
    return read(g_ends[0], into, room);
}

void studio_say_cstr(const char *line) {
    if (!line || g_ends[1] < 0) return;
    size_t n = strlen(line);
    char *buf = (char *)malloc(n + 2);
    if (!buf) return;
    memcpy(buf, line, n);
    buf[n] = '\n';
    pthread_mutex_lock(&g_pipe_mu);
    size_t off = 0;
    while (off < n + 1) {
        ssize_t w = write(g_ends[1], buf + off, (n + 1) - off);
        if (w > 0) off += (size_t)w;
        else if (w < 0 && errno == EINTR) continue;
        else break;
    }
    pthread_mutex_unlock(&g_pipe_mu);
    free(buf);
}

void studio_say_line(const uint8_t *line, size_t size) {
    char *tmp = (char *)malloc(size + 1);
    if (!tmp) return;
    if (size > 0 && line) memcpy(tmp, line, size);
    tmp[size] = '\0';
    studio_say_cstr(tmp);
    free(tmp);
}

bool studio_is_dark(void) {
    if (studio_hl_get_dark()) return true;
    const char *env = getenv("MKTG_THEME");
    if (env) {
        if (strcasecmp(env, "dark") == 0 || strcasecmp(env, "night") == 0) return true;
        if (strcasecmp(env, "light") == 0 || strcasecmp(env, "day") == 0) return false;
    }
    const char *cfg = getenv("COLORFGBG");
    if (cfg) {
        const char *semi = strrchr(cfg, ';');
        if (semi) {
            int bg = atoi(semi + 1);
            return bg < 8;
        }
    }
    return false;
}

bool studio_reduce_motion(void) {
    const char *env = getenv("MKTG_REDUCE_MOTION");
    return env && (strcmp(env, "1") == 0 || strcasecmp(env, "true") == 0);
}

static void hl_b64_encode(const uint8_t *in, size_t len, char *out) {
    static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    size_t o = 0;
    for (size_t i = 0; i < len; i += 3) {
        uint32_t v = ((uint32_t)in[i] << 16)
                   | ((i + 1 < len ? (uint32_t)in[i + 1] : 0u) << 8)
                   | (i + 2 < len ? (uint32_t)in[i + 2] : 0u);
        out[o++] = tbl[(v >> 18) & 63u];
        out[o++] = tbl[(v >> 12) & 63u];
        out[o++] = (i + 1 < len) ? tbl[(v >> 6) & 63u] : '=';
        out[o++] = (i + 2 < len) ? tbl[v & 63u] : '=';
    }
    out[o] = '\0';
}

void studio_copy(const uint8_t *text, size_t size) {
    if (!text) return;
    // Update in-process headless clipboard too.
    uint64_t h = studio_hl_active_host();
    if (h != 0uLL) {
        extern uint64_t studio_hl_clipboard_write(uint64_t, const uint8_t *, uint64_t);
        (void)studio_hl_clipboard_write(h, text, size);
    }
    // Emit OSC 52 when attached to a terminal / Rex pane so remote Mac/iPhone receives clipboard.
    if (isatty(STDOUT_FILENO) && size <= 65536) {
        char *b64 = (char *)malloc(((size + 2) / 3) * 4 + 1);
        if (b64) {
            hl_b64_encode(text, size, b64);
            dprintf(STDOUT_FILENO, "\x1b]52;c;%s\x07", b64);
            free(b64);
        }
    }
}

// --- Pictures (pictures.m equivalent: PNG, JPEG, WebP, GIF, SVG, ffmpeg first-frame)

static const double PIC_MAX_PIXELS = 100e6;

static bool ends_ci(const char *s, const char *ext) {
    size_t sl = strlen(s), el = strlen(ext);
    if (sl < el) return false;
    return strcasecmp(s + (sl - el), ext) == 0;
}

static bool is_film_path(const char *p) {
    return ends_ci(p, ".mp4") || ends_ci(p, ".m4v") || ends_ci(p, ".mov") || ends_ci(p, ".webm");
}

uint64_t studio_picture_stamp(const uint8_t *path, size_t length) {
    if (!path || length == 0 || length >= 4096) return 0uLL;
    char cpath[4096];
    memcpy(cpath, path, length);
    cpath[length] = '\0';
    struct stat st;
    if (stat(cpath, &st) != 0 || !S_ISREG(st.st_mode)) return 0uLL;
    return ((uint64_t)st.st_mtim.tv_sec * 1000000000uLL + (uint64_t)st.st_mtim.tv_nsec)
         ^ ((uint64_t)st.st_size << 1) ^ 1uLL;
}

// NanoSVG defaults to stretching a viewBox. SVG's default instead centers the
// drawing inside the declared viewport. Supply it only when the author did not.
static NSVGimage *read_svg(const char *path) {
    struct stat st;
    if (stat(path, &st) != 0 || !S_ISREG(st.st_mode) || st.st_size <= 0 ||
        st.st_size > 16 * 1024 * 1024) return NULL;
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    static const char align[] = " preserveAspectRatio=\"xMidYMid meet\"";
    size_t size = (size_t)st.st_size;
    char *data = malloc(size + sizeof(align));
    bool read_ok = data && fread(data, 1, size, f) == size;
    fclose(f);
    if (!read_ok) { free(data); return NULL; }
    data[size] = 0;
    char *tag = strstr(data, "<svg");
    char *end = tag ? strchr(tag, '>') : NULL;
    if (!end) { free(data); return NULL; }
    char *aspect = strstr(tag, "preserveAspectRatio");
    if (!aspect || aspect > end) {
        char *at = tag + 4;
        memmove(at + sizeof(align) - 1, at, size - (size_t)(at - data) + 1);
        memcpy(at, align, sizeof(align) - 1);
    }
    NSVGimage *svg = nsvgParse(data, "px", 96.0f);
    free(data);
    if (svg && (!(svg->width > 0 && svg->height > 0) ||
                !isfinite(svg->width) || !isfinite(svg->height))) {
        nsvgDelete(svg);
        return NULL;
    }
    return svg;
}

static bool probe_svg_size(const char *path, double *w, double *h) {
    NSVGimage *svg = read_svg(path);
    if (!svg) return false;
    *w = svg->width;
    *h = svg->height;
    nsvgDelete(svg);
    return true;
}

static bool probe_image_size(const char *path, double *out_w, double *out_h) {
    if (is_film_path(path)) return false; // Films report size once decoded (matching pictures.m)
    if (ends_ci(path, ".svg")) return probe_svg_size(path, out_w, out_h);

    FILE *f = fopen(path, "rb");
    if (!f) return false;
    uint8_t hdr[32];
    size_t n = fread(hdr, 1, sizeof(hdr), f);
    if (n < 12) { fclose(f); return false; }

    // PNG header
    if (n >= 24 && hdr[0] == 0x89 && hdr[1] == 'P' && hdr[2] == 'N' && hdr[3] == 'G') {
        uint32_t w = ((uint32_t)hdr[16] << 24) | ((uint32_t)hdr[17] << 16) | ((uint32_t)hdr[18] << 8) | hdr[19];
        uint32_t h = ((uint32_t)hdr[20] << 24) | ((uint32_t)hdr[21] << 16) | ((uint32_t)hdr[22] << 8) | hdr[23];
        fclose(f);
        *out_w = (double)w; *out_h = (double)h;
        return w > 0 && h > 0;
    }
    // GIF header
    if (n >= 10 && memcmp(hdr, "GIF8", 4) == 0) {
        uint32_t w = (uint32_t)hdr[6] | ((uint32_t)hdr[7] << 8);
        uint32_t h = (uint32_t)hdr[8] | ((uint32_t)hdr[9] << 8);
        fclose(f);
        *out_w = (double)w; *out_h = (double)h;
        return w > 0 && h > 0;
    }
    // WebP header
    if (n >= 12 && memcmp(hdr, "RIFF", 4) == 0 && memcmp(hdr + 8, "WEBP", 4) == 0) {
        fseek(f, 0, SEEK_END);
        long fsz = ftell(f);
        fseek(f, 0, SEEK_SET);
        size_t rd = (fsz > 0 && fsz < 65536) ? (size_t)fsz : 65536;
        uint8_t *buf = (uint8_t *)malloc(rd);
        bool ok = false;
        if (buf) {
            size_t got = fread(buf, 1, rd, f);
            int w = 0, h = 0;
            if (WebPGetInfo(buf, got, &w, &h)) { *out_w = w; *out_h = h; ok = (w > 0 && h > 0); }
            free(buf);
        }
        fclose(f);
        return ok;
    }
    // JPEG header via libjpeg
    if (hdr[0] == 0xFF && hdr[1] == 0xD8) {
        fseek(f, 0, SEEK_SET);
        struct jpeg_decompress_struct cinfo;
        struct jpeg_error_mgr jerr;
        cinfo.err = jpeg_std_error(&jerr);
        jpeg_create_decompress(&cinfo);
        jpeg_stdio_src(&cinfo, f);
        bool ok = false;
        if (jpeg_read_header(&cinfo, TRUE) == JPEG_HEADER_OK) {
            *out_w = (double)cinfo.image_width;
            *out_h = (double)cinfo.image_height;
            ok = cinfo.image_width > 0 && cinfo.image_height > 0;
        }
        jpeg_destroy_decompress(&cinfo);
        fclose(f);
        return ok;
    }
    fclose(f);
    return false;
}

static uint32_t vid_be32(const uint8_t *p) {
    return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | (uint32_t)p[3];
}

static uint64_t vid_be64(const uint8_t *p) {
    return ((uint64_t)vid_be32(p) << 32) | (uint64_t)vid_be32(p + 4);
}

static double mp4_fast_duration_linux(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) return 0.0;
    if (fseeko(f, 0, SEEK_END) != 0) { fclose(f); return 0.0; }
    off_t fsize = ftello(f);
    if (fsize < 32) { fclose(f); return 0.0; }
    off_t off = 0;
    double dur = 0.0;
    for (int iter = 0; iter < 64 && off + 8 <= fsize; iter++) {
        if (fseeko(f, off, SEEK_SET) != 0) break;
        uint8_t hdr[16];
        if (fread(hdr, 1, 8, f) != 8) break;
        uint64_t sz = vid_be32(hdr);
        uint64_t hlen = 8;
        if (sz == 1) {
            if (fread(hdr + 8, 1, 8, f) != 8) break;
            sz = vid_be64(hdr + 8);
            hlen = 16;
        } else if (sz == 0) {
            sz = (uint64_t)(fsize - off);
        }
        if (sz < hlen || (uint64_t)off + sz > (uint64_t)fsize) break;
        if (memcmp(hdr + 4, "moov", 4) == 0) {
            off_t end = off + (off_t)sz;
            off_t cur = off + (off_t)hlen;
            for (int j = 0; j < 64 && cur + 8 <= end; j++) {
                if (fseeko(f, cur, SEEK_SET) != 0) break;
                uint8_t ch[16];
                if (fread(ch, 1, 8, f) != 8) break;
                uint64_t csz = vid_be32(ch);
                uint64_t chlen = 8;
                if (csz == 1) {
                    if (fread(ch + 8, 1, 8, f) != 8) break;
                    csz = vid_be64(ch + 8);
                    chlen = 16;
                } else if (csz == 0) {
                    csz = (uint64_t)(end - cur);
                }
                if (csz < chlen || cur + (off_t)csz > end) break;
                if (memcmp(ch + 4, "mvhd", 4) == 0 && csz >= chlen + 20) {
                    uint8_t mv[36];
                    size_t want = (csz - chlen) < sizeof(mv) ? (size_t)(csz - chlen) : sizeof(mv);
                    if (fread(mv, 1, want, f) == want) {
                        uint8_t ver = mv[0];
                        if (ver == 0 && want >= 20) {
                            uint32_t ts = vid_be32(mv + 12);
                            uint32_t d = vid_be32(mv + 16);
                            if (ts > 0 && d > 0) dur = (double)d / (double)ts;
                        } else if (ver == 1 && want >= 32) {
                            uint32_t ts = vid_be32(mv + 20);
                            uint64_t d = vid_be64(mv + 24);
                            if (ts > 0 && d > 0) dur = (double)d / (double)ts;
                        }
                    }
                    break;
                }
                cur += (off_t)csz;
            }
            break;
        }
        off += (off_t)sz;
    }
    fclose(f);
    return (isfinite(dur) && dur > 0.0 && dur < 86400.0) ? dur : 0.0;
}

double studio_picture_duration(const uint8_t *path, size_t length) {
    if (!path || length == 0 || length >= 4096) return 0.0;
    char cpath[4096];
    memcpy(cpath, path, length);
    cpath[length] = '\0';
    if (!is_film_path(cpath)) return 0.0;
    if (!ends_ci(cpath, ".webm")) {
        double fast = mp4_fast_duration_linux(cpath);
        if (fast > 0.0) return fast;
    }
    int pfd[2];
    if (pipe(pfd) != 0) return 0.0;
    pid_t pid = fork();
    if (pid < 0) { close(pfd[0]); close(pfd[1]); return 0.0; }
    if (pid == 0) {
        close(pfd[0]);
        dup2(pfd[1], STDOUT_FILENO);
        int dn = open("/dev/null", O_RDWR);
        if (dn >= 0) {
            dup2(dn, STDIN_FILENO);
            dup2(dn, STDERR_FILENO);
            if (dn > 2) close(dn);
        }
        if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
        execlp("ffprobe", "ffprobe", "-v", "error", "-show_entries", "format=duration",
               "-of", "default=noprint_wrappers=1:nokey=1", cpath, (char *)NULL);
        _exit(127);
    }
    close(pfd[1]);
    char buf[64];
    size_t len = 0;
    while (len + 1 < sizeof(buf)) {
        ssize_t r = read(pfd[0], buf + len, sizeof(buf) - 1 - len);
        if (r > 0) len += (size_t)r;
        else if (r < 0 && errno == EINTR) continue;
        else break;
    }
    buf[len] = '\0';
    close(pfd[0]);
    int st = 0; (void)waitpid(pid, &st, 0);
    double sec = strtod(buf, NULL);
    return (isfinite(sec) && sec > 0.0 && sec < 86400.0) ? sec : 0.0;
}

bool studio_picture_size(const uint8_t *path, size_t length, float *size, size_t count) {
    if (!path || length == 0 || length >= 4096 || !size || count < 2) return false;
    char cpath[4096];
    memcpy(cpath, path, length);
    cpath[length] = '\0';
    double w = 0, h = 0;
    if (!probe_image_size(cpath, &w, &h)) return false;
    if (!(w > 0 && h > 0 && w * h <= PIC_MAX_PIXELS)) return false;
    size[0] = (float)w;
    size[1] = (float)h;
    return true;
}

static uint8_t *decode_png_mem(const uint8_t *data, size_t len, uint32_t *out_w, uint32_t *out_h) {
    png_image im;
    memset(&im, 0, sizeof(im));
    im.version = PNG_IMAGE_VERSION;
    if (!png_image_begin_read_from_memory(&im, data, len)) return NULL;
    if ((double)im.width * (double)im.height > PIC_MAX_PIXELS || im.width == 0 || im.height == 0) {
        png_image_free(&im);
        return NULL;
    }
    im.format = PNG_FORMAT_RGBA;
    size_t sz = PNG_IMAGE_SIZE(im);
    uint8_t *rgba = (uint8_t *)malloc(sz);
    if (!rgba) { png_image_free(&im); return NULL; }
    if (!png_image_finish_read(&im, NULL, rgba, 0, NULL)) {
        free(rgba);
        png_image_free(&im);
        return NULL;
    }
    *out_w = im.width;
    *out_h = im.height;
    png_image_free(&im);
    return rgba;
}

static uint8_t *decode_png_file(const char *path, uint32_t *out_w, uint32_t *out_h) {
    png_image im;
    memset(&im, 0, sizeof(im));
    im.version = PNG_IMAGE_VERSION;
    if (!png_image_begin_read_from_file(&im, path)) return NULL;
    if ((double)im.width * (double)im.height > PIC_MAX_PIXELS || im.width == 0 || im.height == 0) {
        png_image_free(&im);
        return NULL;
    }
    im.format = PNG_FORMAT_RGBA;
    size_t sz = PNG_IMAGE_SIZE(im);
    uint8_t *rgba = (uint8_t *)malloc(sz);
    if (!rgba) { png_image_free(&im); return NULL; }
    if (!png_image_finish_read(&im, NULL, rgba, 0, NULL)) {
        free(rgba);
        png_image_free(&im);
        return NULL;
    }
    *out_w = im.width;
    *out_h = im.height;
    png_image_free(&im);
    return rgba;
}

static uint8_t *decode_jpeg_file(const char *path, uint32_t *out_w, uint32_t *out_h) {
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    struct jpeg_decompress_struct cinfo;
    struct jpeg_error_mgr jerr;
    cinfo.err = jpeg_std_error(&jerr);
    jpeg_create_decompress(&cinfo);
    jpeg_stdio_src(&cinfo, f);
    if (jpeg_read_header(&cinfo, TRUE) != JPEG_HEADER_OK) {
        jpeg_destroy_decompress(&cinfo); fclose(f); return NULL;
    }
    cinfo.out_color_space = JCS_RGB;
    jpeg_start_decompress(&cinfo);
    uint32_t w = cinfo.output_width, h = cinfo.output_height;
    if (w == 0 || h == 0 || (double)w * (double)h > PIC_MAX_PIXELS) {
        jpeg_destroy_decompress(&cinfo); fclose(f); return NULL;
    }
    uint8_t *rgba = (uint8_t *)malloc((size_t)w * h * 4u);
    uint8_t *row = (uint8_t *)malloc((size_t)w * 3u);
    if (!rgba || !row) {
        free(rgba); free(row); jpeg_destroy_decompress(&cinfo); fclose(f); return NULL;
    }
    while (cinfo.output_scanline < h) {
        uint32_t y = cinfo.output_scanline;
        JSAMPROW ptr = row;
        jpeg_read_scanlines(&cinfo, &ptr, 1);
        uint8_t *dst = rgba + (size_t)y * w * 4u;
        for (uint32_t x = 0; x < w; x++) {
            dst[x * 4 + 0] = row[x * 3 + 0];
            dst[x * 4 + 1] = row[x * 3 + 1];
            dst[x * 4 + 2] = row[x * 3 + 2];
            dst[x * 4 + 3] = 255u;
        }
    }
    free(row);
    jpeg_finish_decompress(&cinfo);
    jpeg_destroy_decompress(&cinfo);
    fclose(f);
    *out_w = w; *out_h = h;
    return rgba;
}

static uint8_t *decode_webp_file(const char *path, uint32_t *out_w, uint32_t *out_h) {
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    fseek(f, 0, SEEK_END);
    long sz = ftell(f);
    fseek(f, 0, SEEK_SET);
    if (sz <= 0 || sz > 64 * 1024 * 1024) { fclose(f); return NULL; }
    uint8_t *buf = (uint8_t *)malloc((size_t)sz);
    if (!buf) { fclose(f); return NULL; }
    size_t got = fread(buf, 1, (size_t)sz, f);
    fclose(f);
    int w = 0, h = 0;
    uint8_t *dec = WebPDecodeRGBA(buf, got, &w, &h);
    free(buf);
    if (!dec || w <= 0 || h <= 0) { if (dec) WebPFree(dec); return NULL; }
    size_t nbytes = (size_t)w * (size_t)h * 4u;
    uint8_t *out = (uint8_t *)malloc(nbytes);
    if (out) memcpy(out, dec, nbytes);
    WebPFree(dec);
    *out_w = (uint32_t)w; *out_h = (uint32_t)h;
    return out;
}

static uint8_t *decode_video_first_frame(const char *path, uint32_t max_w, uint32_t max_h, uint32_t *out_w, uint32_t *out_h) {
    int pfd[2];
    if (pipe(pfd) != 0) return NULL;
    pid_t pid = fork();
    if (pid < 0) { close(pfd[0]); close(pfd[1]); return NULL; }
    if (pid == 0) {
        close(pfd[0]);
        dup2(pfd[1], STDOUT_FILENO);
        int devnull = open("/dev/null", O_RDWR);
        if (devnull >= 0) {
            dup2(devnull, STDIN_FILENO);
            dup2(devnull, STDERR_FILENO);
            if (devnull > 2) close(devnull);
        }
        if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
        char vf[128];
        snprintf(vf, sizeof(vf), "scale='min(%u,iw)':'min(%u,ih)':force_original_aspect_ratio=decrease", max_w, max_h);
        execlp("ffmpeg", "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", path, "-frames:v", "1", "-vf", vf, "-f", "image2pipe", "-vcodec", "png", "-", (char *)NULL);
        _exit(127);
    }
    close(pfd[1]);
    size_t cap = 65536, len = 0;
    uint8_t *buf = (uint8_t *)malloc(cap);
    for (;;) {
        if (len + 16384 > cap) {
            cap *= 2;
            if (cap > 32 * 1024 * 1024) break;
            uint8_t *nb = (uint8_t *)realloc(buf, cap);
            if (!nb) { free(buf); buf = NULL; break; }
            buf = nb;
        }
        ssize_t r = read(pfd[0], buf + len, cap - len);
        if (r > 0) len += (size_t)r;
        else if (r < 0 && errno == EINTR) continue;
        else break;
    }
    close(pfd[0]);
    int st = 0;
    (void)waitpid(pid, &st, 0);
    if (!buf || len < 24) { free(buf); return NULL; }
    uint8_t *rgba = decode_png_mem(buf, len, out_w, out_h);
    free(buf);
    return rgba;
}

static uint8_t *decode_svg_file(const char *path, uint32_t max_w, uint32_t max_h,
                                uint32_t *out_w, uint32_t *out_h) {
    NSVGimage *svg = read_svg(path);
    if (!svg) return NULL;
    double scale = fmin((double)max_w / svg->width, (double)max_h / svg->height);
    double dw = fmax(1.0, round(svg->width * scale));
    double dh = fmax(1.0, round(svg->height * scale));
    if (dw * dh > PIC_MAX_PIXELS || !svg->shapes) { nsvgDelete(svg); return NULL; }
    int w = (int)dw, h = (int)dh;
    NSVGrasterizer *r = nsvgCreateRasterizer();
    uint8_t *pixels = r ? malloc((size_t)w * h * 4u) : NULL;
    if (pixels) {
        nsvgRasterizeXY(r, svg, 0, 0, w / svg->width, h / svg->height, pixels, w, h, w * 4);
        *out_w = (uint32_t)w;
        *out_h = (uint32_t)h;
    }
    if (r) nsvgDeleteRasterizer(r);
    nsvgDelete(svg);
    return pixels;
}

static uint8_t *downscale_rgba(uint8_t *src, uint32_t sw, uint32_t sh, uint32_t max_w, uint32_t max_h, uint32_t *out_w, uint32_t *out_h) {
    if (!src || sw == 0 || sh == 0) return NULL;
    double by = fmin(1.0, fmin((double)max_w / (double)sw, (double)max_h / (double)sh));
    uint32_t dw = (uint32_t)fmax(1.0, round((double)sw * by));
    uint32_t dh = (uint32_t)fmax(1.0, round((double)sh * by));
    if (dw == sw && dh == sh) { *out_w = sw; *out_h = sh; return src; }
    uint8_t *dst = (uint8_t *)malloc((size_t)dw * dh * 4u);
    if (!dst) { free(src); return NULL; }
    for (uint32_t y = 0; y < dh; y++) {
        uint32_t sy = (uint32_t)((double)y * (double)sh / (double)dh);
        if (sy >= sh) sy = sh - 1;
        for (uint32_t x = 0; x < dw; x++) {
            uint32_t sx = (uint32_t)((double)x * (double)sw / (double)dw);
            if (sx >= sw) sx = sw - 1;
            memcpy(dst + ((size_t)y * dw + x) * 4u, src + ((size_t)sy * sw + sx) * 4u, 4u);
        }
    }
    free(src);
    *out_w = dw; *out_h = dh;
    return dst;
}

typedef struct PicJob {
    uint64_t number;
    char path[4096];
    uint32_t max_w;
    uint32_t max_h;
    struct PicJob *next;
} PicJob;

typedef struct PicDone {
    uint64_t number;
    uint8_t *rgba;
    size_t len;
    struct PicDone *next;
} PicDone;

static pthread_mutex_t g_pic_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t g_pic_cv = PTHREAD_COND_INITIALIZER;
static PicJob *g_pic_head = NULL, *g_pic_tail = NULL;
static PicDone *g_pic_done = NULL;
static bool g_pic_started = false;
static uint64_t g_pic_seq = 0uLL;

static void *pic_worker(void *arg) {
    (void)arg;
    for (;;) {
        pthread_mutex_lock(&g_pic_mu);
        while (!g_pic_head) pthread_cond_wait(&g_pic_cv, &g_pic_mu);
        PicJob *job = g_pic_head;
        g_pic_head = job->next;
        if (!g_pic_head) g_pic_tail = NULL;
        pthread_mutex_unlock(&g_pic_mu);

        uint32_t w = 0, h = 0;
        uint8_t *rgba = NULL;
        if (is_film_path(job->path)) {
            rgba = decode_video_first_frame(job->path, job->max_w, job->max_h, &w, &h);
        } else if (ends_ci(job->path, ".svg")) {
            rgba = decode_svg_file(job->path, job->max_w, job->max_h, &w, &h);
        } else {
            FILE *f = fopen(job->path, "rb");
            uint8_t hdr[12] = {0};
            if (f) { (void)fread(hdr, 1, 12, f); fclose(f); }
            if (hdr[0] == 0x89 && hdr[1] == 'P') rgba = decode_png_file(job->path, &w, &h);
            else if (hdr[0] == 0xFF && hdr[1] == 0xD8) rgba = decode_jpeg_file(job->path, &w, &h);
            else if (memcmp(hdr, "RIFF", 4) == 0 && memcmp(hdr + 8, "WEBP", 4) == 0) rgba = decode_webp_file(job->path, &w, &h);
            if (rgba) rgba = downscale_rgba(rgba, w, h, job->max_w, job->max_h, &w, &h);
        }

        if (rgba && w > 0 && h > 0) {
            PicDone *d = (PicDone *)malloc(sizeof(PicDone));
            if (d) {
                d->number = job->number;
                d->rgba = rgba;
                d->len = (size_t)w * (size_t)h * 4u;
                pthread_mutex_lock(&g_pic_mu);
                d->next = g_pic_done;
                g_pic_done = d;
                pthread_mutex_unlock(&g_pic_mu);
            } else {
                free(rgba);
                w = h = 0;
            }
        }
        char msg[128];
        snprintf(msg, sizeof(msg), "picture %llu %u %u", (unsigned long long)job->number, w, h);
        studio_say_cstr(msg);
        free(job);
    }
    return NULL;
}

uint64_t studio_picture_ask(const uint8_t *path, size_t length, uint32_t wide, uint32_t high) {
    if (!path || length == 0 || length >= 4096) return 0uLL;
    PicJob *job = (PicJob *)calloc(1, sizeof(PicJob));
    if (!job) return 0uLL;
    memcpy(job->path, path, length);
    job->path[length] = '\0';
    job->max_w = wide > 0 ? wide : 1100u;
    job->max_h = high > 0 ? high : 1200u;

    pthread_mutex_lock(&g_pic_mu);
    if (!g_pic_started) {
        g_pic_started = true;
        pthread_t th;
        if (pthread_create(&th, NULL, pic_worker, NULL) == 0) pthread_detach(th);
    }
    job->number = ++g_pic_seq;
    if (g_pic_tail) g_pic_tail->next = job; else g_pic_head = job;
    g_pic_tail = job;
    pthread_cond_signal(&g_pic_cv);
    uint64_t num = job->number;
    pthread_mutex_unlock(&g_pic_mu);
    return num;
}

bool studio_picture_take(uint64_t number, uint8_t *into, size_t room) {
    pthread_mutex_lock(&g_pic_mu);
    PicDone **pp = &g_pic_done;
    PicDone *found = NULL;
    while (*pp) {
        if ((*pp)->number == number) { found = *pp; *pp = found->next; break; }
        pp = &(*pp)->next;
    }
    pthread_mutex_unlock(&g_pic_mu);
    if (!found) return false;
    bool ok = (into != NULL && found->len == room);
    if (ok) memcpy(into, found->rgba, room);
    free(found->rgba);
    free(found);
    return ok;
}

// --- Leads Name Normalization via ICU (leads.m exact equivalent)

static int32_t icu_regex_replace(const UChar *in, int32_t in_len, const char *pat_utf8, uint32_t flags,
                                 const char *rep_utf8, UChar *out, int32_t out_cap) {
    UErrorCode err = U_ZERO_ERROR;
    UChar pat[512];
    int32_t pat_len = 0;
    u_strFromUTF8(pat, 512, &pat_len, pat_utf8, -1, &err);
    if (U_FAILURE(err)) return -1;
    UChar rep[64];
    int32_t rep_len = 0;
    u_strFromUTF8(rep, 64, &rep_len, rep_utf8, -1, &err);
    if (U_FAILURE(err)) return -1;

    UParseError pe;
    URegularExpression *rx = uregex_open(pat, pat_len, flags, &pe, &err);
    if (U_FAILURE(err) || !rx) return -1;
    uregex_setText(rx, in, in_len, &err);
    int32_t res_len = uregex_replaceAll(rx, rep, rep_len, out, out_cap, &err);
    uregex_close(rx);
    if (U_FAILURE(err)) return -1;
    return res_len;
}

static int32_t icu_trim(UChar *buf, int32_t len) {
    int32_t s = 0, e = len;
    while (s < e && u_isUWhiteSpace(buf[s])) s++;
    while (e > s && u_isUWhiteSpace(buf[e - 1])) e--;
    if (s > 0 && e > s) memmove(buf, buf + s, (size_t)(e - s) * sizeof(UChar));
    return e - s;
}

ssize_t studio_lead_name(const uint8_t *name, size_t length, uint8_t *into, size_t room) {
    if (!name || length == 0 || !into || room == 0) return 0;
    UErrorCode err = U_ZERO_ERROR;
    UChar a[1024], b[1024];
    int32_t alen = 0;
    u_strFromUTF8WithSub(a, 1024, &alen, (const char *)name, (int32_t)length, 0xFFFD, NULL, &err);
    if (U_FAILURE(err) || alen <= 0) return 0;

    int32_t blen = icu_regex_replace(a, alen, "[\xC2\xAE\xE2\x84\xA2\xC2\xA9\\u200b-\\u200d\\ufeff]", 0, "", b, 1024);
    if (blen < 0) return 0;
    alen = icu_regex_replace(b, blen, "\\s+", 0, " ", a, 1024);
    if (alen < 0) return 0;
    alen = icu_trim(a, alen);

    UChar clean[1024];
    int32_t clean_len = alen;
    memcpy(clean, a, (size_t)clean_len * sizeof(UChar));

    blen = icu_regex_replace(a, alen, "(?:\\s+[-\\x{2013}\\x{2014}|\\x{00B7}\\x{2022}]\\s+|:\\s+).*$", UREGEX_DOTALL, "", b, 1024);
    if (blen < 0) return 0;
    alen = icu_regex_replace(b, blen, "\\s*\\([^()]*\\)$", 0, "", a, 1024);
    if (alen < 0) return 0;
    alen = icu_trim(a, alen);

    const char *kind = "[\\s,]+(?:incorporated|inc|llc|l\\.l\\.c|ltd|limited|corp|corporation|company|plc|llp|gmbh|ag|s\\.?a|b\\.?v|oy|ab|a/s|aps|pty(?:\\s+ltd)?|pvt(?:\\s+ltd)?|s\\.?r\\.?l|ulc)\\.?$";
    for (int iter = 0; iter < 8; iter++) {
        blen = icu_regex_replace(a, alen, kind, UREGEX_CASE_INSENSITIVE, "", b, 1024);
        if (blen <= 0) break;
        blen = icu_trim(b, blen);
        if (blen == 0 || (blen == alen && memcmp(a, b, (size_t)blen * sizeof(UChar)) == 0)) break;
        memcpy(a, b, (size_t)blen * sizeof(UChar));
        alen = blen;
    }

    const UChar *src = alen >= 2 ? a : clean;
    int32_t slen = alen >= 2 ? alen : clean_len;
    if (slen > 120) slen = 120;

    err = U_ZERO_ERROR;
    int32_t low_len = u_strToLower(b, 1024, src, slen, "", &err);
    if (U_FAILURE(err)) return 0;

    const UNormalizer2 *nfkd = unorm2_getNFKDInstance(&err);
    if (U_FAILURE(err) || !nfkd) return 0;
    int32_t norm_len = unorm2_normalize(nfkd, b, low_len, a, 1024, &err);
    if (U_FAILURE(err)) return 0;

    blen = icu_regex_replace(a, norm_len, "[^\\p{L}\\p{N}]+", 0, "-", b, 1024);
    if (blen < 0) return 0;
    alen = icu_regex_replace(b, blen, "^-+|-+$", 0, "", a, 1024);
    if (alen < 0) return 0;
    if (alen > 80) alen = 80;

    int32_t out_len = 0;
    err = U_ZERO_ERROR;
    u_strToUTF8((char *)into, (int32_t)room, &out_len, a, alen, &err);
    if (U_FAILURE(err)) return 0;
    return (ssize_t)out_len;
}

void studio_file_open(const uint8_t *ends, size_t length) {
    const char *env_pick = getenv("MKTG_PICK_FILE");
    if (env_pick && env_pick[0] != '\0') {
        char msg[4200];
        snprintf(msg, sizeof(msg), "file %s", env_pick);
        studio_say_cstr(msg);
        return;
    }
    // Signal headless inline picker hook if no pre-picked file env is set.
    char ext[256];
    size_t n = length < sizeof(ext) - 1 ? length : sizeof(ext) - 1;
    if (ends && n > 0) memcpy(ext, ends, n);
    ext[n] = '\0';
    char msg[320];
    snprintf(msg, sizeof(msg), "pick-file %s", ext);
    studio_say_cstr(msg);
}

// --- Headless Editor (editor.m equivalent)

static char *g_ed_text = NULL;
static size_t g_ed_len = 0;
static double g_ed_pt = 14.0, g_ed_tall = 19.6;

void studio_editor_open(const uint8_t *text, size_t length, const uint8_t *name, size_t name_length,
                        double size, double high, bool title, bool by_hand) {
    (void)name; (void)name_length; (void)title; (void)by_hand;
    free(g_ed_text);
    g_ed_text = (char *)malloc(length + 1);
    if (g_ed_text) {
        if (text && length > 0) memcpy(g_ed_text, text, length);
        g_ed_text[length] = '\0';
        g_ed_len = length;
    } else {
        g_ed_len = 0;
    }
    g_ed_pt = size > 0.0 ? size : 14.0;
    g_ed_tall = high > 0.0 ? high : 19.6;
}

void studio_editor_face(const uint8_t *file, size_t length) { (void)file; (void)length; }
void studio_editor_own(const uint8_t *name, size_t length, bool line) { (void)name; (void)length; (void)line; }

double studio_editor_show(double x, double y, double wide, double cx, double cy, double cw, double ch, uint32_t letters, uint32_t marks) {
    (void)x; (void)y; (void)cx; (void)cy; (void)cw; (void)ch; (void)letters; (void)marks;
    if (!g_ed_text || g_ed_len == 0) return g_ed_tall;
    cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_A8, 1, 1);
    cairo_t *cr = cairo_create(s);
    PangoLayout *ly = pango_cairo_create_layout(cr);
    char fdesc[64];
    snprintf(fdesc, sizeof(fdesc), "Sans %.1f", g_ed_pt);
    PangoFontDescription *fd = pango_font_description_from_string(fdesc);
    pango_layout_set_font_description(ly, fd);
    pango_font_description_free(fd);
    pango_layout_set_width(ly, (int)(fmax(wide, 40.0) * PANGO_SCALE));
    pango_layout_set_wrap(ly, PANGO_WRAP_WORD_CHAR);
    pango_layout_set_text(ly, g_ed_text, (int)g_ed_len);
    int lines = pango_layout_get_line_count(ly);
    g_object_unref(ly);
    cairo_destroy(cr);
    cairo_surface_destroy(s);
    return fmax(g_ed_tall, (double)(lines > 0 ? lines : 1) * g_ed_tall);
}

void studio_editor_hide(void) {}
size_t studio_editor_words(size_t from, uint8_t *into, size_t room) {
    if (!g_ed_text || from >= g_ed_len || !into || room == 0) return 0;
    size_t n = g_ed_len - from;
    if (n > room) n = room;
    memcpy(into, g_ed_text + from, n);
    return n;
}
void studio_editor_close(void) { free(g_ed_text); g_ed_text = NULL; g_ed_len = 0; }

// --- Date / Colour / Browse (date.m & brand.m equivalents)

void studio_day_open(double x, double y, double wide, double high, double moment) {
    (void)x; (void)y; (void)wide; (void)high; (void)moment;
    // Close cleanly on headless so Studio doesn't get stuck waiting for NSPopover.
    studio_say_cstr("day");
}

void studio_colour_open(uint32_t rgb) { (void)rgb; }

void studio_browse(const uint8_t *link, size_t length) {
    if (!link || length == 0 || length >= 2048) return;
    char url[2048];
    memcpy(url, link, length);
    url[length] = '\0';
    bool ok_https = (strncasecmp(url, "https://", 8) == 0 && url[8] != '\0' && url[8] != '/');
    bool ok_mailto = (strncasecmp(url, "mailto:", 7) == 0 && url[7] != '\0');
    if (!ok_https && !ok_mailto) return;
    // Emit OSC 8 clickable hyperlink on TTY/Rex terminals (safe on headless Linux).
    if (isatty(STDOUT_FILENO)) {
        dprintf(STDOUT_FILENO, "\x1b]8;;%s\x1b\\\x1b]8;;\x1b\\", url);
    }
}

// --- Seekable Inline Video Decoder via ffprobe + ffmpeg (video_inline.m equivalent)

enum {
    VID_FLAG_PLAYING      = 1 << 0,
    VID_FLAG_ENDED        = 1 << 1,
    VID_FLAG_HAS_AUDIO    = 1 << 2,
    VID_FLAG_REMOTE_MUTED = 1 << 3,
    VID_FLAG_FAILED       = 1 << 4,
};

static pthread_mutex_t g_vid_mu = PTHREAD_MUTEX_INITIALIZER;
static atomic_bool g_vid_wake_pending = false;
static atomic_bool g_vid_stop = false;

static char g_vid_path[4096];
static bool g_vid_open = false;
static bool g_vid_playing = false;
static bool g_vid_ended = false;
static bool g_vid_looping = true;
static bool g_vid_failed = false;
static double g_vid_pos = 0.0;
static double g_vid_duration = 0.0;
static double g_vid_fps = 30.0;
static double g_vid_rate = 1.0;
static uint32_t g_vid_src_w = 0;
static uint32_t g_vid_src_h = 0;
static uint32_t g_vid_max_w = 640;
static uint32_t g_vid_max_h = 360;
static uint32_t g_vid_max_fps = 15;
static uint64_t g_vid_gen = 0;
static pid_t g_vid_pid = -1;

static uint8_t *g_vid_frame = NULL;
static size_t g_vid_frame_cap = 0;
static uint32_t g_vid_frame_w = 0;
static uint32_t g_vid_frame_h = 0;
static uint64_t g_vid_frame_seq = 0;

static void vid_emit_wakeup(void) {
    if (!atomic_exchange(&g_vid_wake_pending, true)) {
        studio_say_cstr("video-frame");
    }
}

static void vid_scaled_dims(uint32_t sw, uint32_t sh, uint32_t mw, uint32_t mh, uint32_t *ow, uint32_t *oh) {
    if (sw == 0 || sh == 0) { *ow = 0; *oh = 0; return; }
    if (mw < 16) mw = 16;
    if (mh < 16) mh = 16;
    double scale = fmin(1.0, fmin((double)mw / (double)sw, (double)mh / (double)sh));
    uint32_t dw = (uint32_t)fmax(2.0, round((double)sw * scale));
    uint32_t dh = (uint32_t)fmax(2.0, round((double)sh * scale));
    dw = (dw + 1u) & ~1u;
    dh = (dh + 1u) & ~1u;
    if (dw > sw && sw >= 2) dw = sw & ~1u;
    if (dh > sh && sh >= 2) dh = sh & ~1u;
    if (dw < 2) dw = 2;
    if (dh < 2) dh = 2;
    *ow = dw;
    *oh = dh;
}

static void vid_kill_locked(void) {
    atomic_store(&g_vid_stop, true);
    if (g_vid_pid > 0) {
        kill(g_vid_pid, SIGKILL);
        g_vid_pid = -1;
    }
}

static bool vid_probe_file(const char *path, uint32_t *out_w, uint32_t *out_h, double *out_dur, double *out_fps) {
    int pfd[2];
    if (pipe(pfd) != 0) return false;
    pid_t pid = fork();
    if (pid < 0) { close(pfd[0]); close(pfd[1]); return false; }
    if (pid == 0) {
        close(pfd[0]);
        dup2(pfd[1], STDOUT_FILENO);
        int dn = open("/dev/null", O_RDWR);
        if (dn >= 0) {
            dup2(dn, STDIN_FILENO);
            dup2(dn, STDERR_FILENO);
            if (dn > 2) close(dn);
        }
        if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
        execlp("ffprobe", "ffprobe", "-v", "error", "-select_streams", "v:0",
               "-show_entries", "stream=width,height,r_frame_rate:stream_tags=rotate:stream_side_data=rotation:format=duration",
               "-of", "default=noprint_wrappers=1", path, (char *)NULL);
        _exit(127);
    }
    close(pfd[1]);
    char buf[4096];
    size_t len = 0;
    while (len + 1 < sizeof(buf)) {
        ssize_t r = read(pfd[0], buf + len, sizeof(buf) - 1 - len);
        if (r > 0) len += (size_t)r;
        else if (r < 0 && errno == EINTR) continue;
        else break;
    }
    buf[len] = '\0';
    close(pfd[0]);
    int st = 0;
    (void)waitpid(pid, &st, 0);

    uint32_t w = 0, h = 0;
    int rot = 0;
    double dur = 0.0, fps = 30.0;
    char *save = NULL;
    for (char *line = strtok_r(buf, "\r\n", &save); line; line = strtok_r(NULL, "\r\n", &save)) {
        if (strncmp(line, "width=", 6) == 0) w = (uint32_t)strtoul(line + 6, NULL, 10);
        else if (strncmp(line, "height=", 7) == 0) h = (uint32_t)strtoul(line + 7, NULL, 10);
        else if (strncmp(line, "TAG:rotate=", 11) == 0) rot = atoi(line + 11);
        else if (strncmp(line, "rotation=", 9) == 0) rot = atoi(line + 9);
        else if (strncmp(line, "duration=", 9) == 0) {
            double d = strtod(line + 9, NULL);
            if (isfinite(d) && d > 0.0) dur = d;
        } else if (strncmp(line, "r_frame_rate=", 13) == 0) {
            const char *sl = strchr(line + 13, '/');
            double num = strtod(line + 13, NULL);
            double den = sl ? strtod(sl + 1, NULL) : 1.0;
            if (den > 0.0 && num > 0.0) {
                double f = num / den;
                if (isfinite(f) && f >= 1.0 && f <= 120.0) fps = f;
            }
        }
    }
    int arot = abs(rot) % 360;
    if (arot == 90 || arot == 270) { uint32_t tmp = w; w = h; h = tmp; }
    *out_w = w; *out_h = h; *out_dur = dur; *out_fps = fps;
    return w > 0 && h > 0;
}

static double linux_vid_mono_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static void linux_vid_sleep_until(double target_sec) {
    for (;;) {
        if (atomic_load(&g_vid_stop)) return;
        double rem = target_sec - linux_vid_mono_sec();
        if (rem <= 0.0005) return;
        double chunk = rem > 0.008 ? 0.008 : rem;
        struct timespec req;
        req.tv_sec = (time_t)chunk;
        req.tv_nsec = (long)((chunk - (double)req.tv_sec) * 1e9);
        nanosleep(&req, NULL);
    }
}

typedef struct {
    uint64_t gen;
    char path[4096];
    double start_sec;
    double rate;
    uint32_t vw, vh, fps;
    bool stream;
    bool need_probe;
} LinuxVidTask;

static void *video_thread_fn(void *arg) {
    LinuxVidTask *t = (LinuxVidTask *)arg;
    uint64_t gen = t->gen;
    uint32_t vw = t->vw, vh = t->vh, fps = t->fps;
    double start_sec = t->start_sec;
    double rate = (t->rate >= 0.25 && t->rate <= 4.0) ? t->rate : 1.0;
    bool stream = t->stream;
    bool need_probe = t->need_probe;
    char path[4096];
    snprintf(path, sizeof(path), "%s", t->path);
    free(t);

    if (need_probe) {
        uint32_t sw = 0, sh = 0;
        double dur = 0.0, nfps = 30.0;
        bool ok = vid_probe_file(path, &sw, &sh, &dur, &nfps);
        pthread_mutex_lock(&g_vid_mu);
        if (g_vid_gen != gen || !g_vid_open) {
            pthread_mutex_unlock(&g_vid_mu);
            return NULL;
        }
        if (!ok) {
            g_vid_failed = true;
            g_vid_playing = false;
            pthread_mutex_unlock(&g_vid_mu);
            vid_emit_wakeup();
            return NULL;
        }
        g_vid_src_w = sw;
        g_vid_src_h = sh;
        g_vid_duration = dur;
        g_vid_fps = nfps;
        vid_scaled_dims(sw, sh, g_vid_max_w, g_vid_max_h, &vw, &vh);
        fps = g_vid_max_fps > 0 ? g_vid_max_fps : 15u;
        start_sec = g_vid_pos;
        rate = g_vid_rate;
        stream = g_vid_playing;
        pthread_mutex_unlock(&g_vid_mu);
        if (vw == 0 || vh == 0) return NULL;
    }

    size_t frame_bytes = (size_t)vw * (size_t)vh * 4u;
    uint8_t *frame = (uint8_t *)malloc(frame_bytes);
    if (!frame) return NULL;

    for (;;) {
        pthread_mutex_lock(&g_vid_mu);
        if (g_vid_gen != gen || atomic_load(&g_vid_stop)) {
            pthread_mutex_unlock(&g_vid_mu);
            break;
        }
        pthread_mutex_unlock(&g_vid_mu);

        int pfd[2];
        if (pipe(pfd) != 0) break;
        pid_t pid = fork();
        if (pid < 0) { close(pfd[0]); close(pfd[1]); break; }
        if (pid == 0) {
            close(pfd[0]);
            dup2(pfd[1], STDOUT_FILENO);
            int dn = open("/dev/null", O_RDWR);
            if (dn >= 0) {
                dup2(dn, STDIN_FILENO);
                dup2(dn, STDERR_FILENO);
                if (dn > 2) close(dn);
            }
            if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
            char ss_coarse[48], ss_fine[48], vf[160];
            if (stream) {
                snprintf(ss_coarse, sizeof(ss_coarse), "%.3f", fmax(0.0, start_sec));
                if (fabs(rate - 1.0) > 0.01) {
                    snprintf(vf, sizeof(vf), "setpts=PTS/%.3f,fps=%u,scale=%u:%u:flags=fast_bilinear", rate, fps > 0 ? fps : 15u, vw, vh);
                } else {
                    snprintf(vf, sizeof(vf), "fps=%u,scale=%u:%u:flags=fast_bilinear", fps > 0 ? fps : 15u, vw, vh);
                }
                execlp("ffmpeg", "ffmpeg", "-nostdin", "-v", "error", "-ss", ss_coarse, "-i", path,
                       "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "-", (char *)NULL);
            } else {
                double coarse = fmax(0.0, start_sec - 2.0);
                double fine = fmax(0.0, start_sec - coarse);
                snprintf(ss_coarse, sizeof(ss_coarse), "%.3f", coarse);
                snprintf(ss_fine, sizeof(ss_fine), "%.3f", fine);
                snprintf(vf, sizeof(vf), "scale=%u:%u:flags=fast_bilinear", vw, vh);
                execlp("ffmpeg", "ffmpeg", "-nostdin", "-v", "error", "-ss", ss_coarse, "-i", path,
                       "-ss", ss_fine, "-frames:v", "1", "-vf", vf,
                       "-f", "rawvideo", "-pix_fmt", "rgba", "-", (char *)NULL);
            }
            _exit(127);
        }
        close(pfd[1]);

        pthread_mutex_lock(&g_vid_mu);
        if (g_vid_gen != gen || atomic_load(&g_vid_stop)) {
            pthread_mutex_unlock(&g_vid_mu);
            close(pfd[0]);
            kill(pid, SIGKILL);
            int st = 0; (void)waitpid(pid, &st, 0);
            break;
        }
        g_vid_pid = pid;
        pthread_mutex_unlock(&g_vid_mu);

        uint64_t frame_idx = 0;
        double pace_t0 = 0.0;
        double frame_dt = 1.0 / (double)(fps > 0 ? fps : 15u);
        bool reached_eof = false;
        for (;;) {
            size_t got = 0;
            while (got < frame_bytes && !atomic_load(&g_vid_stop)) {
                ssize_t r = read(pfd[0], frame + got, frame_bytes - got);
                if (r > 0) got += (size_t)r;
                else if (r < 0 && errno == EINTR) continue;
                else { reached_eof = true; break; }
            }
            if (got < frame_bytes || atomic_load(&g_vid_stop)) break;

            if (stream) {
                if (frame_idx == 0) pace_t0 = linux_vid_mono_sec();
                else linux_vid_sleep_until(pace_t0 + (double)frame_idx * frame_dt);
                if (atomic_load(&g_vid_stop)) break;
            }

            pthread_mutex_lock(&g_vid_mu);
            if (g_vid_gen != gen) { pthread_mutex_unlock(&g_vid_mu); break; }
            if (g_vid_frame_cap < frame_bytes) {
                uint8_t *nb = (uint8_t *)realloc(g_vid_frame, frame_bytes);
                if (nb) { g_vid_frame = nb; g_vid_frame_cap = frame_bytes; }
            }
            if (g_vid_frame && g_vid_frame_cap >= frame_bytes) {
                memcpy(g_vid_frame, frame, frame_bytes);
                g_vid_frame_w = vw;
                g_vid_frame_h = vh;
                g_vid_frame_seq++;
            }
            if (stream) {
                double p = start_sec + ((double)frame_idx * rate) / (double)(fps > 0 ? fps : 15u);
                if (g_vid_duration > 0.0 && p > g_vid_duration) p = g_vid_duration;
                g_vid_pos = p;
                g_vid_ended = false;
            }
            pthread_mutex_unlock(&g_vid_mu);
            vid_emit_wakeup();
            frame_idx++;
            if (!stream) break;
        }

        pthread_mutex_lock(&g_vid_mu);
        if (g_vid_pid == pid) g_vid_pid = -1;
        bool still_ours = (g_vid_gen == gen) && !atomic_load(&g_vid_stop);
        bool should_loop = still_ours && stream && reached_eof && g_vid_looping && g_vid_playing && frame_idx > 0;
        if (still_ours && stream && reached_eof && !should_loop) {
            g_vid_playing = false;
            g_vid_ended = true;
            if (g_vid_duration > 0.0) g_vid_pos = g_vid_duration;
        }
        pthread_mutex_unlock(&g_vid_mu);

        close(pfd[0]);
        kill(pid, SIGKILL);
        int st = 0;
        (void)waitpid(pid, &st, 0);

        if (still_ours && stream && reached_eof && !should_loop) {
            vid_emit_wakeup();
        }
        if (should_loop) {
            start_sec = 0.0;
            continue;
        }
        break;
    }

    free(frame);
    return NULL;
}

static void vid_spawn_locked(double start_sec, bool stream, bool need_probe) {
    vid_kill_locked();
    if (!g_vid_open) return;
    uint32_t vw = 0, vh = 0;
    if (!need_probe) {
        if (g_vid_src_w == 0 || g_vid_src_h == 0) return;
        vid_scaled_dims(g_vid_src_w, g_vid_src_h, g_vid_max_w, g_vid_max_h, &vw, &vh);
        if (vw == 0 || vh == 0) return;
    }
    g_vid_gen++;
    atomic_store(&g_vid_stop, false);
    LinuxVidTask *t = (LinuxVidTask *)calloc(1, sizeof(LinuxVidTask));
    if (!t) return;
    t->gen = g_vid_gen;
    snprintf(t->path, sizeof(t->path), "%s", g_vid_path);
    t->start_sec = start_sec;
    t->rate = g_vid_rate;
    t->vw = vw;
    t->vh = vh;
    t->fps = g_vid_max_fps > 0 ? g_vid_max_fps : 15u;
    t->stream = stream;
    t->need_probe = need_probe;
    pthread_t th;
    if (pthread_create(&th, NULL, video_thread_fn, t) == 0) pthread_detach(th);
    else free(t);
}

bool studio_video_open(const uint8_t *path, size_t len, uint32_t max_w, uint32_t max_h, uint32_t max_fps, bool muted, bool looping, bool autoplay) {
    (void)muted;
    if (!path || len == 0 || len >= sizeof(g_vid_path)) return false;
    char cpath[4096];
    memcpy(cpath, path, len);
    cpath[len] = '\0';
    if (access(cpath, R_OK) != 0) return false;

    pthread_mutex_lock(&g_vid_mu);
    vid_kill_locked();
    snprintf(g_vid_path, sizeof(g_vid_path), "%s", cpath);
    g_vid_open = true;
    g_vid_playing = autoplay;
    g_vid_ended = false;
    g_vid_looping = looping;
    g_vid_failed = false;
    g_vid_pos = 0.0;
    g_vid_duration = 0.0;
    g_vid_fps = 30.0;
    g_vid_src_w = 0;
    g_vid_src_h = 0;
    g_vid_max_w = max_w >= 64 ? max_w : 640;
    g_vid_max_h = max_h >= 64 ? max_h : 360;
    g_vid_max_fps = (max_fps >= 6 && max_fps <= 30) ? max_fps : 15;
    g_vid_frame_w = 0;
    g_vid_frame_h = 0;
    vid_spawn_locked(0.0, autoplay, true);
    pthread_mutex_unlock(&g_vid_mu);
    return true;
}

void studio_video_play(void) {
    pthread_mutex_lock(&g_vid_mu);
    if (!g_vid_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    if (g_vid_ended) { g_vid_pos = 0.0; g_vid_ended = false; }
    g_vid_playing = true;
    if (g_vid_src_w > 0 && g_vid_src_h > 0) vid_spawn_locked(g_vid_pos, true, false);
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_pause(void) {
    pthread_mutex_lock(&g_vid_mu);
    if (!g_vid_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    g_vid_playing = false;
    vid_kill_locked();
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_seek(double seconds) {
    if (!isfinite(seconds) || seconds < 0.0) seconds = 0.0;
    pthread_mutex_lock(&g_vid_mu);
    if (!g_vid_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    if (g_vid_duration > 0.0 && seconds > g_vid_duration) seconds = g_vid_duration;
    g_vid_pos = seconds;
    g_vid_ended = false;
    if (g_vid_src_w > 0 && g_vid_src_h > 0) vid_spawn_locked(seconds, g_vid_playing, false);
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_step(int32_t frames) {
    if (frames == 0) return;
    pthread_mutex_lock(&g_vid_mu);
    if (!g_vid_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    g_vid_playing = false;
    g_vid_ended = false;
    double step_sec = (double)frames / (g_vid_fps >= 1.0 ? g_vid_fps : 30.0);
    double target = g_vid_pos + step_sec;
    if (target < 0.0) target = 0.0;
    if (g_vid_duration > 0.0 && target > g_vid_duration) target = g_vid_duration;
    g_vid_pos = target;
    if (g_vid_src_w > 0 && g_vid_src_h > 0) vid_spawn_locked(target, false, false);
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_set_muted(bool muted) { (void)muted; }

void studio_video_set_loop(bool looping) {
    pthread_mutex_lock(&g_vid_mu);
    g_vid_looping = looping;
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_set_rate(double rate) {
    if (!isfinite(rate) || rate < 0.25) rate = 0.5;
    if (rate > 4.0) rate = 2.0;
    pthread_mutex_lock(&g_vid_mu);
    bool changed = fabs(g_vid_rate - rate) > 0.01;
    g_vid_rate = rate;
    if (changed && g_vid_open && g_vid_playing && g_vid_src_w > 0 && g_vid_src_h > 0) {
        vid_spawn_locked(g_vid_pos, true, false);
    }
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_set_quality(uint32_t max_w, uint32_t max_h, uint32_t max_fps) {
    if (max_w < 64) max_w = 64;
    if (max_h < 64) max_h = 64;
    if (max_fps < 6) max_fps = 6;
    if (max_fps > 30) max_fps = 30;
    pthread_mutex_lock(&g_vid_mu);
    bool changed = (g_vid_max_w != max_w || g_vid_max_h != max_h || g_vid_max_fps != max_fps);
    g_vid_max_w = max_w;
    g_vid_max_h = max_h;
    g_vid_max_fps = max_fps;
    if (changed && g_vid_open && g_vid_playing && g_vid_src_w > 0 && g_vid_src_h > 0) {
        vid_spawn_locked(g_vid_pos, true, false);
    }
    pthread_mutex_unlock(&g_vid_mu);
}

uint64_t studio_video_poll(double *meta, size_t meta_len) {
    atomic_store(&g_vid_wake_pending, false);
    pthread_mutex_lock(&g_vid_mu);
    uint64_t seq = g_vid_frame_seq;
    if (meta && meta_len >= 6) {
        uint32_t flags = VID_FLAG_REMOTE_MUTED;
        if (g_vid_playing) flags |= VID_FLAG_PLAYING;
        if (g_vid_ended) flags |= VID_FLAG_ENDED;
        if (g_vid_failed) flags |= VID_FLAG_FAILED;
        meta[0] = g_vid_pos;
        meta[1] = g_vid_duration;
        meta[2] = (double)g_vid_frame_w;
        meta[3] = (double)g_vid_frame_h;
        meta[4] = (double)flags;
        meta[5] = g_vid_fps;
    }
    pthread_mutex_unlock(&g_vid_mu);
    return seq;
}

bool studio_video_take_frame(uint32_t *dims, size_t dims_len, uint8_t *into, size_t room) {
    if (!dims || dims_len < 2 || !into || room == 0) return false;
    pthread_mutex_lock(&g_vid_mu);
    size_t need = (size_t)g_vid_frame_w * (size_t)g_vid_frame_h * 4u;
    bool ok = (g_vid_frame != NULL && g_vid_frame_w > 0 && g_vid_frame_h > 0 && room == need);
    if (ok) {
        dims[0] = g_vid_frame_w;
        dims[1] = g_vid_frame_h;
        memcpy(into, g_vid_frame, need);
    }
    pthread_mutex_unlock(&g_vid_mu);
    return ok;
}

void studio_video_close(void) {
    pthread_mutex_lock(&g_vid_mu);
    vid_kill_locked();
    g_vid_open = false;
    g_vid_playing = false;
    g_vid_ended = false;
    g_vid_failed = false;
    g_vid_path[0] = '\0';
    g_vid_pos = 0.0;
    g_vid_duration = 0.0;
    g_vid_frame_w = 0;
    g_vid_frame_h = 0;
    g_vid_gen++;
    pthread_mutex_unlock(&g_vid_mu);
}

// --- Made for you (static local HTML and CSS with matching hit regions)

#define MADE_PLACES 3u
#define MADE_Q_CAP 128u


// Keep the document and its measured regions together. Scrolling or pinning
// reuses them locally and never asks for another browser process.
typedef struct {
    cairo_surface_t *image;
    double width, height;
    uint32_t count, paper;
    MadeElem parts[MADE_MAX_ELEMS];
} MadePrint;
static void made_free_print(MadePrint *p) {
    if (!p) return;
    if (p->image) cairo_surface_destroy(p->image);
    free(p);
}

typedef struct {
    uint32_t load;
    uint16_t port;
    MadePrint *paper;
    char *html;
    bool over;
    bool held;
    bool changed;
    uint32_t marks[MADE_MAX_ELEMS];
    bool change_mode;
    double x, y, w, h, radius, zoom;
    double scroll_y;
    uint8_t *rgba;
    uint32_t img_w, img_h;
    MadeElem elems[MADE_MAX_ELEMS];
    uint32_t elem_count;
    int32_t picked_idx;
} MadePlace;

static pthread_mutex_t g_made_mu = PTHREAD_MUTEX_INITIALIZER;
static MadePlace g_made[MADE_PLACES];
static char *g_made_q[MADE_Q_CAP];
static uint32_t g_made_q_head = 0, g_made_q_tail = 0;

static void made_enqueue_locked(uint32_t load, const char *json) {
    uint32_t next = (g_made_q_tail + 1u) % MADE_Q_CAP;
    if (next == g_made_q_head) {
        free(g_made_q[g_made_q_head]);
        g_made_q_head = (g_made_q_head + 1u) % MADE_Q_CAP;
    }
    size_t n = strlen(json) + 32;
    char *s = (char *)malloc(n);
    if (!s) return;
    snprintf(s, n, "%u %s", load, json);
    g_made_q[g_made_q_tail] = s;
    g_made_q_tail = next;
    studio_ring();
}

typedef struct { char *bytes; size_t length; } PageBody;
static size_t page_read(char *data, size_t size, size_t count, void *user) {
    PageBody *b = user;
    size_t length = size * count;
    if (length > 4 * 1024 * 1024 - b->length) return 0;
    char *bytes = realloc(b->bytes, b->length + length + 1);
    if (!bytes) return 0;
    b->bytes = bytes;
    memcpy(bytes + b->length, data, length);
    b->length += length;
    bytes[b->length] = 0;
    return length;
}

// Only the local server's frame route. Its page cannot choose a host, set a
// cookie, follow a redirect or pass a CSS resource URL to this client.
static char *page_body(uint16_t port, const uint8_t *path, size_t size) {
    if (!port || !path || size < 1 || size >= 4096 || path[0] != '/' || memchr(path, 0, size)) return NULL;
    char url[4160];
    snprintf(url, sizeof(url), "http://127.0.0.1:%u%.*s", port, (int)size, (const char *)path);
    CURL *curl = curl_easy_init();
    if (!curl) return NULL;
    PageBody b = {0};
    curl_easy_setopt(curl, CURLOPT_URL, url);
    curl_easy_setopt(curl, CURLOPT_PROXY, "");
    curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 0L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT_MS, 2000L);
    curl_easy_setopt(curl, CURLOPT_NOSIGNAL, 1L);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, page_read);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &b);
    CURLcode result = curl_easy_perform(curl);
    long status = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
    curl_easy_cleanup(curl);
    if (result != CURLE_OK || status != 200) { free(b.bytes); return NULL; }
    return b.bytes;
}

static void made_render_place_locked(MadePlace *mp) {
    if (!mp->html || mp->w < 1 || mp->h < 1) return;
    double scale = fmin(2., fmin(3000. / mp->w, 3200. / mp->h));
    uint32_t vw = (uint32_t)fmax(1., round(mp->w * scale));
    uint32_t vh = (uint32_t)fmax(1., round(mp->h * scale));
    cairo_surface_t *surf = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, (int)vw, (int)vh);
    if (cairo_surface_status(surf) != CAIRO_STATUS_SUCCESS) { cairo_surface_destroy(surf); return; }
    cairo_t *cr = cairo_create(surf);
    cairo_scale(cr, vw / mp->w, vh / mp->h);
    MadePrint *page = mp->paper;
    if (page && fabs(page->width * mp->zoom - mp->w) < 1.) {
        const double z = mp->zoom;
        mp->scroll_y = fmin(fmax(0., page->height*z - mp->h), fmax(0., mp->scroll_y));
        cairo_set_source_rgb(cr, ((page->paper >> 16) & 255) / 255.,
                             ((page->paper >> 8) & 255) / 255., (page->paper & 255) / 255.);
        cairo_paint(cr);
        cairo_save(cr);
        cairo_translate(cr, 0, -mp->scroll_y);
        cairo_scale(cr, z * page->width / cairo_image_surface_get_width(page->image),
                         z * page->height / cairo_image_surface_get_height(page->image));
        cairo_set_source_surface(cr, page->image, 0, 0);
        cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD);
        cairo_paint(cr);
        cairo_restore(cr);
        mp->elem_count = page->count;
        for (uint32_t i = 0; i < page->count; i++) {
            MadeElem *el = &mp->elems[i];
            *el = page->parts[i];
            el->x *= z; el->y = el->y*z - mp->scroll_y; el->w *= z; el->h *= z;
        }
    } else {
        mp->elem_count = studio_page_draw(cr, mp->html, mp->w, mp->h, mp->zoom, &mp->scroll_y, mp->elems);
    }
    for (uint32_t i = 0; i < mp->elem_count; ++i) {
        if ((int32_t)i != mp->picked_idx && !mp->marks[i]) continue;
        MadeElem *el = &mp->elems[i];
        cairo_set_source_rgb(cr, .16, .32, .83);
        cairo_set_line_width(cr, 2.);
        cairo_rectangle(cr, el->x + 1., el->y + 1., el->w - 2., el->h - 2.);
        cairo_stroke(cr);
        double x = fmin(mp->w - 12., el->x + el->w - 10.);
        double y = el->y + 11.;
        cairo_arc(cr, x, y, 10., 0, 2 * M_PI);
        cairo_fill(cr);
        cairo_set_source_rgb(cr, 1, 1, 1);
        if (mp->marks[i]) {
            char nr[16];
            snprintf(nr, sizeof(nr), "%u", mp->marks[i]);
            cairo_set_font_size(cr, 11.);
            cairo_move_to(cr, x - 3. * strlen(nr), y + 4.);
            cairo_show_text(cr, nr);
        } else {
            cairo_arc(cr, x, y, 4., 0, 2 * M_PI);
            cairo_fill(cr);
        }
    }
    cairo_destroy(cr);
    cairo_surface_flush(surf);
    uint8_t *rgba = malloc((size_t)vw * vh * 4u);
    if (rgba) {
        const uint8_t *src = cairo_image_surface_get_data(surf);
        for (size_t i = 0; i < (size_t)vw * vh * 4u; i += 4) {
            rgba[i] = src[i+2]; rgba[i+1] = src[i+1]; rgba[i+2] = src[i]; rgba[i+3] = src[i+3];
        }
        free(mp->rgba);
        mp->rgba = rgba;
        mp->img_w = vw; mp->img_h = vh;
        mp->changed = true;
    }
    cairo_surface_destroy(surf);
}

static void made_show(MadePlace *mp) {
    if (!mp->over || !mp->changed || !mp->rgba) return;
    studio_hl_set_overlay_rgba(SHL_OVERLAY_MADE, mp->rgba, mp->img_w, mp->img_h,
                               mp->x, mp->y, mp->w, mp->h, mp->radius, true);
    mp->changed = false;
}

static void made_say(MadePlace *mp, struct json_object *obj) {
    made_enqueue_locked(mp->load, json_object_to_json_string_ext(obj, JSON_C_TO_STRING_PLAIN));
    json_object_put(obj);
}

static struct json_object *made_reply(const char *name) {
    struct json_object *obj = json_object_new_object();
    json_object_object_add(obj, "say", json_object_new_string(name));
    return obj;
}

void studio_made_script(const uint8_t *text, size_t size) { (void)text; (void)size; }

void studio_made_load(uint32_t n, uint32_t load, uint16_t port, const uint8_t *path, size_t size) {
    if (n >= MADE_PLACES) return;
    char *html = page_body(port, path, size);
    pthread_mutex_lock(&g_made_mu);
    MadePlace *mp = &g_made[n];
    made_free_print(mp->paper);
    free(mp->html); free(mp->rgba);
    memset(mp, 0, sizeof(*mp));
    mp->html = html;
    mp->load = load;
    mp->port = port;
    mp->picked_idx = -1;
    mp->change_mode = true;
    made_say(mp, made_reply(html ? "ready" : "gone"));
    pthread_mutex_unlock(&g_made_mu);
}

void studio_made_lay(uint32_t n, bool over, double x, double y, double wide, double high, double radius, double zoom) {
    if (n >= MADE_PLACES) return;
    pthread_mutex_lock(&g_made_mu);
    MadePlace *mp = &g_made[n];
    bool resized = mp->w != wide || mp->h != high || mp->zoom != zoom;
    if (mp->over != over || mp->x != x || mp->y != y || mp->radius != radius) mp->changed = true;
    bool hide = mp->over && !over;
    mp->over = over;
    mp->x = x; mp->y = y; mp->w = wide; mp->h = high; mp->radius = radius; mp->zoom = zoom;
    if (over && wide > 10.0 && high > 10.0) {
        if (resized || !mp->rgba) made_render_place_locked(mp);
        made_show(mp);
    } else if (hide) {
        bool any = false;
        for (uint32_t i = 0; i < MADE_PLACES; i++) if (g_made[i].over) any = true;
        if (!any) studio_hl_clear_overlay(SHL_OVERLAY_MADE);
    }
    pthread_mutex_unlock(&g_made_mu);
}

static struct json_object *field(struct json_object *obj, const char *key) {
    struct json_object *found = NULL;
    if (obj) json_object_object_get_ex(obj, key, &found);
    return found;
}

static void made_string(char *out, size_t capacity, struct json_object *obj, const char *name) {
    const char *s = json_object_get_string(field(obj, name));
    if (!s || strlen(s) >= capacity || !g_utf8_validate(s, -1, NULL)) return;
    memcpy(out, s, strlen(s) + 1);
}

static cairo_status_t made_read(void *closure, unsigned char *out, unsigned int n) {
    PageBody *p = closure;
    if (n > p->length) return CAIRO_STATUS_READ_ERROR;
    memcpy(out, p->bytes, n);
    p->bytes += n;
    p->length -= n;
    return CAIRO_STATUS_SUCCESS;
}

bool studio_linux_made_image(uint32_t load, bool phone, const uint8_t *png, size_t bytes, const uint8_t *layout, size_t length) {
    if (!png || bytes < 24 || png_sig_cmp(png, 0, 8) || !layout || !length || length > 1024*1024) return false;
    uint32_t width = png_get_uint_32(png + 16), height = png_get_uint_32(png + 20);
    if (!height || !width || (uint64_t)width * height > 14000000) return false;
    struct json_tokener *reader = json_tokener_new();
    if (!reader) return false;
    struct json_object *doc = json_tokener_parse_ex(reader, (const char *)layout, (int)length);
    json_tokener_free(reader);
    struct json_object *parts = field(doc, "parts");
    int w = json_object_get_int(field(doc, "width")), h = json_object_get_int(field(doc, "height"));
    if (w != (phone ? 390 : 1440) || h < 1 || h > 15000 ||
        !(width == (uint32_t)w || width == (uint32_t)w*2) || height != (uint32_t)h*(width/w) ||
        !json_object_is_type(parts, json_type_array) || json_object_array_length(parts) > MADE_MAX_ELEMS) {
        json_object_put(doc);
        return false;
    }
    MadePrint *p = calloc(1, sizeof(*p));
    if (!p) { json_object_put(doc); return false; }
    p->width = w; p->height = h;
    struct json_object *paper = field(doc, "paper");
    p->paper = paper ? json_object_get_uint64(paper) & 0xffffffu : 0xffffffu;
    for (size_t i = 0; i < json_object_array_length(parts); i++) {
        struct json_object *part = json_object_array_get_idx(parts, i);
        MadeElem *el = &p->parts[p->count++];
        made_string(el->selector, sizeof(el->selector), part, "tag");
        made_string(el->kind, sizeof(el->kind), part, "kind");
        made_string(el->text, sizeof(el->text), part, "text");
        made_string(el->href, sizeof(el->href), part, "href");
        el->nth = json_object_get_uint64(field(part, "nth"));
        el->x = json_object_get_double(field(part, "x"));
        el->y = json_object_get_double(field(part, "y"));
        el->w = json_object_get_double(field(part, "w"));
        el->h = json_object_get_double(field(part, "h"));
    }
    json_object_put(doc);
    PageBody stream = { (char *)png, bytes };
    p->image = cairo_image_surface_create_from_png_stream(made_read, &stream);
    if (cairo_surface_status(p->image) != CAIRO_STATUS_SUCCESS) { made_free_print(p); return false; }

    // A later page or a different device size may already be in front.
    pthread_mutex_lock(&g_made_mu);
    bool applied = false;
    for (unsigned i = 0; i < MADE_PLACES; ++i) {
        MadePlace *mp = &g_made[i];
        if (mp->load != load || !mp->over || !mp->html || fabs(mp->zoom*w - mp->w) >= 1.) continue;
        // Keep each pin on the same tag and occurrence across the upgrade.
        uint32_t marks[MADE_MAX_ELEMS] = {0};
        int picked = -1;
        for (uint32_t a = 0; a < mp->elem_count; ++a) {
            if (!mp->marks[a] && (int)a != mp->picked_idx) continue;
            for (uint32_t b = 0; b < p->count; ++b) {
                if (p->parts[b].nth != mp->elems[a].nth ||
                    strcmp(p->parts[b].selector, mp->elems[a].selector)) continue;
                marks[b] = mp->marks[a];
                if ((int)a == mp->picked_idx) picked = (int)b;
                break;
            }
        }
        mp->picked_idx = picked;
        memcpy(mp->marks, marks, sizeof(marks));
        made_free_print(mp->paper);
        mp->paper = p;
        made_render_place_locked(mp);
        made_show(mp);
        applied = true;
        break;
    }
    pthread_mutex_unlock(&g_made_mu);
    if (!applied) made_free_print(p);
    return applied;
}

static void made_marks(MadePlace *mp, struct json_object *changes) {
    memset(mp->marks, 0, sizeof(mp->marks));
    struct json_object *reply = made_reply("marked");
    struct json_object *found = json_object_new_array();
    for (size_t j = 0; changes && j < json_object_array_length(changes); j++) {
        const char *next = json_object_get_string(field(json_object_array_get_idx(changes, j), "after"));
        if (!next || !*next) continue;
        for (uint32_t i = 0; i < mp->elem_count; ++i) {
            if (!*mp->elems[i].text || !strstr(mp->elems[i].text, next)) continue;
            mp->marks[i] = (uint32_t)j + 1;
            json_object_array_add(found, json_object_new_int((int)j + 1));
            break;
        }
    }
    json_object_object_add(reply, "found", found);
    made_say(mp, reply);
}

void studio_made_tell(uint32_t n, const uint8_t *ask, size_t size) {
    if (n >= MADE_PLACES || !ask || size == 0 || size > 1024 * 1024) return;
    char *cmd = strndup((const char *)ask, size);
    if (!cmd) return;
    struct json_object *obj = json_tokener_parse(cmd);
    free(cmd);
    const char *what = json_object_get_string(field(obj, "do"));
    if (!what) { json_object_put(obj); return; }
    pthread_mutex_lock(&g_made_mu);
    MadePlace *mp = &g_made[n];
    bool draw = false;
    if (strcmp(what, "mode") == 0) {
        mp->change_mode = json_object_get_boolean(field(obj, "change"));
    } else if (strcmp(what, "hold") == 0) {
        mp->held = true;
    } else if (strcmp(what, "let-go") == 0) {
        mp->held = false;
        mp->picked_idx = -1;
        draw = true;
    } else if (strcmp(what, "start") == 0) {
        mp->scroll_y = json_object_get_double(field(field(obj, "scroll"), "y"));
        const char *selector = json_object_get_string(field(field(obj, "spot"), "selector"));
        int nth = json_object_get_int(field(field(obj, "spot"), "nth"));
        if (selector) for (uint32_t i = 0; i < mp->elem_count; ++i)
            if (strcmp(selector, mp->elems[i].selector) == 0 && nth == (int)mp->elems[i].nth) mp->picked_idx = (int32_t)i;
        draw = true;
    } else if (strcmp(what, "mark") == 0) {
        made_marks(mp, field(obj, "changes"));
        draw = true;
    } else if (strcmp(what, "go-to") == 0) {
        int mark = json_object_get_int(field(obj, "n"));
        for (uint32_t i = 0; i < mp->elem_count; ++i) if (mark > 0 && mp->marks[i] == (uint32_t)mark) {
            mp->scroll_y += mp->elems[i].y - 32;
            draw = true;
            break;
        }
    }
    if (draw && mp->over) { made_render_place_locked(mp); made_show(mp); }
    pthread_mutex_unlock(&g_made_mu);
    json_object_put(obj);
}

void studio_made_keys(uint32_t n, bool into) { (void)n; (void)into; }

void studio_made_drop(uint32_t n) {
    if (n >= MADE_PLACES) return;
    pthread_mutex_lock(&g_made_mu);
    made_free_print(g_made[n].paper);
    free(g_made[n].html);
    free(g_made[n].rgba);
    memset(&g_made[n], 0, sizeof(g_made[n]));
    g_made[n].picked_idx = -1;
    bool any_over = false;
    for (uint32_t i = 0; i < MADE_PLACES; i++) if (g_made[i].over) any_over = true;
    if (!any_over) studio_hl_clear_overlay(SHL_OVERLAY_MADE);
    pthread_mutex_unlock(&g_made_mu);
}

size_t studio_made_hear(uint8_t *into, size_t room) {
    if (!into || room == 0) return 0;
    pthread_mutex_lock(&g_made_mu);
    while (g_made_q_head != g_made_q_tail) {
        char *s = g_made_q[g_made_q_head];
        g_made_q[g_made_q_head] = NULL;
        g_made_q_head = (g_made_q_head + 1u) % MADE_Q_CAP;
        size_t len = s ? strlen(s) : 0;
        if (len > 0 && len <= room) {
            memcpy(into, s, len);
            free(s);
            pthread_mutex_unlock(&g_made_mu);
            return len;
        }
        free(s);
    }
    pthread_mutex_unlock(&g_made_mu);
    return 0;
}

// Use the same boxes that were drawn. Never substitute the first element for
// a press on empty space or follow a link without Studio's explicit decision.
bool studio_linux_made_pointer(uint32_t kind, float x_pt, float y_pt, float dx, float dy) {
    (void)dx;
    bool handled = false;
    pthread_mutex_lock(&g_made_mu);
    for (uint32_t i = 0; i < MADE_PLACES; i++) {
        MadePlace *mp = &g_made[i];
        double x = x_pt - mp->x, y = y_pt - mp->y;
        if (!mp->over || mp->held || x < 0 || x >= mp->w || y < 0 || y >= mp->h) continue;
        if (kind == SHL_EV_SCROLL) {
            mp->scroll_y -= dy;
            made_render_place_locked(mp);
            made_show(mp);
            struct json_object *reply = made_reply("scrolled");
            json_object_object_add(reply, "y", json_object_new_double(mp->scroll_y));
            made_say(mp, reply);
            handled = true;
            break;
        }
        if (kind != SHL_EV_DOWN) continue;
        for (uint32_t e = mp->elem_count; e > 0; e--) {
            MadeElem *el = &mp->elems[e-1];
            if (x < el->x || x >= el->x + el->w || y < el->y || y >= el->y + el->h) continue;
            if (!mp->change_mode) {
                if (!el->href[0]) continue;
                struct json_object *reply = made_reply("link");
                json_object_object_add(reply, "to", json_object_new_string(el->href));
                made_say(mp, reply);
            } else {
                mp->picked_idx = (int32_t)e - 1;
                struct json_object *reply = made_reply("pressed");
                struct json_object *spot = json_object_new_object(), *box = json_object_new_object();
                json_object_object_add(spot, "selector", json_object_new_string(el->selector));
                json_object_object_add(spot, "kind", json_object_new_string(el->kind));
                json_object_object_add(spot, "words", json_object_new_string(el->text));
                json_object_object_add(spot, "part", json_object_new_string("part"));
                json_object_object_add(spot, "nth", json_object_new_int(el->nth));
                double z = mp->zoom > 0 ? mp->zoom : 1.;
                json_object_object_add(box, "x", json_object_new_double(el->x / z));
                json_object_object_add(box, "y", json_object_new_double(el->y / z));
                json_object_object_add(box, "width", json_object_new_double(el->w / z));
                json_object_object_add(box, "height", json_object_new_double(el->h / z));
                json_object_object_add(spot, "box", box);
                json_object_object_add(reply, "spot", spot);
                made_say(mp, reply);
                made_render_place_locked(mp);
                made_show(mp);
            }
            handled = true;
            break;
        }
        break;
    }
    pthread_mutex_unlock(&g_made_mu);
    return handled;
}

// --- Legacy Web Screens Stubs (screens.m equivalent; all Marketing Studio screens are native Blood!)

void studio_screens_go(uint16_t port, const uint8_t *path, size_t length) { (void)port; (void)path; (void)length; }
void studio_screens_show(double x, double y, double wide, double high, double radius) { (void)x; (void)y; (void)wide; (void)high; (void)radius; }
void studio_screens_hide(void) {}

// --- Unseen Judge Hooks

void studio_quiet(void) {}
void studio_unseen(void) {}

void studio_made_picture(uint32_t n, const uint8_t *file, size_t size) {
    if (n >= MADE_PLACES || !file || size == 0 || size >= 4096) return;
    char cpath[4096];
    memcpy(cpath, file, size); cpath[size] = '\0';
    pthread_mutex_lock(&g_made_mu);
    MadePlace *mp = &g_made[n];
    if (mp->rgba && mp->img_w > 0 && mp->img_h > 0) {
        cairo_surface_t *surf = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, (int)mp->img_w, (int)mp->img_h);
        uint8_t *dst = cairo_image_surface_get_data(surf);
        uint32_t stride = (uint32_t)cairo_image_surface_get_stride(surf);
        for (uint32_t y = 0; y < mp->img_h; y++) {
            for (uint32_t x = 0; x < mp->img_w; x++) {
                const uint8_t *s = mp->rgba + ((size_t)y * mp->img_w + x) * 4u;
                uint8_t *d = dst + (size_t)y * stride + (size_t)x * 4u;
                d[0] = s[2]; d[1] = s[1]; d[2] = s[0]; d[3] = s[3];
            }
        }
        cairo_surface_mark_dirty(surf);
        (void)cairo_surface_write_to_png(surf, cpath);
        cairo_surface_destroy(surf);
    }
    pthread_mutex_unlock(&g_made_mu);
    studio_say_cstr("drawn");
}

void studio_event(uint64_t kind, double x, double y, uint16_t code, uint64_t held, const uint8_t *text, size_t size) {
    uint64_t host = studio_hl_active_host();
    if (host == 0uLL) return;
    extern uint64_t studio_hl_post_event(uint64_t, uint64_t, uint64_t, int64_t, int64_t);
    // Translate macOS NSEventType values (1=Down, 2=Up, 5=Move, 10=KeyDown) into HostEvent kinds
    if (kind == 1uLL) (void)studio_hl_post_event(host, SHL_EV_DOWN, held, (int64_t)llround(x * 16.0), (int64_t)llround(y * 16.0));
    else if (kind == 2uLL) (void)studio_hl_post_event(host, SHL_EV_UP, held, (int64_t)llround(x * 16.0), (int64_t)llround(y * 16.0));
    else if (kind == 5uLL) (void)studio_hl_post_event(host, SHL_EV_MOVE, held, (int64_t)llround(x * 16.0), (int64_t)llround(y * 16.0));
    else if (kind == 10uLL) {
        int64_t ch = (text && size > 0) ? (int64_t)text[0] : (int64_t)code;
        (void)studio_hl_post_event(host, SHL_EV_KEY, held, ch, ch);
    }
}
