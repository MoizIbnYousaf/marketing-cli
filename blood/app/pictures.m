// Pictures from the project, of any kind the Mac can read: a photo turned the way it was taken, a
// drawing in SVG with its letters as well, and the first picture of a film.

#import "views.h"
#import <AVFoundation/AVFoundation.h>
#import <ImageIO/ImageIO.h>
#import <errno.h>
#import <fcntl.h>
#import <sys/stat.h>
#import <sys/wait.h>
#import <unistd.h>

/// Nobody shows a picture of more pixels than this, and reading it would take the memory of the Mac.
static const double MOST = 100e6;

static NSString *file_at(const uint8_t *path, size_t length) { return [[NSString alloc] initWithBytes:path length:length encoding:NSUTF8StringEncoding]; }

/// The Mac draws a shape that is so many percent of its drawing so many points wide. This gives points.
static NSData *in_points(NSData *drawing) {
    NSXMLDocument *all = [[NSXMLDocument alloc] initWithData:drawing options:NSXMLNodeLoadExternalEntitiesNever error:nil];
    NSString *room = [[all.rootElement attributeForName:@"viewBox"].stringValue stringByReplacingOccurrencesOfString:@"," withString:@" "];
    NSArray<NSString *> *box = [[room componentsSeparatedByString:@" "] filteredArrayUsingPredicate:[NSPredicate predicateWithFormat:@"length > 0"]];
    if (box.count != 4) return drawing;
    NSString *parts = @"//*[contains(' rect circle ellipse text tspan image use ', concat(' ', local-name(), ' '))]/@*[substring(., string-length(.)) = '%']";
    for (NSXMLNode *of in [all nodesForXPath:parts error:nil]) {
        BOOL is_across = [@[@"x", @"cx", @"rx", @"dx", @"width"] containsObject:of.name], is_up = [@[@"y", @"cy", @"ry", @"dy", @"height"] containsObject:of.name];
        if (is_across || is_up) of.stringValue = [NSString stringWithFormat:@"%g", of.stringValue.doubleValue / 100 * box[is_across ? 2 : 3].doubleValue];
    }
    return all.XMLData;
}

static BOOL is_drawing(NSString *file) { return [file.pathExtension.lowercaseString isEqualToString:@"svg"]; }
static BOOL is_film(NSString *file) { return [@[@"mp4", @"m4v", @"mov", @"webm"] containsObject:file.pathExtension.lowercaseString]; }

static const char *find_ffmpeg(void) {
    static const char *paths[] = { "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg", NULL };
    for (int i = 0; paths[i]; i++) {
        if (access(paths[i], X_OK) == 0) return paths[i];
    }
    return "ffmpeg";
}

static CGImageRef first_of_ffmpeg(NSString *film, NSSize most) {
    const char *cpath = film.fileSystemRepresentation;
    if (!cpath || !*cpath) return NULL;
    int pfd[2];
    if (pipe(pfd) != 0) return NULL;
    pid_t pid = fork();
    if (pid < 0) { close(pfd[0]); close(pfd[1]); return NULL; }
    if (pid == 0) {
        close(pfd[0]);
        dup2(pfd[1], STDOUT_FILENO);
        int dn = open("/dev/null", O_RDWR);
        if (dn >= 0) {
            dup2(dn, STDIN_FILENO);
            dup2(dn, STDERR_FILENO);
            if (dn > 2) close(dn);
        }
        if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
        uint32_t mw = (uint32_t)fmax(16.0, fmin(4096.0, round(most.width)));
        uint32_t mh = (uint32_t)fmax(16.0, fmin(4096.0, round(most.height)));
        char vf[128];
        snprintf(vf, sizeof(vf), "scale='min(%u,iw)':'min(%u,ih)':force_original_aspect_ratio=decrease", mw, mh);
        const char *bin = find_ffmpeg();
        execlp(bin, "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", cpath, "-frames:v", "1", "-vf", vf, "-f", "image2pipe", "-vcodec", "png", "-", (char *)NULL);
        _exit(127);
    }
    close(pfd[1]);
    NSMutableData *png = [NSMutableData dataWithCapacity:65536];
    uint8_t chunk[16384];
    for (;;) {
        ssize_t r = read(pfd[0], chunk, sizeof(chunk));
        if (r > 0) {
            if (png.length + (size_t)r > 32u * 1024u * 1024u) break;
            [png appendBytes:chunk length:(size_t)r];
        } else if (r < 0 && errno == EINTR) continue;
        else break;
    }
    close(pfd[0]);
    int st = 0;
    (void)waitpid(pid, &st, 0);
    if (png.length < 24) return NULL;
    CGImageSourceRef src = CGImageSourceCreateWithData((__bridge CFDataRef)png, NULL);
    if (!src) return NULL;
    CGImageRef img = CGImageSourceCreateImageAtIndex(src, 0, NULL);
    CFRelease(src);
    return img;
}

