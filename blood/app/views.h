// What the Mac's own views in the window share: how they speak to it, and where they stand.
#import <AppKit/AppKit.h>

/// One line for the window, through its pipe.
void studio_say(NSString *line);
/// Wakes it.
void studio_ring(void);

NSWindow *studio_window(void);

/// A place in points from the upper left corner of `inside`.
NSRect studio_place(NSView *inside, double x, double y, double wide, double high);
