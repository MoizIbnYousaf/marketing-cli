// clang -O2 -Wall -Wextra -Werror -Iblood/app scripts/test-rex-shm.c -lz -o /tmp/test-rex-shm
#include "rex_shm.c"
#include <assert.h>

static void slots(size_t page) {
    uint64_t handle = studio_rex_open(0);
    RexIo *r = (RexIo *)(uintptr_t)handle;
    assert(r && r->shm);
    r->page = page;
    char originals[RX_SLOTS][96];
    for (unsigned i = 0; i < RX_SLOTS; ++i) {
        assert(r->slots[i].base && r->slots[i].cap >= RX_INITIAL);
        strcpy(originals[i],r->slots[i].name);
    }
    size_t n = 25607;
    uint8_t *bgra = malloc(n*4), *got = malloc(n*3);
    assert(bgra && got);
    for (size_t i = 0; i < n; ++i) {
        bgra[4*i] = (uint8_t)i; bgra[4*i+1] = 90; bgra[4*i+2] = 77; bgra[4*i+3] = 255;
    }
    uint8_t name[192];
    for (int pass = 0; pass < 3; ++pass) {
        for (unsigned i = 0; i < RX_SLOTS; ++i) {
            int medium = pass == 2 ? RX_TEMP : RX_SHM;
            size_t count = i == 0 ? 19 : n;
            uint64_t bytes = studio_rex_band(handle,bgra,4*count,medium,name,sizeof name);
            assert(bytes && bytes <= 3*count);
            assert(i == 0 ? bytes == 3*count : bytes < 3*count);
            int fd;
            if (medium == RX_SHM) {
                fd = shm_open((char *)name,O_RDONLY,0);
                assert(!shm_unlink((char *)name));
                assert(r->slots[i].cap % page == 0);
            } else {
                fd = open((char *)name,O_RDONLY);
                assert(!unlink((char *)name));
            }
            assert(fd >= 0);
            struct stat st;
            assert(!fstat(fd,&st) && st.st_size >= (off_t)bytes && !(st.st_mode & 0077));
            uint8_t *src = mmap(NULL,bytes,PROT_READ,MAP_SHARED,fd,0);
            assert(src != MAP_FAILED);
            uLongf total = 3*count;
            if (bytes < total) assert(uncompress(got,&total,src,bytes) == Z_OK);
            else memcpy(got,src,bytes);
            assert(total == 3*count);
            for (size_t j = 0; j < count; ++j)
                assert(got[3*j] == 77 && got[3*j+1] == 90 && got[3*j+2] == (uint8_t)j);
            assert(!munmap(src,bytes));
            assert(!close(fd));
        }
        assert(studio_rex_band(handle,bgra,4,RX_SHM,name,sizeof name) == 0);
        studio_rex_acked(handle);
    }
    // Protect the last five reservations while another batch wraps around.
    uint8_t names[21][192];
    for (int i = 0; i < 16; ++i) assert(studio_rex_band(handle,bgra,4,RX_SHM,names[i],192));
    studio_rex_release(handle, 11);
    for (int i = 16; i < 21; ++i) assert(studio_rex_band(handle,bgra,4,RX_SHM,names[i],192));
    studio_rex_abort(handle, 5);
    assert(r->used == 5);
    for (int i = 0; i < 21; ++i) {
        int fd = shm_open((char *)names[i], O_RDONLY, 0);
        if (i >= 11 && i < 16) { assert(fd >= 0); assert(!close(fd)); }
        else assert(fd == -1 && errno == ENOENT);
    }
    studio_rex_release(handle, 5);
    assert(!r->used);
    assert(studio_rex_close(handle));
    for (int i = 0; i < RX_SLOTS; ++i) {
        assert(shm_open(originals[i],O_RDONLY,0) == -1 && errno == ENOENT);
    }
    free(bgra); free(got);
    printf("PASS %zu byte pages, RGB24, zlib, file fallback, 16-slot bound and cleanup\n",page);
}

