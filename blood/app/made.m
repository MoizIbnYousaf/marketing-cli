// What the CMO made, in the Mac's own web view. Each page has a process of its own, so it can never hold up the
// window. The page is served by Studio under an address of its own, with a policy that shuts it in, and here it can
// go nowhere else: no other page, no window, no camera, no file. Our script in it (`studio/in-page`) runs in a world
// that the page cannot see. `made_pages.blood` has the rules; here is only what the Mac has to do.
//
// There are three places for a page. One lies over what the window draws. The others wait under it at their full
// size, so that they are laid out and drawn before anybody looks.

#import "views.h"
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

enum { PLACES = 3, LONGEST = 16 * 1024, MOST_SAID = 256 };

static WKUserScript *script;
static WKContentWorld *ours;
static NSMutableArray<NSString *> *said;

@interface Made : WKWebView <WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler>
/// Which loading this is. What an older one still says has another number.
@property uint32_t load;
@property NSString *address;
/// The page works as for a visitor, so the keyboard may go into it.
@property BOOL has_keys;
@end

static Made *places[PLACES];

/// Keeps a line for the window and wakes it. Only the last of many of these counts.
static void keep(Made *of, NSString *line) {
    if (line.length > LONGEST) return;
    NSString *head = [NSString stringWithFormat:@"%u ", of.load], *all = [head stringByAppendingString:line];
    for (NSString *often in @[@"{\"say\":\"moved\"", @"{\"say\":\"scrolled\"", @"{\"say\":\"at\""]) {
        if ([line hasPrefix:often] && [said.lastObject hasPrefix:[head stringByAppendingString:often]]) { [said removeLastObject]; break; }
    }
    if (said.count >= MOST_SAID) [said removeObjectAtIndex:0];
    [said addObject:all];
    studio_ring();
}

@implementation Made

- (BOOL)acceptsFirstResponder { return self.has_keys; }
- (BOOL)becomeFirstResponder { return self.has_keys && [super becomeFirstResponder]; }
// While a hand is on the page, no other version takes its place.
- (void)mouseDown:(NSEvent *)event { keep(self, @"{\"say\":\"hand\"}"); [super mouseDown:event]; }
- (NSMenu *)menuForEvent:(NSEvent *)event { return nil; }

- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *to = action.request.URL;
    if (action.targetFrame && !action.targetFrame.mainFrame) return decide([to.scheme isEqual:@"about"] ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
    NSString *there = [to.absoluteString componentsSeparatedByString:@"#"].firstObject;
    BOOL allow = action.targetFrame && !action.shouldPerformDownload && ([there isEqual:self.address] || (!self.address && [to.scheme isEqual:@"about"]));
    if (!allow) keep(self, @"{\"say\":\"tried\"}");
    decide(allow ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webView:(WKWebView *)web decidePolicyForNavigationResponse:(WKNavigationResponse *)response decisionHandler:(void (^)(WKNavigationResponsePolicy))decide {
    NSInteger status = [response.response isKindOfClass:NSHTTPURLResponse.class] ? ((NSHTTPURLResponse *)response.response).statusCode : 200;
    BOOL is_there = status == 200 && response.canShowMIMEType;
    if (!is_there && response.forMainFrame) keep(self, @"{\"say\":\"gone\"}");
    decide(is_there ? WKNavigationResponsePolicyAllow : WKNavigationResponsePolicyCancel);
}

- (void)webView:(WKWebView *)web didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if ([error.domain isEqual:NSURLErrorDomain] && error.code != NSURLErrorCancelled) keep(self, @"{\"say\":\"gone\"}");
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web { keep(self, @"{\"say\":\"ended\"}"); }
- (WKWebView *)webView:(WKWebView *)web createWebViewWithConfiguration:(WKWebViewConfiguration *)how forNavigationAction:(WKNavigationAction *)action windowFeatures:(WKWindowFeatures *)features { keep(self, @"{\"say\":\"tried\"}"); return nil; }
- (void)webView:(WKWebView *)web requestMediaCapturePermissionForOrigin:(WKSecurityOrigin *)origin initiatedByFrame:(WKFrameInfo *)frame type:(WKMediaCaptureType)type decisionHandler:(void (^)(WKPermissionDecision))decide { decide(WKPermissionDecisionDeny); }
- (void)webView:(WKWebView *)web runOpenPanelWithParameters:(WKOpenPanelParameters *)wants initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> *))take { take(nil); }

- (void)userContentController:(WKUserContentController *)all didReceiveScriptMessage:(WKScriptMessage *)message {
    // Its last words may come when the next page is already on its way.
    BOOL is_this = [[message.frameInfo.request.URL.absoluteString componentsSeparatedByString:@"#"].firstObject isEqual:self.address];
    if (is_this && message.frameInfo.mainFrame && [message.body isKindOfClass:NSString.class]) keep(self, message.body);
}

