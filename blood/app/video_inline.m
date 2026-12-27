// Unified inline video decoder for macOS (Native Window and Full-Pixel Rex):
// - Primary path: AVPlayer + AVPlayerItemVideoOutput (kCVPixelFormatType_32BGRA) for hardware
//   VideoToolbox decode, synced local CoreAudio playback, mute/loop, exact kCMTimeZero seeking
//   and frame stepping, preferredTransform rotation, and direct RGBA8 upload into ui.Scene.
// - Fallback path: seekable ffprobe + ffmpeg RGBA pipe for .webm (or any AVFoundation-unsupported
//   container), exposing the exact same VideoDeck ABI.

#import "views.h"
#import <AVFoundation/AVFoundation.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreVideo/CoreVideo.h>
#import <QuartzCore/QuartzCore.h>
#import <errno.h>
#import <fcntl.h>
#import <math.h>
#import <pthread.h>
#import <signal.h>
#import <stdatomic.h>
#import <stdbool.h>
#import <stdint.h>
#import <stdio.h>
#import <stdlib.h>
#import <string.h>
#import <sys/wait.h>
#import <time.h>
#import <unistd.h>

enum {
    VID_FLAG_PLAYING      = 1 << 0,
    VID_FLAG_ENDED        = 1 << 1,
    VID_FLAG_HAS_AUDIO    = 1 << 2,
    VID_FLAG_REMOTE_MUTED = 1 << 3,
    VID_FLAG_FAILED       = 1 << 4,
};

static pthread_mutex_t g_vid_mu = PTHREAD_MUTEX_INITIALIZER;
static atomic_bool g_wake_pending = false;

static dispatch_queue_t g_av_queue = nil;
static dispatch_source_t g_av_timer = nil;
static BOOL g_timer_running = NO;
static uint32_t g_timer_fps = 0;

static AVPlayer *g_player = nil;
static AVPlayerItem *g_item = nil;
static AVPlayerItemVideoOutput *g_output = nil;
static id g_end_observer = nil;
static int g_rotation = 0; // 0, 90, 180, 270 degrees CW
static BOOL g_need_frame = NO;
static BOOL g_init_seek_sent = NO;
static int g_need_ticks = 0;
static int g_stuck_ticks = 0;
static BOOL g_reattached_output = NO;

// Shared state protected by g_vid_mu.
static char g_path[4096];
static bool g_open = false;
static bool g_use_ffmpeg = false;
static bool g_playing = false;
static bool g_ended = false;
static bool g_muted = false;
static bool g_looping = true;
static bool g_has_audio = true;
static bool g_remote_muted = false;
static bool g_failed = false;
static double g_pos = 0.0;
static double g_duration = 0.0;
static double g_fps = 30.0;
static double g_rate = 1.0;
static uint32_t g_src_w = 0;
static uint32_t g_src_h = 0;
static uint32_t g_max_w = 960;
static uint32_t g_max_h = 540;
static uint32_t g_max_fps = 24;
static uint64_t g_gen = 0;

static uint8_t *g_frame = NULL;
static size_t g_frame_cap = 0;
static uint32_t g_frame_w = 0;
static uint32_t g_frame_h = 0;
static uint64_t g_frame_seq = 0;

// ffmpeg fallback state (for .webm or failed AVFoundation assets).
static pid_t g_ff_pid = -1;
static atomic_bool g_ff_stop = false;

static void video_emit_wakeup(void) {
    if (!atomic_exchange(&g_wake_pending, true)) {
        studio_say(@"video-frame");
    }
}

static void video_ensure_queue(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        g_av_queue = dispatch_queue_create("studio.video.inline", DISPATCH_QUEUE_SERIAL);
    });
}

static const char *find_tool(const char *name) {
    static char buf_ff[64], buf_fp[64];
    char *dst = (strcmp(name, "ffmpeg") == 0) ? buf_ff : buf_fp;
    static const char *prefixes[] = { "/opt/homebrew/bin/", "/usr/local/bin/", "/usr/bin/", NULL };
    for (int i = 0; prefixes[i]; i++) {
        snprintf(dst, 64, "%s%s", prefixes[i], name);
        if (access(dst, X_OK) == 0) return dst;
    }
    return name;
}

static bool has_ext_ci(const char *path, const char *ext) {
    size_t pl = strlen(path), el = strlen(ext);
    if (pl < el) return false;
    return strcasecmp(path + pl - el, ext) == 0;
}

