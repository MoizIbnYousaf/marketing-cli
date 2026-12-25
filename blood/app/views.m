#import "views.h"
#import <fcntl.h>
#import <stdatomic.h>

static int ends[2] = { -1, -1 };

/// Gives back the end of the pipe the window watches.
int studio_views_open(void) {
    if (ends[0] < 0 && (pipe(ends) != 0 || fcntl(ends[0], F_SETFL, O_NONBLOCK) != 0)) return -1;
    return ends[0];
}

// One ring is enough until the window has looked, so the pipe is never full.
static atomic_bool rung;
void studio_ring(void) { if (!atomic_exchange(&rung, true)) (void)write(ends[1], "\n", 1); }

ssize_t studio_views_hear(uint8_t *into, size_t room) { atomic_store(&rung, false); return read(ends[0], into, room); }

void studio_say(NSString *line) {
    const char *text = [line stringByAppendingString:@"\n"].UTF8String;
    (void)write(ends[1], text, strlen(text));
}

NSWindow *studio_window(void) { return NSApp.mainWindow ?: NSApp.windows.firstObject; }

NSRect studio_place(NSView *inside, double x, double y, double wide, double high) {
    return NSMakeRect(x, inside.isFlipped ? y : inside.bounds.size.height - y - high, wide, high);
}

/// Whether the person's Mac shows dark windows.
bool studio_is_dark(void) { return [NSApplication.sharedApplication.effectiveAppearance.name containsString:@"Dark"]; }

/// Whether the person asked macOS for reduced motion.
bool studio_reduce_motion(void) { return NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion; }

/// Puts words on the clipboard.
void studio_copy(const uint8_t *text, size_t size) {
    [NSPasteboard.generalPasteboard clearContents];
    [NSPasteboard.generalPasteboard setString:[[NSString alloc] initWithBytes:text length:size encoding:NSUTF8StringEncoding] ?: @"" forType:NSPasteboardTypeString];
}

void studio_say_line(const uint8_t *line, size_t size) { studio_say([[NSString alloc] initWithBytes:line length:size encoding:NSUTF8StringEncoding] ?: @""); }
