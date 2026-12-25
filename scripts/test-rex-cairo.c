// Run with ASan and UBSan after building the headless renderer on Linux:
//   clang -O2 -std=c17 -fno-gnu-inline-asm -Wall -Wextra -Werror -fsanitize=address,undefined \
//     -Iblood/app $(pkg-config --cflags freetype2 harfbuzz cairo) scripts/test-rex-cairo.c \
//     blood/app/.renderer/libstudio_cairo.a -o /tmp/test-rex-cairo \
//     -lpixman-1 -lfontconfig -lfreetype -lharfbuzz -lpng16 -lz -lm -lpthread
#include "headless_ui.c"
#include <assert.h>

// This harness paints in memory. It has no HTML preview to receive events.
bool studio_linux_made_pointer(uint32_t kind, float x, float y, float dx, float dy) {
    (void)kind; (void)x; (void)y; (void)dx; (void)dy;
    return false;
}

#define FRAME host, quad, count, NULL, 0, NULL, 0, NULL, 0, NULL, 0, NULL, 0, NULL, 0, NULL, 0

static void compare(uint64_t host, uint32_t dpr, unsigned frame) {
    uint32_t w = 421 + frame, h = 197 + frame;
    studio_hl_set_logical_size(host, w, h);
    size_t len = (size_t)w * h * dpr * dpr * 4;
    assert(studio_hl_read_pixels(host, NULL, 0) == (((uint64_t)w * dpr << 32) | (h * dpr)));
    uint8_t *storage = malloc(len + 128), *expected = malloc(len);
    assert(storage && expected);
    uint8_t *result = storage + 64;
    memset(storage, 143, len + 128);

    // Only a complete, unclipped opaque background may replace the clear.
    StudioQuadInst quad[] = {
        {.rect = {0, 0, w, h}, .fill = {.3, .5, .7, 1}, .kind = SHL_QUAD_RECT},
        {.rect = {19.5, 24, w - 50, h - 52}, .radii = {8, 12, 11, 7},
         .fill = {.4, .3, .2, 1}, .shadow = {16, 4, 1, .3}, .kind = SHL_QUAD_RECT}
    };
    unsigned count = 2;
    switch (frame % 8) {
        case 0: break;
        case 1: quad[0].radii[1] = 11; break;
        case 2: quad[0].rect[2] -= .5; break;
        case 3: quad[0].clip[2] = w / 2; quad[0].clip[3] = h; break;
        case 4: quad[0].fill[3] = .7; break;
        case 5: quad[0].kind = SHL_QUAD_GRADIENT; break;
        case 6: quad[0].flags = SHL_FLAG_OVERLAY; break;
        case 7: count = 0; break;
    }
    assert(studio_hl_set_theme(host, frame % 2));
    assert(!studio_hl_paint(FRAME, NULL, len));
    assert(!studio_hl_paint(FRAME, result, len - 1));
    assert(!studio_hl_paint(FRAME, result + 1, len));
    assert(studio_hl_paint(FRAME, result, len));
    for (size_t i = 0; i < 64; ++i) assert(storage[i] == 143 && result[len + i] == 143);
    assert(!studio_hl_read_pixels(host, expected, len));
    assert(studio_hl_dirty_patch_diff(host, 16) == UINT64_MAX);

    // The WindowHost always clears first. Compare every byte, including
    // the alpha channel and the final partial band, with its full paint.
    assert(studio_hl_present_frame(FRAME, 0, 0));
    assert(studio_hl_read_pixels(host, expected, len) == len);
    assert(!memcmp(result, expected, len));
    assert(studio_hl_dirty_patch_diff(host, 16) == 0);
    assert(studio_hl_dirty_patch_diff(host, UINT32_MAX) == 0);
    assert(studio_hl_dirty_bands(host, UINT32_MAX, NULL, 0) == 0);
    free(expected);
    free(storage);
}

int main(void) {
    for (uint32_t dpr = 1; dpr <= 3; ++dpr) {
        studio_hl_set_scale((float)dpr);
        uint64_t host = studio_hl_open(421, 197, NULL, 0, 0);
        assert(host);
        for (unsigned i = 0; i < 24; ++i) compare(host, dpr, i);
        assert(!studio_hl_close(host));
    }
    FcFini();
    puts("PASS 72 Cairo comparisons, scales 1 through 3, exact buffer bounds, zero different pixels");
    return 0;
}
