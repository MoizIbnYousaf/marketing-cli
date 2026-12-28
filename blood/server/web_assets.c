#include <stdint.h>

// Embedded unmodified blood-web runtime, pure-Blood wasm32 live bridge, and all 10 Studio TTF fonts.
#if defined(__has_embed)
static const unsigned char asset_blood_dom[] = {
#embed "../web/js/blood-dom.min.js"
};
static const unsigned char asset_bridge_wasm[] = {
#embed "studio-bridge.wasm"
};
static const unsigned char asset_font_text[] = {
#embed "../app/fonts/text.ttf"
};
static const unsigned char asset_font_strong[] = {
#embed "../app/fonts/strong.ttf"
};
static const unsigned char asset_font_mark[] = {
#embed "../app/fonts/mark.ttf"
};
static const unsigned char asset_font_hello[] = {
#embed "../app/fonts/hello.ttf"
};
static const unsigned char asset_font_signs[] = {
#embed "../app/fonts/signs.ttf"
};
static const unsigned char asset_font_title[] = {
#embed "../app/fonts/title.ttf"
};
static const unsigned char asset_font_lead[] = {
#embed "../app/fonts/lead.ttf"
};
static const unsigned char asset_font_loud[] = {
#embed "../app/fonts/loud.ttf"
};
static const unsigned char asset_font_slant[] = {
#embed "../app/fonts/slant.ttf"
};
static const unsigned char asset_font_hidden[] = {
#embed "../app/fonts/hidden.ttf"
};

#define ASSET_ENTRY(arr) { (const unsigned char *)(arr), sizeof(arr) }
#else
#define DEFINE_INCBIN(sym, path) \
    __asm__(".section .rodata\n.balign 8\n" #sym ":\n.incbin \"" path "\"\n" #sym "_end:\n.previous\n"); \
    extern const unsigned char sym[]; \
    extern const unsigned char sym##_end[];

DEFINE_INCBIN(asset_blood_dom, "../web/js/blood-dom.min.js")
DEFINE_INCBIN(asset_bridge_wasm, "studio-bridge.wasm")
DEFINE_INCBIN(asset_font_text, "../app/fonts/text.ttf")
DEFINE_INCBIN(asset_font_strong, "../app/fonts/strong.ttf")
DEFINE_INCBIN(asset_font_mark, "../app/fonts/mark.ttf")
DEFINE_INCBIN(asset_font_hello, "../app/fonts/hello.ttf")
DEFINE_INCBIN(asset_font_signs, "../app/fonts/signs.ttf")
DEFINE_INCBIN(asset_font_title, "../app/fonts/title.ttf")
DEFINE_INCBIN(asset_font_lead, "../app/fonts/lead.ttf")
DEFINE_INCBIN(asset_font_loud, "../app/fonts/loud.ttf")
DEFINE_INCBIN(asset_font_slant, "../app/fonts/slant.ttf")
DEFINE_INCBIN(asset_font_hidden, "../app/fonts/hidden.ttf")
#endif

typedef struct {
    const unsigned char *ptr;
    uint64_t len;
} StudioWebAsset;

static StudioWebAsset studio_web_asset_at(uint32_t idx) {
#if defined(__has_embed)
    switch (idx) {
        case 0: return (StudioWebAsset)ASSET_ENTRY(asset_blood_dom);
        case 1: return (StudioWebAsset)ASSET_ENTRY(asset_bridge_wasm);
        case 2: return (StudioWebAsset)ASSET_ENTRY(asset_font_text);
        case 3: return (StudioWebAsset)ASSET_ENTRY(asset_font_strong);
        case 4: return (StudioWebAsset)ASSET_ENTRY(asset_font_mark);
        case 5: return (StudioWebAsset)ASSET_ENTRY(asset_font_hello);
        case 6: return (StudioWebAsset)ASSET_ENTRY(asset_font_signs);
        case 7: return (StudioWebAsset)ASSET_ENTRY(asset_font_title);
        case 8: return (StudioWebAsset)ASSET_ENTRY(asset_font_lead);
        case 9: return (StudioWebAsset)ASSET_ENTRY(asset_font_loud);
        case 10: return (StudioWebAsset)ASSET_ENTRY(asset_font_slant);
        case 11: return (StudioWebAsset)ASSET_ENTRY(asset_font_hidden);
        default: return (StudioWebAsset){ 0, 0 };
    }
#else
#define INCBIN_RET(sym) return (StudioWebAsset){ sym, (uint64_t)(sym##_end - sym) }
    switch (idx) {
        case 0: INCBIN_RET(asset_blood_dom);
        case 1: INCBIN_RET(asset_bridge_wasm);
        case 2: INCBIN_RET(asset_font_text);
        case 3: INCBIN_RET(asset_font_strong);
        case 4: INCBIN_RET(asset_font_mark);
        case 5: INCBIN_RET(asset_font_hello);
        case 6: INCBIN_RET(asset_font_signs);
        case 7: INCBIN_RET(asset_font_title);
        case 8: INCBIN_RET(asset_font_lead);
        case 9: INCBIN_RET(asset_font_loud);
        case 10: INCBIN_RET(asset_font_slant);
        case 11: INCBIN_RET(asset_font_hidden);
        default: return (StudioWebAsset){ 0, 0 };
    }
#undef INCBIN_RET
#endif
}

uint64_t studio_api_web_asset_start(uint32_t idx) {
    return (uint64_t)(uintptr_t)studio_web_asset_at(idx).ptr;
}

uint64_t studio_api_web_asset_size(uint32_t idx) {
    return studio_web_asset_at(idx).len;
}
