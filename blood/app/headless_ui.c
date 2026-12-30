// Zero-GPU Headless Linux Pixel Renderer for Marketing Studio (Cairo + FreeType + HarfBuzz + Fontconfig).
// Implements all studio_hl_* entry points backing layer HeadlessHost: ui.WindowHost.
// Zero X11, zero Wayland, zero Vulkan, ~20-30 MB RAM, direct BGRA32 RAM surface with 1x/2x/3x DPR.
#ifndef _GNU_SOURCE
#define _GNU_SOURCE // ppoll with a monotonic sub-millisecond deadline
#endif
#define _POSIX_C_SOURCE 200809L

#include "headless_ui_abi.h"

#include <cairo/cairo.h>
#include <cairo/cairo-ft.h>
#include <errno.h>
#include <fcntl.h>
#include <fontconfig/fontconfig.h>
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_TRUETYPE_TABLES_H
#include <hb.h>
#include <hb-ft.h>
#include <hb-ot.h>
#include <math.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

#define HL_MAX_WINDOWS 16u
#define HL_INBOX_CAP 256u
#define HL_MAX_FACES 256u
#define HL_MAX_IMAGES 512u
#define HL_MAX_WATCHES 32u
#define HL_MAX_CLIPS 16384u
#define HL_MAX_FALLBACKS 8u

typedef struct {
    FT_Face ft_face;
    hb_font_t *shape;
    cairo_font_face_t *cr_face;
    char path[512];
    bool loaded;
} HlFace;

typedef struct {
    uint32_t id;
    uint32_t w;
    uint32_t h;
    cairo_surface_t *surf;
    uint8_t *bgra;
} HlImage;

typedef struct {
    uint64_t id;
    uint64_t host;
    int fd;
    uint32_t event_kind;
    bool armed;
    bool active;
} HlWatch;

typedef struct {
    bool visible;
    uint32_t img_w;
    uint32_t img_h;
    uint8_t *bgra;
    cairo_surface_t *surf;
    double x, y, w, h, radius;
} HlOverlay;

typedef struct {
    bool live;
    uint64_t handle;
    uint32_t w_pt;
    uint32_t h_pt;
    float scale;
    float ui_scale;
    bool light_theme;
    bool visible;
    bool fullscreen;

    cairo_surface_t *surface;
    uint32_t surf_w;
    uint32_t surf_h;

    // Dirty-band verification & incremental strip cache
    uint8_t *patched_bgra;
    uint32_t prev_w;
    uint32_t prev_h;
    uint32_t band_h_px;
    bool has_prev_frame;
    bool borrowed_frame;

    // Inbox & wake pipe
    pthread_mutex_t mu;
    StudioHostEvent inbox[HL_INBOX_CAP];
    uint32_t head;
    uint32_t tail;
    bool quit_pending;
    uint32_t quit_mods;
    uint64_t quit_ns;
    int wake_fds[2];

    // Registered faces & uploaded images
    HlFace faces[HL_MAX_FACES];
    HlImage images[HL_MAX_IMAGES];
    HlImage external[SHL_MAX_EXTERNAL + 1u];
    uint32_t next_image_id;

    // Clipboard
    uint8_t *clip_buf;
    size_t clip_len;
} HlWindow;

static pthread_mutex_t g_mu = PTHREAD_MUTEX_INITIALIZER;
static HlWindow g_wins[HL_MAX_WINDOWS];
static HlWatch g_watches[HL_MAX_WATCHES];
static uint64_t g_gen = 1uLL;
static uint64_t g_watch_gen = 1uLL;
static uint64_t g_active_host = 0uLL;

static FT_Library g_ft = NULL;
static bool g_ft_ready = false;
static HlFace g_fallbacks[HL_MAX_FALLBACKS];
static uint32_t g_fallback_count = 0u;

static HlOverlay g_overlays[SHL_OVERLAY_SLOTS];
static pthread_mutex_t g_overlay_mu = PTHREAD_MUTEX_INITIALIZER;

static float g_default_scale = 2.0f;
static atomic_bool g_is_dark = false;

static uint64_t hl_mono_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000000uLL + (uint64_t)ts.tv_nsec;
}

static inline float hl_clampf(float v, float lo, float hi) {
    if (!(v >= lo)) return lo;
    if (v > hi) return hi;
    return v;
}

static inline double hl_lin_to_srgb(double c) {
    if (!(c > 0.0)) return 0.0;
    if (c >= 1.0) return 1.0;
    if (c <= 0.0031308) return c * 12.92;
    return 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}

static inline void hl_unpack_premul(studio_f16x4 c, double *r, double *g, double *b, double *a) {
    double fa = (double)c[3];
    if (!(fa > 1e-5)) {
        *r = *g = *b = *a = 0.0;
        return;
    }
    if (fa > 1.0) fa = 1.0;
    double inv = 1.0 / fa;
    *r = hl_lin_to_srgb((double)c[0] * inv);
    *g = hl_lin_to_srgb((double)c[1] * inv);
    *b = hl_lin_to_srgb((double)c[2] * inv);
    *a = fa;
}

// Cairo owns its scaled FT face. Resizing that face during HarfBuzz shaping
// silently mixes 1x and 3x glyphs in Cairo's cache. OpenType shaping uses
// immutable outlines in font units and sets only the HarfBuzz scale.
static cairo_user_data_key_t hl_cairo_ft;
static void hl_release_ft(void *p) { FT_Done_Face((FT_Face)p); }
static bool hl_load_face_file(HlFace *slot, const char *path);

static void hl_init_ft_locked(void) {
    if (g_ft_ready) return;
    g_ft_ready = true;
    if (FT_Init_FreeType(&g_ft) != 0) {
        g_ft = NULL;
        return;
    }
    (void)FcInit();
    const char *families[] = {
        "DejaVu Sans",
        "Liberation Sans",
        "Noto Sans",
        "DejaVu Sans Mono",
        "Noto Color Emoji",
        "Symbola"
    };
    for (size_t i = 0; i < sizeof(families) / sizeof(families[0]) && g_fallback_count < HL_MAX_FALLBACKS; i++) {
        FcPattern *pat = FcNameParse((const FcChar8 *)families[i]);
        if (!pat) continue;
        FcConfigSubstitute(NULL, pat, FcMatchPattern);
        FcDefaultSubstitute(pat);
        FcResult res;
        FcPattern *match = FcFontMatch(NULL, pat, &res);
        FcPatternDestroy(pat);
        if (!match) continue;
        FcChar8 *file = NULL;
        if (FcPatternGetString(match, FC_FILE, 0, &file) == FcResultMatch && file) {
            bool dup = false;
            for (uint32_t j = 0; j < g_fallback_count; j++) {
                if (strcmp(g_fallbacks[j].path, (const char *)file) == 0) { dup = true; break; }
            }
            if (!dup && hl_load_face_file(&g_fallbacks[g_fallback_count], (const char *)file)) {
                g_fallback_count++;
            }
        }
        FcPatternDestroy(match);
    }
}

static bool hl_load_face_file(HlFace *slot, const char *path) {
    if (!g_ft || !path || path[0] == '\0') return false;
    FT_Face f = NULL;
    if (FT_New_Face(g_ft, path, 0, &f) != 0) return false;
    cairo_font_face_t *paint = cairo_ft_font_face_create_for_ft_face(f, 0);
    if (cairo_font_face_status(paint) != CAIRO_STATUS_SUCCESS ||
        cairo_font_face_set_user_data(paint, &hl_cairo_ft, f, hl_release_ft) != CAIRO_STATUS_SUCCESS) {
        cairo_font_face_destroy(paint);
        FT_Done_Face(f);
        return false;
    }
    FT_Reference_Face(f); // Cairo can keep its own reference after window close.
    hb_face_t *outlines = hb_ft_face_create_referenced(f);
    hb_font_t *shape = hb_font_create(outlines);
    hb_face_destroy(outlines);
    hb_ot_font_set_funcs(shape);
    if (slot->shape) hb_font_destroy(slot->shape);
    if (slot->cr_face) {
        cairo_font_face_destroy(slot->cr_face);
        slot->cr_face = NULL;
    }
    if (slot->ft_face) {
        FT_Done_Face(slot->ft_face);
        slot->ft_face = NULL;
    }
    slot->ft_face = f;
    slot->cr_face = paint;
    slot->shape = shape;
    snprintf(slot->path, sizeof(slot->path), "%s", path);
    slot->loaded = true;
    return true;
}

static bool hl_resolve_fc(const char *family, uint32_t weight, char *out, size_t cap) {
    FcPattern *pat = FcPatternCreate();
    if (!pat) return false;
    const char *fam = (family && family[0]) ? family : "sans-serif";
    FcPatternAddString(pat, FC_FAMILY, (const FcChar8 *)fam);
    int fc_w = FC_WEIGHT_REGULAR;
    if (weight == 1u) fc_w = FC_WEIGHT_MEDIUM;
    else if (weight == 2u) fc_w = FC_WEIGHT_DEMIBOLD;
    else if (weight >= 3u) fc_w = FC_WEIGHT_BOLD;
    FcPatternAddInteger(pat, FC_WEIGHT, fc_w);
    FcConfigSubstitute(NULL, pat, FcMatchPattern);
    FcDefaultSubstitute(pat);
    FcResult res;
    FcPattern *match = FcFontMatch(NULL, pat, &res);
    FcPatternDestroy(pat);
    if (!match) return false;
    FcChar8 *file = NULL;
    bool ok = false;
    if (FcPatternGetString(match, FC_FILE, 0, &file) == FcResultMatch && file) {
        snprintf(out, cap, "%s", (const char *)file);
        ok = true;
    }
    FcPatternDestroy(match);
    return ok;
}

static void hl_init_builtin_faces(HlWindow *w) {
    struct { uint32_t slot; const char *fam; uint32_t weight; } specs[] = {
        { 0u, "sans-serif", 0u },
        { 1u, "sans-serif", 1u },
        { 2u, "sans-serif", 2u },
        { 3u, "sans-serif", 3u },
        { 4u, "monospace",  0u },
        { 5u, "sans-serif", 0u },
        { 6u, "monospace",  0u },
    };
    for (size_t i = 0; i < sizeof(specs) / sizeof(specs[0]); i++) {
        char path[512];
        if (hl_resolve_fc(specs[i].fam, specs[i].weight, path, sizeof(path))) {
            (void)hl_load_face_file(&w->faces[specs[i].slot], path);
        }
    }
}

static HlFace *hl_pick_face(HlWindow *w, uint32_t face) {
    if (w && face < HL_MAX_FACES && w->faces[face].loaded) return &w->faces[face];
    if (w && w->faces[16].loaded && face >= 16u) return &w->faces[16];
    if (w && w->faces[0].loaded) return &w->faces[0];
    if (g_fallback_count > 0) return &g_fallbacks[0];
    return NULL;
}

static HlWindow *hl_get_win_locked(uint64_t host) {
    if (host == 0uLL) return NULL;
    uint32_t slot = (uint32_t)((host & 0xFFFFFFFFuLL) - 1uLL);
    if (slot >= HL_MAX_WINDOWS) return NULL;
    HlWindow *w = &g_wins[slot];
    if (!w->live || w->handle != host) return NULL;
    return w;
}

