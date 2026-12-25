// The day and the time of a post, on the Mac's own calendar, beside the date it changes. It closes
// with a press elsewhere, and then says "day" and the moment in seconds, when that is another one.

#import "views.h"

@interface Day : NSViewController <NSPopoverDelegate>
@property NSDatePicker *day, *time;
@property NSDate *before;
@property BOOL is_dropped;
@end

static NSPopover *popover;
static Day *open_day;

@implementation Day
- (void)loadView {
    self.day = [NSDatePicker new];
    self.day.datePickerStyle = NSDatePickerStyleClockAndCalendar;
    self.day.datePickerElements = NSDatePickerElementFlagYearMonthDay;
    self.day.accessibilityLabel = @"Day";
    self.time = [NSDatePicker new];
    self.time.datePickerStyle = NSDatePickerStyleTextFieldAndStepper;
    self.time.datePickerElements = NSDatePickerElementFlagHourMinute;
    self.time.accessibilityLabel = @"Time";
    for (NSDatePicker *one in @[self.day, self.time]) { one.dateValue = self.before; one.bezeled = one == self.time; one.drawsBackground = NO; one.target = self; one.action = @selector(moved:); }
    NSStackView *all = [NSStackView stackViewWithViews:@[self.day, self.time]];
    all.orientation = NSUserInterfaceLayoutOrientationVertical;
    all.spacing = 10;
    all.edgeInsets = NSEdgeInsetsMake(12, 12, 12, 12);
    self.view = all;
}
/// Both show the same moment.
- (void)moved:(NSDatePicker *)one { (one == self.day ? self.time : self.day).dateValue = one.dateValue; }
- (void)cancelOperation:(id)sender { self.is_dropped = YES; [popover close]; }
- (void)popoverDidClose:(NSNotification *)news {
    NSDate *now = self.day.dateValue;
    if (!self.is_dropped && ![now isEqual:self.before]) studio_say([NSString stringWithFormat:@"day %.0f", now.timeIntervalSince1970]);
    else studio_say(@"day");
    popover = nil;
    open_day = nil;
}
@end

void studio_day_open(double x, double y, double wide, double high, double moment) {
    if (popover) return;
    open_day = [Day new];
    open_day.before = [NSDate dateWithTimeIntervalSince1970:moment];
    popover = [NSPopover new];
    popover.contentViewController = open_day;
    popover.behavior = NSPopoverBehaviorTransient;
    popover.delegate = open_day;
    NSView *inside = studio_window().contentView;
    [popover showRelativeToRect:studio_place(inside, x, y, wide, high) ofView:inside preferredEdge:inside.isFlipped ? NSRectEdgeMaxY : NSRectEdgeMinY];
}

/// A public page, in the browser the person uses. Nothing but https opens.
void studio_browse(const uint8_t *link, size_t length) {
    NSURL *url = [NSURL URLWithString:[[NSString alloc] initWithBytes:link length:length encoding:NSUTF8StringEncoding] ?: @""];
    NSString *kind = url.scheme.lowercaseString;
    // A message opens where the person writes their mail.
    if (([kind isEqual:@"https"] && url.host.length > 0) || [kind isEqual:@"mailto"]) [NSWorkspace.sharedWorkspace openURL:url];
}
