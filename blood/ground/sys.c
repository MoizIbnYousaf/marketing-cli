// Cross-platform OS boundary for blood/ground (macOS + Linux).
// Keeps every cryptographic hash, P-256 signing, Brotli decode, DNS lookup,
// and ICU call on the host OS's own vetted libraries.
#if defined(__linux__)
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#define OPENSSL_SUPPRESS_DEPRECATED 1
#endif

#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#if defined(__APPLE__)
#include <CommonCrypto/CommonDigest.h>
#include <CommonCrypto/CommonHMAC.h>
#include <CommonCrypto/CommonRandom.h>
#include <CoreFoundation/CoreFoundation.h>
#include <Security/Security.h>
#include <compression.h>
#include <resolv.h>
#elif defined(__linux__)
#include <brotli/decode.h>
#include <openssl/bn.h>
#include <openssl/core_names.h>
#include <openssl/ecdsa.h>
#include <openssl/evp.h>
#include <openssl/hmac.h>
#include <openssl/param_build.h>
#include <openssl/rand.h>
#include <openssl/sha.h>
#include <resolv.h>
#include <unicode/ubrk.h>
#include <unicode/ucal.h>
#include <unicode/ucnv.h>
#include <unicode/ucol.h>
#include <unicode/uldnames.h>
#include <unicode/unorm2.h>
#include <unicode/ustring.h>
#else
#error "ground/sys.c supports macOS and Linux"
#endif

// --- SHA-256, HMAC-SHA256, CSPRNG, monotonic uptime clock ---

#if defined(__APPLE__)
_Static_assert(sizeof(CC_SHA256_CTX) <= 128, "CC_SHA256_CTX exceeds 128 bytes");
#elif defined(__linux__)
_Static_assert(sizeof(SHA256_CTX) <= 128, "SHA256_CTX exceeds 128 bytes");
#endif

void ground_sha256(const uint8_t *data, uint64_t len, uint8_t *out) {
#if defined(__APPLE__)
    CC_SHA256(data, (CC_LONG)len, out);
#else
    unsigned int out_len = 0;
    if (EVP_Digest(data, (size_t)len, out, &out_len, EVP_sha256(), NULL) != 1) {
        abort();
    }
#endif
}

int32_t ground_sha256_init(uint64_t *state) {
    memset(state, 0, 128);
#if defined(__APPLE__)
    return CC_SHA256_Init((CC_SHA256_CTX *)state);
#else
    return SHA256_Init((SHA256_CTX *)state);
#endif
}

int32_t ground_sha256_update(uint64_t *state, const uint8_t *data, uint64_t len) {
#if defined(__APPLE__)
    return CC_SHA256_Update((CC_SHA256_CTX *)state, data, (CC_LONG)len);
#else
    return SHA256_Update((SHA256_CTX *)state, data, (size_t)len);
#endif
}

int32_t ground_sha256_final(uint8_t *out, uint64_t *state) {
#if defined(__APPLE__)
    return CC_SHA256_Final(out, (CC_SHA256_CTX *)state);
#else
    return SHA256_Final(out, (SHA256_CTX *)state);
#endif
}

void ground_hmac_sha256(const uint8_t *key, uint64_t key_len, const uint8_t *data, uint64_t len, uint8_t *out) {
#if defined(__APPLE__)
    CCHmac(kCCHmacAlgSHA256, key, (size_t)key_len, data, (size_t)len, out);
#else
    unsigned int out_len = 0;
    if (HMAC(EVP_sha256(), key, (int)key_len, data, (size_t)len, out, &out_len) == NULL) {
        abort();
    }
#endif
}

int32_t ground_random_bytes(uint8_t *out, uint64_t n) {
    if (n == 0) return 0;
#if defined(__APPLE__)
    return (int32_t)CCRandomGenerateBytes(out, (size_t)n);
#else
    return RAND_bytes(out, (int)n) == 1 ? 0 : -1;
#endif
}

