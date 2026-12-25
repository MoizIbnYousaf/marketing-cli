// Embedded inputs mktg/package.pack 2730547721-2042108
#include <stdint.h>

// The skills, and the two files that list them and the services. `judge-copies.ts` makes the file.
#if defined(__has_embed)
static const unsigned char pack[] = {
#embed "package.pack"
};
uint64_t mktg_package_start(void) { return (uint64_t)pack; }
uint64_t mktg_package_size(void) { return sizeof pack; }
#else
__asm__(".section .rodata\n.balign 8\nmktg_package_pack_bytes:\n.incbin \"package.pack\"\nmktg_package_pack_bytes_end:\n.previous\n");
extern const unsigned char mktg_package_pack_bytes[];
extern const unsigned char mktg_package_pack_bytes_end[];
uint64_t mktg_package_start(void) { return (uint64_t)mktg_package_pack_bytes; }
uint64_t mktg_package_size(void) { return (uint64_t)(mktg_package_pack_bytes_end - mktg_package_pack_bytes); }
#endif