static void hl_wake(HlWindow *w) {
    if (!w || w->wake_fds[1] < 0) return;
    uint8_t b = 1u;
    ssize_t r;
    do { r = write(w->wake_fds[1], &b, 1); } while (r < 0 && errno == EINTR);
}

static bool hl_push_event_locked(HlWindow *w, StudioHostEvent ev) {
    if (ev.kind == SHL_EV_QUIT) {
        w->quit_pending = true;
        w->quit_mods |= ev.mods;
        w->quit_ns = ev.t_ns;
        hl_wake(w);
        return true;
    }
    if (w->head != w->tail) {
        uint32_t last = (w->tail + HL_INBOX_CAP - 1u) % HL_INBOX_CAP;
        StudioHostEvent *prev = &w->inbox[last];
        if ((ev.kind == SHL_EV_RESIZE && prev->kind == SHL_EV_RESIZE && prev->mods == ev.mods) ||
            (ev.kind == SHL_EV_MOVE && prev->kind == SHL_EV_MOVE && prev->mods == ev.mods) ||
            (ev.kind == SHL_EV_TICK && prev->kind == SHL_EV_TICK && prev->mods == ev.mods && prev->a == ev.a && prev->b == ev.b)) {
            prev->a = ev.a;
            prev->b = ev.b;
            prev->t_ns = ev.t_ns;
            hl_wake(w);
            return true;
        }
    }
    uint32_t next = (w->tail + 1u) % HL_INBOX_CAP;
    if (next == w->head) return false;
    w->inbox[w->tail] = ev;
    w->tail = next;
    hl_wake(w);
    return true;
}

static void hl_ensure_surface(HlWindow *w) {
    uint32_t pw = (uint32_t)lroundf((float)w->w_pt * w->scale);
    uint32_t ph = (uint32_t)lroundf((float)w->h_pt * w->scale);
    if (pw < 1u) pw = 1u;
    if (ph < 1u) ph = 1u;
    if (w->surface && w->surf_w == pw && w->surf_h == ph) return;
    if (w->surface) cairo_surface_destroy(w->surface);
    w->surface = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, (int)pw, (int)ph);
    w->surf_w = pw;
    w->surf_h = ph;
    w->has_prev_frame = false;
}

// --- Geometry & Cairo path helpers

static void hl_rounded_path(cairo_t *cr, double x, double y, double w, double h,
                            double r_tl, double r_tr, double r_br, double r_bl) {
    if (w <= 0.0 || h <= 0.0) return;
    double max_r = (w < h ? w : h) * 0.5;
    if (r_tl < 0.0) r_tl = 0.0; else if (r_tl > max_r) r_tl = max_r;
    if (r_tr < 0.0) r_tr = 0.0; else if (r_tr > max_r) r_tr = max_r;
    if (r_br < 0.0) r_br = 0.0; else if (r_br > max_r) r_br = max_r;
    if (r_bl < 0.0) r_bl = 0.0; else if (r_bl > max_r) r_bl = max_r;
    if (r_tl <= 0.01 && r_tr <= 0.01 && r_br <= 0.01 && r_bl <= 0.01) {
        cairo_rectangle(cr, x, y, w, h);
        return;
    }
    cairo_new_sub_path(cr);
    cairo_arc(cr, x + w - r_tr, y + r_tr, r_tr, -M_PI * 0.5, 0.0);
    cairo_arc(cr, x + w - r_br, y + h - r_br, r_br, 0.0, M_PI * 0.5);
    cairo_arc(cr, x + r_bl, y + h - r_bl, r_bl, M_PI * 0.5, M_PI);
    cairo_arc(cr, x + r_tl, y + r_tl, r_tl, M_PI, M_PI * 1.5);
    cairo_close_path(cr);
}

// Returns false if clip hides the primitive completely.
static bool hl_apply_clip_rect(cairo_t *cr, const StudioClipRect *cl) {
    if (!cl) return true;
    float cx = cl->rect[0], cy = cl->rect[1], cw = cl->rect[2], ch = cl->rect[3];
    if (cx == 0.0f && cy == 0.0f && cw == 0.0f && ch == 0.0f) return true;
    if (!(cw > 0.0f && ch > 0.0f)) return false;
    hl_rounded_path(cr, cx, cy, cw, ch, cl->radii[0], cl->radii[1], cl->radii[2], cl->radii[3]);
    cairo_clip(cr);
    return true;
}

static bool hl_apply_aabb_clip(cairo_t *cr, studio_f32x4 clip) {
    float cx = clip[0], cy = clip[1], cw = clip[2], ch = clip[3];
    if (cx == 0.0f && cy == 0.0f && cw == 0.0f && ch == 0.0f) return true;
    if (!(cw > 0.0f && ch > 0.0f)) return false;
    cairo_rectangle(cr, cx, cy, cw, ch);
    cairo_clip(cr);
    return true;
}

static bool hl_apply_inst_clip(cairo_t *cr, uint32_t flags, studio_f32x4 inline_clip,
                               const StudioClipRect *clips, uint32_t clip_count) {
    if ((flags & SHL_FLAG_CLIP_INDEX) != 0u) {
        uint32_t slot = flags >> 16u;
        if (slot >= clip_count) return false;
        return hl_apply_clip_rect(cr, &clips[slot]);
    }
    return hl_apply_aabb_clip(cr, inline_clip);
}

static void hl_draw_quad(cairo_t *cr, const StudioQuadInst *q, const StudioClipRect *clips, uint32_t clip_count) {
    double x = q->rect[0], y = q->rect[1], w = q->rect[2], h = q->rect[3];
    if (!(w > 0.0 && h > 0.0)) return;
    cairo_save(cr);
    if (!hl_apply_inst_clip(cr, q->flags, q->clip, clips, clip_count)) {
        cairo_restore(cr);
        return;
    }

    double r_tl = (double)q->radii[0];
    double r_tr = (double)q->radii[1];
    double r_br = (double)q->radii[2];
    double r_bl = (double)q->radii[3];

    if (q->kind == SHL_QUAD_GLOW) {
        double fr, fg, fb, fa;
        hl_unpack_premul(q->fill, &fr, &fg, &fb, &fa);
        if (fa > 0.001) {
            double cx = x + w * 0.5, cy = y + h * 0.5;
            double rx = w * 0.5, ry = h * 0.5;
            double rmax = rx > ry ? rx : ry;
            cairo_save(cr);
            cairo_translate(cr, cx, cy);
            cairo_scale(cr, rx / rmax, ry / rmax);
            cairo_pattern_t *pat = cairo_pattern_create_radial(0.0, 0.0, 0.0, 0.0, 0.0, rmax);
            cairo_pattern_add_color_stop_rgba(pat, 0.0, fr, fg, fb, fa);
            cairo_pattern_add_color_stop_rgba(pat, 0.55, fr, fg, fb, fa * 0.35);
            cairo_pattern_add_color_stop_rgba(pat, 1.0, fr, fg, fb, 0.0);
            cairo_set_source(cr, pat);
            cairo_arc(cr, 0.0, 0.0, rmax, 0.0, 2.0 * M_PI);
            cairo_fill(cr);
            cairo_pattern_destroy(pat);
            cairo_restore(cr);
        }
        cairo_restore(cr);
        return;
    }

    // Drop shadow for QUAD_RECT
    if (q->kind == SHL_QUAD_RECT) {
        double blur = (double)q->shadow[0];
        double dy = (double)q->shadow[1];
        double spread = (double)q->shadow[2];
        double sa = (double)q->shadow[3];
        if (sa > 0.002 && (blur > 0.05 || fabs(dy) > 0.05 || spread > 0.05)) {
            int steps = blur > 8.0 ? 5 : 3;
            for (int i = steps; i >= 1; i--) {
                double t = (double)i / (double)steps;
                double pad = spread + blur * t * 0.75;
                double alpha = sa * (1.0 - t * 0.75) / (double)steps * 1.4;
                hl_rounded_path(cr, x - pad, y + dy - pad * 0.6, w + pad * 2.0, h + pad * 2.0,
                                r_tl + pad * 0.5, r_tr + pad * 0.5, r_br + pad * 0.5, r_bl + pad * 0.5);
                cairo_set_source_rgba(cr, 0.0, 0.0, 0.0, alpha);
                cairo_fill(cr);
            }
        }
    }

    // Fill
    if (q->kind == SHL_QUAD_GRADIENT) {
        double r0, g0, b0, a0, r1, g1, b1, a1;
        hl_unpack_premul(q->fill, &r0, &g0, &b0, &a0);
        hl_unpack_premul(q->second_ink, &r1, &g1, &b1, &a1);
        // A transparent premultiplied stop lost its RGB. Cairo interpolates
        // straight channels, so carry the visible hue through a fade to zero.
        if (a0 == 0.0) { r0 = r1; g0 = g1; b0 = b1; }
        if (a1 == 0.0) { r1 = r0; g1 = g0; b1 = b0; }
        bool vert = (double)q->shadow[0] > 0.5;
        cairo_pattern_t *pat = vert
            ? cairo_pattern_create_linear(x, y, x, y + h)
            : cairo_pattern_create_linear(x, y, x + w, y);
        cairo_pattern_add_color_stop_rgba(pat, 0.0, r0, g0, b0, a0);
        cairo_pattern_add_color_stop_rgba(pat, 1.0, r1, g1, b1, a1);
        hl_rounded_path(cr, x, y, w, h, r_tl, r_tr, r_br, r_bl);
        cairo_set_source(cr, pat);
        cairo_fill(cr);
        cairo_pattern_destroy(pat);
        double bw = (double)q->border[0];
        double rim_a = (double)q->shadow[1];
        if (bw > 0.05 && rim_a > 0.01) {
            hl_rounded_path(cr, x + bw * 0.5, y + bw * 0.5, w - bw, h - bw,
                            r_tl - bw * 0.5, r_tr - bw * 0.5, r_br - bw * 0.5, r_bl - bw * 0.5);
            cairo_set_source_rgba(cr, 1.0, 1.0, 1.0, rim_a * 0.25);
            cairo_set_line_width(cr, bw);
            cairo_stroke(cr);
        }
    } else {
        double fr, fg, fb, fa;
        hl_unpack_premul(q->fill, &fr, &fg, &fb, &fa);
        if (q->kind == SHL_QUAD_GLASS || q->kind == SHL_QUAD_GLASS_PILL) {
            if (fa < 0.08) fa = 0.14;
            hl_rounded_path(cr, x, y, w, h, r_tl, r_tr, r_br, r_bl);
            cairo_set_source_rgba(cr, fr, fg, fb, fa);
            cairo_fill(cr);
            double wash = (double)q->shadow[2];
            if (wash > 0.005) {
                cairo_pattern_t *wp = cairo_pattern_create_linear(x, y, x, y + h);
                cairo_pattern_add_color_stop_rgba(wp, 0.0, 1.0, 1.0, 1.0, wash * 1.2);
                cairo_pattern_add_color_stop_rgba(wp, 1.0, 1.0, 1.0, 1.0, 0.0);
                hl_rounded_path(cr, x, y, w, h, r_tl, r_tr, r_br, r_bl);
                cairo_set_source(cr, wp);
                cairo_fill(cr);
                cairo_pattern_destroy(wp);
            }
        } else if (fa > 0.001) {
            hl_rounded_path(cr, x, y, w, h, r_tl, r_tr, r_br, r_bl);
            cairo_set_source_rgba(cr, fr, fg, fb, fa);
            cairo_fill(cr);
        }

        // Border / Rim
        double bw = (double)q->border[0];
        if (bw > 0.05) {
            double br, bg, bb, ba;
            hl_unpack_premul(q->second_ink, &br, &bg, &bb, &ba);
            if (ba > 0.001 && w > bw && h > bw) {
                hl_rounded_path(cr, x + bw * 0.5, y + bw * 0.5, w - bw, h - bw,
                                r_tl - bw * 0.5, r_tr - bw * 0.5, r_br - bw * 0.5, r_bl - bw * 0.5);
                cairo_set_source_rgba(cr, br, bg, bb, ba);
                cairo_set_line_width(cr, bw);
                cairo_stroke(cr);
            }
        }
    }
    cairo_restore(cr);
}

