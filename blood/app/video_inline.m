// Unified inline video decoder for macOS (Native Window and Full-Pixel Rex):
// - Primary path: AVPlayer + AVPlayerItemVideoOutput (IOSurface + Metal-compatible 32BGRA)
//   with zero-copy CVPixelBuffer handoff (Window.bind_external(.PixelBuffer)), AVVideoComposition
//   GPU rotation, Apple QA1820 chaseTime serialized scrubbing, 16-frame CVPixelBufferRef ring
//   buffer for 0 ms backward/forward stepping, CVDisplayLink + AVPlayerItemOutputPullDelegate
//   cadence, 1-pass direct-to-SHM RGB24 writer for Rex z=0 bypass, Accelerate vDSP audio waveform
//   extraction, and 16-tile AVAssetImageGenerator storyboard atlas with 2-slot LRU pre-warming.
// - Fallback path: seekable ffprobe + ffmpeg RGBA pipe for .webm (or any AVFoundation-unsupported
//   container), exposing the exact same VideoDeck ABI.

#import "views.h"
#import <AVFoundation/AVFoundation.h>
#import <Accelerate/Accelerate.h>
#import <CoreGraphics/CoreGraphics.h>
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

extern uint8_t *studio_rex_slot_begin(uint64_t handle, size_t bytes, int32_t mode);
extern uint64_t studio_rex_slot_finish(uint64_t handle, size_t bytes, int32_t mode, uint8_t *out, uint64_t cap);
extern void studio_rex_bgra_to_rgb24(const uint8_t *bgra, uint8_t *rgb, size_t pixels);
extern void studio_rex_rgba_to_rgb24(const uint8_t *rgba, uint8_t *rgb, size_t pixels);

enum {
    VID_FLAG_PLAYING      = 1 << 0,
    VID_FLAG_ENDED        = 1 << 1,
    VID_FLAG_HAS_AUDIO    = 1 << 2,
    VID_FLAG_REMOTE_MUTED = 1 << 3,
    VID_FLAG_FAILED       = 1 << 4,
};

#define AV_PB_RING 16u
#define WF_BUCKETS 128u
#define STORY_TILES 16u
#define STORY_TW 160u
#define STORY_TH 90u
#define STORY_BYTES (STORY_TILES * STORY_TW * STORY_TH * 4u)
#define AUX_CACHE_SLOTS 2u

typedef struct {
    CVPixelBufferRef pb;
    double pts;
} AvRingEntry;

typedef struct {
    char path[4096];
    bool ready;
    bool has_audio;
    uint8_t floor_u8;
    uint8_t data[WF_BUCKETS * 2u]; // [peak_u8, rms_u8] pairs
} WaveformEntry;

typedef struct {
    char path[4096];
    bool ready;
    uint32_t tiles;
    uint8_t *rgba; // STORY_BYTES
} StoryboardEntry;

static pthread_mutex_t g_vid_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_mutex_t g_aux_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_mutex_t g_scale_mu = PTHREAD_MUTEX_INITIALIZER;
static uint8_t *g_scale_buf = NULL;
static size_t g_scale_cap = 0;
static atomic_bool g_wake_pending = false;
static atomic_bool g_dl_queued = false;

static dispatch_queue_t g_av_queue = nil;
static dispatch_source_t g_av_timer = nil;
static BOOL g_timer_running = NO;
static uint32_t g_timer_fps = 0;

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
static CVDisplayLinkRef g_display_link = NULL;
static BOOL g_dl_running = NO;
#pragma clang diagnostic pop

@interface StudioVideoPullDelegate : NSObject <AVPlayerItemOutputPullDelegate>
@end

static StudioVideoPullDelegate *g_pull_delegate = nil;
static AVPlayer *g_player = nil;
static AVPlayerItem *g_item = nil;
static AVPlayerItemVideoOutput *g_output = nil;
static id g_end_observer = nil;
static int g_rotation = 0; // 0, 90, 180, 270 degrees CW (0 when videoComposition handles rotation)
static bool g_pb_upright = true;
static BOOL g_need_frame = NO;
static BOOL g_init_seek_sent = NO;
static int g_need_ticks = 0;
static int g_stuck_ticks = 0;
static BOOL g_reattached_output = NO;
static double g_last_dl_pump = 0.0;

// Apple QA1820 chaseTime serialized seek state (owned by g_av_queue).
static BOOL g_seek_in_flight = NO;
static BOOL g_has_chase = NO;
static CMTime g_chase_time;
static BOOL g_chase_exact = YES;
static uint64_t g_av_gen = 0;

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
static double g_ab_in = -1.0;
static double g_ab_out = -1.0;
static uint32_t g_src_w = 0;
static uint32_t g_src_h = 0;
static uint32_t g_max_w = 1280;
static uint32_t g_max_h = 1280;
static uint32_t g_max_fps = 60;
static uint64_t g_gen = 0;

// Telemetry protected by g_vid_mu.
static char g_codec_name[32] = "h264";
static double g_actual_fps = 0.0;
static double g_fps_window_t0 = 0.0;
static uint32_t g_fps_window_frames = 0;
static uint64_t g_dropped_frames = 0;
static double g_decode_ms = 0.0;

// Zero-copy latest CVPixelBuffer + 16-frame ring buffer (protected by g_vid_mu).
static CVPixelBufferRef g_latest_pb = NULL;
static AvRingEntry g_pb_ring[AV_PB_RING];
static uint32_t g_pb_ring_head = 0; // next write slot
static uint32_t g_pb_ring_count = 0;
static int32_t g_pb_ring_cursor = -1; // active slot for step -1/+1

// RGBA staging frame used ONLY by ffmpeg fallback (AVFoundation converts lazily on demand).
static uint8_t *g_frame = NULL;
static size_t g_frame_cap = 0;
static uint32_t g_frame_w = 0;
static uint32_t g_frame_h = 0;
static uint64_t g_frame_seq = 0;

// 2-slot LRU caches for waveform and storyboard atlas (protected by g_aux_mu).
static WaveformEntry g_wf_cache[AUX_CACHE_SLOTS];
static uint32_t g_wf_next = 0;
static StoryboardEntry g_sb_cache[AUX_CACHE_SLOTS];
static uint32_t g_sb_next = 0;

// ffmpeg fallback state (for .webm or failed AVFoundation assets).
static pid_t g_ff_pid = -1;
static atomic_bool g_ff_stop = false;

static void av_pump_tick(void);
static void av_start_cadence(uint32_t fps);
static void av_stop_cadence(void);

static double vid_mono_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static void video_emit_wakeup(void) {
    if (!atomic_exchange(&g_wake_pending, true)) {
        studio_say(@"video-frame");
    }
}

static void video_ensure_queue(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        g_av_queue = dispatch_queue_create("studio.video.inline", DISPATCH_QUEUE_SERIAL);
        g_pull_delegate = [[StudioVideoPullDelegate alloc] init];
    });
}

@implementation StudioVideoPullDelegate
- (void)outputMediaDataWillChange:(AVPlayerItemOutput *)sender {
    (void)sender;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            g_need_frame = YES;
            g_need_ticks = 0;
            uint32_t fps = 30;
            pthread_mutex_lock(&g_vid_mu);
            fps = g_max_fps;
            pthread_mutex_unlock(&g_vid_mu);
            av_start_cadence(fps);
            av_pump_tick();
        }
    });
}
@end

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

static void pb_ring_clear_locked(void) {
    if (g_latest_pb) {
        CVPixelBufferRelease(g_latest_pb);
        g_latest_pb = NULL;
    }
    for (uint32_t i = 0; i < AV_PB_RING; i++) {
        if (g_pb_ring[i].pb) {
            CVPixelBufferRelease(g_pb_ring[i].pb);
            g_pb_ring[i].pb = NULL;
            g_pb_ring[i].pts = 0.0;
        }
    }
    g_pb_ring_head = 0;
    g_pb_ring_count = 0;
    g_pb_ring_cursor = -1;
}