static NSImage *drawing(NSString *file) {
    NSData *data = [NSData dataWithContentsOfFile:file];
    return data ? [[NSImage alloc] initWithData:in_points(data)] : nil;
}

static CGImageRef first_of(NSString *film, NSSize most) {
    if ([film.pathExtension.lowercaseString isEqualToString:@"webm"]) {
        return first_of_ffmpeg(film, most);
    }
    AVAssetImageGenerator *from = [AVAssetImageGenerator assetImageGeneratorWithAsset:[AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:film] options:nil]];
    from.appliesPreferredTrackTransform = YES;
    from.maximumSize = most;
    __block CGImageRef first = NULL;
    dispatch_semaphore_t is_done = dispatch_semaphore_create(0);
    [from generateCGImageAsynchronouslyForTime:kCMTimeZero completionHandler:^(CGImageRef image, CMTime at, NSError *error) {
        (void)at; (void)error;
        if (image) first = CGImageRetain(image);
        dispatch_semaphore_signal(is_done);
    }];
    dispatch_semaphore_wait(is_done, DISPATCH_TIME_FOREVER);
    if (!first) return first_of_ffmpeg(film, most);
    return first;
}

static CGImageSourceRef photo(NSString *file) { return CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:file], NULL); }

/// Changes when the file does. 0: there is no such file.
uint64_t studio_picture_stamp(const uint8_t *path, size_t length) {
    @autoreleasepool {
        struct stat is;
        const char *file = file_at(path, length).fileSystemRepresentation;
        if (!file || stat(file, &is) != 0 || !S_ISREG(is.st_mode)) return 0;
        return ((uint64_t)is.st_mtimespec.tv_sec * 1000000000 + (uint64_t)is.st_mtimespec.tv_nsec) ^ ((uint64_t)is.st_size << 1) ^ 1;
    }
}

static NSSize size_of_photo(CGImageSourceRef source) {
    NSDictionary *of = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, 0, NULL));
    double wide = [of[(id)kCGImagePropertyPixelWidth] doubleValue], high = [of[(id)kCGImagePropertyPixelHeight] doubleValue];
    BOOL lies = [of[(id)kCGImagePropertyOrientation] intValue] >= 5;
    return lies ? NSMakeSize(high, wide) : NSMakeSize(wide, high);
}

static BOOL can_be(NSSize own) { return own.width > 0 && own.height > 0 && own.width * own.height <= MOST; }

static uint32_t read_be32(const uint8_t *p) {
    return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | (uint32_t)p[3];
}

static uint64_t read_be64(const uint8_t *p) {
    return ((uint64_t)read_be32(p) << 32) | (uint64_t)read_be32(p + 4);
}

/// Fast zero-fork ISO BMFF (`moov -> mvhd`) duration reader for `.mp4`/`.m4v`/`.mov` (<0.05 ms).
static double mp4_fast_duration(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) return 0.0;
    if (fseeko(f, 0, SEEK_END) != 0) { fclose(f); return 0.0; }
    off_t fsize = ftello(f);
    if (fsize < 32) { fclose(f); return 0.0; }
    off_t off = 0;
    double dur = 0.0;
    for (int iter = 0; iter < 64 && off + 8 <= fsize; iter++) {
        if (fseeko(f, off, SEEK_SET) != 0) break;
        uint8_t hdr[16];
        if (fread(hdr, 1, 8, f) != 8) break;
        uint64_t sz = read_be32(hdr);
        uint64_t hlen = 8;
        if (sz == 1) {
            if (fread(hdr + 8, 1, 8, f) != 8) break;
            sz = read_be64(hdr + 8);
            hlen = 16;
        } else if (sz == 0) {
            sz = (uint64_t)(fsize - off);
        }
        if (sz < hlen || (uint64_t)off + sz > (uint64_t)fsize) break;
        if (memcmp(hdr + 4, "moov", 4) == 0) {
            off_t end = off + (off_t)sz;
            off_t cur = off + (off_t)hlen;
            for (int j = 0; j < 64 && cur + 8 <= end; j++) {
                if (fseeko(f, cur, SEEK_SET) != 0) break;
                uint8_t ch[16];
                if (fread(ch, 1, 8, f) != 8) break;
                uint64_t csz = read_be32(ch);
                uint64_t chlen = 8;
                if (csz == 1) {
                    if (fread(ch + 8, 1, 8, f) != 8) break;
                    csz = read_be64(ch + 8);
                    chlen = 16;
                } else if (csz == 0) {
                    csz = (uint64_t)(end - cur);
                }
                if (csz < chlen || cur + (off_t)csz > end) break;
                if (memcmp(ch + 4, "mvhd", 4) == 0 && csz >= chlen + 20) {
                    uint8_t mv[36];
                    size_t want = (csz - chlen) < sizeof(mv) ? (size_t)(csz - chlen) : sizeof(mv);
                    if (fread(mv, 1, want, f) == want) {
                        uint8_t ver = mv[0];
                        if (ver == 0 && want >= 20) {
                            uint32_t ts = read_be32(mv + 12);
                            uint32_t d = read_be32(mv + 16);
                            if (ts > 0 && d > 0) dur = (double)d / (double)ts;
                        } else if (ver == 1 && want >= 32) {
                            uint32_t ts = read_be32(mv + 20);
                            uint64_t d = read_be64(mv + 24);
                            if (ts > 0 && d > 0) dur = (double)d / (double)ts;
                        }
                    }
                    break;
                }
                cur += (off_t)csz;
            }
            break;
        }
        off += (off_t)sz;
    }
    fclose(f);
    return (isfinite(dur) && dur > 0.0 && dur < 86400.0) ? dur : 0.0;
}