// Alternating scroll directions exercise both the continuation and the index.
// A delayed frame can be replaced, abandoned or sent. Only the last case
// changes the set of rows Kitty can place.
static void staged_rows(void) {
    enum { width = 31, height = 47, stride = 4 * width };
    uint8_t last[height][stride], next[height][stride], other[height][stride];
    int32_t rows[height];
    uint64_t h = studio_rex_open(0);
    assert(h);
    for (int y = 0; y < height; ++y) memset(last[y], y, stride);
    assert(studio_rex_rows(h, width, height, &last[0][0], sizeof last, rows, height));
    for (int frame = 0; frame < 48; ++frame) {
        int shift = frame % 2 ? 5 : height - 7;
        for (int y = 0; y < height; ++y) {
            memcpy(next[y], last[(y + shift) % height], stride);
            memset(other[y], 128 + y, stride);
        }
        // Changing the last byte keeps the entire prefix equal.
        int changed = (frame * 3) % height;
        next[changed][stride-1] = (uint8_t)(192 + frame);
        assert(studio_rex_draft(h, width, height, &other[0][0], sizeof other, rows, height));
        assert(studio_rex_draft(h, width, height, &next[0][0], sizeof next, rows, height));
        for (int y = 0; y < height; ++y)
            assert(rows[y] == (y == changed ? -1 : (y + shift) % height));
        if (frame % 3 == 0) {
            studio_rex_abort(h, 0);
        } else {
            if (frame % 3 == 1) assert(studio_rex_commit(h));
            else assert(studio_rex_rows(h, width, height, &next[0][0], sizeof next, rows, height));
            memcpy(last, next, sizeof last);
        }
        assert(!studio_rex_commit(h));
        assert(studio_rex_rows(h, width, height, &last[0][0], sizeof last, rows, height));
        for (int y = 0; y < height; ++y) assert(rows[y] == y);
    }
    assert(studio_rex_close(h));
    puts("PASS replacement, abort, commit and exact row reuse");
}

// A moving center cut, a single edge pixel and fixed neighbors. A row
// that looks the same in a different column cannot be its source.
static void columns(void) {
    enum { w = 79, h = 67, left = 13, right = 66, span = right - left };
    uint8_t first[h][w][4], next[h][w][4], name[192], got[h][span][3];
    int32_t map[3*h];
    uint64_t handle = studio_rex_open(0);
    RexIo *r = (RexIo *)(uintptr_t)handle;
    assert(r && r->shm);
    for (int y = 0; y < h; ++y) {
        for (int x = 0; x < w; ++x) {
            first[y][x][0] = (uint8_t)(x % 3);
            first[y][x][1] = (uint8_t)y;
            first[y][x][2] = (uint8_t)(x % 4);
            first[y][x][3] = 255;
        }
    }
    const uint8_t *src = &first[0][0][0];
    assert(!studio_rex_columns(handle, w, h, w-1, src, 4*(w-1)*h, left, right, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w+1, src, sizeof first, left, right, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, UINT32_MAX, src, sizeof first, left, right, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, 0, right, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, left, left, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, right, left, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, left, w, 0, map, 3*h));
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, left, right, 0, map, 3*h-1));
    assert(studio_rex_columns(handle, w, h, w, src, sizeof first, left, right, 0, map, 3*h));
    for (int i = 0; i < 3*h; ++i) assert(map[i] == -1);
    memcpy(next, first, sizeof next);
    for (int y = 0; y < h - 7; ++y) memcpy(next[y]+left, first[y+7]+left, 4*span);
    for (int y = h - 7; y < h; ++y) memset(next[y]+left, 0, 4*span);
    // Preview a center-only scroll and replace it before the ACK.
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 1, map, 3*h));
    assert(!r->history[0].draft && r->history[1].draft && !r->history[2].draft);
    studio_rex_abort(handle, 0);
    assert(!studio_rex_commit(handle));
    next[3][left-1][3] ^= 1;
    next[9][right][0] ^= 1;
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 1, map, 3*h));
    for (int y = 0; y < h; ++y) {
        assert(map[y] == (y == 3 ? -1 : y));
        assert(map[h+y] == (y < h - 7 ? y + 7 : -1));
        assert(map[2*h+y] == (y == 9 ? -1 : y));
    }
    assert(studio_rex_commit(handle) && !studio_rex_commit(handle));
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 0, map, 3*h));
    for (int i = 0; i < 3*h; ++i) assert(map[i] == i % h);
    memcpy(next[3]+left-1, first[3]+left-1, 4);
    uint8_t *center = r->history[1].visible;
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 1, map, 3*h));
    assert(studio_rex_commit(handle) && r->history[1].visible == center);
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 0, map, 3*h));
    for (int i = 0; i < 3*h; ++i) assert(map[i] == i % h);
    assert(!studio_rex_columns(handle, w, h, w, src, sizeof first, left+1, right, 1, map, 3*h));
    assert(studio_rex_columns(handle, w, h, w, src, sizeof first, left+1, right, 0, map, 3*h));
    for (int i = 0; i < 3*h; ++i) assert(map[i] == -1);
    // A 3x surface can contain two extra pixels after the visible right edge.
    // Repacking the same rows with padding keeps all three columns reusable.
    uint8_t padded[h][w+2][4];
    memset(padded, 0x71, sizeof padded);
    for (int y = 0; y < h; ++y) memcpy(padded[y], first[y], sizeof first[y]);
    assert(studio_rex_columns(handle, w, h, w+2, &padded[0][0][0], sizeof padded, left+1, right, 0, map, 3*h));
    for (int i = 0; i < 3*h; ++i) assert(map[i] == i % h);
    padded[0][w][0] ^= 1;
    padded[h-1][w-1][0] ^= 1;
    assert(studio_rex_columns(handle, w, h, w+2, &padded[0][0][0], sizeof padded, left+1, right, 1, map, 3*h));
    for (int i = 0; i < 3*h-1; ++i) assert(map[i] == i % h);
    assert(map[3*h-1] == -1);
    studio_rex_abort(handle, 0);
    assert(!studio_rex_strip(handle, src, sizeof first, 0, left, span, RX_SHM, name, sizeof name));
    assert(!studio_rex_strip(handle, src, sizeof first - 4, w, left, span, RX_SHM, name, sizeof name));
    assert(!studio_rex_strip(handle, src, sizeof first, w, UINT32_MAX, span, RX_SHM, name, sizeof name));
    assert(!studio_rex_strip(handle, src, sizeof first, w, left, 0, RX_SHM, name, sizeof name));
    assert(r->used == 0);
    for (int i = 0; i < 2; ++i) {
        int rows = i ? h : 2;
        uLongf total = 3 * span * rows;
        uint64_t n = studio_rex_strip(handle, src, 4*w*rows, w, left, span, RX_SHM, name, sizeof name);
        assert(n && (i ? n < total : n == total));
        int fd = shm_open((char *)name, O_RDONLY, 0);
        assert(fd >= 0 && !shm_unlink((char *)name));
        uint8_t *wire = mmap(NULL, n, PROT_READ, MAP_SHARED, fd, 0);
        assert(wire != MAP_FAILED);
        if (i) assert(uncompress(&got[0][0][0], &total, wire, n) == Z_OK);
        else memcpy(got, wire, n);
        assert(total == 3u * span * rows);
        for (int y = 0; y < rows; ++y)
            for (int x = 0; x < span; ++x)
                for (int ch = 0; ch < 3; ++ch) assert(got[y][x][ch] == first[y][left+x][2-ch]);
        assert(!munmap(wire, n) && !close(fd));
        studio_rex_release(handle, 1);
        assert(!r->used);
    }
    assert(studio_rex_close(handle));
    puts("PASS independent columns, cut changes and exact odd-stride RGB24 crops");
}

