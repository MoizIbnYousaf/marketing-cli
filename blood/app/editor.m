// The words of a post while the person changes them: the Mac's own text view over the place the
// window keeps for it. So selecting, undo, every keyboard, emoji and dictation work as everywhere.
// It says "words" when they changed, "save", "drop" and "left".

#import "views.h"

/// The size of the letters, and how high a line of them is.
static double pt = 14, tall = 19.6;
static BOOL is_title;
/// Between a name in front and the words.
static const double AFTER_NAME = 5;

@interface Words : NSTextView
@end
/// The part of the page that can be seen. What is scrolled away lies outside it.
@interface Clip : NSView
@end

static Words *words;
static Clip *clip;
static NSColor *ink, *tag;
static NSString *lead;
static BOOL is_by_hand, is_own, is_line;
static NSData *said;
static __weak NSResponder *before;
/// The letters of the window itself. A post has those of its platform.
static NSFontDescriptor *face;

static NSColor *color(uint32_t rgb) {
    return [NSColor colorWithSRGBRed:((rgb >> 16) & 255) / 255.0 green:((rgb >> 8) & 255) / 255.0 blue:(rgb & 255) / 255.0 alpha:1];
}

/// Links, tags and names have their own ink, as they will have there.
static void paint(void) {
    if (words.hasMarkedText) return;
    static NSRegularExpression *marks;
    if (!marks) marks = [NSRegularExpression regularExpressionWithPattern:@"https?://\\S+|(?<![\\p{L}\\p{N}])[@#][\\p{L}\\p{N}_.]*[\\p{L}\\p{N}_]" options:0 error:nil];
    NSFont *own = is_own && face ? [NSFont fontWithDescriptor:face size:pt] : nil;
    NSFont *font = own ?: [NSFont systemFontOfSize:pt weight:is_title ? NSFontWeightSemibold : NSFontWeightRegular];
    NSMutableParagraphStyle *lines = [NSMutableParagraphStyle new];
    lines.minimumLineHeight = lines.maximumLineHeight = tall;
    // A taller line puts all of its room above the letters. Half of it belongs below them.
    NSNumber *lift = @((tall - (font.ascender - font.descender)) / 2);
    NSDictionary *plain = @{ NSFontAttributeName: font, NSForegroundColorAttributeName: ink, NSParagraphStyleAttributeName: lines, NSBaselineOffsetAttributeName: lift };
    NSTextStorage *all = words.textStorage;
    [all beginEditing];
    [all setAttributes:plain range:NSMakeRange(0, all.length)];
    for (NSTextCheckingResult *mark in [marks matchesInString:all.string options:0 range:NSMakeRange(0, all.length)]) {
        [all addAttribute:NSForegroundColorAttributeName value:tag range:mark.range];
    }
    if (lead.length > 0 && all.length > 0) {
        NSMutableParagraphStyle *first = lines.mutableCopy;
        first.firstLineHeadIndent = [lead sizeWithAttributes:@{ NSFontAttributeName: [NSFont systemFontOfSize:pt weight:NSFontWeightSemibold] }].width + AFTER_NAME;
        [all addAttribute:NSParagraphStyleAttributeName value:first range:[all.string paragraphRangeForRange:NSMakeRange(0, 0)]];
    }
    [all endEditing];
    words.typingAttributes = plain;
    words.insertionPointColor = ink;
}

@implementation Clip
- (BOOL)isFlipped { return YES; }
@end

@implementation Words
- (void)keyDown:(NSEvent *)event {
    BOOL is_enter = event.keyCode == 36 || event.keyCode == 76;
    if (is_enter && event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl)) return studio_say(@"save");
    if (is_line && !words.hasMarkedText && (is_enter || event.keyCode == 48)) return studio_say(@"save");
    [super keyDown:event];
}
- (void)cancelOperation:(id)sender { studio_say(@"drop"); }
- (void)didChangeText {
    [super didChangeText];
    paint();
    said = [self.string dataUsingEncoding:NSUTF8StringEncoding];
    studio_say(@"words");
}
- (BOOL)resignFirstResponder {
    BOOL yes = [super resignFirstResponder];
    if (yes && self == words) studio_say(@"left");
    return yes;
}
@end