static void compute_scaled_dims(uint32_t sw, uint32_t sh, uint32_t mw, uint32_t mh, uint32_t *ow, uint32_t *oh) {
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

static void store_rgba_frame_locked(const uint8_t *rgba, uint32_t w, uint32_t h) {
    size_t need = (size_t)w * (size_t)h * 4u;
    if (need == 0 || need > 64u * 1024u * 1024u) return;
    if (g_frame_cap < need) {
        uint8_t *nb = (uint8_t *)realloc(g_frame, need);
        if (!nb) return;
        g_frame = nb;
        g_frame_cap = need;
    }
    memcpy(g_frame, rgba, need);
    g_frame_w = w;
    g_frame_h = h;
    g_frame_seq++;
}

// --- ffmpeg fallback (used for .webm or AVFoundation failures)

static void ff_kill_current_locked(void) {
    atomic_store(&g_ff_stop, true);
    if (g_ff_pid > 0) {
        kill(g_ff_pid, SIGKILL);
        g_ff_pid = -1;
    }
}

static bool ff_probe_file(const char *path, uint32_t *out_w, uint32_t *out_h, double *out_dur, double *out_fps) {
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
        const char *bin = find_tool("ffprobe");
        execlp(bin, "ffprobe", "-v", "error", "-select_streams", "v:0",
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

static double vid_mono_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static void vid_sleep_until(double target_sec) {
    for (;;) {
        if (atomic_load(&g_ff_stop)) return;
        double rem = target_sec - vid_mono_sec();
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
} FfTask;

static void *ff_worker(void *arg) {
    FfTask *t = (FfTask *)arg;
    uint64_t gen = t->gen;
    uint32_t vw = t->vw, vh = t->vh, fps = t->fps;
    double start_sec = t->start_sec;
    double rate = (t->rate >= 0.25 && t->rate <= 4.0) ? t->rate : 1.0;
    bool stream = t->stream;
    char path[4096];
    snprintf(path, sizeof(path), "%s", t->path);
    free(t);

    size_t frame_bytes = (size_t)vw * (size_t)vh * 4u;
    uint8_t *buf = (uint8_t *)malloc(frame_bytes);
    if (!buf) return NULL;

    for (;;) {
        pthread_mutex_lock(&g_vid_mu);
        if (g_gen != gen || atomic_load(&g_ff_stop)) {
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
            const char *bin = find_tool("ffmpeg");
            char ss_coarse[48], ss_fine[48], vf[160];
            if (stream) {
                snprintf(ss_coarse, sizeof(ss_coarse), "%.3f", fmax(0.0, start_sec));
                if (fabs(rate - 1.0) > 0.01) {
                    snprintf(vf, sizeof(vf), "setpts=PTS/%.3f,fps=%u,scale=%u:%u:flags=fast_bilinear", rate, fps > 0 ? fps : 15u, vw, vh);
                } else {
                    snprintf(vf, sizeof(vf), "fps=%u,scale=%u:%u:flags=fast_bilinear", fps > 0 ? fps : 15u, vw, vh);
                }
                execlp(bin, "ffmpeg", "-nostdin", "-v", "error", "-ss", ss_coarse, "-i", path,
                       "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "-", (char *)NULL);
            } else {
                double coarse = fmax(0.0, start_sec - 2.0);
                double fine = fmax(0.0, start_sec - coarse);
                snprintf(ss_coarse, sizeof(ss_coarse), "%.3f", coarse);
                snprintf(ss_fine, sizeof(ss_fine), "%.3f", fine);
                snprintf(vf, sizeof(vf), "scale=%u:%u:flags=fast_bilinear", vw, vh);
                execlp(bin, "ffmpeg", "-nostdin", "-v", "error", "-ss", ss_coarse, "-i", path,
                       "-ss", ss_fine, "-frames:v", "1", "-vf", vf,
                       "-f", "rawvideo", "-pix_fmt", "rgba", "-", (char *)NULL);
            }
            _exit(127);
        }
        close(pfd[1]);

        pthread_mutex_lock(&g_vid_mu);
        if (g_gen != gen || atomic_load(&g_ff_stop)) {
            pthread_mutex_unlock(&g_vid_mu);
            close(pfd[0]);
            kill(pid, SIGKILL);
            int st = 0; (void)waitpid(pid, &st, 0);
            break;
        }
        g_ff_pid = pid;
        pthread_mutex_unlock(&g_vid_mu);

        uint64_t frame_idx = 0;
        double pace_t0 = 0.0;
        double frame_dt = 1.0 / (double)(fps > 0 ? fps : 15u);
        bool reached_eof = false;
        for (;;) {
            size_t got = 0;
            while (got < frame_bytes && !atomic_load(&g_ff_stop)) {
                ssize_t r = read(pfd[0], buf + got, frame_bytes - got);
                if (r > 0) got += (size_t)r;
                else if (r < 0 && errno == EINTR) continue;
                else { reached_eof = true; break; }
            }
            if (got < frame_bytes || atomic_load(&g_ff_stop)) break;

            if (stream) {
                if (frame_idx == 0) pace_t0 = vid_mono_sec();
                else vid_sleep_until(pace_t0 + (double)frame_idx * frame_dt);
                if (atomic_load(&g_ff_stop)) break;
            }

            pthread_mutex_lock(&g_vid_mu);
            if (g_gen != gen) { pthread_mutex_unlock(&g_vid_mu); break; }
            store_rgba_frame_locked(buf, vw, vh);
            if (stream) {
                double p = start_sec + ((double)frame_idx * rate) / (double)(fps > 0 ? fps : 15u);
                if (g_duration > 0.0 && p > g_duration) p = g_duration;
                g_pos = p;
                g_ended = false;
            }
            pthread_mutex_unlock(&g_vid_mu);
            video_emit_wakeup();
            frame_idx++;
            if (!stream) break;
        }

        pthread_mutex_lock(&g_vid_mu);
        if (g_ff_pid == pid) g_ff_pid = -1;
        bool still_ours = (g_gen == gen) && !atomic_load(&g_ff_stop);
        bool should_loop = still_ours && stream && reached_eof && g_looping && g_playing && frame_idx > 0;
        if (still_ours && stream && reached_eof && !should_loop) {
            g_playing = false;
            g_ended = true;
            if (g_duration > 0.0) g_pos = g_duration;
        }
        pthread_mutex_unlock(&g_vid_mu);

        close(pfd[0]);
        kill(pid, SIGKILL);
        int st = 0;
        (void)waitpid(pid, &st, 0);

        if (still_ours && stream && reached_eof && !should_loop) {
            video_emit_wakeup();
        }
        if (should_loop) {
            start_sec = 0.0;
            continue;
        }
        break;
    }

    free(buf);
    return NULL;
}

static void ff_spawn_locked(double start_sec, bool stream) {
    ff_kill_current_locked();
    if (!g_open || g_src_w == 0 || g_src_h == 0) return;
    uint32_t vw = 0, vh = 0;
    compute_scaled_dims(g_src_w, g_src_h, g_max_w, g_max_h, &vw, &vh);
    if (vw == 0 || vh == 0) return;
    g_gen++;
    atomic_store(&g_ff_stop, false);
    FfTask *t = (FfTask *)calloc(1, sizeof(FfTask));
    if (!t) return;
    t->gen = g_gen;
    snprintf(t->path, sizeof(t->path), "%s", g_path);
    t->start_sec = start_sec;
    t->rate = g_rate;
    t->vw = vw;
    t->vh = vh;
    t->fps = g_max_fps > 0 ? g_max_fps : 15u;
    t->stream = stream;
    pthread_t th;
    if (pthread_create(&th, NULL, ff_worker, t) == 0) pthread_detach(th);
    else free(t);
}

static void start_ffmpeg_fallback_on_queue(void) {
    char path[4096];
    double pos = 0.0;
    bool playing = false;
    pthread_mutex_lock(&g_vid_mu);
    snprintf(path, sizeof(path), "%s", g_path);
    pos = g_pos;
    playing = g_playing;
    pthread_mutex_unlock(&g_vid_mu);

    uint32_t sw = 0, sh = 0;
    double dur = 0.0, fps = 30.0;
    bool ok = ff_probe_file(path, &sw, &sh, &dur, &fps);
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open || strcmp(g_path, path) != 0) {
        pthread_mutex_unlock(&g_vid_mu);
        return;
    }
    if (!ok) {
        g_failed = true;
        g_playing = false;
        pthread_mutex_unlock(&g_vid_mu);
        video_emit_wakeup();
        return;
    }
    g_use_ffmpeg = true;
    g_src_w = sw;
    g_src_h = sh;
    g_duration = dur;
    g_fps = fps;
    g_has_audio = false;
    g_remote_muted = true;
    g_failed = false;
    ff_spawn_locked(pos, playing);
    pthread_mutex_unlock(&g_vid_mu);
}

// --- AVFoundation helpers (always run on g_av_queue)

static void av_stop_timer(void) {
    if (g_av_timer && g_timer_running) {
        dispatch_suspend(g_av_timer);
        g_timer_running = NO;
    }
}

static void av_teardown(void) {
    av_stop_timer();
    if (g_end_observer) {
        [[NSNotificationCenter defaultCenter] removeObserver:g_end_observer];
        g_end_observer = nil;
    }
    if (g_player) {
        [g_player pause];
        [g_player replaceCurrentItemWithPlayerItem:nil];
        g_player = nil;
    }
    if (g_item && g_output) {
        [g_item removeOutput:g_output];
    }
    g_output = nil;
    g_item = nil;
    g_rotation = 0;
    g_need_frame = NO;
    g_init_seek_sent = NO;
    g_need_ticks = 0;
    g_stuck_ticks = 0;
    g_reattached_output = NO;
}

static void av_copy_pixel_buffer(CVPixelBufferRef pb, uint32_t max_w, uint32_t max_h, int rot) {
    if (CVPixelBufferLockBaseAddress(pb, kCVPixelBufferLock_ReadOnly) != kCVReturnSuccess) return;
    uint32_t src_w = (uint32_t)CVPixelBufferGetWidth(pb);
    uint32_t src_h = (uint32_t)CVPixelBufferGetHeight(pb);
    size_t src_stride = CVPixelBufferGetBytesPerRow(pb);
    const uint8_t *src = (const uint8_t *)CVPixelBufferGetBaseAddress(pb);
    if (!src || src_w == 0 || src_h == 0) {
        CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
        return;
    }

    uint32_t rot_w = (rot == 90 || rot == 270) ? src_h : src_w;
    uint32_t rot_h = (rot == 90 || rot == 270) ? src_w : src_h;
    uint32_t dst_w = 0, dst_h = 0;
    compute_scaled_dims(rot_w, rot_h, max_w, max_h, &dst_w, &dst_h);
    size_t need = (size_t)dst_w * (size_t)dst_h * 4u;

    pthread_mutex_lock(&g_vid_mu);
    if (need > 0 && need <= 64u * 1024u * 1024u) {
        if (g_frame_cap < need) {
            uint8_t *nb = (uint8_t *)realloc(g_frame, need);
            if (nb) { g_frame = nb; g_frame_cap = need; }
        }
        if (g_frame && g_frame_cap >= need) {
            uint8_t *dst = g_frame;
            if (rot == 0 && dst_w == src_w && dst_h == src_h) {
                for (uint32_t dy = 0; dy < dst_h; dy++) {
                    const uint8_t *srow = src + (size_t)dy * src_stride;
                    uint8_t *drow = dst + (size_t)dy * dst_w * 4u;
                    for (uint32_t dx = 0; dx < dst_w; dx++) {
                        drow[dx * 4u + 0u] = srow[dx * 4u + 2u];
                        drow[dx * 4u + 1u] = srow[dx * 4u + 1u];
                        drow[dx * 4u + 2u] = srow[dx * 4u + 0u];
                        drow[dx * 4u + 3u] = 255u;
                    }
                }
            } else if (rot == 0) {
                uint32_t stack_lut[2048];
                uint32_t *xlut = (dst_w <= 2048u) ? stack_lut : (uint32_t *)malloc((size_t)dst_w * sizeof(uint32_t));
                if (xlut) {
                    for (uint32_t dx = 0; dx < dst_w; dx++) {
                        uint32_t sx = (uint32_t)(((uint64_t)dx * src_w) / dst_w);
                        xlut[dx] = (sx < src_w ? sx : src_w - 1u) * 4u;
                    }
                    for (uint32_t dy = 0; dy < dst_h; dy++) {
                        uint32_t sy = (uint32_t)(((uint64_t)dy * src_h) / dst_h);
                        if (sy >= src_h) sy = src_h - 1u;
                        const uint8_t *srow = src + (size_t)sy * src_stride;
                        uint8_t *drow = dst + (size_t)dy * dst_w * 4u;
                        for (uint32_t dx = 0; dx < dst_w; dx++) {
                            const uint8_t *p = srow + xlut[dx];
                            drow[dx * 4u + 0u] = p[2];
                            drow[dx * 4u + 1u] = p[1];
                            drow[dx * 4u + 2u] = p[0];
                            drow[dx * 4u + 3u] = 255u;
                        }
                    }
                    if (xlut != stack_lut) free(xlut);
                }
            } else {
                for (uint32_t dy = 0; dy < dst_h; dy++) {
                    uint32_t ry = (uint32_t)(((uint64_t)dy * rot_h) / dst_h);
                    if (ry >= rot_h) ry = rot_h - 1u;
                    uint8_t *drow = dst + (size_t)dy * dst_w * 4u;
                    for (uint32_t dx = 0; dx < dst_w; dx++) {
                        uint32_t rx = (uint32_t)(((uint64_t)dx * rot_w) / dst_w);
                        if (rx >= rot_w) rx = rot_w - 1u;
                        uint32_t sx, sy;
                        if (rot == 90) { sx = ry; sy = src_h - 1u - rx; }
                        else if (rot == 180) { sx = src_w - 1u - rx; sy = src_h - 1u - ry; }
                        else { sx = src_w - 1u - ry; sy = rx; }
                        const uint8_t *p = src + (size_t)sy * src_stride + (size_t)sx * 4u;
                        drow[dx * 4u + 0u] = p[2]; // R
                        drow[dx * 4u + 1u] = p[1]; // G
                        drow[dx * 4u + 2u] = p[0]; // B
                        drow[dx * 4u + 3u] = 255u;
                    }
                }
            }
            g_frame_w = dst_w;
            g_frame_h = dst_h;
            g_frame_seq++;
        }
    }
    pthread_mutex_unlock(&g_vid_mu);
    CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
}

static void av_pump_tick(void) {
    if (!g_player || !g_item || !g_output) {
        av_stop_timer();
        return;
    }

    if (g_item.status == AVPlayerItemStatusFailed) {
        av_teardown();
        start_ffmpeg_fallback_on_queue();
        return;
    }

    // When opened paused, AVPlayerItemVideoOutput needs an explicit seek once ReadyToPlay to decode frame 0.
    if (!g_init_seek_sent && g_need_frame && g_item.status == AVPlayerItemStatusReadyToPlay) {
        g_init_seek_sent = YES;
        bool is_playing = false;
        pthread_mutex_lock(&g_vid_mu);
        is_playing = g_playing;
        pthread_mutex_unlock(&g_vid_mu);
        if (!is_playing) {
            [g_player seekToTime:kCMTimeZero toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL fin) {
                (void)fin;
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        g_need_frame = YES;
                        av_pump_tick();
                    }
                });
            }];
        }
    }

    CMTime dur = g_item.duration;
    double dur_sec = (CMTIME_IS_NUMERIC(dur) && CMTimeGetSeconds(dur) > 0.0) ? CMTimeGetSeconds(dur) : 0.0;
    CMTime cur = [g_player currentTime];
    double cur_sec = CMTIME_IS_NUMERIC(cur) ? fmax(0.0, CMTimeGetSeconds(cur)) : 0.0;

    uint32_t mw = 960, mh = 540;
    bool playing = false;
    pthread_mutex_lock(&g_vid_mu);
    if (dur_sec > 0.0) g_duration = dur_sec;
    g_pos = (g_duration > 0.0) ? fmin(cur_sec, g_duration) : cur_sec;
    mw = g_max_w;
    mh = g_max_h;
    playing = g_playing;
    pthread_mutex_unlock(&g_vid_mu);

    CMTime query = cur;
    if (playing) {
        CMTime host_t = [g_output itemTimeForHostTime:CACurrentMediaTime()];
        if (CMTIME_IS_VALID(host_t)) query = host_t;
    }

    BOOL should_copy = g_need_frame || [g_output hasNewPixelBufferForItemTime:query];
    CVPixelBufferRef pb = NULL;
    if (should_copy) {
        CMTime display_t = kCMTimeInvalid;
        pb = [g_output copyPixelBufferForItemTime:query itemTimeForDisplay:&display_t];
        if (!pb && g_need_frame && CMTIME_IS_VALID(cur)) {
            pb = [g_output copyPixelBufferForItemTime:cur itemTimeForDisplay:&display_t];
        }
    }

    if (pb) {
        av_copy_pixel_buffer(pb, mw, mh, g_rotation);
        CVPixelBufferRelease(pb);
        g_need_frame = NO;
        g_need_ticks = 0;
        g_stuck_ticks = 0;
        g_reattached_output = NO;
        video_emit_wakeup();
    } else if (g_need_frame) {
        g_need_ticks++;
        if (g_need_ticks > 120) {
            g_need_frame = NO;
            g_need_ticks = 0;
        }
    } else if (playing && g_player.rate != 0.0f && g_item.status == AVPlayerItemStatusReadyToPlay) {
        // Watchdog for AVPlayerItemVideoOutput stalling after seek/pause: reattach once after ~200ms.
        g_stuck_ticks++;
        int threshold = (int)(g_timer_fps > 0 ? (g_timer_fps / 5u + 2u) : 6u);
        if (!g_reattached_output && g_stuck_ticks >= threshold) {
            g_reattached_output = YES;
            g_stuck_ticks = 0;
            [g_item removeOutput:g_output];
            NSDictionary *attrs = @{ (id)kCVPixelBufferPixelFormatTypeKey: @(kCVPixelFormatType_32BGRA) };
            g_output = [[AVPlayerItemVideoOutput alloc] initWithPixelBufferAttributes:attrs];
            [g_item addOutput:g_output];
            g_need_frame = YES;
        }
    }

    if (!playing && !g_need_frame) {
        av_stop_timer();
    }
}