static void pb_ring_push_locked(CVPixelBufferRef pb, double pts) {
    if (!pb) return;
    if (g_latest_pb) CVPixelBufferRelease(g_latest_pb);
    g_latest_pb = CVPixelBufferRetain(pb);

    // Avoid duplicating identical PTS frames into the ring while paused/stalled.
    if (g_pb_ring_count > 0) {
        uint32_t prev = (g_pb_ring_head + AV_PB_RING - 1u) % AV_PB_RING;
        if (g_pb_ring[prev].pb && fabs(g_pb_ring[prev].pts - pts) < 0.002) {
            CVPixelBufferRelease(g_pb_ring[prev].pb);
            g_pb_ring[prev].pb = CVPixelBufferRetain(pb);
            g_pb_ring[prev].pts = pts;
            g_pb_ring_cursor = (int32_t)prev;
            return;
        }
    }
    uint32_t slot = g_pb_ring_head;
    if (g_pb_ring[slot].pb) CVPixelBufferRelease(g_pb_ring[slot].pb);
    g_pb_ring[slot].pb = CVPixelBufferRetain(pb);
    g_pb_ring[slot].pts = pts;
    g_pb_ring_cursor = (int32_t)slot;
    g_pb_ring_head = (slot + 1u) % AV_PB_RING;
    if (g_pb_ring_count < AV_PB_RING) g_pb_ring_count++;
}

static void note_frame_timing_locked(double decode_ms) {
    g_decode_ms = (g_decode_ms <= 0.001) ? decode_ms : (g_decode_ms * 0.8 + decode_ms * 0.2);
    double now = vid_mono_sec();
    if (g_fps_window_t0 <= 0.0) {
        g_fps_window_t0 = now;
        g_fps_window_frames = 1;
    } else {
        g_fps_window_frames++;
        double dt = now - g_fps_window_t0;
        if (dt >= 0.5) {
            g_actual_fps = (double)g_fps_window_frames / dt;
            g_fps_window_t0 = now;
            g_fps_window_frames = 0;
        }
    }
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

// --- Background Waveform (Accelerate vDSP) & Storyboard Atlas (AVAssetImageGenerator)

static int wf_find_locked(const char *path) {
    for (uint32_t i = 0; i < AUX_CACHE_SLOTS; i++) {
        if (g_wf_cache[i].path[0] && strcmp(g_wf_cache[i].path, path) == 0) return (int)i;
    }
    return -1;
}

static int sb_find_locked(const char *path) {
    for (uint32_t i = 0; i < AUX_CACHE_SLOTS; i++) {
        if (g_sb_cache[i].path[0] && strcmp(g_sb_cache[i].path, path) == 0) return (int)i;
    }
    return -1;
}

static int cmp_u8_asc(const void *a, const void *b) {
    return (int)(*(const uint8_t *)a) - (int)(*(const uint8_t *)b);
}

static void extract_waveform_async(NSString *nsPath) {
    if (!nsPath || nsPath.length == 0) return;
    const char *utf8 = nsPath.UTF8String;
    if (!utf8 || has_ext_ci(utf8, ".webm")) return;

    char cpath[4096];
    snprintf(cpath, sizeof(cpath), "%s", utf8);
    pthread_mutex_lock(&g_aux_mu);
    int existing = wf_find_locked(cpath);
    if (existing >= 0) {
        bool ready = g_wf_cache[existing].ready;
        pthread_mutex_unlock(&g_aux_mu);
        if (ready) studio_say(@"video-waveform");
        return;
    }
    uint32_t slot = g_wf_next % AUX_CACHE_SLOTS;
    g_wf_next++;
    memset(&g_wf_cache[slot], 0, sizeof(g_wf_cache[slot]));
    snprintf(g_wf_cache[slot].path, sizeof(g_wf_cache[slot].path), "%s", cpath);
    pthread_mutex_unlock(&g_aux_mu);

    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        @autoreleasepool {
            AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:nsPath] options:nil];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
            NSArray<AVAssetTrack *> *atracks = [asset tracksWithMediaType:AVMediaTypeAudio];
#pragma clang diagnostic pop
            uint8_t out_pairs[WF_BUCKETS * 2u];
            memset(out_pairs, 0, sizeof(out_pairs));
            bool has_audio = false;
            uint8_t floor_u8 = 0;

            if (atracks.count > 0) {
                NSError *err = nil;
                AVAssetReader *reader = [AVAssetReader assetReaderWithAsset:asset error:&err];
                if (reader && !err) {
                    NSDictionary *settings = @{
                        AVFormatIDKey: @(kAudioFormatLinearPCM),
                        AVLinearPCMBitDepthKey: @16,
                        AVLinearPCMIsBigEndianKey: @NO,
                        AVLinearPCMIsFloatKey: @NO,
                        AVLinearPCMIsNonInterleaved: @NO,
                        AVNumberOfChannelsKey: @1,
                    };
                    AVAssetReaderTrackOutput *out = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:atracks.firstObject outputSettings:settings];
                    out.alwaysCopiesSampleData = NO;
                    if ([reader canAddOutput:out]) {
                        [reader addOutput:out];
                        double dur_sec = CMTIME_IS_NUMERIC(asset.duration) ? CMTimeGetSeconds(asset.duration) : 0.0;
                        float bucket_peak[WF_BUCKETS];
                        double bucket_sq[WF_BUCKETS];
                        uint64_t bucket_cnt[WF_BUCKETS];
                        memset(bucket_peak, 0, sizeof(bucket_peak));
                        memset(bucket_sq, 0, sizeof(bucket_sq));
                        memset(bucket_cnt, 0, sizeof(bucket_cnt));

                        float *fbuf = NULL;
                        size_t fcap = 0;
                        uint64_t total_samples = 0;
                        double sample_rate = 48000.0;

                        if ([reader startReading]) {
                            while (reader.status == AVAssetReaderStatusReading) {
                                CMSampleBufferRef sbuf = [out copyNextSampleBuffer];
                                if (!sbuf) break;
                                CMFormatDescriptionRef fmt = CMSampleBufferGetFormatDescription(sbuf);
                                if (fmt) {
                                    const AudioStreamBasicDescription *asbd = CMAudioFormatDescriptionGetStreamBasicDescription(fmt);
                                    if (asbd && asbd->mSampleRate > 1000.0) sample_rate = asbd->mSampleRate;
                                }
                                CMTime pts = CMSampleBufferGetPresentationTimeStamp(sbuf);
                                double t0 = CMTIME_IS_NUMERIC(pts) ? fmax(0.0, CMTimeGetSeconds(pts)) : ((double)total_samples / sample_rate);
                                CMBlockBufferRef bbuf = CMSampleBufferGetDataBuffer(sbuf);
                                size_t total_len = 0;
                                char *raw = NULL;
                                if (bbuf && CMBlockBufferGetDataPointer(bbuf, 0, NULL, &total_len, &raw) == kCMBlockBufferNoErr && raw && total_len >= 2) {
                                    size_t nsamp = total_len / 2u;
                                    if (nsamp > fcap) {
                                        float *nf = (float *)realloc(fbuf, nsamp * sizeof(float));
                                        if (nf) { fbuf = nf; fcap = nsamp; }
                                    }
                                    if (fbuf && fcap >= nsamp) {
                                        vDSP_vflt16((const short *)raw, 1, fbuf, 1, (vDSP_Length)nsamp);
                                        float inv = 1.0f / 32768.0f;
                                        vDSP_vsmul(fbuf, 1, &inv, fbuf, 1, (vDSP_Length)nsamp);
                                        double est_dur = dur_sec > 0.01 ? dur_sec : fmax(1.0, (double)(total_samples + nsamp) / sample_rate);
                                        // Slice into bucket chunks and measure peak + RMS via Accelerate vDSP.
                                        size_t off = 0;
                                        while (off < nsamp) {
                                            double sec = t0 + (double)off / sample_rate;
                                            uint32_t b = (uint32_t)floor((sec / est_dur) * (double)WF_BUCKETS);
                                            if (b >= WF_BUCKETS) b = WF_BUCKETS - 1u;
                                            double next_b_sec = ((double)(b + 1u) / (double)WF_BUCKETS) * est_dur;
                                            size_t chunk = nsamp - off;
                                            if (b + 1u < WF_BUCKETS && next_b_sec > sec) {
                                                size_t rem = (size_t)ceil((next_b_sec - sec) * sample_rate);
                                                if (rem > 0 && rem < chunk) chunk = rem;
                                            }
                                            float pk = 0.0f, rms = 0.0f;
                                            vDSP_maxmgv(fbuf + off, 1, &pk, (vDSP_Length)chunk);
                                            vDSP_rmsqv(fbuf + off, 1, &rms, (vDSP_Length)chunk);
                                            if (pk > bucket_peak[b]) bucket_peak[b] = pk;
                                            bucket_sq[b] += (double)rms * (double)rms * (double)chunk;
                                            bucket_cnt[b] += chunk;
                                            off += chunk;
                                        }
                                        total_samples += nsamp;
                                    }
                                }
                                CFRelease(sbuf);
                            }
                        }
                        free(fbuf);

                        if (total_samples > 0) {
                            has_audio = true;
                            float max_pk = 0.001f;
                            for (uint32_t b = 0; b < WF_BUCKETS; b++) {
                                if (bucket_peak[b] > max_pk) max_pk = bucket_peak[b];
                            }
                            uint8_t rms_sorted[WF_BUCKETS];
                            for (uint32_t b = 0; b < WF_BUCKETS; b++) {
                                float pk_norm = fminf(1.0f, bucket_peak[b] / max_pk);
                                float rms_val = bucket_cnt[b] > 0 ? (float)sqrt(bucket_sq[b] / (double)bucket_cnt[b]) : 0.0f;
                                float rms_norm = fminf(1.0f, rms_val / max_pk);
                                uint8_t p8 = (uint8_t)lroundf(pk_norm * 255.0f);
                                uint8_t r8 = (uint8_t)lroundf(rms_norm * 255.0f);
                                out_pairs[b * 2u + 0u] = p8;
                                out_pairs[b * 2u + 1u] = r8;
                                rms_sorted[b] = (uint8_t)lroundf(fminf(1.0f, rms_val) * 255.0f);
                            }
                            qsort(rms_sorted, WF_BUCKETS, 1, cmp_u8_asc);
                            floor_u8 = rms_sorted[WF_BUCKETS / 10u];
                        }
                    }
                }
            }

            const char *path_cstr = nsPath.UTF8String;
            pthread_mutex_lock(&g_aux_mu);
            int idx = path_cstr ? wf_find_locked(path_cstr) : -1;
            if (idx >= 0) {
                memcpy(g_wf_cache[idx].data, out_pairs, sizeof(out_pairs));
                g_wf_cache[idx].has_audio = has_audio;
                g_wf_cache[idx].floor_u8 = floor_u8;
                g_wf_cache[idx].ready = true;
            }
            pthread_mutex_unlock(&g_aux_mu);
            studio_say(@"video-waveform");
        }
    });
}