static NSString *string(const uint8_t *text, size_t length) { return [[NSString alloc] initWithBytes:text length:length encoding:NSUTF8StringEncoding] ?: @""; }

/// `name` stands in front of the first line, and the window draws it. By hand, the caret goes where it pressed.
void studio_editor_open(const uint8_t *text, size_t length, const uint8_t *name, size_t name_length, double size, double high, bool title, bool by_hand) {
    pt = size;
    tall = high;
    is_title = title;
    NSTextStorage *all = [NSTextStorage new];
    NSLayoutManager *layout = [NSLayoutManager new];
    NSTextContainer *room = [[NSTextContainer alloc] initWithSize:NSMakeSize(1, CGFLOAT_MAX)];
    room.lineFragmentPadding = 0;
    room.widthTracksTextView = YES;
    [all addLayoutManager:layout];
    [layout addTextContainer:room];
    words = [[Words alloc] initWithFrame:NSZeroRect textContainer:room];
    words.drawsBackground = NO;
    words.richText = NO;
    words.allowsUndo = YES;
    words.textContainerInset = NSZeroSize;
    words.verticallyResizable = NO;
    words.automaticQuoteSubstitutionEnabled = words.automaticDashSubstitutionEnabled = words.automaticTextReplacementEnabled = NO;
    words.accessibilityLabel = @"The words of the post";
    words.string = string(text, length);
    words.selectedRange = NSMakeRange(by_hand ? 0 : words.string.length, 0);
    is_by_hand = by_hand;
    is_own = is_line = NO;
    lead = string(name, name_length);
    ink = tag = nil;
    clip = [Clip new];
    clip.wantsLayer = YES;
    clip.layer.masksToBounds = YES;
    [clip addSubview:words];
}

void studio_editor_face(const uint8_t *file, size_t length) {
    NSArray *all = CFBridgingRelease(CTFontManagerCreateFontDescriptorsFromURL((__bridge CFURLRef)[NSURL fileURLWithPath:string(file, length)]));
    face = all.firstObject;
}

/// They are not those of a post. One line wraps, and Enter and Tab save it.
void studio_editor_own(const uint8_t *name, size_t length, bool line) {
    is_own = YES;
    is_line = line;
    words.accessibilityLabel = string(name, length);
}

/// Lays the words over their place, as far as it is seen, and gives back how high they are.
double studio_editor_show(double x, double y, double wide, double cx, double cy, double cw, double ch, uint32_t letters, uint32_t marks) {
    if (![ink isEqual:color(letters)]) { ink = color(letters); tag = color(marks); paint(); }
    BOOL is_new = !clip.superview;
    NSWindow *window = studio_window();
    if (is_new) [window.contentView addSubview:clip];
    [words setFrameSize:NSMakeSize(wide, words.frame.size.height)];
    [words.layoutManager ensureLayoutForTextContainer:words.textContainer];
    double high = MAX(tall, NSMaxY([words.layoutManager usedRectForTextContainer:words.textContainer]));
    clip.frame = studio_place(clip.superview, cx, cy, cw, ch);
    words.frame = NSMakeRect(x - cx, y - cy, wide, high);
    if (is_new) {
        before = window.firstResponder;
        [window makeFirstResponder:words];
        if (is_by_hand) {
            NSPoint at = [words convertPoint:window.mouseLocationOutsideOfEventStream fromView:nil];
            words.selectedRange = NSMakeRange([words characterIndexForInsertionAtPoint:at], 0);
        }
    }
    return high;
}

/// While its card is not on the screen.
void studio_editor_hide(void) { [clip removeFromSuperview]; }

/// Copies the next part of the words, and gives back how much that was.
size_t studio_editor_words(size_t from, uint8_t *into, size_t room) {
    if (from >= said.length) return 0;
    size_t much = MIN(room, said.length - from);
    [said getBytes:into range:NSMakeRange(from, much)];
    return much;
}

void studio_editor_close(void) {
    NSWindow *window = clip.window;
    BOOL has_keys = window.firstResponder == words;
    Clip *was = clip;
    // The window closes it, so nobody left.
    words = nil;
    clip = nil;
    [was removeFromSuperview];
    if (has_keys) [window makeFirstResponder:before];
}
