// Cross-platform OS boundary for blood/ground (macOS + Linux).
// Keeps every cryptographic hash, P-256 signing, Brotli decode, and DNS lookup
// on the host OS's own vetted libraries. Linux ICU is linked from the pinned
// static archives in ground/.portable so the binary does not depend on a distro
// ICU soname (Ubuntu 24.04 uses ICU 74; Debian 13 uses ICU 76).
#if defined(__linux__)
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#define OPENSSL_SUPPRESS_DEPRECATED 1
#endif

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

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

// --- ICU wrappers (Linux uses the pinned static ICU headers and archives) ---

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

// Bounded dynamic curl write sink: grows lazily up to `cap` bytes, preventing both gzip-bomb OOM and
// open_memstream FILE* UAF/leaks on early error.
typedef struct {
    uint8_t *buf;
    uint64_t cap;
    uint64_t alloc;
    uint64_t len;
    int overflowed;
} GroundCap;

static size_t ground_cap_cb(const char *ptr, size_t size, size_t nmemb, void *userdata) {
    GroundCap *c = (GroundCap *)userdata;
    if (!c) return 0;
    if (size != 0 && nmemb > SIZE_MAX / size) { c->overflowed = 1; return 0; }
    size_t total = size * nmemb;
    if (total == 0) return 0;
    uint64_t room = c->len < c->cap ? (c->cap - c->len) : 0;
    uint64_t take = (uint64_t)total < room ? (uint64_t)total : room;
    if (take > 0) {
        uint64_t need = c->len + take;
        if (need > c->alloc) {
            uint64_t next = c->alloc ? c->alloc : 4096u;
            while (next < need) {
                if (next >= c->cap) { next = c->cap; break; }
                next = next > c->cap / 2u ? c->cap : next * 2u;
            }
            if (next < need) next = need;
            uint8_t *grown = (uint8_t *)realloc(c->buf, (size_t)next);
            if (!grown) { c->overflowed = 1; return 0; }
            c->buf = grown;
            c->alloc = next;
        }
        memcpy(c->buf + c->len, ptr, (size_t)take);
        c->len += take;
    }
    if (take < (uint64_t)total) {
        c->overflowed = 1;
        return 0;
    }
    return total;
}

uint64_t ground_cap_open(uint64_t cap) {
    GroundCap *c = (GroundCap *)calloc(1, sizeof(GroundCap));
    if (!c) return 0;
    c->cap = cap;
    return (uint64_t)(uintptr_t)c;
}

uint64_t ground_cap_fn(void) { return (uint64_t)(uintptr_t)&ground_cap_cb; }
uint64_t ground_cap_ptr(uint64_t handle) { return handle ? (uint64_t)(uintptr_t)((GroundCap *)(uintptr_t)handle)->buf : 0; }
uint64_t ground_cap_len(uint64_t handle) { return handle ? ((GroundCap *)(uintptr_t)handle)->len : 0; }
int32_t ground_cap_overflow(uint64_t handle) { return handle ? ((GroundCap *)(uintptr_t)handle)->overflowed : 0; }
void ground_cap_close(uint64_t handle) {
    if (!handle) return;
    GroundCap *c = (GroundCap *)(uintptr_t)handle;
    free(c->buf);
    free(c);
}

#if defined(__linux__)
#include <pthread.h>
#include <termios.h>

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

// --- POSIX AF_UNIX socketpair, SCM_RIGHTS FD passing, and inherit-FD child spawn ---

static int ground_set_cloexec(int fd) {
    int flags = fcntl(fd, F_GETFD, 0);
    if (flags < 0) return -1;
    return fcntl(fd, F_SETFD, flags | FD_CLOEXEC);
}