uint64_t ground_clock_monotonic_ns(void) {
#if defined(__APPLE__)
    return clock_gettime_nsec_np(CLOCK_MONOTONIC);
#else
    struct timespec ts;
#if defined(CLOCK_BOOTTIME)
    if (clock_gettime(CLOCK_BOOTTIME, &ts) == 0) {
        return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
    }
#endif
    if (clock_gettime(CLOCK_MONOTONIC, &ts) == 0) {
        return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
    }
    return 0;
#endif
}

// --- P-256 ECDSA (RFC 7518 JWK raw 97-byte key + raw 64-byte r||s signature) ---

#if defined(__APPLE__)
static CFDictionaryRef p256_attrs(void) {
    int32_t bits = 256;
    CFNumberRef size = CFNumberCreate(NULL, kCFNumberSInt32Type, &bits);
    const void *keys[3] = { kSecAttrKeyType, kSecAttrKeyClass, kSecAttrKeySizeInBits };
    const void *vals[3] = { kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeyClassPrivate, size };
    CFDictionaryRef dict = CFDictionaryCreate(
        NULL, keys, vals, 3, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks
    );
    CFRelease(size);
    return dict;
}
#endif

int32_t ground_p256_make(uint8_t *out97) {
#if defined(__APPLE__)
    CFDictionaryRef attrs = p256_attrs();
    CFErrorRef err = NULL;
    SecKeyRef key = SecKeyCreateRandomKey(attrs, &err);
    CFRelease(attrs);
    if (!key) {
        if (err) CFRelease(err);
        return 0;
    }
    CFDataRef raw = SecKeyCopyExternalRepresentation(key, &err);
    CFRelease(key);
    if (!raw) {
        if (err) CFRelease(err);
        return 0;
    }
    int32_t ok = 0;
    if (CFDataGetLength(raw) == 97) {
        memcpy(out97, CFDataGetBytePtr(raw), 97);
        ok = 1;
    }
    CFRelease(raw);
    return ok;
#else
    EVP_PKEY *pkey = EVP_PKEY_Q_keygen(NULL, NULL, "EC", "P-256");
    if (!pkey) return 0;
    int32_t ok = 0;
    size_t pub_len = 0;
    BIGNUM *priv = NULL;
    if (EVP_PKEY_get_octet_string_param(pkey, OSSL_PKEY_PARAM_PUB_KEY, out97, 65, &pub_len) == 1 &&
        pub_len == 65 && out97[0] == 0x04 &&
        EVP_PKEY_get_bn_param(pkey, OSSL_PKEY_PARAM_PRIV_KEY, &priv) == 1 &&
        priv != NULL &&
        BN_bn2binpad(priv, out97 + 65, 32) == 32) {
        ok = 1;
    }
    if (priv) BN_clear_free(priv);
    EVP_PKEY_free(pkey);
    return ok;
#endif
}