static void hl_draw_tri(cairo_t *cr, const StudioTriInst *t, const StudioClipRect *clips, uint32_t clip_count) {
    uint32_t cix = t->meta[0];
    if (cix != SHL_NO_CLIP && cix >= clip_count) return;
    cairo_save(cr);
    if (cix != SHL_NO_CLIP && !hl_apply_clip_rect(cr, &clips[cix])) {
        cairo_restore(cr);
        return;
    }
    double r0, g0, b0, a0, r1, g1, b1, a1, r2, g2, b2, a2;
    hl_unpack_premul(t->ink_a, &r0, &g0, &b0, &a0);
    hl_unpack_premul(t->ink_b, &r1, &g1, &b1, &a1);
    hl_unpack_premul(t->ink_c, &r2, &g2, &b2, &a2);
    double r = (r0 + r1 + r2) / 3.0;
    double g = (g0 + g1 + g2) / 3.0;
    double b = (b0 + b1 + b2) / 3.0;
    double a = (a0 + a1 + a2) / 3.0;
    if (a > 0.001) {
        cairo_new_path(cr);
        cairo_move_to(cr, t->a[0], t->a[1]);
        cairo_line_to(cr, t->b[0], t->b[1]);
        cairo_line_to(cr, t->c[0], t->c[1]);
        cairo_close_path(cr);
        cairo_set_source_rgba(cr, r, g, b, a);
        cairo_fill(cr);
    }
    cairo_restore(cr);
}

static HlImage *hl_find_image(HlWindow *w, uint32_t id) {
    if (id == 0u) return NULL;
    if ((id & SHL_IMAGE_EXTERNAL) != 0u) {
        uint32_t slot = id & ~SHL_IMAGE_EXTERNAL;
        if (slot == 0u || slot > SHL_MAX_EXTERNAL) return NULL;
        return w->external[slot].surf ? &w->external[slot] : NULL;
    }
    for (uint32_t i = 0; i < HL_MAX_IMAGES; i++) {
        if (w->images[i].id == id && w->images[i].surf) return &w->images[i];
    }
    return NULL;
}

static void hl_draw_image(cairo_t *cr, HlWindow *win, const StudioImageInst *im,
                          const StudioClipRect *clips, uint32_t clip_count) {
    double x = im->rect[0], y = im->rect[1], w = im->rect[2], h = im->rect[3];
    if (!(w > 0.0 && h > 0.0)) return;
    HlImage *img = hl_find_image(win, im->image);
    if (!img || !img->surf || img->w == 0 || img->h == 0) return;

    cairo_save(cr);
    if (!hl_apply_inst_clip(cr, im->flags, im->clip, clips, clip_count)) {
        cairo_restore(cr);
        return;
    }
    cairo_rectangle(cr, x, y, w, h);
    cairo_clip(cr);

    double u0 = im->uv[0], v0 = im->uv[1], u1 = im->uv[2], v1 = im->uv[3];
    if (u1 <= u0) { u0 = 0.0; u1 = 1.0; }
    if (v1 <= v0) { v0 = 0.0; v1 = 1.0; }
    double sw = (u1 - u0) * (double)img->w;
    double sh = (v1 - v0) * (double)img->h;
    if (sw > 0.0 && sh > 0.0) {
        double tr, tg, tb, ta;
        hl_unpack_premul(im->tint, &tr, &tg, &tb, &ta);
        if (ta <= 0.001) ta = 1.0;
        cairo_translate(cr, x, y);
        cairo_scale(cr, w / sw, h / sh);
        cairo_set_source_surface(cr, img->surf, -u0 * (double)img->w, -v0 * (double)img->h);
        cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR);
        if (ta < 0.999) cairo_paint_with_alpha(cr, ta);
        else cairo_paint(cr);
    }
    cairo_restore(cr);
}

static void hl_draw_stroke(cairo_t *cr, const StudioStrokeInst *s, const StudioClipRect *clips, uint32_t clip_count) {
    uint32_t cix = s->meta[0];
    if (cix != SHL_NO_CLIP && cix >= clip_count) return;
    double hw = (double)s->end_w[2];
    if (!(hw > 0.01)) return;
    double r, g, b, a;
    hl_unpack_premul(s->ink, &r, &g, &b, &a);
    if (a <= 0.001) return;

    cairo_save(cr);
    if (cix != SHL_NO_CLIP && !hl_apply_clip_rect(cr, &clips[cix])) {
        cairo_restore(cr);
        return;
    }

    uint32_t cap_bits = s->meta[2];
    uint32_t kind = s->meta[3];
    cairo_set_source_rgba(cr, r, g, b, a);
    cairo_set_line_width(cr, hw * 2.0);
    cairo_set_line_cap(cr, (cap_bits & SHL_CAP_ROUND) ? CAIRO_LINE_CAP_ROUND : CAIRO_LINE_CAP_BUTT);
    cairo_set_line_join(cr, (cap_bits & SHL_CAP_ROUND) ? CAIRO_LINE_JOIN_ROUND : CAIRO_LINE_JOIN_MITER);
    if ((cap_bits & SHL_CAP_DASH) != 0u) {
        double period = (double)s->arc[3];
        if (period > 0.5) {
            double duty = (double)(s->meta[1] & 0xFFu) / 255.0;
            if (duty <= 0.05 || duty >= 0.95) duty = 0.5;
            double dashes[2] = { period * duty, period * (1.0 - duty) };
            cairo_set_dash(cr, dashes, 2, 0.0);
        }
    }

    double x0 = s->ctrl[0], y0 = s->ctrl[1];
    double cx = s->ctrl[2], cy = s->ctrl[3];
    double x2 = s->end_w[0], y2 = s->end_w[1];
    cairo_new_path(cr);
    if (kind == SHL_STROKE_LINE) {
        cairo_move_to(cr, x0, y0);
        cairo_line_to(cr, x2, y2);
    } else if (kind == SHL_STROKE_BEZIER) {
        // Quadratic Bezier -> exact cubic Bezier conversion
        double c1x = x0 + (2.0 / 3.0) * (cx - x0);
        double c1y = y0 + (2.0 / 3.0) * (cy - y0);
        double c2x = x2 + (2.0 / 3.0) * (cx - x2);
        double c2y = y2 + (2.0 / 3.0) * (cy - y2);
        cairo_move_to(cr, x0, y0);
        cairo_curve_to(cr, c1x, c1y, c2x, c2y, x2, y2);
    } else {
        // SHL_STROKE_ARC: circle through p0, p1=ctrl, p2
        double d = 2.0 * (x0 * (cy - y2) + cx * (y2 - y0) + x2 * (y0 - cy));
        if (fabs(d) > 1e-4) {
            double ux = ((x0*x0 + y0*y0)*(cy - y2) + (cx*cx + cy*cy)*(y2 - y0) + (x2*x2 + y2*y2)*(y0 - cy)) / d;
            double uy = ((x0*x0 + y0*y0)*(x2 - cx) + (cx*cx + cy*cy)*(x0 - x2) + (x2*x2 + y2*y2)*(cx - x0)) / d;
            double rad = hypot(x0 - ux, y0 - uy);
            double a0 = atan2(y0 - uy, x0 - ux);
            double am = atan2(cy - uy, cx - ux);
            double a2 = atan2(y2 - uy, x2 - ux);
            double da_m = fmod(am - a0 + 4.0 * M_PI, 2.0 * M_PI);
            double da_2 = fmod(a2 - a0 + 4.0 * M_PI, 2.0 * M_PI);
            if (da_m < da_2) cairo_arc(cr, ux, uy, rad, a0, a2);
            else cairo_arc_negative(cr, ux, uy, rad, a0, a2);
        } else {
            cairo_move_to(cr, x0, y0);
            cairo_line_to(cr, x2, y2);
        }
    }
    cairo_stroke(cr);
    cairo_restore(cr);
}

// --- Text Shaping (HarfBuzz + FreeType + Cairo)

static void hl_get_ft_metrics(HlFace *face, float size_pt, float out[4]) {
    if (!face || !face->ft_face || !(size_pt > 0.0f)) {
        out[0] = size_pt * 0.80f;
        out[1] = size_pt * 0.20f;
        out[2] = 0.0f;
        out[3] = size_pt * 0.72f;
        return;
    }
    FT_Face f = face->ft_face;
    double upem = (double)(f->units_per_EM > 0 ? f->units_per_EM : 1000);
    double scale = (double)size_pt / upem;
    double asc = (double)f->ascender * scale;
    double desc = -(double)f->descender * scale;
    if (desc < 0.0) desc = -desc;
    double height = (double)f->height * scale;
    double lead = height - (asc + desc);
    if (lead < 0.0) lead = 0.0;
    double cap = asc * 0.74;
    TT_OS2 *os2 = (TT_OS2 *)FT_Get_Sfnt_Table(f, FT_SFNT_OS2);
    if (os2 && os2->version >= 2 && os2->sCapHeight > 0) {
        cap = (double)os2->sCapHeight * scale;
    }
    out[0] = (float)asc;
    out[1] = (float)desc;
    out[2] = (float)lead;
    out[3] = (float)cap;
}

// Decodes one UTF-8 scalar and advances *i.
static uint32_t hl_utf8_next(const uint8_t *s, uint64_t len, uint64_t *i) {
    uint64_t p = *i;
    if (p >= len) return 0u;
    uint8_t c0 = s[p++];
    if (c0 < 0x80u) { *i = p; return c0; }
    if ((c0 & 0xE0u) == 0xC0u && p < len) {
        uint32_t cp = ((uint32_t)(c0 & 0x1Fu) << 6) | (uint32_t)(s[p++] & 0x3Fu);
        *i = p; return cp;
    }
    if ((c0 & 0xF0u) == 0xE0u && p + 1u < len) {
        uint32_t cp = ((uint32_t)(c0 & 0x0Fu) << 12) | ((uint32_t)(s[p] & 0x3Fu) << 6) | (uint32_t)(s[p + 1u] & 0x3Fu);
        p += 2u; *i = p; return cp;
    }
    if ((c0 & 0xF8u) == 0xF0u && p + 2u < len) {
        uint32_t cp = ((uint32_t)(c0 & 0x07u) << 18) | ((uint32_t)(s[p] & 0x3Fu) << 12)
                    | ((uint32_t)(s[p + 1u] & 0x3Fu) << 6) | (uint32_t)(s[p + 2u] & 0x3Fu);
        p += 3u; *i = p; return cp;
    }
    *i = p;
    return 0xFFFDu;
}

