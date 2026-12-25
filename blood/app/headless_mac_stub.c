// macOS link stubs for studio_hl_* symbols declared in headless_host.blood.
// On macOS, Studio uses pkg/ui's native Metal + AppKit WindowHost; these stubs are never called.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

uint64_t studio_hl_capabilities(void) { return 0uLL; }
uint64_t studio_hl_now_ns(void) { return 0uLL; }
uint64_t studio_hl_open(uint64_t w, uint64_t h, const uint8_t *t, uint64_t tl, uint64_t k) { (void)w; (void)h; (void)t; (void)tl; (void)k; return 0uLL; }
uint64_t studio_hl_close(uint64_t host) { (void)host; return 0uLL; }
uint64_t studio_hl_adopt(uint64_t host) { (void)host; return 0uLL; }
uint64_t studio_hl_set_visible(uint64_t host, uint64_t v) { (void)host; (void)v; return 0uLL; }
uint64_t studio_hl_set_title(uint64_t host, const uint8_t *t, uint64_t tl) { (void)host; (void)t; (void)tl; return 0uLL; }
uint64_t studio_hl_set_theme(uint64_t host, uint64_t l) { (void)host; (void)l; return 0uLL; }
uint64_t studio_hl_set_window_level(uint64_t host, uint64_t l) { (void)host; (void)l; return 0uLL; }
void studio_hl_set_logical_size(uint64_t host, uint32_t w, uint32_t h) { (void)host; (void)w; (void)h; }
uint64_t studio_hl_set_min_size(uint64_t host, float w, float h) { (void)host; (void)w; (void)h; return 0uLL; }
uint64_t studio_hl_set_cursor(uint64_t host, uint32_t k) { (void)host; (void)k; return 0uLL; }
uint64_t studio_hl_set_overlay_hits(uint64_t host, const void *r, uint64_t rl, uint64_t bl) { (void)host; (void)r; (void)rl; (void)bl; return 0uLL; }
uint64_t studio_hl_toggle_fullscreen(uint64_t host) { (void)host; return 0uLL; }
uint64_t studio_hl_post_event(uint64_t host, uint64_t k, uint64_t m, int64_t a, int64_t b) { (void)host; (void)k; (void)m; (void)a; (void)b; return 0uLL; }
uint64_t studio_hl_poll(uint64_t host, uint64_t wm, void *ev, uint64_t el) { (void)host; (void)wm; (void)ev; (void)el; return 0uLL; }
uint64_t studio_hl_poll_ns(uint64_t host, uint64_t ns, void *ev, uint64_t el) { return studio_hl_poll(host, ns/1000000, ev, el); }
uint64_t studio_hl_poll_live(uint64_t host, uint64_t wm, void *ev, uint64_t el, void *cb, uint64_t ctx) { (void)host; (void)wm; (void)ev; (void)el; (void)cb; (void)ctx; return 0uLL; }
void studio_hl_wait(uint64_t wm) { (void)wm; }
uint64_t studio_hl_present_frame(uint64_t host, const void *q, uint64_t ql, const void *t, uint64_t tl, const void *ic, uint64_t icl, const void *r, uint64_t rl, const uint8_t *tb, uint64_t tbl, const void *st, uint64_t stl, const void *im, uint64_t iml, const void *cl, uint64_t cll, uint64_t fl, uint64_t sw) {
    (void)host; (void)q; (void)ql; (void)t; (void)tl; (void)ic; (void)icl; (void)r; (void)rl; (void)tb; (void)tbl; (void)st; (void)stl; (void)im; (void)iml; (void)cl; (void)cll; (void)fl; (void)sw; return 0uLL;
}
uint64_t studio_hl_paint(uint64_t host, const void *q, uint64_t ql, const void *t, uint64_t tl, const void *ic, uint64_t icl, const void *r, uint64_t rl, const uint8_t *tb, uint64_t tbl, const void *st, uint64_t stl, const void *im, uint64_t iml, const void *cl, uint64_t cll, uint8_t *target, uint64_t cap) {
    (void)target; (void)cap;
    (void)host; (void)q; (void)ql; (void)t; (void)tl; (void)ic; (void)icl; (void)r; (void)rl; (void)tb; (void)tbl; (void)st; (void)stl; (void)im; (void)iml; (void)cl; (void)cll; return 0uLL;
}
uint64_t studio_hl_gpu_fence(uint64_t host, uint64_t tok) { (void)host; (void)tok; return 0uLL; }
uint64_t studio_hl_font(uint64_t host, uint64_t f, const uint8_t *s, uint64_t sl, uint64_t w) { (void)host; (void)f; (void)s; (void)sl; (void)w; return 0uLL; }
uint64_t studio_hl_field_offsets(uint64_t host, const uint8_t *t, uint64_t tl, float sz, uint64_t f, const uint64_t *b, uint64_t bl, float *o, uint64_t ol) { (void)host; (void)t; (void)tl; (void)sz; (void)f; (void)b; (void)bl; (void)o; (void)ol; return 0uLL; }
uint64_t studio_hl_clipboard_read(uint64_t host, uint8_t *o, uint64_t ol) { (void)host; (void)o; (void)ol; return 0uLL; }
uint64_t studio_hl_clipboard_write(uint64_t host, const uint8_t *t, uint64_t tl) { (void)host; (void)t; (void)tl; return 0uLL; }
float studio_hl_measure_text(uint64_t host, const uint8_t *t, uint64_t tl, float sz, uint64_t w, const uint8_t *fam, uint64_t faml) { (void)host; (void)t; (void)tl; (void)sz; (void)w; (void)fam; (void)faml; return 0.0f; }
uint64_t studio_hl_font_metrics(uint64_t host, float sz, uint64_t f, float *o, uint64_t ol) { (void)host; (void)sz; (void)f; (void)o; (void)ol; return 0uLL; }
uint64_t studio_hl_image(uint64_t host, uint64_t id, const uint8_t *rgba, uint64_t rl, uint64_t w, uint64_t h) { (void)host; (void)id; (void)rgba; (void)rl; (void)w; (void)h; return 0uLL; }
uint64_t studio_hl_image_release(uint64_t host, uint64_t id) { (void)host; (void)id; return 0uLL; }
uint64_t studio_hl_screenshot(uint64_t host, const uint8_t *p, uint64_t pl) { (void)host; (void)p; (void)pl; return 0uLL; }
uint64_t studio_hl_read_pixels(uint64_t host, uint8_t *d, uint64_t dl) { (void)host; (void)d; (void)dl; return 0uLL; }
uint64_t studio_hl_display_at_pointer(uint64_t host, void *o, uint64_t ol) { (void)host; (void)o; (void)ol; return 0uLL; }
uint64_t studio_hl_window_display(uint64_t host, void *o, uint64_t ol) { (void)host; (void)o; (void)ol; return 0uLL; }
uint64_t studio_hl_set_ui_scale(uint64_t host, uint64_t sm) { (void)host; (void)sm; return 0uLL; }
float studio_hl_ui_scale(uint64_t host) { (void)host; return 1.0f; }
uint64_t studio_hl_upload_external(uint64_t host, uint64_t sl, const uint8_t *p, uint64_t pl, uint64_t w, uint64_t h, uint64_t rb, uint64_t ord) { (void)host; (void)sl; (void)p; (void)pl; (void)w; (void)h; (void)rb; (void)ord; return 0uLL; }
uint64_t studio_hl_clear_external(uint64_t host, uint64_t sl) { (void)host; (void)sl; return 0uLL; }
uint64_t studio_hl_watch_fd(uint64_t host, int32_t fd, uint32_t ek) { (void)host; (void)fd; (void)ek; return 0uLL; }
uint64_t studio_hl_rearm_fd(uint64_t w) { (void)w; return 0uLL; }
uint64_t studio_hl_unwatch_fd(uint64_t w) { (void)w; return 0uLL; }
void studio_hl_set_scale(float sc) { (void)sc; }
uint64_t studio_hl_dirty_bands(uint64_t host, uint32_t bh, uint32_t *out, uint64_t cap) { (void)host; (void)bh; (void)out; (void)cap; return 0uLL; }
uint64_t studio_hl_dirty_patch_diff(uint64_t host, uint32_t bh) { (void)host; (void)bh; return 0uLL; }
void studio_hl_set_dark(bool d) { (void)d; }
bool studio_hl_get_dark(void) { return false; }

void studio_hl_advances(uint64_t host, float *widths, uint64_t n) {
    (void)host; (void)widths; (void)n;
}

bool studio_linux_made_pointer(uint32_t kind, float x, float y, float dx, float dy) {
    (void)kind; (void)x; (void)y; (void)dx; (void)dy;
    return false;
}

bool studio_linux_made_image(uint32_t load, bool phone, const uint8_t *png, size_t bytes, const uint8_t *layout, size_t length) {
    (void)load; (void)phone; (void)png; (void)bytes; (void)layout; (void)length;
    return false;
}