static void extract_storyboard_async(NSString *nsPath) {
    if (!nsPath || nsPath.length == 0) return;
    const char *utf8 = nsPath.UTF8String;
    if (!utf8 || has_ext_ci(utf8, ".webm")) return;

    char cpath[4096];
    snprintf(cpath, sizeof(cpath), "%s", utf8);
    pthread_mutex_lock(&g_aux_mu);
    int existing = sb_find_locked(cpath);
    if (existing >= 0) {
        bool ready = g_sb_cache[existing].ready;
        pthread_mutex_unlock(&g_aux_mu);
        if (ready) studio_say(@"video-storyboard");
        return;
    }
    uint32_t slot = g_sb_next % AUX_CACHE_SLOTS;
    g_sb_next++;
    free(g_sb_cache[slot].rgba);
    memset(&g_sb_cache[slot], 0, sizeof(g_sb_cache[slot]));
    snprintf(g_sb_cache[slot].path, sizeof(g_sb_cache[slot].path), "%s", cpath);
    pthread_mutex_unlock(&g_aux_mu);

    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        @autoreleasepool {
            AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:nsPath] options:nil];
            double dur = CMTIME_IS_NUMERIC(asset.duration) ? CMTimeGetSeconds(asset.duration) : 0.0;
            if (!(dur > 0.05)) return;

            uint8_t *atlas = (uint8_t *)calloc(1, STORY_BYTES);
            if (!atlas) return;
            // Fill opaque black background for crisp letterboxing on portrait reels.
            for (size_t i = 3; i < STORY_BYTES; i += 4) atlas[i] = 255u;

            AVAssetImageGenerator *gen = [AVAssetImageGenerator assetImageGeneratorWithAsset:asset];
            gen.appliesPreferredTrackTransform = YES;
            gen.maximumSize = CGSizeMake(STORY_TW, STORY_TH);
            gen.requestedTimeToleranceBefore = kCMTimePositiveInfinity;
            gen.requestedTimeToleranceAfter = kCMTimePositiveInfinity;

            CGColorSpaceRef cs = CGColorSpaceCreateDeviceRGB();
            uint32_t decoded = 0;
            for (uint32_t i = 0; i < STORY_TILES; i++) {
                double frac = ((double)i + 0.5) / (double)STORY_TILES;
                CMTime t = CMTimeMakeWithSeconds(dur * frac, 600);
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
                CGImageRef cg = [gen copyCGImageAtTime:t actualTime:NULL error:NULL];
#pragma clang diagnostic pop
                if (!cg) continue;
                size_t iw = CGImageGetWidth(cg);
                size_t ih = CGImageGetHeight(cg);
                if (iw > 0 && ih > 0) {
                    uint8_t *tile = atlas + (size_t)i * STORY_TW * STORY_TH * 4u;
                    CGContextRef ctx = CGBitmapContextCreate(
                        tile, STORY_TW, STORY_TH, 8, STORY_TW * 4u, cs,
                        kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
                    if (ctx) {
                        CGContextSetRGBFillColor(ctx, 0.0, 0.0, 0.0, 1.0);
                        CGContextFillRect(ctx, CGRectMake(0, 0, STORY_TW, STORY_TH));
                        double sc = fmin((double)STORY_TW / (double)iw, (double)STORY_TH / (double)ih);
                        double dw = (double)iw * sc;
                        double dh = (double)ih * sc;
                        double dx = ((double)STORY_TW - dw) * 0.5;
                        double dy = ((double)STORY_TH - dh) * 0.5;
                        CGContextDrawImage(ctx, CGRectMake(dx, dy, dw, dh), cg);
                        CGContextRelease(ctx);
                        decoded++;
                    }
                }
                CGImageRelease(cg);
            }
            CGColorSpaceRelease(cs);

            if (decoded > 0) {
                const char *path_cstr = nsPath.UTF8String;
                pthread_mutex_lock(&g_aux_mu);
                int idx = path_cstr ? sb_find_locked(path_cstr) : -1;
                if (idx >= 0) {
                    free(g_sb_cache[idx].rgba);
                    g_sb_cache[idx].rgba = atlas;
                    g_sb_cache[idx].tiles = STORY_TILES;
                    g_sb_cache[idx].ready = true;
                    atlas = NULL;
                }
                pthread_mutex_unlock(&g_aux_mu);
                studio_say(@"video-storyboard");
            }
            free(atlas);
        }
    });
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
        bool ab_wrap = false;
        double ab_restart = 0.0;
        for (;;) {
            double t_read = vid_mono_sec();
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
            note_frame_timing_locked((vid_mono_sec() - t_read) * 1000.0);
            if (stream) {
                double p = start_sec + ((double)frame_idx * rate) / (double)(fps > 0 ? fps : 15u);
                if (g_duration > 0.0 && p > g_duration) p = g_duration;
                g_pos = p;
                g_ended = false;
                if (g_ab_in >= 0.0 && g_ab_out > g_ab_in + 0.05 && p >= g_ab_out) {
                    ab_wrap = true;
                    ab_restart = g_ab_in;
                }
            }
            pthread_mutex_unlock(&g_vid_mu);
            video_emit_wakeup();
            frame_idx++;
            if (!stream || ab_wrap) break;
        }

        pthread_mutex_lock(&g_vid_mu);
        if (g_ff_pid == pid) g_ff_pid = -1;
        bool still_ours = (g_gen == gen) && !atomic_load(&g_ff_stop);
        bool should_loop = still_ours && stream && ((reached_eof && g_looping && g_playing && frame_idx > 0) || (ab_wrap && g_playing));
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
            start_sec = ab_wrap ? ab_restart : 0.0;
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
    snprintf(g_codec_name, sizeof(g_codec_name), "ffmpeg");
    ff_spawn_locked(pos, playing);
    pthread_mutex_unlock(&g_vid_mu);
}

// --- AVFoundation Cadence (CVDisplayLink + GCD fallback) & QA1820 chaseTime

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
static CVReturn av_display_link_cb(CVDisplayLinkRef dl, const CVTimeStamp *now, const CVTimeStamp *out_time,
                                   CVOptionFlags flags_in, CVOptionFlags *flags_out, void *ctx) {
    (void)dl; (void)now; (void)out_time; (void)flags_in; (void)flags_out; (void)ctx;
    if (!atomic_exchange(&g_dl_queued, true)) {
        dispatch_async(g_av_queue, ^{
            @autoreleasepool {
                atomic_store(&g_dl_queued, false);
                double t = vid_mono_sec();
                double min_dt = (g_timer_fps > 0 && g_timer_fps < 60u) ? (0.92 / (double)g_timer_fps) : 0.0;
                if (min_dt > 0.0 && (t - g_last_dl_pump) < min_dt && !g_need_frame) return;
                g_last_dl_pump = t;
                av_pump_tick();
            }
        });
    }
    return kCVReturnSuccess;
}