int32_t ground_p256_sign(const uint8_t *raw97, const uint8_t *data, uint64_t data_len, uint8_t *out64) {
    if (!raw97 || raw97[0] != 0x04) return 0;
#if defined(__APPLE__)
    CFDictionaryRef attrs = p256_attrs();
    CFDataRef key_data = CFDataCreate(NULL, raw97, 97);
    CFErrorRef err = NULL;
    SecKeyRef key = SecKeyCreateWithData(key_data, attrs, &err);
    CFRelease(key_data);
    CFRelease(attrs);
    if (!key) {
        if (err) CFRelease(err);
        return 0;
    }
    CFDataRef msg = CFDataCreate(NULL, data, (CFIndex)data_len);
    CFDataRef sig = SecKeyCreateSignature(key, kSecKeyAlgorithmECDSASignatureMessageRFC4754SHA256, msg, &err);
    CFRelease(msg);
    CFRelease(key);
    if (!sig) {
        if (err) CFRelease(err);
        return 0;
    }
    int32_t ok = 0;
    if (CFDataGetLength(sig) == 64) {
        memcpy(out64, CFDataGetBytePtr(sig), 64);
        ok = 1;
    }
    CFRelease(sig);
    return ok;
#else
    int32_t ok = 0;
    BIGNUM *priv = BN_bin2bn(raw97 + 65, 32, NULL);
    OSSL_PARAM_BLD *bld = OSSL_PARAM_BLD_new();
    OSSL_PARAM *params = NULL;
    EVP_PKEY_CTX *from_ctx = NULL;
    EVP_PKEY_CTX *chk_ctx = NULL;
    EVP_PKEY *pkey = NULL;
    EVP_MD_CTX *md = NULL;
    unsigned char der[128];
    size_t der_len = sizeof(der);

    if (!priv || !bld) goto done;
    if (OSSL_PARAM_BLD_push_utf8_string(bld, OSSL_PKEY_PARAM_GROUP_NAME, "prime256v1", 0) != 1 ||
        OSSL_PARAM_BLD_push_octet_string(bld, OSSL_PKEY_PARAM_PUB_KEY, raw97, 65) != 1 ||
        OSSL_PARAM_BLD_push_BN(bld, OSSL_PKEY_PARAM_PRIV_KEY, priv) != 1) {
        goto done;
    }
    params = OSSL_PARAM_BLD_to_param(bld);
    if (!params) goto done;
    from_ctx = EVP_PKEY_CTX_new_from_name(NULL, "EC", NULL);
    if (!from_ctx || EVP_PKEY_fromdata_init(from_ctx) != 1 ||
        EVP_PKEY_fromdata(from_ctx, &pkey, EVP_PKEY_KEYPAIR, params) != 1 || !pkey) {
        goto done;
    }
    // Reject off-curve points, zero private scalars, or mismatched pub/priv pairs.
    chk_ctx = EVP_PKEY_CTX_new_from_pkey(NULL, pkey, NULL);
    if (!chk_ctx || EVP_PKEY_check(chk_ctx) != 1) {
        goto done;
    }
    md = EVP_MD_CTX_new();
    if (!md || EVP_DigestSignInit(md, NULL, EVP_sha256(), NULL, pkey) != 1 ||
        EVP_DigestSign(md, der, &der_len, data, (size_t)data_len) != 1) {
        goto done;
    }
    {
        const unsigned char *p = der;
        ECDSA_SIG *ecsig = d2i_ECDSA_SIG(NULL, &p, (long)der_len);
        if (ecsig) {
            const BIGNUM *r = NULL;
            const BIGNUM *s = NULL;
            ECDSA_SIG_get0(ecsig, &r, &s);
            if (r && s && BN_bn2binpad(r, out64, 32) == 32 && BN_bn2binpad(s, out64 + 32, 32) == 32) {
                ok = 1;
            }
            ECDSA_SIG_free(ecsig);
        }
    }
done:
    if (md) EVP_MD_CTX_free(md);
    if (chk_ctx) EVP_PKEY_CTX_free(chk_ctx);
    if (pkey) EVP_PKEY_free(pkey);
    if (from_ctx) EVP_PKEY_CTX_free(from_ctx);
    if (params) OSSL_PARAM_free(params);
    if (bld) OSSL_PARAM_BLD_free(bld);
    if (priv) BN_clear_free(priv);
    return ok;
#endif
}

// --- Brotli decode ---

uint64_t ground_brotli_decode(uint8_t *to, uint64_t to_len, const uint8_t *from, uint64_t from_len) {
    if (!to || to_len == 0 || !from || from_len == 0) return 0;
#if defined(__APPLE__)
    return (uint64_t)compression_decode_buffer(to, (size_t)to_len, from, (size_t)from_len, NULL, COMPRESSION_BROTLI);
#else
    size_t decoded_size = (size_t)to_len;
    BrotliDecoderResult rc = BrotliDecoderDecompress((size_t)from_len, from, &decoded_size, to);
    if (rc != BROTLI_DECODER_RESULT_SUCCESS) return 0;
    return (uint64_t)decoded_size;
#endif
}

// --- DNS resolver ---

int32_t ground_dns_query(const char *name, int32_t dclass, int32_t type, uint8_t *answer, int32_t most) {
    if (!name || !answer || most <= 0) return -2;
#if defined(__APPLE__)
    struct __res_9_state st;
    memset(&st, 0, sizeof(st));
    if (res_9_ninit(&st) != 0) return -2;
    st.retrans = 3;
    st.retry = 1;
    int n = res_9_nquery(&st, name, dclass, type, answer, most);
    res_9_ndestroy(&st);
    return (int32_t)n;
#else
    struct __res_state st;
    memset(&st, 0, sizeof(st));
    if (res_ninit(&st) != 0) return -2;
    st.retrans = 3;
    st.retry = 1;
    int n = res_nquery(&st, name, dclass, type, answer, most);
    res_nclose(&st);
    return (int32_t)n;
#endif
}