/// Fast duration lookup in seconds for video files (0.0 for images or unreadable files).
double studio_picture_duration(const uint8_t *path, size_t length) {
    if (!path || length == 0 || length >= 4096) return 0.0;
    @autoreleasepool {
        NSString *file = file_at(path, length);
        if (!file || !is_film(file)) return 0.0;
        const char *cpath = file.fileSystemRepresentation;
        if (!cpath || !*cpath) return 0.0;
        if (![file.pathExtension.lowercaseString isEqualToString:@"webm"]) {
            double fast = mp4_fast_duration(cpath);
            if (fast > 0.0) return fast;
            AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:file] options:nil];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
            CMTime d = asset.duration;
#pragma clang diagnostic pop
            if (CMTIME_IS_NUMERIC(d)) {
                double sec = CMTimeGetSeconds(d);
                if (isfinite(sec) && sec > 0.0 && sec < 86400.0) return sec;
            }
            return 0.0;
        }
        // .webm fallback via ffprobe
        int pfd[2];
        if (pipe(pfd) != 0) return 0.0;
        pid_t pid = fork();
        if (pid < 0) { close(pfd[0]); close(pfd[1]); return 0.0; }
        if (pid == 0) {
            close(pfd[0]);
            dup2(pfd[1], STDOUT_FILENO);
            int dn = open("/dev/null", O_RDWR);
            if (dn >= 0) {
                dup2(dn, STDIN_FILENO);
                dup2(dn, STDERR_FILENO);
                if (dn > 2) close(dn);
            }
            if (pfd[1] != STDOUT_FILENO) close(pfd[1]);
            const char *fp = (access("/opt/homebrew/bin/ffprobe", X_OK) == 0) ? "/opt/homebrew/bin/ffprobe"
                           : (access("/usr/local/bin/ffprobe", X_OK) == 0) ? "/usr/local/bin/ffprobe"
                           : "ffprobe";
            execlp(fp, "ffprobe", "-v", "error", "-show_entries", "format=duration",
                   "-of", "default=noprint_wrappers=1:nokey=1", cpath, (char *)NULL);
            _exit(127);
        }
        close(pfd[1]);
        char buf[64];
        size_t len = 0;
        while (len + 1 < sizeof(buf)) {
            ssize_t r = read(pfd[0], buf + len, sizeof(buf) - 1 - len);
            if (r > 0) len += (size_t)r;
            else if (r < 0 && errno == EINTR) continue;
            else break;
        }
        buf[len] = '\0';
        close(pfd[0]);
        int st = 0; (void)waitpid(pid, &st, 0);
        double sec = strtod(buf, NULL);
        return (isfinite(sec) && sec > 0.0 && sec < 86400.0) ? sec : 0.0;
    }
}

/// Puts the width and the height into `size`, without reading the picture itself. False: it cannot be
/// read. Of a film nobody knows it before it is read.
bool studio_picture_size(const uint8_t *path, size_t length, float *size, size_t count) {
    if (count < 2) return false;
    @autoreleasepool {
        NSString *file = file_at(path, length);
        NSSize own = NSZeroSize;
        if (is_drawing(file)) own = drawing(file).size;
        else {
            CGImageSourceRef source = photo(file);
            if (source) { own = size_of_photo(source); CFRelease(source); }
        }
        if (!can_be(own)) return false;
        size[0] = (float)own.width;
        size[1] = (float)own.height;
        return true;
    }
}

