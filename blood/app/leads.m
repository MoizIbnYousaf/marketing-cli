// Two things that the Mac does better: choosing a file, and taking a name apart.
#import <AppKit/AppKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

void studio_say(NSString *line);
NSWindow *studio_window(void);

/// Asks for a file. The one that is chosen is said as "file <path>".
void studio_file_open(const uint8_t *ends, size_t length) {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    NSMutableArray<UTType *> *kinds = [NSMutableArray array];
    for (NSString *end in [[[NSString alloc] initWithBytes:ends length:length encoding:NSUTF8StringEncoding] componentsSeparatedByString:@" "]) {
        UTType *kind = [UTType typeWithFilenameExtension:end];
        if (kind) [kinds addObject:kind];
    }
    panel.allowedContentTypes = kinds;
    void (^done)(NSModalResponse) = ^(NSModalResponse answer) {
        if (answer == NSModalResponseOK && panel.URL.path) studio_say([@"file " stringByAppendingString:panel.URL.path]);
    };
    NSWindow *window = studio_window();
    if (window) [panel beginSheetModalForWindow:window completionHandler:done]; else [panel beginWithCompletionHandler:done];
}

static NSString *without(NSString *text, NSString *pattern, NSRegularExpressionOptions how, NSString *put) {
    NSRegularExpression *is = [NSRegularExpression regularExpressionWithPattern:pattern options:how error:nil];
    return [is stringByReplacingMatchesInString:text options:0 range:NSMakeRange(0, text.length) withTemplate:put];
}
static NSString *trimmed(NSString *text) { return [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]; }
static NSString *start(NSString *text, NSUInteger most) { return text.length > most ? [text substringToIndex:most] : text; }

/// How the core names a company without a site: `idOfName` in `src/core/leads/names.ts`, step by step.
ssize_t studio_lead_name(const uint8_t *name, size_t length, uint8_t *into, size_t room) {
    @autoreleasepool {
        NSString *said = [[NSString alloc] initWithBytes:name length:length encoding:NSUTF8StringEncoding];
        if (!said) return 0;
        NSString *clean = trimmed(without(without(said, @"[®™©\\u200b-\\u200d\\ufeff]", 0, @""), @"\\s+", 0, @" "));
        NSString *first = without(clean, @"(?s)(?:\\s+[-–—|·•]\\s+|:\\s+).*$", 0, @"");
        first = trimmed(without(first, @"\\s*\\([^()]*\\)$", 0, @""));
        NSString *kind = @"[\\s,]+(?:incorporated|inc|llc|l\\.l\\.c|ltd|limited|corp|corporation|company|plc|llp|gmbh|ag|s\\.?a|b\\.?v|oy|ab|a/s|aps|pty(?:\\s+ltd)?|pvt(?:\\s+ltd)?|s\\.?r\\.?l|ulc)\\.?$";
        for (NSString *next = without(first, kind, NSRegularExpressionCaseInsensitive, @""); ![next isEqual:first] && next.length > 0; next = without(first, kind, NSRegularExpressionCaseInsensitive, @"")) first = trimmed(next);
        NSString *plain = start(first.length >= 2 ? first : clean, 120).lowercaseString.decomposedStringWithCompatibilityMapping;
        NSString *id = start(without(without(plain, @"[^\\p{L}\\p{N}]+", 0, @"-"), @"^-+|-+$", 0, @""), 80);
        NSData *out = [id dataUsingEncoding:NSUTF8StringEncoding];
        if (out.length > room) return 0;
        memcpy(into, out.bytes, out.length);
        return (ssize_t)out.length;
    }
}
