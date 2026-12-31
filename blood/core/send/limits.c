#include <stdint.h>

// The sourced limits of each place, as JSON. A change of a number is a change of send/limits.json.
#if defined(__has_embed)
static const unsigned char table[] = {
#embed "send/limits.json"
};
uint64_t core_limits_start(void) { return (uint64_t)table; }
uint64_t core_limits_size(void) { return sizeof table; }
#else
__asm__(".section .rodata\n.balign 8\ncore_limits_table_bytes:\n.incbin \"send/limits.json\"\ncore_limits_table_bytes_end:\n.previous\n");
extern const unsigned char core_limits_table_bytes[];
extern const unsigned char core_limits_table_bytes_end[];
uint64_t core_limits_start(void) { return (uint64_t)core_limits_table_bytes; }
uint64_t core_limits_size(void) { return (uint64_t)(core_limits_table_bytes_end - core_limits_table_bytes); }
#endif