static void av_stop_cadence(void) {
    if (g_display_link && g_dl_running) {
        CVDisplayLinkStop(g_display_link);
        g_dl_running = NO;
    }
    if (g_av_timer && g_timer_running) {
        dispatch_suspend(g_av_timer);
        g_timer_running = NO;
    }
}

static void av_start_cadence(uint32_t fps) {
    if (fps < 6u) fps = 6u;
    if (fps > 60u) fps = 60u;
    g_timer_fps = fps;

    // Prefer CVDisplayLink when an active display is attached; fall back to GCD timer headless.
    if (!g_display_link) {
        CVDisplayLinkRef dl = NULL;
        if (CVDisplayLinkCreateWithActiveCGDisplays(&dl) == kCVReturnSuccess && dl != NULL) {
            if (CVDisplayLinkSetOutputCallback(dl, av_display_link_cb, NULL) == kCVReturnSuccess) {
                g_display_link = dl;
            } else {
                CVDisplayLinkRelease(dl);
            }
        }
    }
    if (g_display_link) {
        if (!g_dl_running && CVDisplayLinkStart(g_display_link) == kCVReturnSuccess) {
            g_dl_running = YES;
            return;
        }
        if (g_dl_running) return;
    }

    if (!g_av_timer) {
        g_av_timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, g_av_queue);
        dispatch_source_set_event_handler(g_av_timer, ^{
            @autoreleasepool { av_pump_tick(); }
        });
    }
    uint64_t interval_ns = 1000000000uLL / (uint64_t)fps;
    dispatch_source_set_timer(g_av_timer, dispatch_time(DISPATCH_TIME_NOW, 0), interval_ns, interval_ns / 8u);
    if (!g_timer_running) {
        dispatch_resume(g_av_timer);
        g_timer_running = YES;
    }
}
#pragma clang diagnostic pop

static NSDictionary *av_video_output_attrs(void) {
    return @{
        (id)kCVPixelBufferPixelFormatTypeKey: @(kCVPixelFormatType_32BGRA),
        (id)kCVPixelBufferIOSurfacePropertiesKey: @{},
        (id)kCVPixelBufferMetalCompatibilityKey: @YES,
    };
}

static void av_teardown(void) {
    av_stop_cadence();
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
        [g_output setDelegate:nil queue:NULL];
        [g_item removeOutput:g_output];
    }
    g_output = nil;
    g_item = nil;
    g_rotation = 0;
    g_pb_upright = true;
    g_need_frame = NO;
    g_init_seek_sent = NO;
    g_need_ticks = 0;
    g_stuck_ticks = 0;
    g_reattached_output = NO;
    g_seek_in_flight = NO;
    g_has_chase = NO;
    g_av_gen = 0;
}

// Apple QA1820 serialized chaseTime seek (max 1 in-flight seek at any moment).
static void av_run_chase_seek(void) {
    if (!g_player || g_seek_in_flight || !g_has_chase) return;
    g_seek_in_flight = YES;
    CMTime target = g_chase_time;
    BOOL exact = g_chase_exact;
    g_has_chase = NO;
    CMTime tol = exact ? kCMTimeZero : CMTimeMakeWithSeconds(0.12, 600);
    g_need_frame = YES;
    g_need_ticks = 0;
    AVPlayerItem *item_ref = g_item;
    [g_player seekToTime:target toleranceBefore:tol toleranceAfter:tol completionHandler:^(BOOL fin) {
        (void)fin;
        dispatch_async(g_av_queue, ^{
            @autoreleasepool {
                g_seek_in_flight = NO;
                if (!g_player || g_item != item_ref) return;
                if (g_has_chase) {
                    av_run_chase_seek();
                    return;
                }
                g_need_frame = YES;
                g_need_ticks = 0;
                av_pump_tick();
                if (g_need_frame) av_start_cadence(30u);
            }
        });
    }];
}

static void av_request_chase_seek(double seconds, bool exact) {
    if (!g_player) return;
    g_chase_time = CMTimeMakeWithSeconds(seconds, 600);
    g_chase_exact = exact ? YES : NO;
    g_has_chase = YES;
    av_run_chase_seek();
    av_start_cadence(30u);
}

// High-quality Accelerate vImage Lanczos-3 resampling for 4-byte interleaved pixels (BGRA or RGBA).
// Caller holds g_scale_mu; returns pointer to g_scale_buf containing dst_w x dst_h x 4 bytes, or NULL.
static uint8_t *scale_4ch_vimage_locked(const uint8_t *src, uint32_t src_w, uint32_t src_h, size_t src_stride,
                                        uint32_t dst_w, uint32_t dst_h) {
    size_t need = (size_t)dst_w * (size_t)dst_h * 4u;
    if (need == 0 || need > 64u * 1024u * 1024u) return NULL;
    if (g_scale_cap < need) {
        uint8_t *nb = (uint8_t *)realloc(g_scale_buf, need);
        if (!nb) return NULL;
        g_scale_buf = nb;
        g_scale_cap = need;
    }
    vImage_Buffer sv = { (void *)(uintptr_t)src, (vImagePixelCount)src_h, (vImagePixelCount)src_w, src_stride };
    vImage_Buffer dv = { g_scale_buf, (vImagePixelCount)dst_h, (vImagePixelCount)dst_w, (size_t)dst_w * 4u };
    vImage_Error err = vImageScale_ARGB8888(&sv, &dv, NULL, kvImageHighQualityResampling);
    return (err == kvImageNoError) ? g_scale_buf : NULL;
}

// Lazy BGRA CVPixelBuffer -> RGBA8 conversion directly into caller buffer (fallback/snapshots/tests).
static bool convert_pb_to_rgba(CVPixelBufferRef pb, int rot, uint32_t dst_w, uint32_t dst_h, uint8_t *dst) {
    if (!pb || !dst || dst_w == 0 || dst_h == 0) return false;
    if (CVPixelBufferLockBaseAddress(pb, kCVPixelBufferLock_ReadOnly) != kCVReturnSuccess) return false;
    uint32_t src_w = (uint32_t)CVPixelBufferGetWidth(pb);
    uint32_t src_h = (uint32_t)CVPixelBufferGetHeight(pb);
    size_t src_stride = CVPixelBufferGetBytesPerRow(pb);
    const uint8_t *src = (const uint8_t *)CVPixelBufferGetBaseAddress(pb);
    if (!src || src_w == 0 || src_h == 0) {
        CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
        return false;
    }

    uint32_t rot_w = (rot == 90 || rot == 270) ? src_h : src_w;
    uint32_t rot_h = (rot == 90 || rot == 270) ? src_w : src_h;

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
        bool scaled_ok = false;
        pthread_mutex_lock(&g_scale_mu);
        uint8_t *scaled = scale_4ch_vimage_locked(src, src_w, src_h, src_stride, dst_w, dst_h);
        if (scaled) {
            size_t count = (size_t)dst_w * (size_t)dst_h;
            for (size_t i = 0; i < count; i++) {
                dst[i * 4u + 0u] = scaled[i * 4u + 2u];
                dst[i * 4u + 1u] = scaled[i * 4u + 1u];
                dst[i * 4u + 2u] = scaled[i * 4u + 0u];
                dst[i * 4u + 3u] = 255u;
            }
            scaled_ok = true;
        }
        pthread_mutex_unlock(&g_scale_mu);
        if (!scaled_ok) {
            uint32_t stack_lut[2048];
            uint32_t *xlut = (dst_w <= 2048u) ? stack_lut : (uint32_t *)malloc((size_t)dst_w * sizeof(uint32_t));
            if (!xlut) {
                CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
                return false;
            }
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
                drow[dx * 4u + 0u] = p[2];
                drow[dx * 4u + 1u] = p[1];
                drow[dx * 4u + 2u] = p[0];
                drow[dx * 4u + 3u] = 255u;
            }
        }
    }
    CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
    return true;
}

