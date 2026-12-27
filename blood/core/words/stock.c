// Embedded inputs core/words/slop-sans.woff2 3802125970-153916
#include <stdint.h>

// The font Slop Sans, with its rules. Its licence stands beside it, in OFL.txt.
#if defined(__has_embed)
static const unsigned char font[] = {
#embed "slop-sans.woff2"
};
uint64_t core_stock_start(void) { return (uint64_t)font; }
uint64_t core_stock_size(void) { return sizeof font; }
#else
__asm__(".section .rodata\n.balign 8\ncore_stock_font_bytes:\n.incbin \"words/slop-sans.woff2\"\ncore_stock_font_bytes_end:\n.previous\n");
extern const unsigned char core_stock_font_bytes[];
extern const unsigned char core_stock_font_bytes_end[];
uint64_t core_stock_start(void) { return (uint64_t)core_stock_font_bytes; }
uint64_t core_stock_size(void) { return (uint64_t)(core_stock_font_bytes_end - core_stock_font_bytes); }
#endif