/// The picture in a box of `most`, or NULL.
static CGImageRef small(NSString *file, NSSize most) {
    if (is_film(file)) return first_of(file, most);
    CGImageSourceRef source = photo(file);
    if (!source) return NULL;
    NSSize own = size_of_photo(source);
    double by = MIN(1, MIN(most.width / own.width, most.height / own.height));
    NSDictionary *how = @{ (id)kCGImageSourceCreateThumbnailFromImageAlways: @YES, (id)kCGImageSourceCreateThumbnailWithTransform: @YES, (id)kCGImageSourceThumbnailMaxPixelSize: @(MAX(1, round(MAX(own.width, own.height) * by))) };
    CGImageRef image = can_be(own) ? CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)how) : NULL;
    CFRelease(source);
    return image;
}

/// Four bytes for each pixel, and how many of them there are across and down. nil: it cannot be read.
static NSData *pixels_of(NSString *file, NSSize most, size_t *wide, size_t *high) {
    NSImage *drawn = is_drawing(file) ? drawing(file) : nil;
    CGImageRef image = drawn ? NULL : small(file, most);
    if (drawn && can_be(drawn.size)) {
        double by = MIN(most.width / drawn.size.width, most.height / drawn.size.height);
        *wide = MAX(1, (size_t)round(drawn.size.width * by));
        *high = MAX(1, (size_t)round(drawn.size.height * by));
    } else if (image) { *wide = CGImageGetWidth(image); *high = CGImageGetHeight(image); } else return nil;
    NSMutableData *pixels = [NSMutableData dataWithLength:*wide * *high * 4];
    uint8_t *into = pixels.mutableBytes;
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef page = CGBitmapContextCreate(into, *wide, *high, 8, *wide * 4, space, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGColorSpaceRelease(space);
    if (page && image) CGContextDrawImage(page, CGRectMake(0, 0, *wide, *high), image);
    else if (page) {
        NSGraphicsContext.currentContext = [NSGraphicsContext graphicsContextWithCGContext:page flipped:NO];
        [drawn drawInRect:NSMakeRect(0, 0, *wide, *high)];
        NSGraphicsContext.currentContext = nil;
    }
    CGImageRelease(image);
    if (!page) return nil;
    CGContextRelease(page);
    // The window takes colours that are not mixed with how clear they are.
    for (size_t i = 0; i < pixels.length; i += 4) {
        uint8_t clear = into[i + 3];
        if (clear > 0 && clear < 255) for (int n = 0; n < 3; n++) into[i + n] = (uint8_t)MIN(255, into[i + n] * 255 / clear);
    }
    return pixels;
}

static NSMutableDictionary<NSNumber *, NSData *> *read_ones;

/// Reads a picture beside the window, one after the other, and then says "picture <number> <wide> <high>".
/// It waits there until it is taken. Two zeros: it cannot be read.
uint64_t studio_picture_ask(const uint8_t *path, size_t length, uint32_t wide, uint32_t high) {
    static uint64_t last = 0;
    static dispatch_queue_t line;
    if (!line) {
        line = dispatch_queue_create("pictures", dispatch_queue_attr_make_with_qos_class(DISPATCH_QUEUE_SERIAL, QOS_CLASS_USER_INITIATED, 0));
        read_ones = [NSMutableDictionary new];
    }
    uint64_t number = ++last;
    NSString *file = file_at(path, length);
    dispatch_async(line, ^{
        @autoreleasepool {
            size_t across = 0, down = 0;
            NSData *pixels = pixels_of(file, NSMakeSize(wide, high), &across, &down);
            if (pixels) @synchronized (read_ones) { read_ones[@(number)] = pixels; }
            studio_say([NSString stringWithFormat:@"picture %llu %zu %zu", number, pixels ? across : 0, pixels ? down : 0]);
        }
    });
    return number;
}

/// Puts a picture that was read into `into`, which has to be as large. It is gone from here in any case.
bool studio_picture_take(uint64_t number, uint8_t *into, size_t room) {
    // Without a pool of its own a picture would stay until the window next empties one.
    @autoreleasepool {
        NSData *pixels;
        @synchronized (read_ones) { pixels = read_ones[@(number)]; [read_ones removeObjectForKey:@(number)]; }
        if (!pixels || pixels.length != room) return false;
        memcpy(into, pixels.bytes, room);
        return true;
    }
}
