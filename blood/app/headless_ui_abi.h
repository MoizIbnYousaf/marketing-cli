// Shared C ABI header for Marketing Studio's headless Linux pixel renderer (headless_ui.c)
// and Linux platform views (linux_views.c). Struct layouts and constants match pkg/ui's
// mac/ui_types.h and ui_host_abi_gen.h byte-for-byte, verified with _Static_assert.
#ifndef STUDIO_HEADLESS_UI_ABI_H
#define STUDIO_HEADLESS_UI_ABI_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#if defined(__clang__)
typedef float studio_f32x4 __attribute__((ext_vector_type(4)));
typedef float studio_f32x2 __attribute__((ext_vector_type(2)));
typedef uint32_t studio_u32x4 __attribute__((ext_vector_type(4)));
typedef _Float16 studio_f16x4 __attribute__((ext_vector_type(4)));
typedef _Float16 studio_f16x2 __attribute__((ext_vector_type(2)));
#elif defined(__GNUC__)
typedef float studio_f32x4 __attribute__((vector_size(16)));
typedef float studio_f32x2 __attribute__((vector_size(8)));
typedef uint32_t studio_u32x4 __attribute__((vector_size(16)));
#ifdef __FLT16_MANT_DIG__
typedef _Float16 studio_f16x4 __attribute__((vector_size(8)));
typedef _Float16 studio_f16x2 __attribute__((vector_size(4)));
#else
typedef uint16_t studio_f16x4 __attribute__((vector_size(8)));
typedef uint16_t studio_f16x2 __attribute__((vector_size(4)));
#endif
#else
#error "headless_ui requires Clang or GCC vector ABI"
#endif

typedef struct StudioQuadInst {
    studio_f32x4 rect;
    studio_f32x4 clip;
    uint32_t kind;
    uint32_t flags;
    studio_f16x4 radii;
    studio_f16x4 border;
    studio_f16x4 fill;
    studio_f16x4 second_ink;
    studio_f16x4 shadow;
} StudioQuadInst;
_Static_assert(sizeof(StudioQuadInst) == 80, "StudioQuadInst size");

typedef struct StudioStrokeInst {
    studio_f32x4 ctrl;
    studio_f32x4 end_w;
    studio_f16x4 arc;
    studio_f16x4 ink;
    studio_u32x4 meta;
} StudioStrokeInst;
_Static_assert(sizeof(StudioStrokeInst) == 64, "StudioStrokeInst size");

typedef struct StudioTriInst {
    studio_f32x2 a;
    studio_f32x2 b;
    studio_f32x2 c;
    studio_f16x4 ink_a;
    studio_f16x4 ink_b;
    studio_f16x4 ink_c;
    studio_u32x4 meta;
} StudioTriInst;
_Static_assert(sizeof(StudioTriInst) == 64, "StudioTriInst size");

typedef struct StudioImageInst {
    studio_f32x4 rect;
    studio_f32x4 clip;
    studio_f32x4 uv;
    studio_f16x4 tint;
    uint32_t image;
    uint32_t flags;
} StudioImageInst;
_Static_assert(sizeof(StudioImageInst) == 64, "StudioImageInst size");

// `size_milli` of a text or an icon is its size in points times this (pkg/ui, gpu/abi.blood). The layout
// says nothing when it changes, so a test draws a word and measures it.
#define STUDIO_SIZE_STEPS 64.0f

typedef struct StudioTextRun {
    studio_f32x4 rect;
    studio_f32x4 clip;
    uint32_t byte_off;
    uint32_t byte_len;
    uint16_t size_milli;
    uint8_t face;
    uint8_t align;
    uint8_t rgba[4];
    studio_f32x2 shift;
    float loose;
    float fade_y;
} StudioTextRun;
_Static_assert(sizeof(StudioTextRun) == 64, "StudioTextRun size");

typedef struct StudioIconRun {
    studio_f32x4 rect;
    studio_f32x4 clip;
    uint32_t byte_off;
    uint32_t byte_len;
    uint16_t size_milli;
    uint8_t kind;
    uint8_t weight;
    uint8_t rgba[4];
} StudioIconRun;
_Static_assert(sizeof(StudioIconRun) == 48, "StudioIconRun size");

typedef struct StudioHostEvent {
    uint32_t kind;
    uint32_t mods;
    int32_t a;
    int32_t b;
    uint64_t t_ns;
} StudioHostEvent;
_Static_assert(sizeof(StudioHostEvent) == 24, "StudioHostEvent size");

typedef struct StudioClipRect {
    studio_f32x4 rect;
    studio_f32x4 radii;
} StudioClipRect;
_Static_assert(sizeof(StudioClipRect) == 32, "StudioClipRect size");

typedef struct StudioDisplayMetrics {
    studio_f32x4 frame;
    studio_f32x4 visible;
    studio_f32x4 safe_insets;
    float aux_top_left_w;
    float aux_top_right_w;
    float scale;
    uint32_t flags;
} StudioDisplayMetrics;
_Static_assert(sizeof(StudioDisplayMetrics) == 64, "StudioDisplayMetrics size");