// --- ICU wrappers (resolves Linux versioned symbols automatically via headers) ---

#if defined(__APPLE__)
extern const void *unorm2_getNFCInstance(int32_t *err);
extern const void *unorm2_getNFDInstance(int32_t *err);
extern const void *unorm2_getNFKCInstance(int32_t *err);
extern const void *unorm2_getNFKDInstance(int32_t *err);
extern int32_t unorm2_normalize(const void *norm2, const uint16_t *src, int32_t len, uint16_t *dst, int32_t cap, int32_t *err);
extern int32_t u_strToLower(uint16_t *dst, int32_t cap, const uint16_t *src, int32_t len, const char *locale, int32_t *err);
extern int32_t u_strToUpper(uint16_t *dst, int32_t cap, const uint16_t *src, int32_t len, const char *locale, int32_t *err);
extern void *ucol_open(const char *loc, int32_t *err);
extern int32_t ucol_strcoll(const void *coll, const uint16_t *a, int32_t alen, const uint16_t *b, int32_t blen);
extern void ucol_close(void *coll);
extern void *uldn_open(const char *locale, int32_t dialect, int32_t *err);
extern int32_t uldn_regionDisplayName(const void *ldn, const char *region, uint16_t *dst, int32_t cap, int32_t *err);
extern void uldn_close(void *ldn);
extern int32_t ucal_getCanonicalTimeZoneID(const uint16_t *id, int32_t len, uint16_t *dst, int32_t cap, int8_t *is_sys, int32_t *err);
extern void *ubrk_open(int32_t type, const char *locale, const uint16_t *text, int32_t len, int32_t *err);
extern int32_t ubrk_next(void *bi);
extern int32_t ubrk_getRuleStatus(void *bi);
extern void ubrk_close(void *bi);
extern int32_t ucnv_convert(const char *to, const char *from, char *dst, int32_t cap, const char *src, int32_t len, int32_t *err);
extern void *ucnv_open(const char *name, int32_t *err);
extern int32_t ucnv_toUChars(void *cnv, uint16_t *dst, int32_t cap, const char *src, int32_t len, int32_t *err);
extern void ucnv_close(void *cnv);
#endif

uint64_t ground_icu_nfc(int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)unorm2_getNFCInstance(failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    const UNormalizer2 *inst = unorm2_getNFCInstance(&err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)inst;
#endif
}

uint64_t ground_icu_nfd(int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)unorm2_getNFDInstance(failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    const UNormalizer2 *inst = unorm2_getNFDInstance(&err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)inst;
#endif
}

uint64_t ground_icu_nfkc(int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)unorm2_getNFKCInstance(failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    const UNormalizer2 *inst = unorm2_getNFKCInstance(&err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)inst;
#endif
}

uint64_t ground_icu_nfkd(int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)unorm2_getNFKDInstance(failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    const UNormalizer2 *inst = unorm2_getNFKDInstance(&err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)inst;
#endif
}