// 1-pass BGRA CVPixelBuffer -> RGB24 straight into Rex SHM/file slot (NEON 1:1 or vImage Lanczos-3).
static bool convert_pb_to_rgb24(CVPixelBufferRef pb, int rot, uint32_t dst_w, uint32_t dst_h, uint8_t *dst) {
    if (!pb || !dst || dst_w == 0 || dst_h == 0) return false;
    if (CVPixelBufferLockBaseAddress(pb, kCVPixelBufferLock_ReadOnly) != kCVReturnSuccess) return false;
    uint32_t src_w = (uint32_t)CVPixelBufferGetWidth(pb);
    uint32_t src_h = (uint32_t)CVPixelBufferGetHeight(pb);
    size_t src_stride = CVPixelBufferGetBytesPerRow(pb);
    const uint8_t *src = (const uint8_t *)CVPixelBufferGetBaseAddress(pb);
    if (!src || src_w == 0 || src_h == 0) {
        CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
        return false;
    }

    uint32_t rot_w = (rot == 90 || rot == 270) ? src_h : src_w;
    uint32_t rot_h = (rot == 90 || rot == 270) ? src_w : src_h;

    if (rot == 0 && dst_w == src_w && dst_h == src_h) {
        if (src_stride == (size_t)src_w * 4u) {
            studio_rex_bgra_to_rgb24(src, dst, (size_t)src_w * (size_t)src_h);
        } else {
            for (uint32_t dy = 0; dy < dst_h; dy++) {
                studio_rex_bgra_to_rgb24(src + (size_t)dy * src_stride, dst + (size_t)dy * dst_w * 3u, dst_w);
            }
        }
    } else if (rot == 0) {
        bool scaled_ok = false;
        pthread_mutex_lock(&g_scale_mu);
        uint8_t *scaled = scale_4ch_vimage_locked(src, src_w, src_h, src_stride, dst_w, dst_h);
        if (scaled) {
            studio_rex_bgra_to_rgb24(scaled, dst, (size_t)dst_w * (size_t)dst_h);
            scaled_ok = true;
        }
        pthread_mutex_unlock(&g_scale_mu);
        if (!scaled_ok) {
            uint32_t stack_lut[2048];
            uint32_t *xlut = (dst_w <= 2048u) ? stack_lut : (uint32_t *)malloc((size_t)dst_w * sizeof(uint32_t));
            if (!xlut) {
                CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
                return false;
            }
            for (uint32_t dx = 0; dx < dst_w; dx++) {
                uint32_t sx = (uint32_t)(((uint64_t)dx * src_w) / dst_w);
                xlut[dx] = (sx < src_w ? sx : src_w - 1u) * 4u;
            }
            for (uint32_t dy = 0; dy < dst_h; dy++) {
                uint32_t sy = (uint32_t)(((uint64_t)dy * src_h) / dst_h);
                if (sy >= src_h) sy = src_h - 1u;
                const uint8_t *srow = src + (size_t)sy * src_stride;
                uint8_t *drow = dst + (size_t)dy * dst_w * 3u;
                for (uint32_t dx = 0; dx < dst_w; dx++) {
                    const uint8_t *p = srow + xlut[dx];
                    drow[dx * 3u + 0u] = p[2];
                    drow[dx * 3u + 1u] = p[1];
                    drow[dx * 3u + 2u] = p[0];
                }
            }
            if (xlut != stack_lut) free(xlut);
        }
    } else {
        for (uint32_t dy = 0; dy < dst_h; dy++) {
            uint32_t ry = (uint32_t)(((uint64_t)dy * rot_h) / dst_h);
            if (ry >= rot_h) ry = rot_h - 1u;
            uint8_t *drow = dst + (size_t)dy * dst_w * 3u;
            for (uint32_t dx = 0; dx < dst_w; dx++) {
                uint32_t rx = (uint32_t)(((uint64_t)dx * rot_w) / dst_w);
                if (rx >= rot_w) rx = rot_w - 1u;
                uint32_t sx, sy;
                if (rot == 90) { sx = ry; sy = src_h - 1u - rx; }
                else if (rot == 180) { sx = src_w - 1u - rx; sy = src_h - 1u - ry; }
                else { sx = src_w - 1u - ry; sy = rx; }
                const uint8_t *p = src + (size_t)sy * src_stride + (size_t)sx * 4u;
                drow[dx * 3u + 0u] = p[2];
                drow[dx * 3u + 1u] = p[1];
                drow[dx * 3u + 2u] = p[0];
            }
        }
    }
    CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
    return true;
}

static void av_pump_tick(void) {
    if (!g_player || !g_item || !g_output) {
        av_stop_cadence();
        return;
    }

    pthread_mutex_lock(&g_vid_mu);
    bool active_gen = (g_open && g_av_gen != 0 && g_gen == g_av_gen);
    pthread_mutex_unlock(&g_vid_mu);
    if (!active_gen) {
        av_teardown();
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
            av_request_chase_seek(0.0, true);
        }
    }

    CMTime dur = g_item.duration;
    double dur_sec = (CMTIME_IS_NUMERIC(dur) && CMTimeGetSeconds(dur) > 0.0) ? CMTimeGetSeconds(dur) : 0.0;
    CMTime cur = [g_player currentTime];
    double cur_sec = CMTIME_IS_NUMERIC(cur) ? fmax(0.0, CMTimeGetSeconds(cur)) : 0.0;

    uint32_t mw = 1280, mh = 720;
    bool playing = false;
    double ab_in = -1.0, ab_out = -1.0;
    double rate = 1.0;
    pthread_mutex_lock(&g_vid_mu);
    if (dur_sec > 0.0) g_duration = dur_sec;
    g_pos = (g_duration > 0.0) ? fmin(cur_sec, g_duration) : cur_sec;
    mw = g_max_w;
    mh = g_max_h;
    playing = g_playing;
    ab_in = g_ab_in;
    ab_out = g_ab_out;
    rate = g_rate;
    pthread_mutex_unlock(&g_vid_mu);

    // Fast <5 ms A-B loop wrap directly inside decoder tick.
    if (playing && ab_in >= 0.0 && ab_out > ab_in + 0.05 && cur_sec >= ab_out && !g_seek_in_flight) {
        av_request_chase_seek(ab_in, true);
        if (g_player.rate == 0.0f) g_player.rate = (float)rate;
        return;
    }

    CMTime query = cur;
    if (playing) {
        CMTime host_t = [g_output itemTimeForHostTime:CACurrentMediaTime()];
        if (CMTIME_IS_VALID(host_t)) query = host_t;
    }

    BOOL should_copy = g_need_frame || [g_output hasNewPixelBufferForItemTime:query];
    CVPixelBufferRef pb = NULL;
    double t0 = vid_mono_sec();
    CMTime display_t = kCMTimeInvalid;
    if (should_copy) {
        pb = [g_output copyPixelBufferForItemTime:query itemTimeForDisplay:&display_t];
        if (!pb && g_need_frame && CMTIME_IS_VALID(cur)) {
            pb = [g_output copyPixelBufferForItemTime:cur itemTimeForDisplay:&display_t];
        }
    }

    if (pb) {
        double dec_ms = (vid_mono_sec() - t0) * 1000.0;
        uint32_t src_w = (uint32_t)CVPixelBufferGetWidth(pb);
        uint32_t src_h = (uint32_t)CVPixelBufferGetHeight(pb);
        uint32_t rot_w = (g_rotation == 90 || g_rotation == 270) ? src_h : src_w;
        uint32_t rot_h = (g_rotation == 90 || g_rotation == 270) ? src_w : src_h;
        uint32_t dst_w = 0, dst_h = 0;
        compute_scaled_dims(rot_w, rot_h, mw, mh, &dst_w, &dst_h);
        double pts = CMTIME_IS_NUMERIC(display_t) ? fmax(0.0, CMTimeGetSeconds(display_t)) : cur_sec;

        // Zero-copy retain into latest_pb + 16-frame ring buffer (ZERO pixel lock/copy here!).
        bool committed = false;
        pthread_mutex_lock(&g_vid_mu);
        if (g_open && g_av_gen != 0 && g_gen == g_av_gen) {
            pb_ring_push_locked(pb, pts);
            g_src_w = rot_w;
            g_src_h = rot_h;
            g_frame_w = dst_w;
            g_frame_h = dst_h;
            g_frame_seq++;
            note_frame_timing_locked(dec_ms);
            committed = true;
        }
        pthread_mutex_unlock(&g_vid_mu);

        CVPixelBufferRelease(pb);
        if (!committed) {
            av_teardown();
            return;
        }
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
        g_stuck_ticks++;
        int threshold = (int)(g_timer_fps > 0 ? (g_timer_fps / 5u + 2u) : 6u);
        if (!g_reattached_output && g_stuck_ticks >= threshold) {
            g_reattached_output = YES;
            g_stuck_ticks = 0;
            [g_output setDelegate:nil queue:NULL];
            [g_item removeOutput:g_output];
            g_output = [[AVPlayerItemVideoOutput alloc] initWithPixelBufferAttributes:av_video_output_attrs()];
            [g_output setDelegate:g_pull_delegate queue:g_av_queue];
            [g_item addOutput:g_output];
            g_need_frame = YES;
        }
    }

    if (!playing && !g_need_frame && !g_seek_in_flight) {
        av_stop_cadence();
    }
}

