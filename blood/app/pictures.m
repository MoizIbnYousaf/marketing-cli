// Pictures from the project, of any kind the Mac can read: a photo turned the way it was taken, a
// drawing in SVG with its letters as well, and the first picture of a film.

#import "views.h"
#import <AVFoundation/AVFoundation.h>
#import <ImageIO/ImageIO.h>
#import <sys/stat.h>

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
static BOOL is_film(NSString *file) { return [@[@"mp4", @"m4v", @"mov"] containsObject:file.pathExtension.lowercaseString]; }

static NSImage *drawing(NSString *file) {
    NSData *data = [NSData dataWithContentsOfFile:file];
    return data ? [[NSImage alloc] initWithData:in_points(data)] : nil;
}

static CGImageRef first_of(NSString *film, NSSize most) {
    AVAssetImageGenerator *from = [AVAssetImageGenerator assetImageGeneratorWithAsset:[AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:film] options:nil]];
    from.appliesPreferredTrackTransform = YES;
    from.maximumSize = most;
    __block CGImageRef first = NULL;
    dispatch_semaphore_t is_done = dispatch_semaphore_create(0);
    [from generateCGImageAsynchronouslyForTime:kCMTimeZero completionHandler:^(CGImageRef image, CMTime at, NSError *error) {
        first = CGImageRetain(image);
        dispatch_semaphore_signal(is_done);
    }];
    dispatch_semaphore_wait(is_done, DISPATCH_TIME_FOREVER);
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
