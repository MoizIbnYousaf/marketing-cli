// Embedded inputs core/tables/001_initial.sql 1848484978-2209 core/tables/002_activity.sql 641618976-676 core/tables/003_rate_limits.sql 729753692-830 core/tables/004_posts.sql 3601168120-3338 core/tables/005_delivery_ref.sql 1991184309-192 core/tables/006_direct.sql 2960700791-760 core/tables/007_cmo.sql 1804542145-896 core/tables/008_leaves_as.sql 1742655286-269 core/tables/009_talk.sql 760363181-1432 core/tables/010_talk_pictures.sql 2179050398-240 core/tables/011_handed_in.sql 1876649663-786 core/tables/012_asked_at_rev.sql 3835754408-324 core/tables/013_per_day.sql 1530851824-540 core/tables/014_stream.sql 2719288679-2579 core/tables/015_seo_aeo.sql 2477372754-4286
#include <stdint.h>
#include <stdlib.h>

// The tables of marketing.db, step by step.
#if defined(__has_embed)
static const char first[] = {
#embed "tables/001_initial.sql" suffix(, 0)
};
static const char activity[] = {
#embed "tables/002_activity.sql" suffix(, 0)
};
static const char rate_limits[] = {
#embed "tables/003_rate_limits.sql" suffix(, 0)
};
static const char posts[] = {
#embed "tables/004_posts.sql" suffix(, 0)
};
static const char delivery_ref[] = {
#embed "tables/005_delivery_ref.sql" suffix(, 0)
};
static const char direct[] = {
#embed "tables/006_direct.sql" suffix(, 0)
};
static const char cmo[] = {
#embed "tables/007_cmo.sql" suffix(, 0)
};
static const char leaves_as[] = {
#embed "tables/008_leaves_as.sql" suffix(, 0)
};
static const char talk[] = {
#embed "tables/009_talk.sql" suffix(, 0)
};
static const char talk_pictures[] = {
#embed "tables/010_talk_pictures.sql" suffix(, 0)
};
static const char handed_in[] = {
#embed "tables/011_handed_in.sql" suffix(, 0)
};
static const char asked_at_rev[] = {
#embed "tables/012_asked_at_rev.sql" suffix(, 0)
};
static const char per_day[] = {
#embed "tables/013_per_day.sql" suffix(, 0)
};
static const char stream[] = {
#embed "tables/014_stream.sql" suffix(, 0)
};
static const char seo_aeo[] = {
#embed "tables/015_seo_aeo.sql" suffix(, 0)
};
#else
#define EMBED_CSTR(sym, path) \
    __asm__(".section .rodata\n.balign 8\n" #sym ":\n.incbin \"" path "\"\n.byte 0\n.previous\n"); \
    extern const char sym[];
EMBED_CSTR(first, "tables/001_initial.sql")
EMBED_CSTR(activity, "tables/002_activity.sql")
EMBED_CSTR(rate_limits, "tables/003_rate_limits.sql")
EMBED_CSTR(posts, "tables/004_posts.sql")
EMBED_CSTR(delivery_ref, "tables/005_delivery_ref.sql")
EMBED_CSTR(direct, "tables/006_direct.sql")
EMBED_CSTR(cmo, "tables/007_cmo.sql")
EMBED_CSTR(leaves_as, "tables/008_leaves_as.sql")
EMBED_CSTR(talk, "tables/009_talk.sql")
EMBED_CSTR(talk_pictures, "tables/010_talk_pictures.sql")
EMBED_CSTR(handed_in, "tables/011_handed_in.sql")
EMBED_CSTR(asked_at_rev, "tables/012_asked_at_rev.sql")
EMBED_CSTR(per_day, "tables/013_per_day.sql")
EMBED_CSTR(stream, "tables/014_stream.sql")
EMBED_CSTR(seo_aeo, "tables/015_seo_aeo.sql")
#endif

static const char *const steps[] = {first, activity, rate_limits, posts, delivery_ref, direct, cmo, leaves_as, talk, talk_pictures, handed_in, asked_at_rev, per_day, stream, seo_aeo};

// Step `n`, counted from 1 as the files are. 0 after the last one.
uint64_t core_tables_step(uint64_t n) {
    return n >= 1 && n <= sizeof steps / sizeof steps[0] ? (uint64_t)steps[n - 1] : 0;
}

// How long a yes can be taken back. Read from the person's own environment and from nowhere else:
// `mktg/env.blood` refuses it from a project's .env.local. -1: not set, or not from 0 to 3600.
double core_undo_seconds(void) {
    const char *raw = getenv("MKTG_STUDIO_UNDO_SECONDS");
    if (!raw || !*raw) return -1;
    char *end;
    double n = strtod(raw, &end);
    return *end == 0 && n >= 0 && n <= 3600 ? n : -1;
}