static void av_start_timer(uint32_t fps) {
    if (fps < 6u) fps = 6u;
    if (fps > 60u) fps = 60u;
    if (!g_av_timer) {
        g_av_timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, g_av_queue);
        dispatch_source_set_event_handler(g_av_timer, ^{
            @autoreleasepool { av_pump_tick(); }
        });
    }
    if (!g_timer_running || g_timer_fps != fps) {
        uint64_t interval_ns = 1000000000uLL / (uint64_t)fps;
        dispatch_source_set_timer(g_av_timer, dispatch_time(DISPATCH_TIME_NOW, 0), interval_ns, interval_ns / 8u);
        g_timer_fps = fps;
    }
    if (!g_timer_running) {
        dispatch_resume(g_av_timer);
        g_timer_running = YES;
    }
}

static int rotation_from_transform(CGAffineTransform t) {
    if (t.a == 0.0 && t.b > 0.5 && t.c < -0.5 && t.d == 0.0) return 90;
    if (t.a < -0.5 && t.b == 0.0 && t.c == 0.0 && t.d < -0.5) return 180;
    if (t.a == 0.0 && t.b < -0.5 && t.c > 0.5 && t.d == 0.0) return 270;
    return 0;
}

// --- Public VideoDeck C ABI

bool studio_video_open(const uint8_t *path, size_t len, uint32_t max_w, uint32_t max_h, uint32_t max_fps, bool muted, bool looping, bool autoplay) {
    if (!path || len == 0 || len >= sizeof(g_path)) return false;
    char cpath[4096];
    memcpy(cpath, path, len);
    cpath[len] = '\0';
    if (access(cpath, R_OK) != 0) return false;

    video_ensure_queue();

    pthread_mutex_lock(&g_vid_mu);
    ff_kill_current_locked();
    snprintf(g_path, sizeof(g_path), "%s", cpath);
    g_open = true;
    g_use_ffmpeg = has_ext_ci(cpath, ".webm");
    g_playing = autoplay;
    g_ended = false;
    g_muted = muted;
    g_looping = looping;
    g_has_audio = !g_use_ffmpeg;
    g_remote_muted = g_use_ffmpeg;
    g_failed = false;
    g_pos = 0.0;
    g_duration = 0.0;
    g_fps = 30.0;
    g_src_w = 0;
    g_src_h = 0;
    g_max_w = max_w >= 64 ? max_w : 960;
    g_max_h = max_h >= 64 ? max_h : 540;
    g_max_fps = (max_fps >= 6 && max_fps <= 60) ? max_fps : 30;
    g_frame_w = 0;
    g_frame_h = 0;
    g_gen++;
    uint64_t open_gen = g_gen;
    bool use_ff = g_use_ffmpeg;
    uint32_t tfps = g_max_fps;
    pthread_mutex_unlock(&g_vid_mu);

    NSString *nsPath = [NSString stringWithUTF8String:cpath];
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            av_teardown();
            pthread_mutex_lock(&g_vid_mu);
            bool stale = (!g_open || g_gen != open_gen);
            pthread_mutex_unlock(&g_vid_mu);
            if (stale) return;

            if (use_ff) {
                start_ffmpeg_fallback_on_queue();
                return;
            }

            AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:nsPath] options:nil];
            AVPlayerItem *item = [AVPlayerItem playerItemWithAsset:asset];
            item.audioTimePitchAlgorithm = AVAudioTimePitchAlgorithmSpectral;
            NSDictionary *attrs = @{
                (id)kCVPixelBufferPixelFormatTypeKey: @(kCVPixelFormatType_32BGRA)
            };
            AVPlayerItemVideoOutput *output = [[AVPlayerItemVideoOutput alloc] initWithPixelBufferAttributes:attrs];
            [item addOutput:output];

            AVPlayer *player = [AVPlayer playerWithPlayerItem:item];
            player.actionAtItemEnd = AVPlayerActionAtItemEndNone;
            player.muted = muted ? YES : NO;

            g_item = item;
            g_output = output;
            g_player = player;
            g_rotation = 0;
            g_need_frame = YES;
            g_init_seek_sent = NO;
            g_need_ticks = 0;

            [asset loadValuesAsynchronouslyForKeys:@[@"duration", @"tracks"] completionHandler:^{
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        pthread_mutex_lock(&g_vid_mu);
                        bool is_current = (g_open && g_gen == open_gen && g_item == item);
                        pthread_mutex_unlock(&g_vid_mu);
                        if (!is_current) return;

                        double dur = 0.0;
                        if ([asset statusOfValueForKey:@"duration" error:nil] == AVKeyValueStatusLoaded) {
                            CMTime d = asset.duration;
                            if (CMTIME_IS_NUMERIC(d) && CMTimeGetSeconds(d) > 0.0) dur = CMTimeGetSeconds(d);
                        }
                        bool has_audio = false;
                        double fps = 30.0;
                        int rot = 0;
                        if ([asset statusOfValueForKey:@"tracks" error:nil] == AVKeyValueStatusLoaded) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
                            NSArray<AVAssetTrack *> *vtracks = [asset tracksWithMediaType:AVMediaTypeVideo];
                            NSArray<AVAssetTrack *> *atracks = [asset tracksWithMediaType:AVMediaTypeAudio];
#pragma clang diagnostic pop
                            has_audio = (atracks.count > 0);
                            if (vtracks.count > 0) {
                                AVAssetTrack *vt = vtracks.firstObject;
                                float nfps = vt.nominalFrameRate;
                                if (nfps >= 1.0f && nfps <= 120.0f) fps = (double)nfps;
                                rot = rotation_from_transform(vt.preferredTransform);
                            }
                        }
                        BOOL rot_changed = (rot != g_rotation);
                        g_rotation = rot;
                        pthread_mutex_lock(&g_vid_mu);
                        if (dur > 0.0) g_duration = dur;
                        g_fps = fps;
                        g_has_audio = has_audio;
                        pthread_mutex_unlock(&g_vid_mu);
                        if (rot_changed) {
                            g_need_frame = YES;
                            g_need_ticks = 0;
                            av_start_timer(30u);
                        }
                        video_emit_wakeup();
                    }
                });
            }];

            g_end_observer = [[NSNotificationCenter defaultCenter]
                addObserverForName:AVPlayerItemDidPlayToEndTimeNotification
                            object:item
                             queue:nil
                        usingBlock:^(NSNotification *note) {
                (void)note;
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        if (g_item != item || !g_player) return;
                        bool loop_now = false;
                        pthread_mutex_lock(&g_vid_mu);
                        loop_now = g_looping;
                        if (!loop_now) {
                            g_playing = false;
                            g_ended = true;
                            if (g_duration > 0.0) g_pos = g_duration;
                        } else {
                            g_pos = 0.0;
                            g_ended = false;
                        }
                        pthread_mutex_unlock(&g_vid_mu);
                        if (loop_now) {
                            double r = 1.0;
                            pthread_mutex_lock(&g_vid_mu);
                            r = g_rate;
                            pthread_mutex_unlock(&g_vid_mu);
                            [g_player seekToTime:kCMTimeZero toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL fin) {
                                (void)fin;
                                dispatch_async(g_av_queue, ^{
                                    if (g_player && g_item == item) g_player.rate = (float)r;
                                });
                            }];
                        } else {
                            [g_player pause];
                            av_stop_timer();
                            video_emit_wakeup();
                        }
                    }
                });
            }];

            if (autoplay) {
                double r = 1.0;
                pthread_mutex_lock(&g_vid_mu);
                r = g_rate;
                pthread_mutex_unlock(&g_vid_mu);
                player.rate = (float)r;
                av_start_timer(tfps);
            } else {
                [player pause];
                av_start_timer(30u);
            }
        }
    });
    return true;
}

