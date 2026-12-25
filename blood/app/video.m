// Plays a post's film right inside its preview frame using macOS's native AVPlayerView.
#import "views.h"
#import <AVFoundation/AVFoundation.h>
#import <AVKit/AVKit.h>
#import <QuartzCore/QuartzCore.h>

static AVPlayerView *player_view;
static NSString *playing_path;

void studio_video_show(const uint8_t *path, size_t size, double x, double y, double wide, double high, double radius) {
    NSWindow *window = studio_window();
    if (!window || !window.contentView) return;
    NSString *next = [[NSString alloc] initWithBytes:path length:size encoding:NSUTF8StringEncoding];
    if (!next || next.length == 0) return;
    if (!player_view) {
        player_view = [[AVPlayerView alloc] initWithFrame:NSZeroRect];
        player_view.controlsStyle = AVPlayerViewControlsStyleInline;
        player_view.showsFullScreenToggleButton = NO;
        player_view.wantsLayer = YES;
        player_view.layer.masksToBounds = YES;
    }
    if (![playing_path isEqualToString:next]) {
        [player_view.player pause];
        AVPlayer *p = [AVPlayer playerWithURL:[NSURL fileURLWithPath:next]];
        player_view.player = p;
        playing_path = next;
        [p play];
    }
    NSView *all = window.contentView;
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    if (player_view.superview != all) [all addSubview:player_view];
    NSRect at = studio_place(all, x, y, wide, high);
    if (!NSEqualRects(player_view.frame, at)) player_view.frame = at;
    if (player_view.layer.cornerRadius != radius) player_view.layer.cornerRadius = radius;
    [CATransaction commit];
}

void studio_video_hide(void) {
    if (!player_view) return;
    [player_view.player pause];
    player_view.player = nil;
    if (player_view.superview) [player_view removeFromSuperview];
    playing_path = nil;
}
