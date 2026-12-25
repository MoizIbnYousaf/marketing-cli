// Embedded inputs server/api.pack 2691012495-171469 server/in-page.js 365108768-17452
#include <stdint.h>

// Embedded Studio HTTP API docs and in-page script from api.pack and in-page.js.
#if defined(__has_embed)
static const unsigned char pack[] = {
#embed "api.pack"
};

static const unsigned char in_page[] = {
#embed "in-page.js"
};

uint64_t studio_api_start(void) { return (uint64_t)pack; }
uint64_t studio_api_size(void) { return sizeof pack; }
uint64_t studio_api_in_page_start(void) { return (uint64_t)in_page; }
uint64_t studio_api_in_page_size(void) { return sizeof in_page; }
#else
__asm__(".section .rodata\n.balign 8\nstudio_api_pack_bytes:\n.incbin \"api.pack\"\nstudio_api_pack_bytes_end:\n.previous\n");
__asm__(".section .rodata\n.balign 8\nstudio_api_in_page_bytes:\n.incbin \"in-page.js\"\nstudio_api_in_page_bytes_end:\n.previous\n");
extern const unsigned char studio_api_pack_bytes[];
extern const unsigned char studio_api_pack_bytes_end[];
extern const unsigned char studio_api_in_page_bytes[];
extern const unsigned char studio_api_in_page_bytes_end[];

uint64_t studio_api_start(void) { return (uint64_t)studio_api_pack_bytes; }
uint64_t studio_api_size(void) { return (uint64_t)(studio_api_pack_bytes_end - studio_api_pack_bytes); }
uint64_t studio_api_in_page_start(void) { return (uint64_t)studio_api_in_page_bytes; }
uint64_t studio_api_in_page_size(void) { return (uint64_t)(studio_api_in_page_bytes_end - studio_api_in_page_bytes); }
#endif