void studio_video_play(void) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    bool restart = g_ended;
    if (restart) { g_pos = 0.0; g_ended = false; }
    g_playing = true;
    bool use_ff = g_use_ffmpeg;
    double pos = g_pos;
    double rate = g_rate;
    uint32_t tfps = g_max_fps;
    if (use_ff) ff_spawn_locked(pos, true);
    pthread_mutex_unlock(&g_vid_mu);

    if (use_ff) return;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            if (!g_player) return;
            if (restart) {
                [g_player seekToTime:kCMTimeZero toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL fin) {
                    (void)fin;
                    dispatch_async(g_av_queue, ^{
                        if (g_player) {
                            g_player.rate = (float)rate;
                            av_start_timer(tfps);
                        }
                    });
                }];
            } else {
                g_player.rate = (float)rate;
                av_start_timer(tfps);
            }
        }
    });
}

void studio_video_pause(void) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    g_playing = false;
    bool use_ff = g_use_ffmpeg;
    if (use_ff) ff_kill_current_locked();
    pthread_mutex_unlock(&g_vid_mu);

    if (use_ff) return;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            if (g_player) [g_player pause];
            if (!g_need_frame) av_stop_timer();
        }
    });
}

void studio_video_seek(double seconds) {
    video_ensure_queue();
    if (!isfinite(seconds) || seconds < 0.0) seconds = 0.0;
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    if (g_duration > 0.0 && seconds > g_duration) seconds = g_duration;
    g_pos = seconds;
    g_ended = false;
    bool use_ff = g_use_ffmpeg;
    bool playing = g_playing;
    if (use_ff) ff_spawn_locked(seconds, playing);
    pthread_mutex_unlock(&g_vid_mu);

    if (use_ff) return;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            if (!g_player) return;
            CMTime target = CMTimeMakeWithSeconds(seconds, 600);
            g_need_frame = YES;
            g_need_ticks = 0;
            [g_player seekToTime:target toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL fin) {
                (void)fin;
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        g_need_frame = YES;
                        g_need_ticks = 0;
                        av_pump_tick();
                        if (g_need_frame) av_start_timer(30u);
                    }
                });
            }];
            av_start_timer(30u);
        }
    });
}