@end

/// A switch of WebKit that has no public name. Where a Mac does not know it, nothing happens.
static void off(WKPreferences *of, NSString *name) { @try { [of setValue:@NO forKey:name]; } @catch (NSException *why) {} }

static Made *place(uint32_t n) {
    if (n >= PLACES || !script) return nil;
    if (places[n]) return places[n];
    WKWebViewConfiguration *how = [WKWebViewConfiguration new];
    // Nothing of it is written anywhere, and no page finds what another one left.
    how.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    how.preferences.javaScriptCanOpenWindowsAutomatically = NO;
    how.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeAudio;
    how.allowsAirPlayForMediaPlayback = NO;
    // The policy of the page is about what it loads. These would go around it.
    for (NSString *name in @[@"peerConnectionEnabled", @"dnsPrefetchingEnabled"]) off(how.preferences, name);
    Made *one = [[Made alloc] initWithFrame:NSMakeRect(0, 0, 800, 600) configuration:how];
    [how.userContentController addScriptMessageHandler:one contentWorld:ours name:@"made"];
    [how.userContentController addUserScript:script];
    one.navigationDelegate = one;
    one.UIDelegate = one;
    one.allowsLinkPreview = NO;
    one.allowsMagnification = NO;
    one.wantsLayer = YES;
    one.layer.masksToBounds = YES;
    return places[n] = one;
}

/// What the window draws lies in this view. What floats over a page lies in another one, which stays the uppermost.
static NSView *drawn(NSWindow *window) {
    for (NSView *one in window.contentView.subviews) if ([one.className isEqual:@"UiMetalView"]) return one;
    return nil;
}

/// Takes the script that goes into every page. Until then there are no pages.
void studio_made_script(const uint8_t *text, size_t size) {
    said = [NSMutableArray new];
    ours = [WKContentWorld worldWithName:@"made"];
    NSString *source = [[NSString alloc] initWithBytes:text length:size encoding:NSUTF8StringEncoding];
    script = [[WKUserScript alloc] initWithSource:source injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES inContentWorld:ours];
}

/// Loads what Studio serves there. Without an address the place is empty, and its process stays ready for the next page.
void studio_made_load(uint32_t n, uint32_t load, uint16_t port, const uint8_t *path, size_t size) {
    Made *one = place(n);
    if (!one) return;
    one.load = load;
    [one stopLoading];
    NSString *to = [[NSString alloc] initWithBytes:path length:size encoding:NSUTF8StringEncoding];
    if (to.length == 0) { one.address = nil; [one loadHTMLString:@"" baseURL:nil]; return; }
    NSURL *all = [NSURL URLWithString:[NSString stringWithFormat:@"http://localhost:%u%@", port, to]];
    if (!all) return keep(one, @"{\"say\":\"gone\"}");
    one.address = all.absoluteString;
    [one loadRequest:[NSURLRequest requestWithURL:all]];
}

/// Lays it over the window, or under what the window draws. `zoom`: so much smaller is a page that is wider than its place.
void studio_made_lay(uint32_t n, bool over, double x, double y, double wide, double high, double radius, double zoom) {
    Made *one = place(n);
    NSWindow *window = studio_window();
    NSView *under = drawn(window), *all = window.contentView;
    if (!one || !under) return;
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    NSArray<NSView *> *views = all.subviews;
    BOOL is_over = one.superview == all && [views indexOfObjectIdenticalTo:one] > [views indexOfObjectIdenticalTo:under];
    if (one.superview != all || is_over != over) [all addSubview:one positioned:over ? NSWindowAbove : NSWindowBelow relativeTo:under];
    NSRect at = studio_place(all, x, y, wide, high);
    if (!NSEqualRects(one.frame, at)) one.frame = at;
    CACornerMask bottom = one.layer.isGeometryFlipped ? (kCALayerMinXMaxYCorner | kCALayerMaxXMaxYCorner) : (kCALayerMinXMinYCorner | kCALayerMaxXMinYCorner);
    if (one.layer.maskedCorners != bottom) one.layer.maskedCorners = bottom;
    if (one.layer.cornerRadius != radius) one.layer.cornerRadius = radius;
    if (one.pageZoom != zoom) one.pageZoom = zoom;
    [CATransaction commit];
}

/// Says something to our script in it, as JSON.
void studio_made_tell(uint32_t n, const uint8_t *ask, size_t size) {
    if (n >= PLACES || !places[n] || !places[n].address) return;
    NSString *text = [[NSString alloc] initWithBytes:ask length:size encoding:NSUTF8StringEncoding];
    if (text) [places[n] callAsyncJavaScript:@"mktg(JSON.parse(ask))" arguments:@{ @"ask": text } inFrame:nil inContentWorld:ours completionHandler:nil];
}