static HlFace *hl_face_for_cp(HlFace *primary, uint32_t cp) {
    if (primary && primary->ft_face && FT_Get_Char_Index(primary->ft_face, cp) != 0u) return primary;
    for (uint32_t i = 0; i < g_fallback_count; i++) {
        if (g_fallbacks[i].ft_face && FT_Get_Char_Index(g_fallbacks[i].ft_face, cp) != 0u) {
            return &g_fallbacks[i];
        }
    }
    return primary;
}

// Measures text advance width in points using HarfBuzz + FreeType with per-run font fallback.
static float hl_shape_width_locked(HlFace *primary, const uint8_t *text, uint64_t len, float size_pt) {
    if (!primary || !primary->ft_face || !text || len == 0uLL || !(size_pt > 0.0f)) return 0.0f;
    double total = 0.0;
    uint64_t pos = 0uLL;
    while (pos < len) {
        uint64_t seg_start = pos;
        uint32_t cp = hl_utf8_next(text, len, &pos);
        HlFace *run_face = hl_face_for_cp(primary, cp);
        uint64_t seg_end = pos;
        while (pos < len) {
            uint64_t peek = pos;
            uint32_t cp2 = hl_utf8_next(text, len, &peek);
            if (hl_face_for_cp(primary, cp2) != run_face) break;
            pos = peek;
            seg_end = pos;
        }
        int sz = (int)lround((double)size_pt * 64.0);
        hb_font_t *hbf = run_face->shape;
        hb_font_set_scale(hbf, sz, sz);
        hb_buffer_t *buf = hb_buffer_create();
        hb_buffer_add_utf8(buf, (const char *)(text + seg_start), (int)(seg_end - seg_start), 0, (int)(seg_end - seg_start));
        hb_buffer_guess_segment_properties(buf);
        hb_shape(hbf, buf, NULL, 0);
        unsigned int n = 0;
        hb_glyph_position_t *gp = hb_buffer_get_glyph_positions(buf, &n);
        for (unsigned int k = 0; k < n; k++) total += (double)gp[k].x_advance / 64.0;
        hb_buffer_destroy(buf);
    }
    return (float)total;
}

static void hl_draw_text_run_locked(cairo_t *cr, HlWindow *win, const StudioTextRun *tr,
                                    const uint8_t *text_bytes, uint64_t text_len,
                                    const StudioClipRect *clips, uint32_t clip_count) {
    if (tr->byte_len == 0u || (uint64_t)tr->byte_off + (uint64_t)tr->byte_len > text_len) return;
    float size_pt = (float)tr->size_milli / STUDIO_SIZE_STEPS;
    if (!(size_pt > 0.5f)) return;
    HlFace *primary = hl_pick_face(win, tr->face);
    if (!primary || !primary->ft_face) return;

    cairo_save(cr);
    if ((tr->align & SHL_RUN_CLIP_INDEX) != 0u) {
        uint32_t cix = 0u;
        memcpy(&cix, (const uint8_t *)&tr->clip, sizeof(cix));
        if (cix != SHL_NO_CLIP) {
            if (cix >= clip_count || !hl_apply_clip_rect(cr, &clips[cix])) {
                cairo_restore(cr);
                return;
            }
        }
    } else {
        if (!hl_apply_aabb_clip(cr, tr->clip)) {
            cairo_restore(cr);
            return;
        }
    }

    const uint8_t *str = text_bytes + tr->byte_off;
    uint64_t slen = tr->byte_len;
    double rx = tr->rect[0] + tr->shift[0];
    double ry = tr->rect[1] + tr->shift[1];
    double rw = tr->rect[2];
    double rh = tr->rect[3];

    float m[4];
    hl_get_ft_metrics(primary, size_pt, m);
    double asc = m[0], desc = m[1], cap = m[3];

    uint8_t h_align = tr->align & 3u;
    double pen_x = rx;
    if (h_align == 1u || h_align == 2u) {
        double run_w = (double)hl_shape_width_locked(primary, str, slen, size_pt);
        if (h_align == 1u) pen_x = rx + (rw - run_w) * 0.5;
        else pen_x = rx + rw - run_w;
    }

    double baseline_y;
    if ((tr->align & SHL_RUN_TRIM_CAP) != 0u) {
        baseline_y = ry + (rh + cap) * 0.5;
    } else if (rh <= (double)size_pt * 2.2) {
        baseline_y = ry + (rh - (asc + desc)) * 0.5 + asc;
    } else {
        baseline_y = ry + asc;
    }

    double a = (double)tr->rgba[3] / 255.0;
    if (a <= 0.001) { cairo_restore(cr); return; }
    cairo_set_source_rgba(cr, (double)tr->rgba[0] / 255.0, (double)tr->rgba[1] / 255.0,
                          (double)tr->rgba[2] / 255.0, a);

    cairo_font_options_t *fo = cairo_font_options_create();
    cairo_font_options_set_antialias(fo, CAIRO_ANTIALIAS_GRAY);
    cairo_font_options_set_hint_style(fo, CAIRO_HINT_STYLE_SLIGHT);
    cairo_set_font_options(cr, fo);
    cairo_font_options_destroy(fo);

    uint64_t pos = 0uLL;
    while (pos < slen) {
        uint64_t seg_start = pos;
        uint32_t cp = hl_utf8_next(str, slen, &pos);
        HlFace *rf = hl_face_for_cp(primary, cp);
        uint64_t seg_end = pos;
        while (pos < slen) {
            uint64_t peek = pos;
            uint32_t cp2 = hl_utf8_next(str, slen, &peek);
            if (hl_face_for_cp(primary, cp2) != rf) break;
            pos = peek;
            seg_end = pos;
        }
        int sz = (int)lround((double)size_pt * 64.0);
        hb_font_t *hbf = rf->shape;
        hb_font_set_scale(hbf, sz, sz);
        hb_buffer_t *buf = hb_buffer_create();
        hb_buffer_add_utf8(buf, (const char *)(str + seg_start), (int)(seg_end - seg_start), 0, (int)(seg_end - seg_start));
        hb_buffer_guess_segment_properties(buf);
        hb_shape(hbf, buf, NULL, 0);
        unsigned int n = 0;
        hb_glyph_info_t *gi = hb_buffer_get_glyph_infos(buf, &n);
        hb_glyph_position_t *gp = hb_buffer_get_glyph_positions(buf, &n);

        if (n > 0) {
            cairo_glyph_t stack_g[128];
            cairo_glyph_t *cg = n <= 128u ? stack_g : (cairo_glyph_t *)malloc(sizeof(cairo_glyph_t) * n);
            if (cg) {
                for (unsigned int k = 0; k < n; k++) {
                    cg[k].index = gi[k].codepoint;
                    cg[k].x = pen_x + (double)gp[k].x_offset / 64.0;
                    cg[k].y = baseline_y - (double)gp[k].y_offset / 64.0;
                    pen_x += (double)gp[k].x_advance / 64.0;
                }
                cairo_set_font_face(cr, rf->cr_face);
                cairo_set_font_size(cr, (double)size_pt);
                cairo_show_glyphs(cr, cg, (int)n);
                if (cg != stack_g) free(cg);
            }
        }
        hb_buffer_destroy(buf);
    }
    cairo_restore(cr);
}

static void hl_draw_icon_run_locked(cairo_t *cr, HlWindow *win, const StudioIconRun *ic,
                                    const uint8_t *text_bytes, uint64_t text_len,
                                    const StudioClipRect *clips, uint32_t clip_count) {
    if (ic->byte_len == 0u || (uint64_t)ic->byte_off + (uint64_t)ic->byte_len > text_len) return;
    if ((ic->kind & 3u) == 3u) return; // ICON_PREWARM
    StudioTextRun tr;
    memset(&tr, 0, sizeof(tr));
    tr.rect = ic->rect;
    tr.clip = ic->clip;
    tr.byte_off = ic->byte_off;
    tr.byte_len = ic->byte_len;
    tr.size_milli = ic->size_milli > 0u ? ic->size_milli : (uint16_t)lroundf(ic->rect[3] * STUDIO_SIZE_STEPS);
    tr.face = 0u;
    tr.align = (uint8_t)(1u | SHL_RUN_TRIM_CAP | ((ic->kind & SHL_ICON_CLIP_INDEX) ? SHL_RUN_CLIP_INDEX : 0u));
    memcpy(tr.rgba, ic->rgba, 4);
    hl_draw_text_run_locked(cr, win, &tr, text_bytes, text_len, clips, clip_count);
}

static inline uint32_t hl_quad_band(const StudioQuadInst *q) { return (q->flags >> SHL_FLAG_BAND_SHIFT) & 0xFFu; }
static inline uint32_t hl_img_band(const StudioImageInst *im) { return (im->flags >> SHL_FLAG_BAND_SHIFT) & 0xFFu; }
static inline uint32_t hl_tri_band(const StudioTriInst *t) { return (t->meta[1] >> SHL_FLAG_BAND_SHIFT) & 0xFFu; }
static inline uint32_t hl_stroke_band(const StudioStrokeInst *s) { return (s->meta[2] >> SHL_FLAG_BAND_SHIFT) & 0xFFu; }
static inline uint32_t hl_icon_band(const StudioIconRun *ic) {
    return (uint32_t)(ic->weight & SHL_ICON_BAND_HI_MASK) | (((uint32_t)(ic->kind & SHL_ICON_BAND_LO_MASK)) >> SHL_ICON_BAND_LO_SHIFT);
}
static inline uint32_t hl_run_band(const StudioTextRun *tr) {
    if ((tr->align & (SHL_RUN_BANDED | SHL_RUN_CLIP_INDEX)) != (SHL_RUN_BANDED | SHL_RUN_CLIP_INDEX)) return 0u;
    uint32_t lane1 = 0u;
    memcpy(&lane1, (const uint8_t *)&tr->clip + sizeof(uint32_t), sizeof(lane1));
    return lane1 & 0xFFu;
}
static inline void hl_mask_set(uint32_t m[8], uint32_t b) { m[b >> 5u] |= (1u << (b & 31u)); }
static inline bool hl_mask_has(const uint32_t m[8], uint32_t b) { return (m[b >> 5u] & (1u << (b & 31u))) != 0u; }