void studio_video_step(int32_t frames) {
    if (frames == 0) return;
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    g_playing = false;
    g_ended = false;
    double step_sec = (double)frames / (g_fps >= 1.0 ? g_fps : 30.0);
    double target = g_pos + step_sec;
    if (target < 0.0) target = 0.0;
    if (g_duration > 0.0 && target > g_duration) target = g_duration;
    g_pos = target;
    bool use_ff = g_use_ffmpeg;
    if (use_ff) ff_spawn_locked(target, false);
    pthread_mutex_unlock(&g_vid_mu);

    if (use_ff) return;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            if (!g_player) return;
            [g_player pause];
            CMTime cm = CMTimeMakeWithSeconds(target, 600);
            g_need_frame = YES;
            g_need_ticks = 0;
            [g_player seekToTime:cm toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL fin) {
                (void)fin;
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        g_need_frame = YES;
                        g_need_ticks = 0;
                        av_pump_tick();
                        if (g_need_frame) av_start_timer(30u);
                    }
                });
            }];
            av_start_timer(30u);
        }
    });
}

void studio_video_set_muted(bool muted) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    g_muted = muted;
    pthread_mutex_unlock(&g_vid_mu);
    dispatch_async(g_av_queue, ^{
        if (g_player) g_player.muted = muted ? YES : NO;
    });
}

