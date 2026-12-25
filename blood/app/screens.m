// Today's web screens of Studio, in a view of the Mac that lies over the place the window keeps for
// them. `screens.blood` decides which one is open. It says "at <path>", "side" for a press on its
// side bar button, and "gone" without a Studio.

#import "views.h"
#import <WebKit/WebKit.h>

// It runs in a world of its own, so nothing on a page can speak in its place.
static NSString *const SCRIPT =
    @"const say = (line) => webkit.messageHandlers.studio.postMessage(line);"
     "const style = document.createElement('style');"
     "style.textContent = ':root { --side: 0px !important; --inset: 0px !important; --r-window: 0px !important }"
     " .side { visibility: hidden !important } .sheet { box-shadow: none !important }';"
     "document.documentElement.append(style);"
     "let at;"
     "const look = () => { if (document.querySelector('.sheet') && location.pathname !== at) { at = location.pathname; say('at ' + at) } };"
     "new MutationObserver(look).observe(document, { childList: true, subtree: true });"
     "addEventListener('click', (event) => {"
     "  if (!event.target.closest?.('.bar > .raised[aria-expanded]')) return;"
     "  event.preventDefault(); event.stopImmediatePropagation(); say('side');"
     "}, true);";

@interface Screens : NSObject <WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler>
@end

static WKWebView *view;
static Screens *screens;
static uint16_t port;
static BOOL here;
static __weak NSResponder *before;

static BOOL is_ours(NSURL *to) {
    return [to.scheme isEqual:@"http"] && [to.host isEqual:@"localhost"] && to.port.intValue == port;
}

static void leave(void) {
    here = NO;
    view.hidden = YES;
    studio_say(@"gone");
}

@implementation Screens

// Only Studio itself opens in the window, and in its frames what Studio wrote. A link to anywhere
// else goes to the person's browser.
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *to = action.request.URL;
    BOOL in_frame = action.targetFrame && !action.targetFrame.mainFrame;
    if (action.targetFrame && (is_ours(to) || (in_frame && [@[@"about", @"blob"] containsObject:to.scheme]))) return decide(WKNavigationActionPolicyAllow);
    decide(WKNavigationActionPolicyCancel);
    if (action.navigationType == WKNavigationTypeLinkActivated && action.sourceFrame.mainFrame && [@[@"http", @"https", @"mailto"] containsObject:to.scheme]) {
        [NSWorkspace.sharedWorkspace openURL:to];
    }
}

- (void)webView:(WKWebView *)web didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) leave();
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web { leave(); }

- (void)webView:(WKWebView *)web runOpenPanelWithParameters:(WKOpenPanelParameters *)wants initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> *))take {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.allowsMultipleSelection = wants.allowsMultipleSelection;
    [panel beginSheetModalForWindow:web.window completionHandler:^(NSModalResponse said) { take(said == NSModalResponseOK ? panel.URLs : nil); }];
}

- (void)userContentController:(WKUserContentController *)all didReceiveScriptMessage:(WKScriptMessage *)message {
    if (![message.body isKindOfClass:NSString.class]) return;
    here = YES;
    view.hidden = NO;
    studio_say(message.body);
}

@end

static void make(void) {
    screens = [Screens new];
    WKWebViewConfiguration *how = [WKWebViewConfiguration new];
    // Nothing of it is written into the person's home folder.
    how.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    WKContentWorld *ours = [WKContentWorld worldWithName:@"studio"];
    [how.userContentController addScriptMessageHandler:screens contentWorld:ours name:@"studio"];
    [how.userContentController addUserScript:[[WKUserScript alloc] initWithSource:SCRIPT injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES inContentWorld:ours]];
    view = [[WKWebView alloc] initWithFrame:NSZeroRect configuration:how];
    view.navigationDelegate = screens;
    view.UIDelegate = screens;
    view.hidden = YES;
}

/// Opens a page, without loading anything anew when Studio is there already.
void studio_screens_go(uint16_t at, const uint8_t *path, size_t length) {
    port = at;
    if (!view) make();
    NSString *to = [[NSString alloc] initWithBytes:path length:length encoding:NSUTF8StringEncoding];
    if (here) {
        [view callAsyncJavaScript:@"history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate'))" arguments:@{ @"to": to }
                          inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
        return;
    }
    NSURLComponents *all = [NSURLComponents new];
    all.scheme = @"http"; all.host = @"localhost"; all.port = @(port); all.path = to;
    [view loadRequest:[NSURLRequest requestWithURL:all.URL]];
}

/// Lays it over a place of the window, in points from the upper left corner, and gives it the keys.
void studio_screens_show(double x, double y, double wide, double high, double radius) {
    if (!view.superview) {
        NSWindow *window = studio_window();
        before = window.firstResponder;
        view.wantsLayer = YES;
        view.layer.masksToBounds = YES;
        [window.contentView addSubview:view];
        [window makeFirstResponder:view];
    }
    view.layer.cornerRadius = radius;
    view.frame = studio_place(view.superview, x, y, wide, high);
}

/// Takes it off the window. The page stays as it is.
void studio_screens_hide(void) {
    NSWindow *window = view.window;
    if (!window) return;
    [view removeFromSuperview];
    [window makeFirstResponder:before];
}
