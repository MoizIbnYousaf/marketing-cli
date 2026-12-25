// Embedded inputs mktg/inside.pack 2561669645-305969
#include <stdint.h>

// What the command says about itself. `inside.ts` makes the file.
#if defined(__has_embed)
static const unsigned char pack[] = {
#embed "inside.pack"
};
uint64_t mktg_inside_start(void) { return (uint64_t)pack; }
uint64_t mktg_inside_size(void) { return sizeof pack; }
#else
__asm__(".section .rodata\n.balign 8\nmktg_inside_pack_bytes:\n.incbin \"inside.pack\"\nmktg_inside_pack_bytes_end:\n.previous\n");
extern const unsigned char mktg_inside_pack_bytes[];
extern const unsigned char mktg_inside_pack_bytes_end[];
uint64_t mktg_inside_start(void) { return (uint64_t)mktg_inside_pack_bytes; }
uint64_t mktg_inside_size(void) { return (uint64_t)(mktg_inside_pack_bytes_end - mktg_inside_pack_bytes); }
#endif