static void hl_composite_overlays(cairo_t *cr) {
    pthread_mutex_lock(&g_overlay_mu);
    for (uint32_t i = 0; i < SHL_OVERLAY_SLOTS; i++) {
        HlOverlay *ov = &g_overlays[i];
        if (!ov->visible || !ov->surf || !(ov->w > 0.0 && ov->h > 0.0) || ov->img_w == 0 || ov->img_h == 0) continue;
        cairo_save(cr);
        hl_rounded_path(cr, ov->x, ov->y, ov->w, ov->h, 0.0, 0.0, ov->radius, ov->radius);
        cairo_clip(cr);
        cairo_translate(cr, ov->x, ov->y);
        cairo_scale(cr, ov->w / (double)ov->img_w, ov->h / (double)ov->img_h);
        cairo_set_source_surface(cr, ov->surf, 0.0, 0.0);
        cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR);
        cairo_paint(cr);
        cairo_restore(cr);
    }
    pthread_mutex_unlock(&g_overlay_mu);
}

// This cache verifies the headless renderer independently of Rex's
// placement history. Compare the exact bytes and patch only changed bands.
static void hl_update_dirty_cache(HlWindow *w, uint32_t band_h_px) {
    if (!w || !w->surface) return;
    if (!band_h_px) band_h_px = 16u;
    cairo_surface_flush(w->surface);
    const uint8_t *cur = cairo_image_surface_get_data(w->surface);
    size_t stride = (size_t)cairo_image_surface_get_stride(w->surface);
    size_t total = stride * w->surf_h;
    if (!w->has_prev_frame || w->prev_w != w->surf_w || w->prev_h != w->surf_h) {
        w->has_prev_frame = false;
        uint8_t *new_frame = realloc(w->patched_bgra, total);
        if (!new_frame) return;
        w->patched_bgra = new_frame;
        w->prev_w = w->surf_w;
        w->prev_h = w->surf_h;
        memcpy(w->patched_bgra, cur, total);
        w->has_prev_frame = true;
    } else {
        for (size_t y = 0; y < w->surf_h; y += band_h_px) {
            size_t rows = w->surf_h - y;
            if (rows > band_h_px) rows = band_h_px;
            size_t off = y * stride;
            if (memcmp(w->patched_bgra + off, cur + off, rows * stride))
                memcpy(w->patched_bgra + off, cur + off, rows * stride);
        }
    }
    w->band_h_px = band_h_px;
}

// --- Public Overlay & Configuration Hooks

void studio_hl_set_overlay_rgba(uint32_t slot, const uint8_t *rgba, uint32_t img_w, uint32_t img_h,
                                double x, double y, double w, double h, double radius, bool visible) {
    if (slot >= SHL_OVERLAY_SLOTS) return;
    pthread_mutex_lock(&g_overlay_mu);
    HlOverlay *ov = &g_overlays[slot];
    ov->x = x; ov->y = y; ov->w = w; ov->h = h; ov->radius = radius;
    ov->visible = visible;
    if (rgba && img_w > 0 && img_h > 0) {
        if (ov->surf) { cairo_surface_destroy(ov->surf); ov->surf = NULL; }
        free(ov->bgra);
        size_t stride = (size_t)img_w * 4u;
        ov->bgra = (uint8_t *)malloc(stride * img_h);
        if (ov->bgra) {
            for (size_t i = 0; i < (size_t)img_w * img_h; i++) {
                uint8_t r = rgba[i * 4 + 0];
                uint8_t g = rgba[i * 4 + 1];
                uint8_t b = rgba[i * 4 + 2];
                uint8_t a = rgba[i * 4 + 3];
                ov->bgra[i * 4 + 0] = (uint8_t)((b * a + 127) / 255);
                ov->bgra[i * 4 + 1] = (uint8_t)((g * a + 127) / 255);
                ov->bgra[i * 4 + 2] = (uint8_t)((r * a + 127) / 255);
                ov->bgra[i * 4 + 3] = a;
            }
            ov->img_w = img_w;
            ov->img_h = img_h;
            ov->surf = cairo_image_surface_create_for_data(ov->bgra, CAIRO_FORMAT_ARGB32, (int)img_w, (int)img_h, (int)stride);
        }
    }
    pthread_mutex_unlock(&g_overlay_mu);
}

void studio_hl_clear_overlay(uint32_t slot) {
    if (slot >= SHL_OVERLAY_SLOTS) return;
    pthread_mutex_lock(&g_overlay_mu);
    HlOverlay *ov = &g_overlays[slot];
    ov->visible = false;
    if (ov->surf) { cairo_surface_destroy(ov->surf); ov->surf = NULL; }
    free(ov->bgra);
    ov->bgra = NULL;
    ov->img_w = 0; ov->img_h = 0;
    pthread_mutex_unlock(&g_overlay_mu);
}

uint64_t studio_hl_active_host(void) {
    pthread_mutex_lock(&g_mu);
    uint64_t h = g_active_host;
    pthread_mutex_unlock(&g_mu);
    return h;
}

void studio_hl_set_scale(float scale) {
    if (!(scale >= 1.0f && scale <= 4.0f)) return;
    pthread_mutex_lock(&g_mu);
    g_default_scale = scale;
    for (uint32_t i = 0; i < HL_MAX_WINDOWS; i++) {
        if (g_wins[i].live) {
            g_wins[i].scale = scale;
            g_wins[i].has_prev_frame = false;
        }
    }
    pthread_mutex_unlock(&g_mu);
}

void studio_hl_set_dark(bool dark) { atomic_store(&g_is_dark, dark); }
bool studio_hl_get_dark(void) { return atomic_load(&g_is_dark); }

// --- WindowHost 59-Function Implementation (`studio_hl_*`)

uint64_t studio_hl_capabilities(void) {
    return SHL_CAP_TRIS | SHL_CAP_ICONS | SHL_CAP_EXTERNAL_TEX | SHL_CAP_UI_SCALE | SHL_CAP_LAYER_OVERLAY;
}

uint64_t studio_hl_now_ns(void) {
    return hl_mono_ns();
}

uint64_t studio_hl_open(uint64_t w_pt, uint64_t h_pt, const uint8_t *title_ptr, uint64_t title_len, uint64_t kind) {
    (void)title_ptr; (void)title_len;
    pthread_mutex_lock(&g_mu);
    hl_init_ft_locked();
    uint32_t slot = HL_MAX_WINDOWS;
    for (uint32_t i = 0; i < HL_MAX_WINDOWS; i++) {
        if (!g_wins[i].live) { slot = i; break; }
    }
    if (slot == HL_MAX_WINDOWS) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    HlWindow *win = &g_wins[slot];
    memset(win, 0, sizeof(*win));
    pthread_mutex_init(&win->mu, NULL);
    win->wake_fds[0] = -1;
    win->wake_fds[1] = -1;
    if (pipe(win->wake_fds) == 0) {
        (void)fcntl(win->wake_fds[0], F_SETFL, O_NONBLOCK);
        (void)fcntl(win->wake_fds[1], F_SETFL, O_NONBLOCK);
        (void)fcntl(win->wake_fds[0], F_SETFD, FD_CLOEXEC);
        (void)fcntl(win->wake_fds[1], F_SETFD, FD_CLOEXEC);
    }
    win->live = true;
    win->handle = ((g_gen++) << 32) | (uint64_t)(slot + 1u);
    win->w_pt = (uint32_t)(w_pt > 0 ? w_pt : 1280uLL);
    win->h_pt = (uint32_t)(h_pt > 0 ? h_pt : 860uLL);
    win->scale = (kind & SHL_WINDOW_SCALE_1X) ? 1.0f : g_default_scale;
    win->ui_scale = 1.0f;
    win->light_theme = (kind & SHL_WINDOW_LIGHT) != 0uLL;
    win->visible = true;
    win->next_image_id = 1u;
    hl_init_builtin_faces(win);
    hl_ensure_surface(win);
    g_active_host = win->handle;

    // Queue initial resize + focus so ui.Scene receives exact logical viewport dimensions immediately.
    uint64_t now = hl_mono_ns();
    (void)hl_push_event_locked(win, (StudioHostEvent){
        .kind = SHL_EV_RESIZE, .mods = 0u,
        .a = (int32_t)(win->w_pt * 16u), .b = (int32_t)(win->h_pt * 16u), .t_ns = now
    });
    (void)hl_push_event_locked(win, (StudioHostEvent){
        .kind = SHL_EV_FOCUS, .mods = 0u, .a = 0, .b = 0, .t_ns = now
    });

    uint64_t h = win->handle;
    pthread_mutex_unlock(&g_mu);
    return h;
}

uint64_t studio_hl_close(uint64_t host) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    w->live = false;
    if (g_active_host == host) g_active_host = 0uLL;
    for (uint32_t i = 0; i < HL_MAX_WATCHES; i++) {
        if (g_watches[i].active && g_watches[i].host == host) g_watches[i].active = false;
    }
    if (w->surface) { cairo_surface_destroy(w->surface); w->surface = NULL; }
    free(w->patched_bgra); w->patched_bgra = NULL;
    free(w->clip_buf); w->clip_buf = NULL;
    for (uint32_t i = 0; i < HL_MAX_FACES; i++) {
        if (w->faces[i].shape) hb_font_destroy(w->faces[i].shape);
        if (w->faces[i].cr_face) cairo_font_face_destroy(w->faces[i].cr_face);
        if (w->faces[i].ft_face) FT_Done_Face(w->faces[i].ft_face);
    }
    for (uint32_t i = 0; i < HL_MAX_IMAGES; i++) {
        if (w->images[i].surf) cairo_surface_destroy(w->images[i].surf);
        free(w->images[i].bgra);
    }
    for (uint32_t i = 0; i <= SHL_MAX_EXTERNAL; i++) {
        if (w->external[i].surf) cairo_surface_destroy(w->external[i].surf);
        free(w->external[i].bgra);
    }
    if (w->wake_fds[0] >= 0) close(w->wake_fds[0]);
    if (w->wake_fds[1] >= 0) close(w->wake_fds[1]);
    pthread_mutex_destroy(&w->mu);
    memset(w, 0, sizeof(*w));
    pthread_mutex_unlock(&g_mu);
    return 0uLL;
}

uint64_t studio_hl_adopt(uint64_t host) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    pthread_mutex_lock(&w->mu);
    w->head = w->tail = 0u;
    uint64_t now = hl_mono_ns();
    (void)hl_push_event_locked(w, (StudioHostEvent){ .kind = SHL_EV_RESIZE, .mods = 0u, .a = (int32_t)(w->w_pt * 16u), .b = (int32_t)(w->h_pt * 16u), .t_ns = now });
    (void)hl_push_event_locked(w, (StudioHostEvent){ .kind = SHL_EV_FOCUS, .mods = 0u, .a = 0, .b = 0, .t_ns = now });
    pthread_mutex_unlock(&w->mu);
    pthread_mutex_unlock(&g_mu);
    return host;
}

uint64_t studio_hl_set_visible(uint64_t host, uint64_t visible) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) w->visible = visible != 0uLL;
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