// Pure in-place updates expose exact per-column dirty boxes; scroll shifts clear them.
// RX_RAW writes uncompressed RGB24 directly to SHM even above the 1 KiB zlib threshold.
static void dirty_box_and_raw(void) {
    enum { w = 80, h = 64, left = 16, right = 64 };
    uint8_t base[h][w][4], next[h][w][4], name[192];
    int32_t map[3*h];
    uint32_t boxes[15];
    uint64_t handle = studio_rex_open(0);
    RexIo *r = (RexIo *)(uintptr_t)handle;
    assert(r && r->shm);
    for (int y = 0; y < h; ++y) {
        for (int x = 0; x < w; ++x) {
            base[y][x][0] = (uint8_t)(x + 1);
            base[y][x][1] = (uint8_t)(y + 2);
            base[y][x][2] = (uint8_t)((x ^ y) + 3);
            base[y][x][3] = 255;
        }
    }
    // Fresh frame has no dirty box.
    assert(studio_rex_columns(handle, w, h, w, &base[0][0][0], sizeof base, left, right, 0, map, 3*h));
    assert(studio_rex_dirty_box(handle, boxes, 15) == 0);
    // In-place rectangle in center column [x=5..20, y=10..29] relative to center column.
    memcpy(next, base, sizeof next);
    for (int y = 10; y <= 29; ++y) {
        for (int x = left + 5; x <= left + 20; ++x) {
            next[y][x][2] ^= 0x55;
        }
    }
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 0, map, 3*h));
    assert(studio_rex_dirty_box(handle, boxes, 4) == 0); // cap too small
    assert(studio_rex_dirty_box(handle, boxes, 15) == 1);
    assert(boxes[0] == 1 && boxes[1] == 5 && boxes[2] == 10 && boxes[3] == 16 && boxes[4] == 20);
    // Multi-column in-place update (left + right columns).
    next[2][3][0] ^= 0xff;
    next[40][right + 7][1] ^= 0xff;
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 0, map, 3*h));
    assert(studio_rex_dirty_box(handle, boxes, 15) == 2);
    assert(boxes[0] == 0 && boxes[1] == 3 && boxes[2] == 2 && boxes[3] == 1 && boxes[4] == 1);
    assert(boxes[5] == 2 && boxes[6] == 7 && boxes[7] == 40 && boxes[8] == 1 && boxes[9] == 1);
    // A scroll shift in the center column disables dirty_box patching.
    for (int y = 0; y < h - 4; ++y) memcpy(next[y] + left, base[y + 4] + left, 4 * (right - left));
    assert(studio_rex_columns(handle, w, h, w, &next[0][0][0], sizeof next, left, right, 0, map, 3*h));
    assert(studio_rex_dirty_box(handle, boxes, 15) == 0);
    // RX_RAW | RX_SHM writes exact 3*w*h RGB24 bytes directly into SHM (uncompressed).
    uint64_t raw_bytes = studio_rex_strip(handle, &base[0][0][0], sizeof base, w, 0, w, RX_SHM | RX_RAW, name, sizeof name);
    assert(raw_bytes == (uint64_t)w * h * 3u);
    int fd = shm_open((char *)name, O_RDONLY, 0);
    assert(fd >= 0 && !shm_unlink((char *)name));
    uint8_t *wire = mmap(NULL, raw_bytes, PROT_READ, MAP_SHARED, fd, 0);
    assert(wire != MAP_FAILED);
    for (int y = 0; y < h; ++y) {
        for (int x = 0; x < w; ++x) {
            size_t o = (size_t)(y * w + x) * 3u;
            assert(wire[o] == base[y][x][2] && wire[o + 1] == base[y][x][1] && wire[o + 2] == base[y][x][0]);
        }
    }
    assert(!munmap(wire, raw_bytes) && !close(fd));
    studio_rex_release(handle, 1);
    // Sub-crop with RX_RAW | RX_SHM (odd width to exercise NEON tail + scalar path).
    enum { crop_x = 7, crop_w = 37, crop_h = 20 };
    uint64_t crop_bytes = studio_rex_strip(handle, &base[10][0][0], 4u * w * crop_h, w, crop_x, crop_w, RX_SHM | RX_RAW, name, sizeof name);
    assert(crop_bytes == (uint64_t)crop_w * crop_h * 3u);
    fd = shm_open((char *)name, O_RDONLY, 0);
    assert(fd >= 0 && !shm_unlink((char *)name));
    wire = mmap(NULL, crop_bytes, PROT_READ, MAP_SHARED, fd, 0);
    assert(wire != MAP_FAILED);
    for (int y = 0; y < crop_h; ++y) {
        for (int x = 0; x < crop_w; ++x) {
            size_t o = (size_t)(y * crop_w + x) * 3u;
            assert(wire[o] == base[10 + y][crop_x + x][2] &&
                   wire[o + 1] == base[10 + y][crop_x + x][1] &&
                   wire[o + 2] == base[10 + y][crop_x + x][0]);
        }
    }
    assert(!munmap(wire, crop_bytes) && !close(fd));
    studio_rex_release(handle, 1);
    assert(!r->used);
    assert(studio_rex_close(handle));
    puts("PASS dirty_box multi-column bounds, scroll invalidation and RX_RAW direct SHM");
}