int32_t ground_unix_socketpair(int32_t *out_fds) {
    if (!out_fds) {
        errno = EINVAL;
        return -1;
    }
    int fds[2] = { -1, -1 };
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, fds) != 0) {
        return -1;
    }
    if (ground_set_cloexec(fds[0]) != 0 || ground_set_cloexec(fds[1]) != 0) {
        int saved = errno;
        close(fds[0]);
        close(fds[1]);
        errno = saved;
        return -1;
    }
    int fl = fcntl(fds[0], F_GETFL, 0);
    if (fl < 0 || fcntl(fds[0], F_SETFL, fl | O_NONBLOCK) != 0) {
        int saved = errno;
        close(fds[0]);
        close(fds[1]);
        errno = saved;
        return -1;
    }
#if defined(SO_NOSIGPIPE)
    int one = 1;
    (void)setsockopt(fds[0], SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof(one));
    (void)setsockopt(fds[1], SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof(one));
#endif
    out_fds[0] = (int32_t)fds[0];
    out_fds[1] = (int32_t)fds[1];
    return 0;
}

int32_t ground_unix_send_fd(int32_t sock, int32_t fd_to_send, const uint8_t *msg, uint64_t len) {
    if (sock < 0) {
        errno = EBADF;
        return -1;
    }
    if (len == 0) {
        if (fd_to_send >= 0) {
            errno = EINVAL;
            return -1;
        }
        return 0;
    }
    if (!msg) {
        errno = EINVAL;
        return -1;
    }
    int flags = 0;
#if defined(MSG_NOSIGNAL)
    flags = MSG_NOSIGNAL;
#endif
    const uint64_t deadline = ground_clock_monotonic_ns() + 2000000000ULL;
    uint64_t offset = 0;
    int fd_sent = 0;
    while (offset < len) {
        struct iovec iov;
        iov.iov_base = (void *)(msg + offset);
        iov.iov_len = (size_t)(len - offset);
        struct msghdr hdr;
        memset(&hdr, 0, sizeof(hdr));
        hdr.msg_iov = &iov;
        hdr.msg_iovlen = 1;
        union {
            char buf[CMSG_SPACE(sizeof(int))];
            struct cmsghdr align;
        } ctrl;
        if (!fd_sent && fd_to_send >= 0) {
            memset(&ctrl, 0, sizeof(ctrl));
            hdr.msg_control = ctrl.buf;
            hdr.msg_controllen = sizeof(ctrl.buf);
            struct cmsghdr *cmsg = CMSG_FIRSTHDR(&hdr);
            cmsg->cmsg_level = SOL_SOCKET;
            cmsg->cmsg_type = SCM_RIGHTS;
            cmsg->cmsg_len = CMSG_LEN(sizeof(int));
            int fd_val = (int)fd_to_send;
            memcpy(CMSG_DATA(cmsg), &fd_val, sizeof(int));
        }
        ssize_t n = sendmsg((int)sock, &hdr, flags);
        if (n > 0) {
            offset += (uint64_t)n;
            fd_sent = 1;
            continue;
        }
        if (n == 0) {
            errno = EPIPE;
            return -1;
        }
        if (errno == EINTR) continue;
        if (errno == EAGAIN || errno == EWOULDBLOCK) {
            uint64_t now = ground_clock_monotonic_ns();
            if (now >= deadline) {
                errno = ETIMEDOUT;
                return -1;
            }
            int wait_ms = (int)((deadline - now + 999999ULL) / 1000000ULL);
            if (wait_ms < 1) wait_ms = 1;
            if (wait_ms > 2000) wait_ms = 2000;
            struct pollfd pfd;
            pfd.fd = (int)sock;
            pfd.events = POLLOUT;
            pfd.revents = 0;
            int pr = poll(&pfd, 1, wait_ms);
            if (pr < 0 && errno == EINTR) continue;
            if (pr <= 0 || (pfd.revents & (POLLERR | POLLHUP | POLLNVAL))) {
                if (pr == 0) errno = ETIMEDOUT;
                return -1;
            }
            continue;
        }
        return -1;
    }
    return 0;
}

