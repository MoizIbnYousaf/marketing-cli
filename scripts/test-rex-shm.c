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

int main(void) {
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