void studio_video_set_loop(bool looping) {
    pthread_mutex_lock(&g_vid_mu);
    g_looping = looping;
    pthread_mutex_unlock(&g_vid_mu);
}

void studio_video_set_rate(double rate) {
    video_ensure_queue();
    if (!isfinite(rate) || rate < 0.25) rate = 0.5;
    if (rate > 4.0) rate = 2.0;
    pthread_mutex_lock(&g_vid_mu);
    bool changed = fabs(g_rate - rate) > 0.01;
    g_rate = rate;
    bool playing = g_playing;
    bool use_ff = g_use_ffmpeg;
    double pos = g_pos;
    if (changed && g_open && use_ff && playing) ff_spawn_locked(pos, true);
    pthread_mutex_unlock(&g_vid_mu);

    if (changed && !use_ff && playing) {
        dispatch_async(g_av_queue, ^{
            if (g_player) g_player.rate = (float)rate;
        });
    }
}

void studio_video_set_quality(uint32_t max_w, uint32_t max_h, uint32_t max_fps) {
    video_ensure_queue();
    if (max_w < 64) max_w = 64;
    if (max_h < 64) max_h = 64;
    if (max_fps < 6) max_fps = 6;
    if (max_fps > 60) max_fps = 60;
    pthread_mutex_lock(&g_vid_mu);
    bool changed = (g_max_w != max_w || g_max_h != max_h || g_max_fps != max_fps);
    g_max_w = max_w;
    g_max_h = max_h;
    g_max_fps = max_fps;
    bool playing = g_playing;
    bool use_ff = g_use_ffmpeg;
    double pos = g_pos;
    if (changed && g_open && use_ff && playing) ff_spawn_locked(pos, true);
    pthread_mutex_unlock(&g_vid_mu);

    if (changed && !use_ff && playing) {
        dispatch_async(g_av_queue, ^{
            if (g_player && g_timer_running) av_start_timer(max_fps);
        });
    }
}