int32_t ground_unix_recv_fd(int32_t sock, uint8_t *out, uint64_t cap, int32_t *out_fd) {
    if (out_fd) *out_fd = -1;
    if (sock < 0 || !out || cap == 0) {
        errno = EINVAL;
        return -1;
    }
    size_t want = cap > 0x7fffffffULL ? (size_t)0x7fffffffULL : (size_t)cap;
    int flags = MSG_DONTWAIT;
#if defined(MSG_CMSG_CLOEXEC)
    flags |= MSG_CMSG_CLOEXEC;
#endif
    for (;;) {
        struct iovec iov;
        iov.iov_base = out;
        iov.iov_len = want;
        union {
            char buf[CMSG_SPACE(sizeof(int) * 4)];
            struct cmsghdr align;
        } ctrl;
        memset(&ctrl, 0, sizeof(ctrl));
        struct msghdr hdr;
        memset(&hdr, 0, sizeof(hdr));
        hdr.msg_iov = &iov;
        hdr.msg_iovlen = 1;
        hdr.msg_control = ctrl.buf;
        hdr.msg_controllen = sizeof(ctrl.buf);
        ssize_t n = recvmsg((int)sock, &hdr, flags);
        if (n < 0) {
            if (errno == EINTR) continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) return -2;
            return -1;
        }
        int received_fd = -1;
        for (struct cmsghdr *cmsg = CMSG_FIRSTHDR(&hdr); cmsg != NULL; cmsg = CMSG_NXTHDR(&hdr, cmsg)) {
            if (cmsg->cmsg_level == SOL_SOCKET && cmsg->cmsg_type == SCM_RIGHTS) {
                if (cmsg->cmsg_len >= CMSG_LEN(sizeof(int))) {
                    size_t data_len = (size_t)(cmsg->cmsg_len - CMSG_LEN(0));
                    size_t count = data_len / sizeof(int);
                    const unsigned char *ptr = CMSG_DATA(cmsg);
                    for (size_t i = 0; i < count; i++) {
                        int fd = -1;
                        memcpy(&fd, ptr + i * sizeof(int), sizeof(int));
                        if (fd < 0) continue;
                        (void)ground_set_cloexec(fd);
                        if (received_fd < 0) {
                            received_fd = fd;
                        } else {
                            close(fd);
                        }
                    }
                }
            }
        }
        if (out_fd) {
            *out_fd = (int32_t)received_fd;
        } else if (received_fd >= 0) {
            close(received_fd);
        }
        return (int32_t)n;
    }
}

