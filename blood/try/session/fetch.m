#import <Foundation/Foundation.h>
#include <stdint.h>

// The same question in Objective-C: status, or minus the code of NSURLError. `most` bytes fit in `out`.
int64_t session_fetch(const char *url, int64_t ms, uint8_t *out, int64_t most, int64_t *got) {
    @autoreleasepool {
        NSURLSessionConfiguration *c = NSURLSessionConfiguration.ephemeralSessionConfiguration;
        c.timeoutIntervalForResource = ms / 1000.0;
        NSURLSession *s = [NSURLSession sessionWithConfiguration:c];
        dispatch_semaphore_t done = dispatch_semaphore_create(0);
        __block int64_t answer = 0;
        [[s dataTaskWithURL:[NSURL URLWithString:@(url)] completionHandler:^(NSData *d, NSURLResponse *r, NSError *e) {
            answer = e ? e.code : ((NSHTTPURLResponse *)r).statusCode;
            *got = MIN((int64_t)d.length, most);
            if (d) memcpy(out, d.bytes, *got);
            dispatch_semaphore_signal(done);
        }] resume];
        dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
        [s finishTasksAndInvalidate];
        return answer;
    }
}