uint64_t studio_video_poll(double *meta, size_t meta_len) {
    atomic_store(&g_wake_pending, false);
    // AVPlayer delivers status transitions on the main CFRunLoop; drain non-blockingly so headless
    // macOS Rex panes and CLI tests (which do not spin AppKit's NSRunLoop) never stall at Unknown.
    if ([NSThread isMainThread]) {
        bool pump_rl = false;
        pthread_mutex_lock(&g_vid_mu);
        pump_rl = g_open && !g_use_ffmpeg;
        pthread_mutex_unlock(&g_vid_mu);
        if (pump_rl) {
            CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.0, false);
        }
    }
    pthread_mutex_lock(&g_vid_mu);
    uint64_t seq = g_frame_seq;
    if (meta && meta_len >= 6) {
        uint32_t flags = 0;
        if (g_playing) flags |= VID_FLAG_PLAYING;
        if (g_ended) flags |= VID_FLAG_ENDED;
        if (g_has_audio) flags |= VID_FLAG_HAS_AUDIO;
        if (g_remote_muted) flags |= VID_FLAG_REMOTE_MUTED;
        if (g_failed) flags |= VID_FLAG_FAILED;
        meta[0] = g_pos;
        meta[1] = g_duration;
        meta[2] = (double)g_frame_w;
        meta[3] = (double)g_frame_h;
        meta[4] = (double)flags;
        meta[5] = g_fps;
    }
    pthread_mutex_unlock(&g_vid_mu);
    return seq;
}

bool studio_video_take_frame(uint32_t *dims, size_t dims_len, uint8_t *into, size_t room) {
    if (!dims || dims_len < 2 || !into || room == 0) return false;
    pthread_mutex_lock(&g_vid_mu);
    size_t need = (size_t)g_frame_w * (size_t)g_frame_h * 4u;
    bool ok = (g_frame != NULL && g_frame_w > 0 && g_frame_h > 0 && room == need);
    if (ok) {
        dims[0] = g_frame_w;
        dims[1] = g_frame_h;
        memcpy(into, g_frame, need);
    }
    pthread_mutex_unlock(&g_vid_mu);
    return ok;
}

void studio_video_close(void) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    ff_kill_current_locked();
    g_open = false;
    g_playing = false;
    g_ended = false;
    g_failed = false;
    g_path[0] = '\0';
    g_pos = 0.0;
    g_duration = 0.0;
    g_frame_w = 0;
    g_frame_h = 0;
    g_gen++;
    pthread_mutex_unlock(&g_vid_mu);

    dispatch_async(g_av_queue, ^{
        @autoreleasepool { av_teardown(); }
    });
}