static int rotation_from_transform(CGAffineTransform t) {
    if (t.a == 0.0 && t.b > 0.5 && t.c < -0.5 && t.d == 0.0) return 90;
    if (t.a < -0.5 && t.b == 0.0 && t.c == 0.0 && t.d < -0.5) return 180;
    if (t.a == 0.0 && t.b < -0.5 && t.c > 0.5 && t.d == 0.0) return 270;
    return 0;
}

static void codec_name_from_track(AVAssetTrack *vt, char *dst, size_t cap) {
    snprintf(dst, cap, "h264");
    NSArray *descs = vt.formatDescriptions;
    if (descs.count == 0) return;
    CMFormatDescriptionRef fd = (__bridge CMFormatDescriptionRef)descs.firstObject;
    FourCharCode cc = CMFormatDescriptionGetMediaSubType(fd);
    if (cc == kCMVideoCodecType_H264) snprintf(dst, cap, "h264");
    else if (cc == kCMVideoCodecType_HEVC) snprintf(dst, cap, "hevc");
    else if (cc == kCMVideoCodecType_VP9) snprintf(dst, cap, "vp9");
    else if (cc == kCMVideoCodecType_AV1) snprintf(dst, cap, "av1");
    else if (cc == kCMVideoCodecType_AppleProRes422 || cc == kCMVideoCodecType_AppleProRes4444) snprintf(dst, cap, "prores");
    else {
        char four[5] = {
            (char)((cc >> 24) & 0xFF), (char)((cc >> 16) & 0xFF),
            (char)((cc >> 8) & 0xFF), (char)(cc & 0xFF), '\0'
        };
        for (int i = 0; i < 4; i++) if (four[i] < 32 || four[i] > 126) four[i] = '?';
        snprintf(dst, cap, "%s", four);
    }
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
    pb_ring_clear_locked();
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
    g_ab_in = -1.0;
    g_ab_out = -1.0;
    g_src_w = 0;
    g_src_h = 0;
    g_max_w = max_w >= 64 ? max_w : 1280;
    g_max_h = max_h >= 64 ? max_h : 1280;
    g_max_fps = (max_fps >= 6 && max_fps <= 60) ? max_fps : 60;
    g_frame_w = 0;
    g_frame_h = 0;
    g_frame_seq = 0;
    g_actual_fps = 0.0;
    g_fps_window_t0 = 0.0;
    g_fps_window_frames = 0;
    g_dropped_frames = 0;
    g_decode_ms = 0.0;
    snprintf(g_codec_name, sizeof(g_codec_name), "%s", g_use_ffmpeg ? "vp9" : "h264");
    g_gen++;
    uint64_t open_gen = g_gen;
    bool use_ff = g_use_ffmpeg;
    uint32_t tfps = g_max_fps;
    pthread_mutex_unlock(&g_vid_mu);

    NSString *nsPath = [NSString stringWithUTF8String:cpath];
    // Kick off non-blocking background waveform + storyboard extraction (hits 2-slot LRU cache if pre-warmed!).
    if (!use_ff) {
        extract_waveform_async(nsPath);
        extract_storyboard_async(nsPath);
    }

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
            [asset loadValuesAsynchronouslyForKeys:@[@"duration", @"tracks"] completionHandler:^{
                dispatch_async(g_av_queue, ^{
                    @autoreleasepool {
                        pthread_mutex_lock(&g_vid_mu);
                        bool is_current = (g_open && g_gen == open_gen);
                        bool want_play = g_playing;
                        bool want_muted = g_muted;
                        double want_rate = g_rate;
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
                        char codec[32] = "h264";
                        AVAssetTrack *vtrack = nil;
                        if ([asset statusOfValueForKey:@"tracks" error:nil] == AVKeyValueStatusLoaded) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
                            NSArray<AVAssetTrack *> *vtracks = [asset tracksWithMediaType:AVMediaTypeVideo];
                            NSArray<AVAssetTrack *> *atracks = [asset tracksWithMediaType:AVMediaTypeAudio];
#pragma clang diagnostic pop
                            has_audio = (atracks.count > 0);
                            if (vtracks.count > 0) {
                                vtrack = vtracks.firstObject;
                                float nfps = vtrack.nominalFrameRate;
                                if (nfps >= 1.0f && nfps <= 120.0f) fps = (double)nfps;
                                rot = rotation_from_transform(vtrack.preferredTransform);
                                codec_name_from_track(vtrack, codec, sizeof(codec));
                            }
                        }

                        AVPlayerItem *item = [AVPlayerItem playerItemWithAsset:asset];
                        item.audioTimePitchAlgorithm = AVAudioTimePitchAlgorithmSpectral;

                        // Attach hardware GPU AVVideoComposition for 90/180/270-deg rotation so
                        // IOSurface CVPixelBuffers stay upright for zero-copy Window.bind_external!
                        bool pb_upright = true;
                        int eff_rot = rot;
                        if (rot != 0 && vtrack != nil) {
                            CGSize nat = vtrack.naturalSize;
                            CGAffineTransform pref = vtrack.preferredTransform;
                            CGRect bounds = CGRectApplyAffineTransform(CGRectMake(0, 0, nat.width, nat.height), pref);
                            CGFloat rw = fabs(bounds.size.width);
                            CGFloat rh = fabs(bounds.size.height);
                            if (rw >= 2.0 && rh >= 2.0) {
                                CGAffineTransform fix = CGAffineTransformConcat(
                                    pref, CGAffineTransformMakeTranslation(-bounds.origin.x, -bounds.origin.y));
                                AVMutableVideoComposition *comp = [AVMutableVideoComposition videoComposition];
                                AVMutableVideoCompositionInstruction *inst = [AVMutableVideoCompositionInstruction videoCompositionInstruction];
                                CMTime comp_dur = (CMTIME_IS_NUMERIC(asset.duration) && CMTimeGetSeconds(asset.duration) > 0.0)
                                    ? asset.duration
                                    : CMTimeMakeWithSeconds(dur > 0.0 ? dur : 36000.0, 600);
                                inst.timeRange = CMTimeRangeMake(kCMTimeZero, comp_dur);
                                AVMutableVideoCompositionLayerInstruction *layer =
                                    [AVMutableVideoCompositionLayerInstruction videoCompositionLayerInstructionWithAssetTrack:vtrack];
                                [layer setTransform:fix atTime:kCMTimeZero];
                                inst.layerInstructions = @[layer];
                                comp.instructions = @[inst];
                                comp.renderSize = CGSizeMake(round(rw), round(rh));
                                int32_t fps_i = (int32_t)lround(fmax(1.0, fmin(120.0, fps)));
                                comp.frameDuration = CMTimeMake(1, fps_i);
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
                                BOOL comp_ok = [comp isValidForAsset:asset timeRange:inst.timeRange validationDelegate:nil];
#pragma clang diagnostic pop
                                if (comp_ok) {
                                    item.videoComposition = comp;
                                    eff_rot = 0;
                                    pb_upright = true;
                                } else {
                                    pb_upright = false;
                                }
                            } else {
                                pb_upright = false;
                            }
                        }

                        AVPlayerItemVideoOutput *output = [[AVPlayerItemVideoOutput alloc] initWithPixelBufferAttributes:av_video_output_attrs()];
                        [output setDelegate:g_pull_delegate queue:g_av_queue];
                        [item addOutput:output];

                        AVPlayer *player = [AVPlayer playerWithPlayerItem:item];
                        player.actionAtItemEnd = AVPlayerActionAtItemEndNone;
                        player.muted = want_muted ? YES : NO;

                        g_item = item;
                        g_output = output;
                        g_player = player;
                        g_av_gen = open_gen;
                        g_rotation = eff_rot;
                        g_pb_upright = pb_upright;
                        g_need_frame = YES;
                        g_init_seek_sent = NO;
                        g_need_ticks = 0;
                        g_seek_in_flight = NO;
                        g_has_chase = NO;

                        pthread_mutex_lock(&g_vid_mu);
                        if (dur > 0.0) g_duration = dur;
                        g_fps = fps;
                        g_has_audio = has_audio;
                        snprintf(g_codec_name, sizeof(g_codec_name), "%s", codec);
                        pthread_mutex_unlock(&g_vid_mu);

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
                                    double ab_restart = 0.0;
                                    double r = 1.0;
                                    pthread_mutex_lock(&g_vid_mu);
                                    loop_now = g_looping || (g_ab_in >= 0.0 && g_ab_out > g_ab_in + 0.05);
                                    ab_restart = (g_ab_in >= 0.0 && g_ab_out > g_ab_in + 0.05) ? g_ab_in : 0.0;
                                    r = g_rate;
                                    if (!loop_now) {
                                        g_playing = false;
                                        g_ended = true;
                                        if (g_duration > 0.0) g_pos = g_duration;
                                    } else {
                                        g_pos = ab_restart;
                                        g_ended = false;
                                    }
                                    pthread_mutex_unlock(&g_vid_mu);
                                    if (loop_now) {
                                        av_request_chase_seek(ab_restart, true);
                                        if (g_player && g_item == item) g_player.rate = (float)r;
                                    } else {
                                        [g_player pause];
                                        av_stop_cadence();
                                        video_emit_wakeup();
                                    }
                                }
                            });
                        }];

                        if (want_play) {
                            player.rate = (float)want_rate;
                            av_start_cadence(tfps);
                        } else {
                            [player pause];
                            av_start_cadence(30u);
                        }
                        video_emit_wakeup();
                    }
                });
            }];
        }
    });
    return true;
}

