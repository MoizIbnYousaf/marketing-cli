// The panel for a colour, which the page of the brand opens.

#import "views.h"

@interface Colour : NSObject
@end

static Colour *listener;

@implementation Colour
- (void)picked:(NSColorPanel *)panel {
    NSColor *now = [panel.color colorUsingColorSpace:NSColorSpace.sRGBColorSpace];
    if (now) studio_say([NSString stringWithFormat:@"colour %02x%02x%02x", (int)lround(now.redComponent * 255), (int)lround(now.greenComponent * 255), (int)lround(now.blueComponent * 255)]);
}
@end

/// Says "colour" and the six letters of it each time the person lets go of one.
void studio_colour_open(uint32_t rgb) {
    if (!listener) listener = [Colour new];
    NSColorPanel *panel = NSColorPanel.sharedColorPanel;
    panel.target = nil;
    panel.continuous = NO;
    panel.showsAlpha = NO;
    panel.color = [NSColor colorWithSRGBRed:((rgb >> 16) & 255) / 255.0 green:((rgb >> 8) & 255) / 255.0 blue:(rgb & 255) / 255.0 alpha:1];
    panel.target = listener;
    panel.action = @selector(picked:);
    [panel makeKeyAndOrderFront:nil];
}
