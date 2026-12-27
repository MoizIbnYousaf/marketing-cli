// Embedded inputs core/page/listen.js 4056891288-397 core/page/look.js 1607167770-28491 core/page/measure.js 1593590937-4204 core/page/mac.js 3265878265-2652
#include <stdint.h>

// What the check of a page runs in the browser, measures a picture, and draws one without a browser.
#if defined(__has_embed)
static const char listen[] = {
#embed "listen.js" suffix(, 0)
};
static const char look[] = {
#embed "look.js" suffix(, 0)
};
static const char measure[] = {
#embed "measure.js" suffix(, 0)
};
static const char mac[] = {
#embed "mac.js" suffix(, 0)
};
#else
#define EMBED_CSTR(sym, path) \
    __asm__(".section .rodata\n.balign 8\n" #sym ":\n.incbin \"" path "\"\n.byte 0\n.previous\n"); \
    extern const char sym[];
EMBED_CSTR(listen, "page/listen.js")
EMBED_CSTR(look, "page/look.js")
EMBED_CSTR(measure, "page/measure.js")
EMBED_CSTR(mac, "page/mac.js")
#endif

uint64_t core_page_measure(void) { return (uint64_t)measure; }
uint64_t core_page_mac(void) { return (uint64_t)mac; }
uint64_t core_page_listen(void) { return (uint64_t)listen; }
uint64_t core_page_look(void) { return (uint64_t)look; }