void studio_video_play(void) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    bool restart = g_ended;
    if (restart) {
        g_pos = (g_ab_in >= 0.0 && g_ab_out > g_ab_in + 0.05) ? g_ab_in : 0.0;
        g_ended = false;
    }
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
                av_request_chase_seek(pos, true);
            }
            g_player.rate = (float)rate;
            av_start_cadence(tfps);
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
            if (!g_need_frame && !g_seek_in_flight) av_stop_cadence();
        }
    });
}

void studio_video_seek_ex(double seconds, bool exact) {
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
            av_request_chase_seek(seconds, exact);
        }
    });
}

void studio_video_seek(double seconds) {
    studio_video_seek_ex(seconds, true);
}

void studio_video_step(int32_t frames) {
    if (frames == 0) return;
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    if (!g_open) { pthread_mutex_unlock(&g_vid_mu); return; }
    g_playing = false;
    g_ended = false;
    double frame_dt = 1.0 / (g_fps >= 1.0 ? g_fps : 30.0);
    double target = g_pos + (double)frames * frame_dt;
    if (target < 0.0) target = 0.0;
    if (g_duration > 0.0 && target > g_duration) target = g_duration;

    // 0 ms instantaneous ring-buffer hit for backward `,` and forward `.` stepping!
    bool ring_hit = false;
    if (!g_use_ffmpeg && g_pb_ring_count > 1) {
        int best = -1;
        double best_err = frame_dt * 0.65;
        if (g_pb_ring_cursor >= 0 && (frames == -1 || frames == 1)) {
            int32_t cand = (g_pb_ring_cursor + frames + (int32_t)AV_PB_RING) % (int32_t)AV_PB_RING;
            if (g_pb_ring[cand].pb) {
                double diff = g_pb_ring[cand].pts - g_pb_ring[g_pb_ring_cursor].pts;
                if ((frames < 0 && diff < -0.001 && diff > -frame_dt * 3.0) ||
                    (frames > 0 && diff > 0.001 && diff < frame_dt * 3.0)) {
                    best = cand;
                }
            }
        }
        if (best < 0) {
            for (uint32_t i = 0; i < g_pb_ring_count; i++) {
                if (!g_pb_ring[i].pb) continue;
                double err = fabs(g_pb_ring[i].pts - target);
                if (err < best_err) {
                    best_err = err;
                    best = (int)i;
                }
            }
        }
        if (best >= 0 && g_pb_ring[best].pb) {
            if (g_latest_pb) CVPixelBufferRelease(g_latest_pb);
            g_latest_pb = CVPixelBufferRetain(g_pb_ring[best].pb);
            g_pb_ring_cursor = (int32_t)best;
            g_pos = g_pb_ring[best].pts;
            g_frame_seq++;
            ring_hit = true;
            target = g_pos;
        }
    }
    if (!ring_hit) g_pos = target;
    bool use_ff = g_use_ffmpeg;
    if (use_ff) ff_spawn_locked(target, false);
    pthread_mutex_unlock(&g_vid_mu);

    if (ring_hit) {
        video_emit_wakeup();
        // Quietly keep AVPlayer position synced in background so resuming play starts right here.
        dispatch_async(g_av_queue, ^{
            @autoreleasepool {
                if (g_player) {
                    [g_player pause];
                    av_request_chase_seek(target, true);
                }
            }
        });
        return;
    }
    if (use_ff) return;
    dispatch_async(g_av_queue, ^{
        @autoreleasepool {
            if (!g_player) return;
            [g_player pause];
            if (frames > 0 && frames <= 4 && g_item && g_item.canStepForward) {
                [g_item stepByCount:(NSInteger)frames];
                g_need_frame = YES;
                g_need_ticks = 0;
                av_pump_tick();
                if (g_need_frame) av_start_cadence(30u);
            } else {
                av_request_chase_seek(target, true);
            }
        }
    });
}

void studio_video_set_ab_loop(double in_sec, double out_sec) {
    pthread_mutex_lock(&g_vid_mu);
    if (isfinite(in_sec) && isfinite(out_sec) && in_sec >= 0.0 && out_sec > in_sec + 0.05) {
        g_ab_in = in_sec;
        g_ab_out = out_sec;
    } else {
        g_ab_in = -1.0;
        g_ab_out = -1.0;
    }
    pthread_mutex_unlock(&g_vid_mu);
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
            if (g_player) av_start_cadence(max_fps);
        });
    }
}

