// Runs in the page of a picture, from outside. Shrinks the words until nothing sticks out, puts the logo on a plate when it
// cannot be read on its ground, and says whether the brand's own typeface was really used. It is called with the names of
// those typefaces.
(async (families) => {
  await document.fonts.ready;
  await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
  const broken = (await Promise.all([...document.images].map((i) => i.decode().then(() => null, () => i)))).filter(Boolean);
  const root = document.documentElement, body = document.querySelector(".body"), foot = document.querySelector(".foot");
  const set = (k, v) => root.style.setProperty(k, String(v));
  const words = [...document.querySelectorAll("[data-t]")];
  const parts = [...body.children];
  // An upright screen stands beside the words, a flat one below them. Only its lower end is ever cut off.
  const shot = body.querySelector(".shot"), ratio = shot ? shot.naturalWidth / shot.naturalHeight || 1 : 1;
  if (shot) { set("--ratio", ratio); body.classList.add(ratio < 1 || innerWidth > innerHeight * 1.2 ? "beside" : "below"); }
  const out = () => {
    const b = body.getBoundingClientRect();
    // A tight line height lets letters reach past their line, so what counts is the boxes, and the width of the words.
    if (parts.some((t) => { const r = t.getBoundingClientRect(); return r.bottom > b.bottom + 1 || r.top < b.top - 1; })) return true;
    return words.some((t) => t.scrollWidth > t.clientWidth + 1 || (t.hasAttribute("data-box") && t.scrollHeight > t.clientHeight + 2) || (t.closest(".pair") === null && t.getBoundingClientRect().right > b.right + 2));
  };
  const least = 0.36;
  let s = 1, long = false;
  if (out()) { let lo = least, hi = 1; set("--s", lo); if (out()) { long = true; s = lo; } else { for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; set("--s", m); if (out()) hi = m; else lo = m; } s = lo; set("--s", s); } }
  let mark = foot.querySelector(".mark"), plate = false;
  const named = broken.includes(mark);
  if (named) { mark.remove(); mark = null; if (!foot.querySelector("b")) foot.insertAdjacentElement("afterbegin", Object.assign(document.createElement("b"), { textContent: foot.dataset.name })); }
  if (mark) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 48; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(mark, 0, 0, 48, 48);
      const d = x.getImageData(0, 0, 48, 48).data; const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const g = foot.dataset.ground, ground = lum(...[1, 3, 5].map((i) => parseInt(g.slice(i, i + 2), 16)));
      let seen = 0, hidden = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { seen++; const l = lum(d[i], d[i + 1], d[i + 2]); if ((Math.max(l, ground) + 0.05) / (Math.min(l, ground) + 0.05) < (mark.dataset.word ? 3 : 2.2)) hidden++; }
      plate = seen === 0 || hidden / seen > 0.45;
    } catch { plate = true; }
    if (plate) mark.classList.add("plate");
  }
  const wideFoot = () => foot.scrollWidth > foot.clientWidth + 1;
  const address = foot.querySelector("[data-address]");
  // The address goes first: a name that stands alone is better than a crowded line.
  if (address && (wideFoot() || address.getBoundingClientRect().left - address.previousElementSibling.getBoundingClientRect().right < 44)) address.remove();
  let f = 1; while (wideFoot() && f > 0.5) set("--f", (f -= 0.05));
  const has = (family) => { const x = document.createElement("canvas").getContext("2d"); return ["serif", "monospace"].some((g) => { x.font = "400 60px " + g; const a = x.measureText("mwHxgilQ&").width; x.font = '400 60px "' + family + '", ' + g; return x.measureText("mwHxgilQ&").width !== a; }) || [...document.fonts].some((f) => f.family.replace(/"/g, "") === family && f.status === "loaded"); };
  return JSON.stringify({ unseen: broken.includes(shot), named, long, scale: Math.round(s * 100) / 100, plate, foot: wideFoot(), type: Object.fromEntries(families.map((n) => [n, has(n)])) });
})
