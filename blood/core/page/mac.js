// JavaScript for Automation, part of macOS: the web engine that every Mac has draws pages as PNG. Reads jobs.json in its
// folder, writes n.png and answers.json there.
ObjC.import("AppKit"); ObjC.import("WebKit"); ObjC.import("Foundation");
function run(argv) {
  $.NSApplication.sharedApplication; $.NSApp.setActivationPolicy(2);
  const read = (p) => $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js;
  const wait = (test, s) => { const end = Date.now() + s * 1000; while (!test() && Date.now() < end) $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.01)); return test(); };
  const dir = argv[0], jobs = JSON.parse(read(dir + "/jobs.json")), answers = [];
  for (let n = 0; n < jobs.length; n++) {
    const { width, height, script } = jobs[n];
    const conf = $.WKWebViewConfiguration.alloc.init; conf.websiteDataStore = $.WKWebsiteDataStore.nonPersistentDataStore;
    const view = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, width, height + height % 2), conf);
    view.loadHTMLStringBaseURL(read(dir + "/" + n + ".html"), $());
    if (!wait(() => !view.loading, 10)) return "it took too long";
    let asked = false;
    view.evaluateJavaScriptCompletionHandler("window.__m=null;" + script + ".then(v=>{window.__m=v},e=>{window.__m='!'+e});0", () => { asked = true; });
    wait(() => asked, 5);
    let value = null;
    for (let i = 0; i < 400 && !value; i++) { let back = false; view.evaluateJavaScriptCompletionHandler("window.__m", (r) => { value = r && r.js; back = true; }); wait(() => back, 2); if (!value) wait(() => false, 0.02); }
    if (!value || value[0] === "!") return "the page could not be measured";
    let png = null;
    for (const share of [2, 1]) {
      let shot = false;
      const cfg = $.WKSnapshotConfiguration.alloc.init; cfg.snapshotWidth = width / share;
      view.takeSnapshotWithConfigurationCompletionHandler(cfg, (img) => { if (img && !img.isNil()) { const rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation); if (Number(rep.pixelsWide) === width) png = (Number(rep.pixelsHigh) === height ? rep : $.NSBitmapImageRep.alloc.initWithCGImage($.CGImageCreateWithImageInRect(rep.CGImage, $.CGRectMake(0, 0, width, height)))).representationUsingTypeProperties(4, $.NSDictionary.dictionary); } shot = true; });
      wait(() => shot, 10);
      if (png) break;
    }
    if (!png || !png.writeToFileAtomically(dir + "/" + n + ".png", true)) return "the picture could not be saved";
    answers.push(value);
  }
  $(JSON.stringify(answers)).writeToFileAtomicallyEncodingError(dir + "/answers.json", true, 4, null);
  return "ok";
}