/// Lets the keyboard into the page, or takes it back out.
void studio_made_keys(uint32_t n, bool into) {
    if (n >= PLACES || !places[n]) return;
    Made *one = places[n];
    NSWindow *window = one.window;
    BOOL has = [window.firstResponder isKindOfClass:NSView.class] && [(NSView *)window.firstResponder isDescendantOf:one];
    one.has_keys = into;
    if (into && !has) [window makeFirstResponder:one];
    if (!into && has) [window makeFirstResponder:drawn(window)];
}

/// Ends it and the process it ran in.
void studio_made_drop(uint32_t n) {
    if (n >= PLACES || !places[n]) return;
    studio_made_keys(n, false);
    [places[n].configuration.userContentController removeAllScriptMessageHandlers];
    [places[n] removeFromSuperview];
    places[n] = nil;
}

/// The next thing a page said, after the number of its loading. 0: nothing more.
size_t studio_made_hear(uint8_t *into, size_t room) {
    while (said.count > 0) {
        NSData *next = [said.firstObject dataUsingEncoding:NSUTF8StringEncoding];
        [said removeObjectAtIndex:0];
        if (next.length == 0 || next.length > room) continue;
        memcpy(into, next.bytes, next.length);
        return next.length;
    }
    return 0;
}

// --- For a judge: the real window, and nobody sees it

static BOOL stay_quiet(id app, SEL name, NSApplicationActivationPolicy wanted) {
    BOOL (*as_ever)(id, SEL, NSInteger) = (void *)class_getMethodImplementation(NSApplication.class, @selector(studio_policy:));
    return as_ever(app, name, NSApplicationActivationPolicyAccessory);
}

/// The library asks for a sign in the Dock when it opens. A judge's window has none.
void studio_quiet(void) {
    Method policy = class_getInstanceMethod(NSApplication.class, @selector(setActivationPolicy:));
    class_addMethod(NSApplication.class, @selector(studio_policy:), method_getImplementation(policy), method_getTypeEncoding(policy));
    method_setImplementation(policy, (IMP)stay_quiet);
}

/// Shows the window so faintly that nobody sees it. It takes neither the keyboard nor the mouse, and the Mac draws it
/// all the same.
void studio_unseen(void) {
    NSWindow *window = studio_window();
    window.alphaValue = 0.01;
    window.ignoresMouseEvents = YES;
    window.collectionBehavior = NSWindowCollectionBehaviorTransient | NSWindowCollectionBehaviorIgnoresCycle;
    [window orderFrontRegardless];
}

/// Writes what the page at this place looks like into a file, and says "drawn" when it is there.
void studio_made_picture(uint32_t n, const uint8_t *file, size_t size) {
    if (n >= PLACES || !places[n]) return;
    NSString *to = [[NSString alloc] initWithBytes:file length:size encoding:NSUTF8StringEncoding];
    [places[n] takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *picture, NSError *why) {
        NSBitmapImageRep *bits = picture ? [NSBitmapImageRep imageRepWithData:picture.TIFFRepresentation] : nil;
        [[bits representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:to atomically:YES];
        studio_say(@"drawn");
    }];
}

/// A press or a key as the Mac itself would bring it, in the queue of this program alone. `kind` is an `NSEventType`.
void studio_event(uint64_t kind, double x, double y, uint16_t code, uint64_t held, const uint8_t *text, size_t size) {
    NSWindow *window = studio_window();
    double now = NSProcessInfo.processInfo.systemUptime;
    NSString *letters = [[NSString alloc] initWithBytes:text length:size encoding:NSUTF8StringEncoding] ?: @"";
    NSEvent *event;
    if (kind == NSEventTypeKeyDown || kind == NSEventTypeKeyUp) {
        event = [NSEvent keyEventWithType:kind location:NSZeroPoint modifierFlags:held timestamp:now windowNumber:window.windowNumber context:nil characters:letters charactersIgnoringModifiers:letters isARepeat:NO keyCode:code];
    } else {
        NSPoint at = [window.contentView convertPoint:studio_place(window.contentView, x, y, 0, 0).origin toView:nil];
        event = [NSEvent mouseEventWithType:kind location:at modifierFlags:held timestamp:now windowNumber:window.windowNumber context:nil eventNumber:0 clickCount:kind == NSEventTypeMouseMoved ? 0 : 1 pressure:kind == NSEventTypeLeftMouseUp ? 0 : 1];
    }
    if (event) [NSApp postEvent:event atStart:NO];
}