uint64_t studio_hl_set_title(uint64_t host, const uint8_t *t, uint64_t tl) {
    (void)t; (void)tl;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

uint64_t studio_hl_set_theme(uint64_t host, uint64_t light) {
    if (light > 1uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) w->light_theme = (light == 1uLL);
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

uint64_t studio_hl_set_window_level(uint64_t host, uint64_t level) { (void)host; (void)level; return 1uLL; }

void studio_hl_set_logical_size(uint64_t host, uint32_t w_pt, uint32_t h_pt) {
    if (w_pt == 0u || h_pt == 0u) return;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w && (w->w_pt != w_pt || w->h_pt != h_pt)) {
        w->w_pt = w_pt;
        w->h_pt = h_pt;
        hl_ensure_surface(w);
        pthread_mutex_lock(&w->mu);
        (void)hl_push_event_locked(w, (StudioHostEvent){
            .kind = SHL_EV_RESIZE, .mods = 0u,
            .a = (int32_t)(w_pt * 16u), .b = (int32_t)(h_pt * 16u), .t_ns = hl_mono_ns()
        });
        pthread_mutex_unlock(&w->mu);
    }
    pthread_mutex_unlock(&g_mu);
}

uint64_t studio_hl_set_min_size(uint64_t host, float min_w, float min_h) { (void)host; (void)min_w; (void)min_h; return 1uLL; }
uint64_t studio_hl_set_cursor(uint64_t host, uint32_t kind) { (void)host; (void)kind; return 1uLL; }
uint64_t studio_hl_set_overlay_hits(uint64_t host, const StudioClipRect *r, uint64_t rl, uint64_t bl) {
    (void)host; (void)r;
    return bl <= rl ? 1uLL : 0uLL;
}
uint64_t studio_hl_toggle_fullscreen(uint64_t host) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) w->fullscreen = !w->fullscreen;
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

uint64_t studio_hl_post_event(uint64_t host, uint64_t kind, uint64_t mods, int64_t a, int64_t b) {
    // Wheel events carry deltas. The preceding move supplied their position.
    static _Thread_local float x, y;
    if (kind == SHL_EV_MOVE || kind == SHL_EV_DOWN || kind == SHL_EV_UP) {
        x = (float)a / 16.0f;
        y = (float)b / 16.0f;
    }
    if ((kind == SHL_EV_DOWN || kind == SHL_EV_SCROLL) &&
        studio_linux_made_pointer((uint32_t)kind, x, y, (float)a / 16.0f, (float)b / 16.0f)) return 1uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    pthread_mutex_lock(&w->mu);
    bool ok = hl_push_event_locked(w, (StudioHostEvent){
        .kind = (uint32_t)kind, .mods = (uint32_t)mods, .a = (int32_t)a, .b = (int32_t)b, .t_ns = hl_mono_ns()
    });
    pthread_mutex_unlock(&w->mu);
    pthread_mutex_unlock(&g_mu);
    return ok ? 1uLL : 0uLL;
}

static uint64_t hl_drain_inbox(HlWindow *w, StudioHostEvent *ev_ptr, uint64_t ev_len) {
    uint64_t got = 0uLL;
    pthread_mutex_lock(&w->mu);
    while (got < ev_len && w->head != w->tail) {
        ev_ptr[got++] = w->inbox[w->head];
        w->head = (w->head + 1u) % HL_INBOX_CAP;
    }
    if (got < ev_len && w->quit_pending) {
        ev_ptr[got++] = (StudioHostEvent){
            .kind = SHL_EV_QUIT, .mods = w->quit_mods, .a = 0, .b = 0, .t_ns = w->quit_ns
        };
        w->quit_pending = false;
        w->quit_mods = 0u;
    }
    pthread_mutex_unlock(&w->mu);
    return got;
}

uint64_t studio_hl_poll_ns(uint64_t host, uint64_t wait_ns, StudioHostEvent *ev_ptr, uint64_t ev_len) {
    if (!ev_ptr || ev_len == 0uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }

    uint64_t got = hl_drain_inbox(w, ev_ptr, ev_len);
    if (got > 0uLL) { pthread_mutex_unlock(&g_mu); return got; }

    // Collect wake pipe + armed watch fds
    struct pollfd pfds[HL_MAX_WATCHES + 1u];
    uint32_t watch_idx[HL_MAX_WATCHES + 1u];
    nfds_t nfds = 0;
    if (w->wake_fds[0] >= 0) {
        pfds[nfds].fd = w->wake_fds[0];
        pfds[nfds].events = POLLIN;
        pfds[nfds].revents = 0;
        watch_idx[nfds] = HL_MAX_WATCHES;
        nfds++;
    }
    for (uint32_t i = 0; i < HL_MAX_WATCHES; i++) {
        if (g_watches[i].active && g_watches[i].host == host && g_watches[i].armed && g_watches[i].fd >= 0) {
            pfds[nfds].fd = g_watches[i].fd;
            pfds[nfds].events = POLLIN;
            pfds[nfds].revents = 0;
            watch_idx[nfds] = i;
            nfds++;
        }
    }
    int wake_read_fd = w->wake_fds[0];
    pthread_mutex_unlock(&g_mu);

    if (wait_ns > 2000000000ull) wait_ns = 2000000000ull;
    struct timespec timeout = { .tv_sec = wait_ns / 1000000000ull, .tv_nsec = wait_ns % 1000000000ull };
    if (nfds > 0) {
        int rc = ppoll(pfds, nfds, &timeout, NULL);
        if (rc > 0) {
            pthread_mutex_lock(&g_mu);
            HlWindow *w2 = hl_get_win_locked(host);
            if (w2) {
                for (nfds_t k = 0; k < nfds; k++) {
                    if ((pfds[k].revents & (POLLIN | POLLHUP | POLLERR)) == 0) continue;
                    if (watch_idx[k] == HL_MAX_WATCHES) {
                        uint8_t sink[64];
                        while (read(wake_read_fd, sink, sizeof(sink)) > 0) {}
                    } else {
                        uint32_t wi = watch_idx[k];
                        if (g_watches[wi].active && g_watches[wi].armed) {
                            g_watches[wi].armed = false;
                            pthread_mutex_lock(&w2->mu);
                            (void)hl_push_event_locked(w2, (StudioHostEvent){
                                .kind = g_watches[wi].event_kind, .mods = 0u,
                                .a = g_watches[wi].fd, .b = 0, .t_ns = hl_mono_ns()
                            });
                            pthread_mutex_unlock(&w2->mu);
                        }
                    }
                }
                got = hl_drain_inbox(w2, ev_ptr, ev_len);
            }
            pthread_mutex_unlock(&g_mu);
        }
    } else if (wait_ns > 0) {
        (void)ppoll(NULL, 0, &timeout, NULL);
    }
    return got;
}

uint64_t studio_hl_poll(uint64_t host, uint64_t wait_ms, StudioHostEvent *ev_ptr, uint64_t ev_len) {
    return studio_hl_poll_ns(host, (wait_ms > 2000 ? 2000 : wait_ms) * 1000000ull, ev_ptr, ev_len);
}

uint64_t studio_hl_poll_live(uint64_t host, uint64_t wait_ms, StudioHostEvent *ev_ptr, uint64_t ev_len,
                             StudioLiveEventFn on_live, uint64_t ctx) {
    (void)on_live; (void)ctx;
    return studio_hl_poll(host, wait_ms, ev_ptr, ev_len);
}

void studio_hl_wait(uint64_t wait_ms) {
    if (wait_ms == 0uLL) return;
    int ms = wait_ms > 2000uLL ? 2000 : (int)wait_ms;
    (void)poll(NULL, 0, ms);
}