typedef struct StudioA11yNode {
    uint64_t id;
    uint64_t parent;
    float x, y, w, h;
    uint32_t label_at, label_len;
    uint32_t value_at, value_len;
    uint32_t pos_in_set, set_size;
    uint8_t role, flags;
    uint16_t reserved;
    uint32_t pad;
} StudioA11yNode;
_Static_assert(sizeof(StudioA11yNode) == 64, "StudioA11yNode size");

typedef struct StudioImeCursor {
    float x, y, w, h;
    uint32_t sel_start, sel_end, active, pad;
} StudioImeCursor;
_Static_assert(sizeof(StudioImeCursor) == 32, "StudioImeCursor size");

typedef struct StudioGlassKnobs {
    float glass_opacity, frost_opacity, tint_alpha, corner_radius;
    uint32_t tint_rgb, style, appearance;
} StudioGlassKnobs;
_Static_assert(sizeof(StudioGlassKnobs) == 28, "StudioGlassKnobs size");

typedef uint64_t (*StudioLiveEventFn)(uint64_t target_host, const StudioHostEvent *ev, uint64_t ctx);

// Window / Event / Primitives constants matching ui_host_abi.h & ui_clips.h
#define SHL_WINDOW_SCALE_1X      0x2000u
#define SHL_WINDOW_LIGHT         0x4000u
#define SHL_EV_TICK              1u
#define SHL_EV_RESIZE            2u
#define SHL_EV_MOVE              3u
#define SHL_EV_DOWN              4u
#define SHL_EV_UP                5u
#define SHL_EV_SCROLL            6u
#define SHL_EV_KEY               7u
#define SHL_EV_TEXT              8u
#define SHL_EV_MENU              9u
#define SHL_EV_QUIT              10u
#define SHL_EV_BLUR              12u
#define SHL_EV_FOCUS             13u

#define SHL_QUAD_RECT            0u
#define SHL_QUAD_VIBRANCY        1u
#define SHL_QUAD_GLASS           2u
#define SHL_QUAD_GLASS_PILL      3u
#define SHL_QUAD_GLOW            4u
#define SHL_QUAD_GRADIENT        5u

#define SHL_FLAG_SQUIRCLE        1u
#define SHL_FLAG_OVERLAY         4u
#define SHL_FLAG_FROST           16u
#define SHL_FLAG_CLIP_INDEX      32u
#define SHL_FLAG_BAND_SHIFT      8u
#define SHL_FLAG_BAND_MASK       0xFF00u

#define SHL_RUN_TRIM_CAP         0x04u
#define SHL_RUN_BANDED           0x08u
#define SHL_RUN_CLIP_INDEX       0x40u
#define SHL_RUN_OVERLAY          0x80u

#define SHL_ICON_CLIP_INDEX      0x40u
#define SHL_ICON_OVERLAY         0x80u
#define SHL_ICON_BAND_LO_SHIFT   2u
#define SHL_ICON_BAND_LO_MASK    0x3Cu
#define SHL_ICON_BAND_HI_MASK    0xF0u

#define SHL_STROKE_LINE          0u
#define SHL_STROKE_BEZIER        1u
#define SHL_STROKE_ARC           2u
#define SHL_STROKE_OVERLAY       4u
#define SHL_CAP_ROUND            1u
#define SHL_CAP_DASH             16u

#define SHL_NO_CLIP              0xFFFFFFFFu
#define SHL_IMAGE_EXTERNAL       0x80000000u
#define SHL_MAX_EXTERNAL         64u

#define SHL_CAP_TRIS             (1uLL << 0)
#define SHL_CAP_ICONS            (1uLL << 1)
#define SHL_CAP_EXTERNAL_TEX     (1uLL << 5)
#define SHL_CAP_UI_SCALE         (1uLL << 7)
#define SHL_CAP_LAYER_OVERLAY    (1uLL << 9)

// Overlay slot index for rich headless HTML page previews composited between base and overlay layers.
#define SHL_OVERLAY_MADE         0u
#define SHL_OVERLAY_SLOTS        1u

// Shared cross-module hooks between headless_ui.c and linux_views.c
void studio_hl_set_overlay_rgba(uint32_t slot, const uint8_t *rgba, uint32_t img_w, uint32_t img_h,
                                double x, double y, double w, double h, double radius, bool visible);
void studio_hl_clear_overlay(uint32_t slot);
uint64_t studio_hl_active_host(void);
void studio_hl_set_scale(float scale);
uint64_t studio_hl_dirty_bands(uint64_t host, uint32_t band_h_px, uint32_t *out_bands, uint64_t cap);
uint64_t studio_hl_dirty_patch_diff(uint64_t host, uint32_t band_h_px);
void studio_hl_set_dark(bool dark);
bool studio_hl_get_dark(void);

// Linux views -> headless_ui click/scroll forward hook for active Made page
bool studio_linux_made_image(uint32_t load, bool phone, const uint8_t *png, size_t bytes, const uint8_t *layout, size_t length);
bool studio_linux_made_pointer(uint32_t kind, float x_pt, float y_pt, float dx, float dy);

// Pipe wake helpers in linux_views.c
void studio_say_cstr(const char *line);
void studio_ring(void);

#endif