// Exercises SIMD BGRA/RGBA -> RGB24 across every alignment and tail length 0..131,
// pinned RX_FILE slot reuse (0 munmap/open across full wraps), direct video slot writer,
// and z=1 RGBA32 rounded-corner cutout encoding.
static void simd_pinned_and_cutout(void) {
    // 1. Exhaustive SIMD length sweep (0..131) with canary guards to catch any OOB under ASan.
    for (size_t n = 0; n <= 131; ++n) {
        uint8_t *in = malloc(n * 4u + 1u);
        uint8_t *out = malloc(n * 3u + 1u);
        assert(in && out);
        out[n * 3u] = 0xA5;
        for (size_t i = 0; i < n; ++i) {
            in[4 * i + 0] = (uint8_t)((i * 7 + 3) & 0xFF);
            in[4 * i + 1] = (uint8_t)((i * 13 + 5) & 0xFF);
            in[4 * i + 2] = (uint8_t)((i * 19 + 11) & 0xFF);
            in[4 * i + 3] = 255;
        }
        studio_rex_bgra_to_rgb24(in, out, n);
        assert(out[n * 3u] == 0xA5);
        for (size_t i = 0; i < n; ++i) {
            assert(out[3 * i + 0] == in[4 * i + 2]);
            assert(out[3 * i + 1] == in[4 * i + 1]);
            assert(out[3 * i + 2] == in[4 * i + 0]);
        }
        studio_rex_rgba_to_rgb24(in, out, n);
        assert(out[n * 3u] == 0xA5);
        for (size_t i = 0; i < n; ++i) {
            assert(out[3 * i + 0] == in[4 * i + 0]);
            assert(out[3 * i + 1] == in[4 * i + 1]);
            assert(out[3 * i + 2] == in[4 * i + 2]);
        }
        free(in);
        free(out);
    }

    // 2. Pinned RX_FILE slot reuse + direct video slot writer across 3 full ring wraps.
    uint64_t handle = studio_rex_open(0);
    RexIo *r = (RexIo *)(uintptr_t)handle;
    assert(r != NULL);
    int saved_fd[RX_SLOTS];
    uint8_t *saved_base[RX_SLOTS];
    char saved_path[RX_SLOTS][192];
    enum { vw = 64, vh = 36 };
    size_t frame_bytes = (size_t)vw * vh * 3u;
    uint8_t name[192];
    for (int wrap = 0; wrap < 3; ++wrap) {
        for (unsigned i = 0; i < RX_SLOTS; ++i) {
            uint8_t *dst = studio_rex_slot_begin(handle, frame_bytes, RX_FILE | RX_RAW);
            assert(dst != NULL);
            memset(dst, (int)((wrap * 31 + i) & 0xFF), frame_bytes);
            uint64_t wrote = studio_rex_slot_finish(handle, frame_bytes, RX_FILE | RX_RAW, name, sizeof name);
            assert(wrote == frame_bytes);
            RxSlot *slot = &r->slots[(r->cursor + r->used - 1) % RX_SLOTS];
            assert(slot->pinned_file && slot->fd >= 0 && slot->base == dst);
            if (wrap == 0) {
                saved_fd[i] = slot->fd;
                saved_base[i] = slot->base;
                strcpy(saved_path[i], slot->fpath);
            } else {
                // Zero munmap, zero open, zero ftruncate on subsequent frames!
                assert(slot->fd == saved_fd[i]);
                assert(slot->base == saved_base[i]);
                assert(strcmp(slot->fpath, saved_path[i]) == 0);
            }
            int fd = open((char *)name, O_RDONLY);
            assert(fd >= 0);
            uint8_t sample[4] = {0};
            assert(read(fd, sample, sizeof sample) == 4);
            assert(sample[0] == (uint8_t)((wrap * 31 + i) & 0xFF));
            close(fd);
        }
        studio_rex_acked(handle);
        assert(r->used == 0);
    }

    // 3. z=1 RGBA32 cutout strip: punches alpha=0 ONLY on RGB(1,2,3) inside rounded cutout,
    // preserving opaque UI outside, rounded corner exterior, and overlay pins inside cutout.
    enum { uw = 40, uh = 30 };
    uint8_t ui_bgra[uh][uw][4];
    for (int y = 0; y < uh; ++y) {
        for (int x = 0; x < uw; ++x) {
            bool in_box = (x >= 8 && x < 32 && y >= 6 && y < 24);
            if (in_box) {
                // Chroma-key sentinel RGB(1,2,3) -> BGRA(3,2,1,255)
                ui_bgra[y][x][0] = 3; ui_bgra[y][x][1] = 2; ui_bgra[y][x][2] = 1; ui_bgra[y][x][3] = 255;
            } else {
                ui_bgra[y][x][0] = 40; ui_bgra[y][x][1] = 50; ui_bgra[y][x][2] = 60; ui_bgra[y][x][3] = 255;
            }
        }
    }
    // Draw a bright Review pin inside the video rect at (20, 15).
    ui_bgra[15][20][0] = 59; ui_bgra[15][20][1] = 72; ui_bgra[15][20][2] = 217; ui_bgra[15][20][3] = 255;

    uint64_t cbytes = studio_rex_strip_cutout(
        handle, &ui_bgra[0][0][0], sizeof ui_bgra, uw, 0, uw, 0,
        8, 6, 24, 18, 6, RX_FILE | RX_RAW, name, sizeof name);
    assert(cbytes == (uint64_t)uw * uh * 4u);
    int cfd = open((char *)name, O_RDONLY);
    assert(cfd >= 0);
    uint8_t got_rgba[uh][uw][4];
    assert(read(cfd, got_rgba, sizeof got_rgba) == (ssize_t)sizeof got_rgba);
    close(cfd);
    // Outside cutout: opaque UI
    assert(got_rgba[0][0][0] == 60 && got_rgba[0][0][1] == 50 && got_rgba[0][0][2] == 40 && got_rgba[0][0][3] == 255);
    // Corner pixel of cutout box (8, 6) lies outside radius=6 rounded corner -> stays opaque!
    assert(got_rgba[6][8][3] == 255);
    // Center of video cutout (19, 15) -> transparent alpha=0!
    assert(got_rgba[15][19][3] == 0);
    // Review pin inside cutout (20, 15) -> opaque alpha=255 with exact coral RGB!
    assert(got_rgba[15][20][0] == 217 && got_rgba[15][20][1] == 72 && got_rgba[15][20][2] == 59 && got_rgba[15][20][3] == 255);

    // 1b. RX_PROBE_FLAG + RX_FILE writes a standalone probe file without consuming any ring slot.
    unsigned used_before = r->used;
    uint8_t probe_px[4] = {0, 0, 0, 255};
    uint8_t probe_path[192] = {0};
    assert(studio_rex_strip(handle, probe_px, sizeof probe_px, 1, 0, 1, RX_FILE | RX_RAW | RX_PROBE_FLAG, probe_path, sizeof probe_path) == 3u);
    assert(r->used == used_before);
    assert(access((char *)probe_path, R_OK) == 0);

    studio_rex_acked(handle);
    assert(r->used == 0);
    assert(studio_rex_close(handle));
    assert(access((char *)probe_path, F_OK) == -1 && errno == ENOENT);
    // Verify pinned files were cleanly unlinked on close.
    for (unsigned i = 0; i < RX_SLOTS; ++i) {
        assert(access(saved_path[i], F_OK) == -1 && errno == ENOENT);
    }
    puts("PASS SIMD length sweep (0..131), RX_FILE pinned reuse, direct video slot, and z=1 cutout");
}