int32_t ground_icu_normalize(uint64_t form, const uint16_t *s, int32_t n, uint16_t *out, int32_t most, int32_t *failed) {
#if defined(__APPLE__)
    return unorm2_normalize((const void *)(uintptr_t)form, s, n, out, most, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = unorm2_normalize((const UNormalizer2 *)(uintptr_t)form, (const UChar *)s, n, (UChar *)out, most, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

int32_t ground_icu_lower(uint16_t *out, int32_t most, const uint16_t *s, int32_t n, const char *locale, int32_t *failed) {
#if defined(__APPLE__)
    return u_strToLower(out, most, s, n, locale, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = u_strToLower((UChar *)out, most, (const UChar *)s, n, locale, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

int32_t ground_icu_upper(uint16_t *out, int32_t most, const uint16_t *s, int32_t n, const char *locale, int32_t *failed) {
#if defined(__APPLE__)
    return u_strToUpper(out, most, s, n, locale, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = u_strToUpper((UChar *)out, most, (const UChar *)s, n, locale, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

uint64_t ground_icu_open_order(const char *locale, int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)ucol_open(locale, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    UCollator *c = ucol_open(locale, &err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)c;
#endif
}

int32_t ground_icu_compare(uint64_t order, const uint16_t *a, int32_t an, const uint16_t *b, int32_t bn) {
#if defined(__APPLE__)
    return ucol_strcoll((const void *)(uintptr_t)order, a, an, b, bn);
#else
    return (int32_t)ucol_strcoll((const UCollator *)(uintptr_t)order, (const UChar *)a, an, (const UChar *)b, bn);
#endif
}

void ground_icu_close_order(uint64_t order) {
#if defined(__APPLE__)
    ucol_close((void *)(uintptr_t)order);
#else
    ucol_close((UCollator *)(uintptr_t)order);
#endif
}

uint64_t ground_icu_open_names(const char *locale, int32_t dialect, int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)uldn_open(locale, dialect, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    ULocaleDisplayNames *d = uldn_open(locale, (UDialectHandling)dialect, &err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)d;
#endif
}

int32_t ground_icu_country_name(uint64_t names, const char *code, uint16_t *out, int32_t most, int32_t *failed) {
#if defined(__APPLE__)
    return uldn_regionDisplayName((const void *)(uintptr_t)names, code, out, most, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = uldn_regionDisplayName((const ULocaleDisplayNames *)(uintptr_t)names, code, (UChar *)out, most, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

void ground_icu_close_names(uint64_t names) {
#if defined(__APPLE__)
    uldn_close((void *)(uintptr_t)names);
#else
    uldn_close((ULocaleDisplayNames *)(uintptr_t)names);
#endif
}

int32_t ground_icu_one_zone(const uint16_t *id, int32_t n, uint16_t *out, int32_t most, int8_t *known, int32_t *failed) {
#if defined(__APPLE__)
    return ucal_getCanonicalTimeZoneID(id, n, out, most, known, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    UBool is_sys = 0;
    int32_t res = ucal_getCanonicalTimeZoneID((const UChar *)id, n, (UChar *)out, most, &is_sys, &err);
    *known = (int8_t)is_sys;
    *failed = (int32_t)err;
    return res;
#endif
}

uint64_t ground_icu_open_breaks(int32_t kind, const char *locale, uint64_t text, int32_t n, int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)ubrk_open(kind, locale, (const uint16_t *)(uintptr_t)text, n, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    UBreakIterator *bi = ubrk_open((UBreakIteratorType)kind, locale, (const UChar *)(uintptr_t)text, n, &err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)bi;
#endif
}

int32_t ground_icu_next_break(uint64_t breaks) {
#if defined(__APPLE__)
    return ubrk_next((void *)(uintptr_t)breaks);
#else
    return ubrk_next((UBreakIterator *)(uintptr_t)breaks);
#endif
}

int32_t ground_icu_break_kind(uint64_t breaks) {
#if defined(__APPLE__)
    return ubrk_getRuleStatus((void *)(uintptr_t)breaks);
#else
    return ubrk_getRuleStatus((UBreakIterator *)(uintptr_t)breaks);
#endif
}

void ground_icu_close_breaks(uint64_t breaks) {
#if defined(__APPLE__)
    ubrk_close((void *)(uintptr_t)breaks);
#else
    ubrk_close((UBreakIterator *)(uintptr_t)breaks);
#endif
}

int32_t ground_icu_convert(const char *to, const char *from, uint8_t *out, int32_t most, const uint8_t *s, int32_t n, int32_t *failed) {
#if defined(__APPLE__)
    return ucnv_convert(to, from, (char *)out, most, (const char *)s, n, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = ucnv_convert(to, from, (char *)out, most, (const char *)s, n, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

uint64_t ground_icu_open_letters(const char *name, int32_t *failed) {
#if defined(__APPLE__)
    return (uint64_t)(uintptr_t)ucnv_open(name, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    UConverter *c = ucnv_open(name, &err);
    *failed = (int32_t)err;
    return (uint64_t)(uintptr_t)c;
#endif
}

int32_t ground_icu_read_letters(uint64_t letters, uint16_t *out, int32_t most, const uint8_t *bytes, int32_t n, int32_t *failed) {
#if defined(__APPLE__)
    return ucnv_toUChars((void *)(uintptr_t)letters, out, most, (const char *)bytes, n, failed);
#else
    UErrorCode err = (UErrorCode)(*failed);
    int32_t res = ucnv_toUChars((UConverter *)(uintptr_t)letters, (UChar *)out, most, (const char *)bytes, n, &err);
    *failed = (int32_t)err;
    return res;
#endif
}

void ground_icu_close_letters(uint64_t letters) {
#if defined(__APPLE__)
    ucnv_close((void *)(uintptr_t)letters);
#else
    ucnv_close((UConverter *)(uintptr_t)letters);
#endif
}

// Bounded curl write callback for `cut: true`: copies up to `cap` bytes deterministically across macOS and glibc/musl.
typedef struct {
    uint8_t *buf;
    uint64_t cap;
    uint64_t len;
} GroundCut;

static size_t ground_cut_cb(const char *ptr, size_t size, size_t nmemb, void *userdata) {
    GroundCut *c = (GroundCut *)userdata;
    size_t total = size * nmemb;
    if (!c || total == 0) return 0;
    uint64_t room = c->len < c->cap ? (c->cap - c->len) : 0;
    uint64_t take = (uint64_t)total < room ? (uint64_t)total : room;
    if (take > 0) {
        memcpy(c->buf + c->len, ptr, (size_t)take);
        c->len += take;
    }
    return take < (uint64_t)total ? 0 : total;
}

uint64_t ground_cut_open(uint64_t buf, uint64_t cap) {
    GroundCut *c = (GroundCut *)calloc(1, sizeof(GroundCut));
    if (!c) return 0;
    c->buf = (uint8_t *)(uintptr_t)buf;
    c->cap = cap;
    c->len = 0;
    return (uint64_t)(uintptr_t)c;
}

uint64_t ground_cut_fn(void) { return (uint64_t)(uintptr_t)&ground_cut_cb; }
uint64_t ground_fwrite_fn(void) { return (uint64_t)(uintptr_t)&fwrite; }
uint64_t ground_cut_len(uint64_t handle) { return handle ? ((GroundCut *)(uintptr_t)handle)->len : 0; }
void ground_cut_close(uint64_t handle) { free((void *)(uintptr_t)handle); }

#if defined(__linux__)
#include <pthread.h>
#include <signal.h>
#include <termios.h>
#include <unistd.h>

// A non-interactive shell can start Studio in its own foreground group.
// Ctrl+C would also kill that shell even after Studio shut down cleanly.
// Move only a foreground child of the terminal's group leader. An interactive
// shell with job control has already given its child a group of its own.
static int studio_foreground(pid_t group) {
    sigset_t one, saved;
    sigemptyset(&one);
    sigaddset(&one, SIGTTOU);
    if (pthread_sigmask(SIG_BLOCK, &one, &saved)) return -1;
    int rc = tcsetpgrp(STDIN_FILENO, group);
    if (pthread_sigmask(SIG_SETMASK, &saved, NULL)) return -1;
    return rc;
}
#endif

int32_t ground_studio_foreground(void) {
#if defined(__linux__)
    pid_t group = getpgrp(), me = getpid();
    if (group == me || group != getppid() || !isatty(STDOUT_FILENO)
        || tcgetpgrp(STDIN_FILENO) != group || tcgetsid(STDIN_FILENO) != group) return 0;
    if (setpgid(0, 0)) return 0;
    if (!studio_foreground(me)) return group;
    // If the terminal went away, keep the caller's original process group.
    if (setpgid(0, group)) return -1;
#endif
    return 0;
}

int32_t ground_studio_return(int32_t group) {
#if defined(__linux__)
    if (group > 0) {
        // Never claim back a terminal that someone else now owns.
        if (tcgetpgrp(STDIN_FILENO) == getpid() && studio_foreground(group)) return -1;
        if (setpgid(0, group)) return -1;
    }
#else
    (void)group;
#endif
    return 0;
}
