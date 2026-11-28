#import <Cocoa/Cocoa.h>
#include <stdlib.h>
@interface ManuscriptLauncher : NSObject <NSApplicationDelegate>
@property(nonatomic,strong) NSMutableArray<NSTask *> *tasks;
@end
@implementation ManuscriptLauncher
- (void)launch {
  NSString *root = [[[NSBundle mainBundle] bundlePath] stringByDeletingLastPathComponent];
  NSTask *task = [NSTask new];
  task.executableURL = [NSURL fileURLWithPath:@"/bin/bash"];
  task.arguments = @[[root stringByAppendingPathComponent:@"launch.sh"]];
  task.standardInput = [NSFileHandle fileHandleWithNullDevice];
  task.standardOutput = [NSFileHandle fileHandleWithNullDevice];
  task.standardError = [NSFileHandle fileHandleWithNullDevice];
  NSError *error = nil;
  if ([task launchAndReturnError:&error]) [self.tasks addObject:task]; else NSLog(@"启动失败 %@", error);
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender hasVisibleWindows:(BOOL)visible { [self launch]; return NO; }
- (void)applicationWillTerminate:(NSNotification *)notification { for (NSTask *task in self.tasks) if(task.running) [task terminate]; }
@end
int main(void) {
 @autoreleasepool {
  if(getenv("MANUSCRIPT_LAUNCH_CHECK")) {
   NSString *script = [[[[NSBundle mainBundle] bundlePath] stringByDeletingLastPathComponent] stringByAppendingPathComponent:@"launch.sh"];
   puts([script fileSystemRepresentation]); return [[NSFileManager defaultManager] fileExistsAtPath:script] ? 0 : 1;
  }
  static ManuscriptLauncher *delegate;
  delegate = [ManuscriptLauncher new];
  delegate.tasks = [NSMutableArray new];
  [delegate launch];
  unsetenv("MANUSCRIPT_NO_BROWSER");
  NSApplication *app = [NSApplication sharedApplication];
  [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
  app.delegate = delegate;
  [app run];
 }
 return 0;
}