int main(void) {
    simd_pinned_and_cutout();
    columns();
    dirty_box_and_raw();
    staged_rows();
    slots(4096); slots(16384);
    uint64_t h = studio_rex_open(0);
    unsigned char image[79*301*4], old[sizeof image];
    int32_t rows[301];
    for (size_t i = 0; i < sizeof image; ++i) image[i] = (unsigned char)(i/316 + i/37);
    memcpy(old,image,sizeof old);
    assert(studio_rex_rows(h,79,301,image,sizeof image,rows,301));
    for (int i = 0; i < 301; ++i) assert(rows[i] == -1);
    assert(studio_rex_rows(h,79,301,image,sizeof image,rows,301));
    for (int i = 0; i < 301; ++i) assert(rows[i] == i);
    memmove(image+5*316,image+20*316,271*316);
    image[24*316+107] ^= 17;
    assert(studio_rex_rows(h,79,301,image,sizeof image,rows,301));
    for (int i = 0; i < 301; ++i) {
        if (i == 24) assert(rows[i] == -1);
        else assert(rows[i] >= 0 && !memcmp(old+rows[i]*316,image+i*316,316));
    }
    // An unsent candidate cannot be a reference for later placements.
    assert(!studio_rex_commit(h));
    assert(!studio_rex_draft(h,79,300,old,sizeof old,rows,301));
    assert(studio_rex_draft(h,79,301,old,sizeof old,rows,301));
    assert(rows[24] != 24);
    assert(studio_rex_rows(h,79,301,image,sizeof image,rows,301));
    for (int i = 0; i < 301; ++i) assert(rows[i] == i);
    assert(studio_rex_draft(h,79,301,old,sizeof old,rows,301));
    assert(studio_rex_commit(h));
    assert(studio_rex_rows(h,79,301,old,sizeof old,rows,301));
    for (int i = 0; i < 301; ++i) assert(rows[i] == i);
    assert(!studio_rex_rows(h,79,301,image,sizeof image-1,rows,301));
    assert(studio_rex_close(h));
    puts("PASS one-row matching and scroll, 0 bad pixels");
    return 0;
}