uint64_t studio_video_poll(double *meta, size_t meta_len) {
    atomic_store(&g_wake_pending, false);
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

// Zero-copy IOSurface-backed CVPixelBufferRef handoff for macOS Native Window.bind_external(.PixelBuffer).
// Caller MUST release the returned handle with studio_video_release_pb() after bind_external().
uint64_t studio_video_take_pb(uint32_t *dims, size_t dims_len) {
    if (!dims || dims_len < 2) return 0uLL;
    CVPixelBufferRef pb = NULL;
    pthread_mutex_lock(&g_vid_mu);
    if (!g_use_ffmpeg && g_latest_pb != NULL && g_pb_upright && CVPixelBufferGetIOSurface(g_latest_pb) != NULL) {
        pb = CVPixelBufferRetain(g_latest_pb);
        dims[0] = (uint32_t)CVPixelBufferGetWidth(pb);
        dims[1] = (uint32_t)CVPixelBufferGetHeight(pb);
    }
    pthread_mutex_unlock(&g_vid_mu);
    return (uint64_t)(uintptr_t)pb;
}

void studio_video_release_pb(uint64_t pb_raw) {
    if (pb_raw != 0uLL) {
        CVPixelBufferRelease((CVPixelBufferRef)(uintptr_t)pb_raw);
    }
}

bool studio_video_take_frame(uint32_t *dims, size_t dims_len, uint8_t *into, size_t room) {
    if (!dims || dims_len < 2 || !into || room == 0) return false;
    CVPixelBufferRef pb = NULL;
    uint32_t fw = 0, fh = 0;
    int rot = 0;
    bool use_ff = false;
    pthread_mutex_lock(&g_vid_mu);
    use_ff = g_use_ffmpeg;
    fw = g_frame_w;
    fh = g_frame_h;
    rot = g_rotation;
    size_t need = (size_t)fw * (size_t)fh * 4u;
    if (use_ff) {
        bool ok = (g_frame != NULL && fw > 0 && fh > 0 && room == need);
        if (ok) {
            dims[0] = fw;
            dims[1] = fh;
            memcpy(into, g_frame, need);
        }
        pthread_mutex_unlock(&g_vid_mu);
        return ok;
    }
    if (g_latest_pb != NULL && fw > 0 && fh > 0 && room == need) {
        pb = CVPixelBufferRetain(g_latest_pb);
    }
    pthread_mutex_unlock(&g_vid_mu);

    if (!pb) return false;
    bool ok = convert_pb_to_rgba(pb, rot, fw, fh, into);
    CVPixelBufferRelease(pb);
    if (ok) {
        dims[0] = fw;
        dims[1] = fh;
    }
    return ok;
}

// 1-pass Direct-to-SHM/File RGB24 writer for Rex z=0 video bypass:
// scales full-res VideoToolbox CVPixelBuffer straight to exact target_w x target_h (when requested)
// using Accelerate vImage Lanczos-3 + NEON BGRA->RGB24 into RxSlot.base.
uint64_t studio_video_write_rex_frame(uint64_t rex_handle, int32_t mode,
                                      uint32_t target_w, uint32_t target_h,
                                      uint32_t *dims, size_t dims_len,
                                      uint8_t *out_name, size_t name_cap) {
    if (!rex_handle || !dims || dims_len < 2 || !out_name || name_cap < 192) return 0uLL;
    CVPixelBufferRef pb = NULL;
    uint32_t fw = 0, fh = 0;
    int rot = 0;
    bool use_ff = false;
    uint8_t *ff_copy = NULL;
    size_t ff_bytes = 0;

    pthread_mutex_lock(&g_vid_mu);
    use_ff = g_use_ffmpeg;
    fw = g_frame_w;
    fh = g_frame_h;
    rot = g_rotation;
    if (!use_ff && g_latest_pb != NULL && fw > 0 && fh > 0) {
        pb = CVPixelBufferRetain(g_latest_pb);
    } else if (use_ff && g_frame != NULL && fw > 0 && fh > 0) {
        ff_bytes = (size_t)fw * (size_t)fh * 4u;
        ff_copy = (uint8_t *)malloc(ff_bytes);
        if (ff_copy) memcpy(ff_copy, g_frame, ff_bytes);
    }
    pthread_mutex_unlock(&g_vid_mu);

    if (!pb && !ff_copy) return 0uLL;
    uint32_t out_w = (target_w >= 16u && target_h >= 16u && target_w <= 3840u && target_h <= 3840u) ? target_w : fw;
    uint32_t out_h = (target_w >= 16u && target_h >= 16u && target_w <= 3840u && target_h <= 3840u) ? target_h : fh;
    size_t rgb_bytes = (size_t)out_w * (size_t)out_h * 3u;
    uint8_t *dst = studio_rex_slot_begin(rex_handle, rgb_bytes, mode);
    if (!dst) {
        if (pb) CVPixelBufferRelease(pb);
        free(ff_copy);
        return 0uLL;
    }

    bool converted = false;
    if (pb) {
        converted = convert_pb_to_rgb24(pb, rot, out_w, out_h, dst);
        CVPixelBufferRelease(pb);
    } else if (ff_copy) {
        if (out_w == fw && out_h == fh) {
            studio_rex_rgba_to_rgb24(ff_copy, dst, (size_t)out_w * (size_t)out_h);
            converted = true;
        } else {
            pthread_mutex_lock(&g_scale_mu);
            uint8_t *scaled = scale_4ch_vimage_locked(ff_copy, fw, fh, (size_t)fw * 4u, out_w, out_h);
            if (scaled) {
                studio_rex_rgba_to_rgb24(scaled, dst, (size_t)out_w * (size_t)out_h);
                converted = true;
            }
            pthread_mutex_unlock(&g_scale_mu);
            if (!converted) {
                size_t full_bytes = (size_t)fw * (size_t)fh * 3u;
                if (full_bytes > rgb_bytes) {
                    uint8_t *full_dst = studio_rex_slot_begin(rex_handle, full_bytes, mode);
                    if (full_dst) {
                        dst = full_dst;
                        out_w = fw;
                        out_h = fh;
                        rgb_bytes = full_bytes;
                        studio_rex_rgba_to_rgb24(ff_copy, dst, (size_t)out_w * (size_t)out_h);
                        converted = true;
                    }
                } else {
                    out_w = fw;
                    out_h = fh;
                    rgb_bytes = full_bytes;
                    studio_rex_rgba_to_rgb24(ff_copy, dst, (size_t)out_w * (size_t)out_h);
                    converted = true;
                }
            }
        }
        free(ff_copy);
    }
    if (!converted) return 0uLL;

    uint64_t written = studio_rex_slot_finish(rex_handle, rgb_bytes, mode, out_name, name_cap);
    if (written > 0uLL) {
        dims[0] = out_w;
        dims[1] = out_h;
    }
    return written;
}

uint64_t studio_video_take_waveform(uint8_t *out, size_t cap, uint32_t *meta, size_t meta_len) {
    if (!out || cap < WF_BUCKETS * 2u || !meta || meta_len < 3) return 0uLL;
    char cur[4096];
    pthread_mutex_lock(&g_vid_mu);
    snprintf(cur, sizeof(cur), "%s", g_path);
    pthread_mutex_unlock(&g_vid_mu);
    if (!cur[0]) return 0uLL;

    uint64_t buckets = 0uLL;
    pthread_mutex_lock(&g_aux_mu);
    int idx = wf_find_locked(cur);
    if (idx >= 0 && g_wf_cache[idx].ready) {
        memcpy(out, g_wf_cache[idx].data, WF_BUCKETS * 2u);
        meta[0] = WF_BUCKETS;
        meta[1] = g_wf_cache[idx].floor_u8;
        meta[2] = g_wf_cache[idx].has_audio ? 1u : 0u;
        buckets = WF_BUCKETS;
    }
    pthread_mutex_unlock(&g_aux_mu);
    return buckets;
}

uint64_t studio_video_take_storyboard(uint8_t *out, size_t cap, uint32_t *meta, size_t meta_len) {
    if (!out || cap < STORY_BYTES || !meta || meta_len < 3) return 0uLL;
    char cur[4096];
    pthread_mutex_lock(&g_vid_mu);
    snprintf(cur, sizeof(cur), "%s", g_path);
    pthread_mutex_unlock(&g_vid_mu);
    if (!cur[0]) return 0uLL;

    uint64_t tiles = 0uLL;
    pthread_mutex_lock(&g_aux_mu);
    int idx = sb_find_locked(cur);
    if (idx >= 0 && g_sb_cache[idx].ready && g_sb_cache[idx].rgba) {
        memcpy(out, g_sb_cache[idx].rgba, STORY_BYTES);
        meta[0] = g_sb_cache[idx].tiles;
        meta[1] = STORY_TW;
        meta[2] = STORY_TH;
        tiles = g_sb_cache[idx].tiles;
    }
    pthread_mutex_unlock(&g_aux_mu);
    return tiles;
}

void studio_video_prewarm(const uint8_t *path, size_t len) {
    if (!path || len == 0 || len >= 4096) return;
    char cpath[4096];
    memcpy(cpath, path, len);
    cpath[len] = '\0';
    if (access(cpath, R_OK) != 0 || has_ext_ci(cpath, ".webm")) return;
    NSString *nsPath = [NSString stringWithUTF8String:cpath];
    if (!nsPath) return;
    extract_waveform_async(nsPath);
    extract_storyboard_async(nsPath);
}

uint64_t studio_video_stats(double *out, size_t out_len, uint8_t *codec, size_t codec_cap) {
    pthread_mutex_lock(&g_vid_mu);
    if (out && out_len >= 7) {
        out[0] = (double)g_src_w;
        out[1] = (double)g_src_h;
        out[2] = g_actual_fps;
        out[3] = (double)g_dropped_frames;
        out[4] = g_decode_ms;
        out[5] = (double)g_pb_ring_count;
        out[6] = (!g_use_ffmpeg && g_latest_pb != NULL && g_pb_upright) ? 1.0 : 0.0;
    }
    size_t clen = strlen(g_codec_name);
    if (codec && codec_cap > 0) {
        if (clen > codec_cap) clen = codec_cap;
        memcpy(codec, g_codec_name, clen);
    } else {
        clen = 0;
    }
    pthread_mutex_unlock(&g_vid_mu);
    return (uint64_t)clen;
}

int32_t studio_video_libav_status(void) {
    return 0;
}

void studio_video_close(void) {
    video_ensure_queue();
    pthread_mutex_lock(&g_vid_mu);
    ff_kill_current_locked();
    pb_ring_clear_locked();
    g_open = false;
    g_playing = false;
    g_ended = false;
    g_failed = false;
    g_path[0] = '\0';
    g_pos = 0.0;
    g_duration = 0.0;
    g_ab_in = -1.0;
    g_ab_out = -1.0;
    g_frame_w = 0;
    g_frame_h = 0;
    g_frame_seq = 0;
    g_gen++;
    pthread_mutex_unlock(&g_vid_mu);

    pthread_mutex_lock(&g_scale_mu);
    free(g_scale_buf);
    g_scale_buf = NULL;
    g_scale_cap = 0;
    pthread_mutex_unlock(&g_scale_mu);

    dispatch_async(g_av_queue, ^{
        @autoreleasepool { av_teardown(); }
    });
}