int32_t ground_spawn_with_fd(const char *exe, const char *argv_nul, uint64_t argv_len, int32_t inherit_fd, int32_t *out_pid) {
    if (out_pid) *out_pid = -1;
    if (!exe || exe[0] == '\0' || !out_pid) {
        errno = EINVAL;
        return -1;
    }
    char *copy = (char *)malloc((size_t)argv_len + 1);
    if (!copy) return -1;
    if (argv_len > 0 && argv_nul) {
        memcpy(copy, argv_nul, (size_t)argv_len);
    }
    copy[argv_len] = '\0';

    size_t cap_args = 2;
    for (uint64_t i = 0; i < argv_len; i++) {
        if (copy[i] == '\0') cap_args++;
    }
    char **argv = (char **)calloc(cap_args + 1, sizeof(char *));
    if (!argv) {
        free(copy);
        return -1;
    }
    size_t argc = 0;
    if (argv_len > 0 && argv_nul) {
        uint64_t p = 0;
        while (p < argv_len) {
            argv[argc++] = copy + p;
            while (p < argv_len && copy[p] != '\0') p++;
            if (p < argv_len) p++;
        }
    }
    if (argc == 0) {
        argv[argc++] = (char *)exe;
    }
    argv[argc] = NULL;

    int errpipe[2] = { -1, -1 };
    if (pipe(errpipe) != 0) {
        int saved = errno;
        free(argv);
        free(copy);
        errno = saved;
        return -1;
    }
    if (ground_set_cloexec(errpipe[0]) != 0 || ground_set_cloexec(errpipe[1]) != 0) {
        int saved = errno;
        close(errpipe[0]);
        close(errpipe[1]);
        free(argv);
        free(copy);
        errno = saved;
        return -1;
    }

    pid_t pid = fork();
    if (pid < 0) {
        int saved = errno;
        close(errpipe[0]);
        close(errpipe[1]);
        free(argv);
        free(copy);
        errno = saved;
        return -1;
    }
    if (pid == 0) {
        close(errpipe[0]);
        int devnull = open("/dev/null", O_RDWR);
        if (devnull >= 0) {
            if (inherit_fd != 0) (void)dup2(devnull, 0);
            if (inherit_fd != 1) (void)dup2(devnull, 1);
            if (devnull > 2 && devnull != inherit_fd && devnull != errpipe[1]) {
                close(devnull);
            }
        }
        // Close any non-CLOEXEC descriptors > 2 (such as REX_PLUGIN_PIPES) except inherit_fd.
        struct rlimit rl;
        int max_fd = 4096;
        if (getrlimit(RLIMIT_NOFILE, &rl) == 0 && rl.rlim_cur != RLIM_INFINITY) {
            if (rl.rlim_cur < (rlim_t)max_fd) max_fd = (int)rl.rlim_cur;
        }
        if (inherit_fd >= max_fd) max_fd = inherit_fd + 1;
        if (errpipe[1] >= max_fd) max_fd = errpipe[1] + 1;
        for (int fd = 3; fd < max_fd; fd++) {
            if (fd == inherit_fd || fd == errpipe[1]) continue;
            int ffl = fcntl(fd, F_GETFD, 0);
            if (ffl >= 0 && !(ffl & FD_CLOEXEC)) {
                close(fd);
            }
        }
        if (inherit_fd >= 0) {
            int fl = fcntl(inherit_fd, F_GETFD, 0);
            if (fl >= 0) (void)fcntl(inherit_fd, F_SETFD, fl & ~FD_CLOEXEC);
        }
        (void)signal(SIGPIPE, SIG_DFL);
        execv(exe, argv);
        int err = errno;
        ssize_t written = write(errpipe[1], &err, sizeof(err));
        (void)written;
        close(errpipe[1]);
        _exit(127);
    }

    close(errpipe[1]);
    free(argv);
    free(copy);

    int child_err = 0;
    ssize_t got = 0;
    do {
        got = read(errpipe[0], &child_err, sizeof(child_err));
    } while (got < 0 && errno == EINTR);
    close(errpipe[0]);

    if (got == (ssize_t)sizeof(child_err)) {
        while (waitpid(pid, NULL, 0) < 0 && errno == EINTR) {}
        errno = child_err;
        return -1;
    }
    *out_pid = (int32_t)pid;
    return 0;
}

int32_t ground_waitpid_nonblock(int32_t pid, int32_t *out_status) {
    if (pid <= 0) {
        if (out_status) *out_status = 0;
        errno = EINVAL;
        return -1;
    }
    int st = 0;
    pid_t r;
    do {
        r = waitpid((pid_t)pid, &st, WNOHANG);
    } while (r < 0 && errno == EINTR);
    if (r == 0) {
        if (out_status) *out_status = 0;
        return 0;
    }
    if (r == (pid_t)pid) {
        if (out_status) *out_status = (int32_t)st;
        return 1;
    }
    if (out_status) *out_status = 0;
    return -1;
}

int32_t ground_kill_child(int32_t pid, int32_t sig) {
    if (pid <= 0) {
        errno = EINVAL;
        return -1;
    }
    return kill((pid_t)pid, (int)sig) == 0 ? 0 : -1;
}
