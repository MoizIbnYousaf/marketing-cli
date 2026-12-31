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
static const char keep_numbers[] = {
#embed "tables/016_keep_numbers.sql" suffix(, 0)
};
static const char publishing_parity[] = {
#embed "tables/017_publishing_parity.sql" suffix(, 0)
};
static const char format_scorecard[] = {
#embed "tables/018_format_scorecard.sql" suffix(, 0)
};
static const char inventory[] = {
#embed "tables/019_inventory.sql" suffix(, 0)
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
EMBED_CSTR(keep_numbers, "tables/016_keep_numbers.sql")
EMBED_CSTR(publishing_parity, "tables/017_publishing_parity.sql")
EMBED_CSTR(format_scorecard, "tables/018_format_scorecard.sql")
EMBED_CSTR(inventory, "tables/019_inventory.sql")
#endif

static const char *const steps[] = {first, activity, rate_limits, posts, delivery_ref, direct, cmo, leaves_as, talk, talk_pictures, handed_in, asked_at_rev, per_day, stream, seo_aeo, keep_numbers, publishing_parity, format_scorecard, inventory};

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
