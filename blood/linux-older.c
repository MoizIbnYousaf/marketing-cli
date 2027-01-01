/*
 * Lets one program, built on Ubuntu 24.04, start on every Linux with glibc 2.35 or newer, such as Ubuntu 22.04 and
 * Debian 12 (and the usual Node images, which are Debian 12).
 *
 * The headers of a new glibc or GLib lead a call to a new name, which an older system does not have, although the
 * function of the old name does the same. These few are all that the program used. Each is hidden, so no library
 * outside ever sees it. `clang-linux` puts this file into the last step, and `scripts/check-linux-portable.sh`
 * refuses a program that needs anything newer.
 */
#define HERE __attribute__((visibility("hidden"), used))
#if defined(__x86_64__)
#define FIRST "GLIBC_2.2.5"
#elif defined(__aarch64__)
#define FIRST "GLIBC_2.17"
#else
#error "marketing-cli is built for x86_64 and arm64"
#endif

typedef __SIZE_TYPE__ size_t;
typedef __builtin_va_list va_list;

/* glibc 2.38: the same, and they also read the binary numbers of C23 ("0b1"), which nothing here hands them. */
long old_strtol(const char *, char **, int) __asm__("strtol");
long long old_strtoll(const char *, char **, int) __asm__("strtoll");
unsigned long old_strtoul(const char *, char **, int) __asm__("strtoul");
unsigned long long old_strtoull(const char *, char **, int) __asm__("strtoull");
int old_vsscanf(const char *, const char *, va_list) __asm__("vsscanf");

HERE long __isoc23_strtol(const char *s, char **end, int base) { return old_strtol(s, end, base); }
HERE long long __isoc23_strtoll(const char *s, char **end, int base) { return old_strtoll(s, end, base); }
HERE unsigned long __isoc23_strtoul(const char *s, char **end, int base) { return old_strtoul(s, end, base); }
HERE unsigned long long __isoc23_strtoull(const char *s, char **end, int base) { return old_strtoull(s, end, base); }
HERE int __isoc23_sscanf(const char *s, const char *how, ...)
{
    va_list rest;
    __builtin_va_start(rest, how);
    int n = old_vsscanf(s, how, rest);
    __builtin_va_end(rest);
    return n;
}

/* glibc 2.38 has a faster one under the same name. The first one is still there, and gives the same numbers. */
double old_fmod(double, double);
float old_fmodf(float, float);
__asm__(".symver old_fmod, fmod@" FIRST);
__asm__(".symver old_fmodf, fmodf@" FIRST);
HERE double fmod(double a, double b) { return old_fmod(a, b); }
HERE float fmodf(float a, float b) { return old_fmodf(a, b); }

/* glibc 2.36. The system gives the random bytes itself; without them nothing may go on. */
long getrandom(void *, size_t, unsigned);
_Noreturn void abort(void);
HERE unsigned arc4random(void)
{
    unsigned n;
    for (int tries = 0; tries < 1000; tries++)
        if (getrandom(&n, sizeof n, 0) == (long)sizeof n) return n;
    abort();
}

/* GLib 2.80 split these two for pointers. Before, and still, the first ones take any word of that size. */
int g_once_init_enter(volatile void *);
void g_once_init_leave(volatile void *, size_t);
HERE int g_once_init_enter_pointer(void *place) { return g_once_init_enter(place); }
HERE void g_once_init_leave_pointer(void *place, void *made) { g_once_init_leave(place, (size_t)made); }