static void hl_draw_layer(
    cairo_t *cr, HlWindow *w, bool overlay,
    const StudioQuadInst *quads, uint64_t ql,
    const StudioTriInst *tris, uint64_t tl,
    const StudioIconRun *icons, uint64_t icl,
    const StudioTextRun *runs, uint64_t rl,
    const uint8_t *text_bytes, uint64_t tbl,
    const StudioStrokeInst *strokes, uint64_t stl,
    const StudioImageInst *images, uint64_t iml,
    const StudioClipRect *clips, uint32_t cll
) {
    uint32_t bmask[8] = {0};
    for (uint64_t i = 0; i < ql; i++) {
        if (((quads[i].flags & SHL_FLAG_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_quad_band(&quads[i]));
    }
    for (uint64_t i = 0; i < tl; i++) {
        if (((tris[i].meta[1] & SHL_FLAG_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_tri_band(&tris[i]));
    }
    for (uint64_t i = 0; i < iml; i++) {
        if (((images[i].flags & SHL_FLAG_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_img_band(&images[i]));
    }
    for (uint64_t i = 0; i < stl; i++) {
        if (((strokes[i].meta[2] & SHL_STROKE_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_stroke_band(&strokes[i]));
    }
    for (uint64_t i = 0; i < icl; i++) {
        if (((icons[i].kind & SHL_ICON_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_icon_band(&icons[i]));
    }
    for (uint64_t i = 0; i < rl; i++) {
        if (((runs[i].align & SHL_RUN_OVERLAY) != 0u) == overlay) hl_mask_set(bmask, hl_run_band(&runs[i]));
    }

    for (uint32_t band = 0u; band <= 255u; band++) {
        if (!hl_mask_has(bmask, band)) continue;
        for (uint64_t i = 0; i < ql; i++) {
            if (((quads[i].flags & SHL_FLAG_OVERLAY) != 0u) == overlay && hl_quad_band(&quads[i]) == band) {
                hl_draw_quad(cr, &quads[i], clips, cll);
            }
        }
        for (uint64_t i = 0; i < tl; i++) {
            if (((tris[i].meta[1] & SHL_FLAG_OVERLAY) != 0u) == overlay && hl_tri_band(&tris[i]) == band) {
                hl_draw_tri(cr, &tris[i], clips, cll);
            }
        }
        for (uint64_t i = 0; i < iml; i++) {
            if (((images[i].flags & SHL_FLAG_OVERLAY) != 0u) == overlay && hl_img_band(&images[i]) == band) {
                hl_draw_image(cr, w, &images[i], clips, cll);
            }
        }
        for (uint64_t i = 0; i < stl; i++) {
            if (((strokes[i].meta[2] & SHL_STROKE_OVERLAY) != 0u) == overlay && hl_stroke_band(&strokes[i]) == band) {
                hl_draw_stroke(cr, &strokes[i], clips, cll);
            }
        }
        for (uint64_t i = 0; i < icl; i++) {
            if (((icons[i].kind & SHL_ICON_OVERLAY) != 0u) == overlay && hl_icon_band(&icons[i]) == band) {
                hl_draw_icon_run_locked(cr, w, &icons[i], text_bytes, tbl, clips, cll);
            }
        }
        for (uint64_t i = 0; i < rl; i++) {
            if (((runs[i].align & SHL_RUN_OVERLAY) != 0u) == overlay && hl_run_band(&runs[i]) == band) {
                hl_draw_text_run_locked(cr, w, &runs[i], text_bytes, tbl, clips, cll);
            }
        }
    }
}

// A square, opaque first rectangle in layer zero paints every backing
// pixel. A clip, a rounded corner or a fractional edge requires a clear.
static bool hl_covers_surface(const HlWindow *w, const StudioQuadInst *q) {
    if (q->flags || q->kind != SHL_QUAD_RECT || q->fill[3] != 1 ||
        q->rect[0] != 0 || q->rect[1] != 0 ||
        (double)q->rect[2] * w->scale != w->surf_w ||
        (double)q->rect[3] * w->scale != w->surf_h) return false;
    for (int i = 0; i < 4; ++i) if (q->radii[i] != 0 || q->clip[i] != 0) return false;
    return true;
}

uint64_t studio_hl_paint(
    uint64_t host,
    const StudioQuadInst *quads, uint64_t ql,
    const StudioTriInst *tris, uint64_t tl,
    const StudioIconRun *icons, uint64_t icl,
    const StudioTextRun *runs, uint64_t rl,
    const uint8_t *text_bytes, uint64_t tbl,
    const StudioStrokeInst *strokes, uint64_t stl,
    const StudioImageInst *images, uint64_t iml,
    const StudioClipRect *clips, uint64_t cll,
    uint8_t *target, uint64_t cap
) {
    uint64_t t0 = hl_mono_ns();
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    hl_ensure_surface(w);
    if (!w->surface || cairo_surface_status(w->surface) != CAIRO_STATUS_SUCCESS) {
        pthread_mutex_unlock(&g_mu);
        return 0uLL;
    }

    // Rex lends its initialized pixel buffer to this call only. No Cairo
    // object referring to it may survive the return to Blood.
    cairo_surface_t *surface = w->surface;
    if (cap) {
        int stride = cairo_format_stride_for_width(CAIRO_FORMAT_ARGB32, (int)w->surf_w);
        if (!target || (uintptr_t)target % 4 || stride <= 0 ||
            (uint32_t)stride != w->surf_w * 4 || (uint64_t)stride * w->surf_h != cap) {
            pthread_mutex_unlock(&g_mu);
            return 0;
        }
        surface = cairo_image_surface_create_for_data(target, CAIRO_FORMAT_ARGB32,
            (int)w->surf_w, (int)w->surf_h, stride);
        if (cairo_surface_status(surface) != CAIRO_STATUS_SUCCESS) {
            cairo_surface_destroy(surface);
            pthread_mutex_unlock(&g_mu);
            return 0;
        }
    }
    cairo_t *cr = cairo_create(surface);
    if (!cap || !ql || !hl_covers_surface(w, quads)) {
        cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE);
        if (w->light_theme) cairo_set_source_rgba(cr, 0.957, 0.961, 0.969, 1.0);
        else cairo_set_source_rgba(cr, 0.043, 0.047, 0.055, 1.0);
        cairo_paint(cr);
        cairo_set_operator(cr, CAIRO_OPERATOR_OVER);
    }
    cairo_scale(cr, (double)w->scale, (double)w->scale);

    uint32_t cn = cll > HL_MAX_CLIPS ? HL_MAX_CLIPS : (uint32_t)cll;
    hl_draw_layer(cr, w, false, quads, ql, tris, tl, icons, icl, runs, rl, text_bytes, tbl, strokes, stl, images, iml, clips, cn);
    hl_composite_overlays(cr);
    hl_draw_layer(cr, w, true, quads, ql, tris, tl, icons, icl, runs, rl, text_bytes, tbl, strokes, stl, images, iml, clips, cn);
    bool ok = cairo_status(cr) == CAIRO_STATUS_SUCCESS;
    cairo_destroy(cr);
    cairo_surface_flush(surface);
    w->borrowed_frame = cap != 0;
    if (cap) {
        w->has_prev_frame = false;
        cairo_surface_destroy(surface);
    } else {
        hl_update_dirty_cache(w, w->band_h_px ? w->band_h_px : 16u);
    }
    pthread_mutex_unlock(&g_mu);
    if (!ok) return 0;
    uint64_t us = (hl_mono_ns() - t0) / 1000uLL;
    return us > 0uLL ? us : 1uLL;
}

// Keep the WindowHost ABI for non-terminal callers.
uint64_t studio_hl_present_frame(
    uint64_t host,
    const StudioQuadInst *quads, uint64_t ql,
    const StudioTriInst *tris, uint64_t tl,
    const StudioIconRun *icons, uint64_t icl,
    const StudioTextRun *runs, uint64_t rl,
    const uint8_t *text_bytes, uint64_t tbl,
    const StudioStrokeInst *strokes, uint64_t stl,
    const StudioImageInst *images, uint64_t iml,
    const StudioClipRect *clips, uint64_t cll,
    uint64_t flags,
    uint64_t sidebar_w_milli
) {
    (void)flags; (void)sidebar_w_milli;
    return studio_hl_paint(host, quads, ql, tris, tl, icons, icl, runs, rl, text_bytes, tbl,
                           strokes, stl, images, iml, clips, cll, NULL, 0);
}

uint64_t studio_hl_gpu_fence(uint64_t host, uint64_t token) { (void)host; (void)token; return 0uLL; }

uint64_t studio_hl_font(uint64_t host, uint64_t face, const uint8_t *spec, uint64_t spec_len, uint64_t weight) {
    if (face >= HL_MAX_FACES || !spec || spec_len == 0uLL || spec_len >= 512uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    hl_init_ft_locked();
    char sbuf[512];
    memcpy(sbuf, spec, spec_len);
    sbuf[spec_len] = '\0';
    bool ok = false;
    if (access(sbuf, R_OK) == 0) {
        ok = hl_load_face_file(&w->faces[face], sbuf);
    } else {
        char path[512];
        if (hl_resolve_fc(sbuf, (uint32_t)weight, path, sizeof(path))) {
            ok = hl_load_face_file(&w->faces[face], path);
        }
    }
    pthread_mutex_unlock(&g_mu);
    return ok ? 1uLL : 0uLL;
}

// One read per window. Blood's TextSystem is pure, so it receives face
// advances in ems before layout instead of calling C from every word.
void studio_hl_advances(uint64_t host, float *out, uint64_t count) {
    if (!out) return;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    for (uint64_t slot = 0; slot < count / 256; ++slot) {
        HlFace *face = hl_pick_face(w, (uint32_t)slot);
        if (!face || !face->ft_face) continue;
        FT_Face f = face->ft_face;
        for (unsigned cp = 32; cp < 256; ++cp) {
            FT_UInt glyph = FT_Get_Char_Index(f, cp);
            if (glyph && f->units_per_EM && !FT_Load_Glyph(f, glyph, FT_LOAD_NO_SCALE | FT_LOAD_NO_HINTING))
                out[slot * 256u + cp] = (float)f->glyph->advance.x / (float)f->units_per_EM;
        }
    }
    pthread_mutex_unlock(&g_mu);
}

float studio_hl_measure_text(uint64_t host, const uint8_t *text, uint64_t text_len,
                             float size_pt, uint64_t weight, const uint8_t *family, uint64_t family_len) {
    (void)family; (void)family_len;
    if (!text || text_len == 0uLL || !(size_pt > 0.0f)) return 0.0f;
    pthread_mutex_lock(&g_mu);
    hl_init_ft_locked();
    HlWindow *w = hl_get_win_locked(host);
    HlFace *face = hl_pick_face(w, (uint32_t)weight);
    float width = hl_shape_width_locked(face, text, text_len, size_pt);
    pthread_mutex_unlock(&g_mu);
    return width;
}

uint64_t studio_hl_font_metrics(uint64_t host, float size_pt, uint64_t face, float *out, uint64_t out_len) {
    if (!out || out_len < 4uLL || !(size_pt > 0.0f)) return 0uLL;
    pthread_mutex_lock(&g_mu);
    hl_init_ft_locked();
    HlWindow *w = hl_get_win_locked(host);
    HlFace *f = hl_pick_face(w, (uint32_t)face);
    hl_get_ft_metrics(f, size_pt, out);
    pthread_mutex_unlock(&g_mu);
    return 4uLL;
}

uint64_t studio_hl_field_offsets(uint64_t host, const uint8_t *text, uint64_t text_len, float size_pt,
                                 uint64_t face, const uint64_t *bytes, uint64_t bytes_len, float *out, uint64_t out_len) {
    if (!bytes || !out || bytes_len == 0uLL) return 0uLL;
    uint64_t n = bytes_len < out_len ? bytes_len : out_len;
    pthread_mutex_lock(&g_mu);
    hl_init_ft_locked();
    HlWindow *w = hl_get_win_locked(host);
    HlFace *f = hl_pick_face(w, (uint32_t)face);
    for (uint64_t i = 0; i < n; i++) {
        uint64_t b = bytes[i] > text_len ? text_len : bytes[i];
        out[i] = (b == 0uLL || !text) ? 0.0f : hl_shape_width_locked(f, text, b, size_pt);
    }
    pthread_mutex_unlock(&g_mu);
    return n;
}

uint64_t studio_hl_clipboard_read(uint64_t host, uint8_t *out, uint64_t out_len) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w || !w->clip_buf || w->clip_len == 0) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    uint64_t n = w->clip_len < out_len ? (uint64_t)w->clip_len : out_len;
    if (out && n > 0uLL) memcpy(out, w->clip_buf, n);
    pthread_mutex_unlock(&g_mu);
    return n;
}

uint64_t studio_hl_clipboard_write(uint64_t host, const uint8_t *text, uint64_t text_len) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    free(w->clip_buf);
    w->clip_buf = NULL;
    w->clip_len = 0;
    if (text && text_len > 0uLL) {
        w->clip_buf = (uint8_t *)malloc(text_len);
        if (w->clip_buf) { memcpy(w->clip_buf, text, text_len); w->clip_len = text_len; }
    }
    pthread_mutex_unlock(&g_mu);
    return 1uLL;
}

static bool hl_fill_image_rgba(HlImage *dst, const uint8_t *rgba, uint64_t rgba_len, uint32_t w, uint32_t h, bool is_bgra) {
    if (!rgba || w == 0u || h == 0u) return false;
    uint64_t need = (uint64_t)w * (uint64_t)h * 4uLL;
    if (rgba_len < need) return false;
    bool reuse = (dst->surf != NULL && dst->bgra != NULL && dst->w == w && dst->h == h);
    uint8_t *bgra = reuse ? dst->bgra : (uint8_t *)malloc(need);
    if (!bgra) return false;
    uint64_t px_count = (uint64_t)w * h;
    for (uint64_t i = 0; i < px_count; i++) {
        uint8_t r = is_bgra ? rgba[i * 4 + 2] : rgba[i * 4 + 0];
        uint8_t g = rgba[i * 4 + 1];
        uint8_t b = is_bgra ? rgba[i * 4 + 0] : rgba[i * 4 + 2];
        uint8_t a = rgba[i * 4 + 3];
        if (a == 255u) {
            bgra[i * 4 + 0] = b;
            bgra[i * 4 + 1] = g;
            bgra[i * 4 + 2] = r;
            bgra[i * 4 + 3] = 255u;
        } else {
            bgra[i * 4 + 0] = (uint8_t)((b * a + 127) / 255);
            bgra[i * 4 + 1] = (uint8_t)((g * a + 127) / 255);
            bgra[i * 4 + 2] = (uint8_t)((r * a + 127) / 255);
            bgra[i * 4 + 3] = a;
        }
    }
    if (reuse) {
        cairo_surface_mark_dirty(dst->surf);
        return true;
    }
    if (dst->surf) cairo_surface_destroy(dst->surf);
    free(dst->bgra);
    dst->bgra = bgra;
    dst->w = w;
    dst->h = h;
    dst->surf = cairo_image_surface_create_for_data(bgra, CAIRO_FORMAT_ARGB32, (int)w, (int)h, (int)(w * 4u));
    return dst->surf != NULL;
}

uint64_t studio_hl_image(uint64_t host, uint64_t id, const uint8_t *rgba, uint64_t rgba_len, uint64_t iw, uint64_t ih) {
    if (iw == 0uLL || ih == 0uLL || iw > 16384uLL || ih > 16384uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    HlImage *slot = NULL;
    if (id != 0uLL) {
        for (uint32_t i = 0; i < HL_MAX_IMAGES; i++) {
            if (w->images[i].id == (uint32_t)id) { slot = &w->images[i]; break; }
        }
    }
    if (!slot) {
        for (uint32_t i = 0; i < HL_MAX_IMAGES; i++) {
            if (w->images[i].id == 0u) { slot = &w->images[i]; break; }
        }
    }
    if (!slot) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    uint32_t assigned = (id != 0uLL) ? (uint32_t)id : w->next_image_id++;
    if (assigned == 0u) assigned = w->next_image_id++;
    if (!hl_fill_image_rgba(slot, rgba, rgba_len, (uint32_t)iw, (uint32_t)ih, false)) {
        pthread_mutex_unlock(&g_mu);
        return 0uLL;
    }
    slot->id = assigned;
    pthread_mutex_unlock(&g_mu);
    return (uint64_t)assigned;
}

uint64_t studio_hl_image_release(uint64_t host, uint64_t id) {
    if (id == 0uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) {
        for (uint32_t i = 0; i < HL_MAX_IMAGES; i++) {
            if (w->images[i].id == (uint32_t)id) {
                if (w->images[i].surf) cairo_surface_destroy(w->images[i].surf);
                free(w->images[i].bgra);
                memset(&w->images[i], 0, sizeof(w->images[i]));
                break;
            }
        }
    }
    pthread_mutex_unlock(&g_mu);
    return 1uLL;
}

uint64_t studio_hl_upload_external(uint64_t host, uint64_t slot, const uint8_t *pixels, uint64_t pixels_len,
                                   uint64_t iw, uint64_t ih, uint64_t row_bytes, uint64_t order) {
    (void)row_bytes;
    if (slot == 0uLL || slot > SHL_MAX_EXTERNAL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    bool ok = false;
    if (w) {
        ok = hl_fill_image_rgba(&w->external[slot], pixels, pixels_len, (uint32_t)iw, (uint32_t)ih, order == 1uLL);
    }
    pthread_mutex_unlock(&g_mu);
    return ok ? 1uLL : 0uLL;
}

uint64_t studio_hl_clear_external(uint64_t host, uint64_t slot) {
    if (slot == 0uLL || slot > SHL_MAX_EXTERNAL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) {
        if (w->external[slot].surf) cairo_surface_destroy(w->external[slot].surf);
        free(w->external[slot].bgra);
        memset(&w->external[slot], 0, sizeof(w->external[slot]));
    }
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

uint64_t studio_hl_screenshot(uint64_t host, const uint8_t *path, uint64_t path_len) {
    if (!path || path_len == 0uLL || path_len >= 4096uLL) return 0uLL;
    if (memchr(path, 0, path_len) != NULL) return 0uLL;
    char cpath[4096];
    memcpy(cpath, path, path_len);
    cpath[path_len] = '\0';
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    bool ok = false;
    if (w && w->surface && !w->borrowed_frame) {
        cairo_surface_flush(w->surface);
        ok = (cairo_surface_write_to_png(w->surface, cpath) == CAIRO_STATUS_SUCCESS);
    }
    pthread_mutex_unlock(&g_mu);
    return ok ? 1uLL : 0uLL;
}

uint64_t studio_hl_read_pixels(uint64_t host, uint8_t *dst, uint64_t dst_cap) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w || !w->surface) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    if (!dst_cap) hl_ensure_surface(w);
    uint32_t pw = w->surf_w, ph = w->surf_h;
    if (dst_cap == 0uLL) {
        pthread_mutex_unlock(&g_mu);
        return ((uint64_t)pw << 32) | (uint64_t)ph;
    }
    uint64_t row_bytes = (uint64_t)pw * 4uLL;
    uint64_t total = row_bytes * (uint64_t)ph;
    if (w->borrowed_frame || !dst || dst_cap < total) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    cairo_surface_flush(w->surface);
    const uint8_t *src = cairo_image_surface_get_data(w->surface);
    uint32_t stride = (uint32_t)cairo_image_surface_get_stride(w->surface);
    if (stride == row_bytes) {
        memcpy(dst, src, total);
    } else {
        for (uint32_t y = 0; y < ph; y++) {
            memcpy(dst + (size_t)y * row_bytes, src + (size_t)y * stride, row_bytes);
        }
    }
    pthread_mutex_unlock(&g_mu);
    return total;
}

uint64_t studio_hl_window_display(uint64_t host, StudioDisplayMetrics *out, uint64_t out_len) {
    if (!out || out_len == 0uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    float fw = w ? (float)w->w_pt : 1280.0f;
    float fh = w ? (float)w->h_pt : 860.0f;
    float sc = w ? w->scale : g_default_scale;
    pthread_mutex_unlock(&g_mu);
    memset(out, 0, sizeof(*out));
    out->frame = (studio_f32x4){ 0.0f, 0.0f, fw, fh };
    out->visible = (studio_f32x4){ 0.0f, 0.0f, fw, fh };
    out->safe_insets = (studio_f32x4){ 0.0f, 0.0f, 0.0f, 0.0f };
    out->scale = sc;
    out->flags = 2u | 4u; // PRIMARY | TOP_LEFT_ORIGIN
    return 1uLL;
}

uint64_t studio_hl_display_at_pointer(uint64_t host, StudioDisplayMetrics *out, uint64_t out_len) {
    return studio_hl_window_display(host, out, out_len);
}

uint64_t studio_hl_set_ui_scale(uint64_t host, uint64_t scale_milli) {
    if (scale_milli < 750uLL || scale_milli > 1600uLL) return 0uLL;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (w) w->ui_scale = (float)scale_milli / 1000.0f;
    pthread_mutex_unlock(&g_mu);
    return w ? 1uLL : 0uLL;
}

float studio_hl_ui_scale(uint64_t host) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    float s = w ? w->ui_scale : 1.0f;
    pthread_mutex_unlock(&g_mu);
    return s;
}

uint64_t studio_hl_watch_fd(uint64_t host, int32_t fd, uint32_t event_kind) {
    if (host == 0uLL || fd < 0) return 0uLL;
    pthread_mutex_lock(&g_mu);
    if (!hl_get_win_locked(host)) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    for (uint32_t i = 0; i < HL_MAX_WATCHES; i++) {
        if (!g_watches[i].active) {
            uint64_t wid = ((g_watch_gen++) << 32) | (uint64_t)(i + 1u);
            g_watches[i] = (HlWatch){ .id = wid, .host = host, .fd = fd, .event_kind = event_kind, .armed = true, .active = true };
            pthread_mutex_unlock(&g_mu);
            return wid;
        }
    }
    pthread_mutex_unlock(&g_mu);
    return 0uLL;
}

uint64_t studio_hl_rearm_fd(uint64_t watch) {
    if (watch == 0uLL) return 0uLL;
    uint32_t idx = (uint32_t)((watch & 0xFFFFFFFFuLL) - 1uLL);
    if (idx >= HL_MAX_WATCHES) return 0uLL;
    pthread_mutex_lock(&g_mu);
    bool ok = false;
    if (g_watches[idx].active && g_watches[idx].id == watch) {
        g_watches[idx].armed = true;
        ok = true;
    }
    pthread_mutex_unlock(&g_mu);
    return ok ? 1uLL : 0uLL;
}

uint64_t studio_hl_unwatch_fd(uint64_t watch) {
    if (watch == 0uLL) return 0uLL;
    uint32_t idx = (uint32_t)((watch & 0xFFFFFFFFuLL) - 1uLL);
    if (idx >= HL_MAX_WATCHES) return 0uLL;
    pthread_mutex_lock(&g_mu);
    if (g_watches[idx].active && g_watches[idx].id == watch) {
        g_watches[idx].active = false;
    }
    pthread_mutex_unlock(&g_mu);
    return 1uLL;
}

// --- Dirty-band query & 0-bad-pixel parity verifier

uint64_t studio_hl_dirty_bands(uint64_t host, uint32_t band_h_px, uint32_t *out_bands, uint64_t cap) {
    if (band_h_px == 0u) band_h_px = 16u;
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w || !w->surface) { pthread_mutex_unlock(&g_mu); return 0uLL; }
    cairo_surface_flush(w->surface);
    const uint8_t *cur = cairo_image_surface_get_data(w->surface);
    uint32_t ph = w->surf_h;
    uint32_t stride = (uint32_t)cairo_image_surface_get_stride(w->surface);
    uint32_t bands = ph / band_h_px + (ph % band_h_px != 0);
    uint64_t count = 0uLL;
    for (uint32_t b = 0; b < bands; b++) {
        uint32_t y0 = b * band_h_px;
        uint32_t y1 = y0 + band_h_px;
        if (y1 > ph) y1 = ph;
        size_t off = (size_t)y0 * stride;
        bool dirty = !w->has_prev_frame || w->band_h_px != band_h_px ||
            memcmp(cur + off, w->patched_bgra + off, (size_t)(y1 - y0) * stride);
        if (dirty) {
            if (out_bands && count < cap) out_bands[count] = b;
            count++;
        }
    }
    pthread_mutex_unlock(&g_mu);
    return count;
}

// Returns number of differing pixels between the dirty-band-patched framebuffer and the full redraw.
// Must be 0 for every transition.
uint64_t studio_hl_dirty_patch_diff(uint64_t host, uint32_t band_h_px) {
    pthread_mutex_lock(&g_mu);
    HlWindow *w = hl_get_win_locked(host);
    if (!w || !w->surface || w->borrowed_frame) { pthread_mutex_unlock(&g_mu); return UINT64_MAX; }
    if (band_h_px > 0u && w->band_h_px != band_h_px) {
        hl_update_dirty_cache(w, band_h_px);
    }
    if (!w->has_prev_frame || !w->patched_bgra) { pthread_mutex_unlock(&g_mu); return UINT64_MAX; }
    cairo_surface_flush(w->surface);
    const uint8_t *cur = cairo_image_surface_get_data(w->surface);
    uint32_t stride = (uint32_t)cairo_image_surface_get_stride(w->surface);
    uint64_t bad = 0uLL;
    for (uint32_t y = 0; y < w->surf_h; y++) {
        const uint8_t *a = cur + (size_t)y * stride;
        const uint8_t *b = w->patched_bgra + (size_t)y * stride;
        for (uint32_t x = 0; x < w->surf_w; x++) {
            size_t o = (size_t)x * 4u;
            if (a[o] != b[o] || a[o+1] != b[o+1] || a[o+2] != b[o+2] || a[o+3] != b[o+3]) bad++;
        }
    }
    pthread_mutex_unlock(&g_mu);
    return bad;
}
