// The check of a page, as the browser runs it: core/page/check.blood hands this file into a world of its own beside the
// page, where the page has no say. It waits until the page stands still, looks at it twice, and answers
// { found, refused, tooLong }.
//
// `bun blood/judge-look.ts` says whether it is still the same as src/core/page-check/in-page/.
(() => {
  // How far one box sticks out of another, and when that matters.
  const geometry = () => {
    const past = (start, end, from, to) => {
      const [before, after, middle] = [Math.max(0, from - start), Math.max(0, end - to), (start + end) / 2];
      return { before, after, share: end > start ? (before + after) / (end - start) : 0, middleOut: middle < from || middle > to };
    };
    /** null when it is inside, or when so little is outside that nothing is lost. */
    const sticksOut = (box, of, { across, down, least, grazed = false }) => {
      const x = past(box.left, box.right, of.left, of.right);
      const y = past(box.top, box.bottom, of.top, of.bottom);
      const outs = [];
      if (across && (x.middleOut || x.share >= 0.2))
        outs.push(x.before >= x.after ? { side: "left", px: x.before } : { side: "right", px: x.after });
      if (down && (y.middleOut || (!grazed && y.share >= 0.2)))
        outs.push(y.before >= y.after ? { side: "top", px: y.before } : { side: "bottom", px: y.after });
      return outs.filter((o) => o.px >= least).sort((a, b) => b.px - a.px)[0] ?? null;
    };
    /** The one that sticks out furthest. */
    const furthest = (outs) => outs.reduce((most, o) => (o && (!most || o.px > most.px) ? o : most), null);
    /** A little too wide is a matter of taste. This much is a page that slides sideways. */
    const tooWide = (width) => Math.max(24, width * 0.05);
    /** Wholly to the left or right of it. */
    const beside = (box, of) => box.right <= of.left || box.left >= of.right;
    /** Wholly above or below it. */
    const stacked = (box, of) => box.bottom <= of.top || box.top >= of.bottom;
    return { sticksOut, furthest, tooWide, beside, stacked };
  };

  // How an element is named for the agent: the same in the check of a page and in a
  // press in Studio, so that both speak of one part.
  //
  // It follows lavish-axi (MIT, see THIRD_PARTY_NOTICES.md).
  const selectors = () => {
    // Kept before the page's own scripts run: one of them may have a CSS of its own.
    const { escape } = CSS;
    /** An id that is a name. Others can be whole sentences. */
    const plain = /^[a-z_][\w-]{0,59}$/i;
    const isOnly = (el, selector) => {
      const all = document.querySelectorAll(selector);
      return all.length === 1 && all[0] === el;
    };
    /** The shortest way up that names this element and no other. */
    return (el) => {
      let below = "";
      for (let node = el; node; node = node.parentElement) {
        // Not `node.id`: in a form with a field called "id" that is the field. The same with "children".
        const id = node.getAttribute("id") ?? "", kind = node.nodeName;
        const beside = [...(node.parentNode?.childNodes ?? [])].filter(({ nodeName }) => nodeName === kind);
        // In its own case: a selector in small letters does not find a foreignObject.
        const name = escape(node.localName) + (plain.test(id) ? `#${id}` : "");
        // Pages repeat ids, so an id alone does not end the way up.
        for (const part of beside.length > 1 ? [name, `${name}:nth-of-type(${beside.indexOf(node) + 1})`] : [name]) {
          const selector = below ? `${part} > ${below}` : part;
          if (isOnly(el, selector))
            return selector;
          if (part !== name || beside.length === 1)
            below = selector;
        }
      }
      return below;
    };
  };

  // What people see of a part of the page, for the sentence about it.
  const names = () => {
    const wordsOf = (el) => {
      const said = el.innerText || el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("placeholder")
        || el.querySelector("img[alt]")?.getAttribute("alt") || el.getAttribute("title") || (el.matches("input[type=submit],input[type=button]") && el.getAttribute("value")) || "";
      return said.trim().replace(/\s+/g, " ").slice(0, 200);
    };
    const thingOf = (el) => {
      const role = el.getAttribute("role")?.toLowerCase();
      if (el.matches("button,summary,input[type=submit],input[type=button]") || role === "button")
        return "button";
      if (el.matches("input[type=checkbox],input[type=radio]") || role === "checkbox" || role === "radio" || role === "switch")
        return "tick box";
      if (el.matches("input,select,textarea") || role === "textbox" || role === "combobox")
        return "field";
      if (el.matches("a[href]") || role === "link")
        return "link";
      if (el.matches("h1,h2,h3,h4,h5,h6"))
        return "heading";
      return el.matches("img,canvas") ? "picture" : el.matches("video") ? "video" : el.matches("iframe") ? "frame" : "text";
    };
    return { wordsOf, thingOf };
  };

  // Moving through a page, and waiting until it stands still.
  const walker = () => {
    /** A page of more screens than this is looked at up to here. */
    const MOST = 15;
    const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
    const frame = () => new Promise((done) => { requestAnimationFrame(done); });
    /** Its files are there, or 3 s are over: one that never comes holds nobody up. */
    const loaded = async () => {
      if (document.readyState === "complete")
        return;
      await Promise.race([new Promise((done) => { addEventListener("load", done, { once: true }); }), pause(3000)]);
    };
    /** The page itself, or the part that scrolls in its place when the page is as high as the window. */
    const findScroller = () => {
      const root = document.scrollingElement ?? document.documentElement;
      if (root.scrollHeight > innerHeight + 1)
        return root;
      const size = (el) => el.clientWidth * el.clientHeight;
      return [document.body, ...document.body.querySelectorAll("div,main,section,article")]
        .filter((el) => el.scrollHeight > el.clientHeight + 1 && size(el) >= innerWidth * innerHeight / 2 && /auto|scroll/.test(getComputedStyle(el).overflowY))
        .sort((a, b) => size(b) - size(a))[0] ?? root;
    };
    const walk = () => {
      const scroller = findScroller();
      const high = Math.ceil(scroller.scrollHeight / innerHeight);
      const screens = Math.min(MOST, high);
      const to = (screen) => scroller.scrollTo({ top: screen * innerHeight, behavior: "instant" });
      /** Once through the page, so that what only appears on scrolling is there. */
      const through = async () => {
        for (let n = 1; n < screens; n++) {
          await frame();
          to(n);
        }
        await frame();
        await frame();
        to(0);
      };
      /** Brings it to this height of the window, as far as the page goes. */
      const show = (el, place) => {
        const { top, bottom } = el.getBoundingClientRect();
        scroller.scrollBy({ top: (top + bottom) / 2 - innerHeight * place, behavior: "instant" });
      };
      /** Fonts are there and nothing changes its size or its content for 180 ms. After 2 s it goes on anyway: some pages never rest. */
      const quiet = async () => {
        let rest = () => { };
        const rested = new Promise((done) => { rest = done; });
        let timer = setTimeout(rest, 180);
        const again = () => { clearTimeout(timer); timer = setTimeout(rest, 180); };
        const sizes = new ResizeObserver(again), content = new MutationObserver(again);
        for (const el of [document.documentElement, document.body, ...document.body.querySelectorAll(":not(svg *)")].slice(0, 800))
          sizes.observe(el);
        content.observe(document.documentElement, { attributes: true, characterData: true, childList: true, subtree: true });
        await Promise.race([Promise.all([document.fonts.ready, rested]), pause(2000)]);
        sizes.disconnect();
        content.disconnect();
      };
      /** What comes to an end gets 4 s to do so. */
      const arrived = async () => {
        const ends = document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
        await Promise.race([Promise.allSettled(ends.map((a) => a.finished)), pause(4000)]);
      };
      return { scroller, screens, tooLong: high > MOST, to, show, through, quiet, arrived };
    };
    return { loaded, walk, pause, frame };
  };

  // The parts of a page that people can see as it stands, each with its lines of text
  // and with whatever could cut it off. What is hidden, closed, cut or moving on
  // purpose is left out here once, so no rule has to think of it.
  const partsFinder = (g) => {
    const MOST = 800;
    const TEXT = "p,h1,h2,h3,h4,h5,h6,button,label,a[href],li,dt,dd,th,td,legend,figcaption,summary,[role='button'],[role='link'],[role='alert'],[role='status']";
    const ROLES = ["button", "link", "checkbox", "radio", "switch", "textbox", "combobox"];
    const isControl = (el) => {
      if (el.matches("input[type='hidden'],[disabled],[aria-disabled='true']"))
        return false;
      const role = el.getAttribute("role");
      return role === null ? el.matches("button,input,select,textarea,a[href],summary") : ROLES.includes(role.toLowerCase());
    };
    const cuts = (overflow) => overflow === "hidden" || overflow === "clip";
    const scrolls = (overflow) => overflow === "auto" || overflow === "scroll";
    const px = (length) => Number.parseFloat(length) || 0;
    const isSet = (value) => value !== undefined && value !== "" && value !== "none";
    const innerOf = (box, style) => ({
      left: box.left + px(style.borderLeftWidth), right: box.right - px(style.borderRightWidth),
      top: box.top + px(style.borderTopWidth), bottom: box.bottom - px(style.borderBottomWidth),
    });
    const holds = (of, box) => box.left >= of.left - 1 && box.right <= of.right + 1 && box.top >= of.top - 1 && box.bottom <= of.bottom + 1;
    const holdsMiddle = (of, line) => {
      const [x, y] = [(line.left + line.right) / 2, (line.top + line.bottom) / 2];
      return x >= of.left && x <= of.right && y >= of.top && y <= of.bottom;
    };
    /** What runs right now, and everything around it. */
    const moving = () => {
      const itself = new Set(), around = new Set();
      for (const animation of document.getAnimations()) {
        const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        if (!target || (animation.playState !== "running" && !animation.pending))
          continue;
        itself.add(target);
        for (let el = target.parentElement; el && !around.has(el); el = el.parentElement)
          around.add(el);
      }
      return { itself, around };
    };
    const partsOf = () => {
      const [wide, high] = [innerWidth, innerHeight];
      const screen = { left: 0, right: wide, top: 0, bottom: high };
      const rootStyle = getComputedStyle(document.documentElement), bodyStyle = getComputedStyle(document.body);
      // The browser takes the overflow of html for the window, and that of body when html has none.
      const bodyIsABox = rootStyle.overflowX !== "visible" || rootStyle.overflowY !== "visible";
      const ofWindow = bodyIsABox ? rootStyle : bodyStyle;
      const locked = { across: cuts(ofWindow.overflowX), down: cuts(ofWindow.overflowY) };
      const { itself, around } = moving();
      const know = (el, up) => {
        const style = getComputedStyle(el), box = el.getBoundingClientRect(), inner = innerOf(box, style);
        const plain = el === document.body && !bodyIsABox;
        const fixed = style.position === "fixed", lifted = fixed || style.position === "absolute";
        const pinned = fixed || up.pinned;
        // What is lifted out of the text is only cut off by what holds it in its place.
        const cutBy = fixed ? [] : lifted ? up.cuts.filter((c) => c.el.contains(el.offsetParent)) : up.cuts;
        const cutsAcross = !plain && cuts(style.overflowX), cutsDown = !plain && cuts(style.overflowY);
        const dotted = style.textOverflow === "ellipsis" || Number.parseInt(style.webkitLineClamp, 10) > 0;
        const round = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].some((r) => px(r) > 0);
        const closed = (cutsAcross || cutsDown) && style.display !== "inline" && (inner.right - inner.left <= 2 || inner.bottom - inner.top <= 2);
        const masked = isSet(style.maskImage) || isSet(style.webkitMaskImage) || isSet(style.clipPath);
        // A closed menu waits outside the screen, and so does a link that only shows when somebody tabs to it.
        const aside = (lifted || isSet(style.transform) || isSet(style.translate))
          && (box.right <= 0 || box.bottom + scrollY <= 0 || (pinned && !isControl(el) && (box.left >= wide || box.top >= high)));
        // Another slide is as large as the place where slides are shown, and lies beside it, above or below.
        const asLarge = (as) => box.width >= 0.8 * (as.right - as.left) && box.height >= 0.8 * (as.bottom - as.top);
        const waits = cutBy.some((c) => c.across && g.beside(box, c.box))
          || [...cutBy, { box: screen, ...locked }].some((f) => asLarge(f.box) && ((f.across && g.beside(box, f.box)) || (f.down && g.stacked(box, f.box))));
        const opacity = up.opacity * Number(style.opacity);
        const looked = up.looked && opacity > 0.01 && el.localName !== "svg" && !(closed || masked || aside || waits || itself.has(el));
        const slides = { across: up.slides.across || (!plain && scrolls(style.overflowX)), down: up.slides.down || (!plain && scrolls(style.overflowY)) };
        const onPurpose = (cutsAcross || cutsDown) && (dotted || round);
        // What scrolls into view is not cut off by anything further out.
        const outer = cutBy.map((c) => ({ ...c, across: c.across && !scrolls(style.overflowX), down: c.down && !scrolls(style.overflowY) }));
        return {
          el, style, box, inner, looked, lifted, dotted, slides, pinned, cuts: cutBy, trims: up.trims,
          still: !around.has(el) && box.width > 0 && box.height > 0 && el.checkVisibility({ visibilityProperty: true }),
          within: {
            looked, slides, pinned, opacity, inText: up.inText || el.matches(TEXT),
            cuts: (cutsAcross || cutsDown) && !onPurpose ? [...outer, { el, box: inner, across: cutsAcross, down: cutsDown }] : outer,
            trims: onPurpose ? [...up.trims, inner] : up.trims,
          },
        };
      };
      const all = document.body.querySelectorAll(":not(svg *, script, style, template, noscript, option, br, wbr)");
      const known = new Map();
      const start = { looked: true, inText: false, cuts: [], trims: [], slides: { across: false, down: false }, pinned: false, opacity: 1 };
      const body = know(document.body, start);
      known.set(document.body, body);
      for (const el of [...all].slice(0, MOST))
        known.set(el, know(el, known.get(el.parentElement)?.within ?? body.within));
      const linesIn = (el, deep) => [...el.childNodes].flatMap((node) => {
        if (node instanceof Element) {
          const inside = known.get(node);
          return deep && inside?.looked && !inside.lifted && node.checkVisibility({ visibilityProperty: true }) ? linesIn(node, true) : [];
        }
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim())
          return [];
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      });
      const parts = [...known.values()].flatMap((k) => {
        if (k.el === document.body || !k.looked || !k.still || !k.trims.every((t) => holds(t, k.box)))
          return [];
        const isText = k.el.matches(TEXT), control = isControl(k.el), media = k.el.matches("img,video,canvas,iframe");
        const inText = known.get(k.el.parentElement)?.within.inText ?? false;
        const trims = k.within.trims;
        const now = () => (isText || !inText ? linesIn(k.el, isText) : []);
        const lines = now().filter((line) => trims.every((t) => holdsMiddle(t, line)));
        if (lines.length === 0 && !control && !media)
          return [];
        const { el, style, box, inner, cuts: cutBy, dotted, slides, pinned } = k;
        return [{ el, style, box, inner, lines, now, control, media, cuts: cutBy, dotted, slides, pinned, trimmed: k.trims.length > 0 }];
      });
      return { parts, locked, tooLong: all.length > MOST };
    };
    return { partsOf, moving };
  };

  // What is wrong with the boxes of a page: it is wider than the screen, something is
  // cut off, or something lies where nobody can get to it.
  const boxRules = (g, { selectorOf, wordsOf, thingOf }) => {
    const found = (rule, where, part, { side, px }) => ({ rule, where: selectorOf(where), thing: thingOf(part.el), words: wordsOf(part.el), side, px, by: null });
    /** Decoration may stick out. Text, pictures and what people press may not. */
    const isContent = ({ control, style }) => control || !["absolute", "fixed", "sticky"].includes(style.position);
    const painted = (s) => (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent") || s.backgroundImage !== "none"
      || (parseFloat(s.borderRightWidth) > 0 && s.borderRightStyle !== "none") || (parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== "none");
    /** The page slides sideways: named by what sticks out furthest. */
    const runsOut = ({ parts }, screen, onward) => {
      const over = document.documentElement.scrollWidth - screen.right;
      if (over < g.tooWide(screen.right))
        return [];
      const wide = (part, boxes) => {
        const most = g.furthest(boxes.map((box) => g.sticksOut(box, screen, { across: true, down: false, least: part.control ? 4 : g.tooWide(screen.right) })));
        return most?.side === onward ? [{ part, px: most.px }] : [];
      };
      const open = parts.filter((p) => isContent(p) && !p.slides.across && !p.cuts.some((c) => c.across));
      const out = open.flatMap((part) => wide(part, part.control || part.media ? [part.box] : part.lines)).sort((a, b) => b.px - a.px)[0]
        ?? open.filter((p) => painted(p.style)).flatMap((part) => wide(part, [part.box])).sort((a, b) => b.px - a.px)[0];
      return out ? [found("runs-out", out.part.el, out.part, { side: onward, px: over })] : [];
    };
    /** One fault for each box that cuts: what else it cuts is put right with it. */
    const cutOff = ({ parts }) => {
      const all = [], failed = [];
      const add = (where, part, out) => { failed.push(where); all.push(found("cut-off", where, part, out)); };
      const worst = (tries) => tries.reduce((most, { where, out }) => (out && (!most || out.px > most.out.px) ? { where, out } : most), null);
      for (const part of parts.filter((p) => p.control)) {
        const most = worst(part.cuts.map((c) => ({ where: c.el, out: g.sticksOut(part.box, c.box, { across: c.across, down: c.down, least: 4 }) })));
        if (most && !failed.some((el) => el.contains(most.where)))
          add(most.where, part, most.out);
      }
      for (const part of parts) {
        if (part.dotted || part.lines.length === 0 || failed.some((el) => el.contains(part.el)))
          continue;
        const past = (box, across, down) => g.furthest(part.lines.map((line) => g.sticksOut(line, box, { across, down, least: 1.1, grazed: true })));
        const hides = (overflow) => overflow === "hidden" || overflow === "clip";
        const { overflowX, overflowY } = part.style;
        // Text that spills out below its own box runs into what comes next, also when nothing hides it.
        const most = worst([{ where: part.el, out: past(part.inner, hides(overflowX), hides(overflowY) || overflowY === "visible") },
          ...part.cuts.map((c) => ({ where: c.el, out: past(c.box, c.across, c.down) }))]);
        if (most)
          add(most.where, part, most.out);
      }
      return { all, failed };
    };
    /** Before the start of the page, or outside a screen that does not scroll. */
    const outOfReach = ({ parts, locked }, screen, onward) => {
      const page = { ...screen, top: -scrollY, bottom: document.documentElement.scrollHeight - scrollY };
      const below = [];
      const all = parts.flatMap((part) => {
        if (part.control) {
          const across = part.slides.across ? null : g.sticksOut(part.box, screen, { across: true, down: false, least: 4 });
          const down = part.slides.down ? null : g.sticksOut(part.box, part.pinned || locked.down ? screen : page, { across: false, down: true, least: 4 });
          const most = g.furthest([across && (part.pinned || across.side !== onward) ? across : null, down]);
          return most ? [found("out-of-reach", part.el, part, most)] : [];
        }
        if (!isContent(part))
          return [];
        const past = (across, least) => g.furthest(part.lines.map((line) => g.sticksOut(line, screen, { across, down: !across, least, grazed: true })));
        const across = part.slides.across ? null : past(true, g.tooWide(screen.right));
        if (across && across.side !== onward)
          return [found("out-of-reach", part.el, part, across)];
        const down = locked.down && !part.slides.down ? past(false, 4) : null;
        if (down)
          below.push({ part, out: down });
        return [];
      });
      // All of it ends below for one reason. Named by the last of it, which says how much is missing.
      const last = below.sort((a, b) => b.out.px - a.out.px)[0];
      return last ? [...all, found("out-of-reach", last.part.el, last.part, last.out)] : all;
    };
    return (page) => {
      const screen = { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
      // Where a page goes on when it is too wide. The other side cannot be scrolled to.
      const onward = getComputedStyle(document.documentElement).direction === "rtl" ? "left" : "right";
      const cut = cutOff(page);
      const rest = { ...page, parts: page.parts.filter((p) => !cut.failed.some((el) => el.contains(p.el))) };
      return [...runsOut(page, screen, onward), ...cut.all, ...outOfReach(rest, screen, onward)];
    };
  };

  // Text that lies under something solid. The browser only knows what covers what
  // inside the window, so this is looked at screen by screen.
  const coveredText = ({ moving }, { selectorOf, wordsOf, thingOf }, walk) => {
    const MOST = 200;
    const isSolid = (el) => {
      const { backgroundColor, opacity } = getComputedStyle(el);
      const clear = /^rgba\(.*,\s*([\d.]+)\)$/.exec(backgroundColor)?.[1] ?? /\/\s*([\d.]+)\)$/.exec(backgroundColor)?.[1] ?? "1";
      return Number(clear) >= 0.95 && Number(opacity) >= 0.95;
    };
    /** What lies on this point of the text: something solid beside it or beside what it is in. Its own box and what is in it do not count. */
    const solidOver = (el, x, y, restless) => {
      const top = document.elementFromPoint(x, y);
      if (!top || top.contains(el) || el.contains(top))
        return null;
      let solid = false, opacity = 1;
      for (let node = top; node?.parentElement && node !== document.body; node = node.parentElement) {
        if (restless.has(node))
          return null;
        solid ||= isSolid(node);
        opacity *= Number(getComputedStyle(node).opacity);
        if (node.parentElement.contains(el))
          return solid && opacity >= 0.95 ? node : null;
      }
      return null;
    };
    /** The part of the screen in which it can show at all. */
    const showsIn = (el) => {
      let [left, right, top, bottom] = [0, innerWidth, 0, innerHeight];
      for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(node);
        if ((overflowX === "visible" && overflowY === "visible") || (node === document.body && walk.scroller !== node))
          continue;
        const box = node.getBoundingClientRect();
        [left, right, top, bottom] = [Math.max(left, box.left), Math.min(right, box.right), Math.max(top, box.top), Math.min(bottom, box.bottom)];
      }
      return { left, right, top, bottom };
    };
    /** What hides it where it stands now. "unseen" when too little of it is on the screen to say. */
    const over = (part, restless) => {
      const shows = showsIn(part.el), hits = new Map();
      let points = 0;
      for (const line of part.now()) {
        const [width, height] = [line.right - line.left, line.bottom - line.top];
        if (width * height < 16)
          continue;
        for (const across of [0.2, 0.5, 0.8])
          for (const down of [0.2, 0.5, 0.8]) {
            const [x, y] = [line.left + width * across, line.top + height * down];
            if (x < shows.left || x > shows.right || y < shows.top || y > shows.bottom)
              continue;
            points++;
            const by = solidOver(part.el, x, y, restless);
            if (by)
              hits.set(by, (hits.get(by) ?? 0) + 1);
          }
      }
      if (points < 5)
        return "unseen";
      return [...hits].find(([, n]) => n / points >= 0.9)?.[0] ?? "nothing";
    };
    const first = ({ parts }) => {
      const readable = parts.filter((p) => p.lines.length > 0 && !p.trimmed && p.style.position === "static" && (p.control || wordsOf(p.el).length >= 8)).slice(0, MOST);
      const screens = Map.groupBy(readable, (p) => (p.pinned ? 0 : Math.floor((p.box.top + p.box.bottom) / 2 / innerHeight)));
      const restless = moving().itself;
      const hidden = [...screens].filter(([n]) => n >= 0 && n < walk.screens).sort(([a], [b]) => a - b).flatMap(([n, there]) => {
        walk.to(n);
        return there.flatMap((part) => {
          const by = over(part, restless);
          return by instanceof Element ? [{ part, by }] : [];
        });
      });
      walk.to(0);
      return hidden;
    };
    /** Under a bar that stays on the screen, text comes free when the page scrolls. So it has to be hidden in the middle, near the top and near the bottom. */
    const still = (hidden) => {
      const restless = moving().itself, by = new Set();
      const found = hidden.flatMap(({ part }) => {
        let now = null;
        for (const place of [0.5, 0.15, 0.85]) {
          walk.show(part.el, place);
          const here = over(part, restless);
          if (here === "nothing")
            return [];
          if (here !== "unseen")
            now ??= here;
        }
        // Whatever else lies under the same thing comes free with it.
        if (!now || by.has(now))
          return [];
        by.add(now);
        return [{ rule: "covered", where: selectorOf(part.el), thing: thingOf(part.el), words: wordsOf(part.el), side: "top", px: 0, by: selectorOf(now) }];
      });
      walk.to(0);
      return found;
    };
    return { first, still };
  };

  // The whole check inside the page, from the first wait to the list.
  const look = async (make) => {
    const g = make.geometry(), called = { ...make.names(), selectorOf: make.selectors() }, finder = make.partsFinder(g);
    const { loaded, walk: start, pause, frame } = make.walker();
    await loaded();
    const walk = start();
    await walk.through();
    await walk.quiet();
    await walk.arrived();
    await frame();
    const boxes = make.boxRules(g, called), covered = make.coveredText(finder, called, walk);
    // Looked at twice, and only what is there both times counts.
    const page = finder.partsOf();
    const before = boxes(page), hidden = covered.first(page);
    await pause(120);
    await frame();
    const key = ({ rule, where, side }) => `${rule} ${side === "left" || side === "right" ? "across" : "down"} ${where}`;
    const known = new Set(before.map(key));
    const found = [...boxes(finder.partsOf()).filter((f) => known.has(key(f))), ...covered.still(hidden)];
    return { found, refused: globalThis.refused ?? [], tooLong: page.tooLong || walk.tooLong };
  };

  return look({ geometry, selectors, names, walker, partsFinder, boxRules, coveredText });
})()
