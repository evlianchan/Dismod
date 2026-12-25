// مؤشر خاص لكل ثيم بألوانه (ثيم Netrunner له حزمته في cursors.js)
(() => {
  if (!matchMedia("(pointer: fine)").matches) return;
  // [شكل السهم, الرمز]
  const T = { discord: [0, "dot"], light: [2, "sun"], midnight: [1, "moon"], graphite: [3, "net"], amethyst: [1, "diamond"], rose: [2, "petal"],
    emerald: [0, "leaf"], ember: [1, "flame"], amoled: [3, "star"], ocean: [2, "bubble"], crimson: [0, "heart"], gold: [1, "crown"],
    lavender: [2, "orb"], mint: [3, "hex"], sunset: [0, "sun"], sakura: [2, "blossom"], cyber: [4, "bolt"], coffee: [2, "cup"],
    slate: [3, "drop"], aurora: [1, "comet"], winter: [0, "flake"], anime: [2, "sparkle"], cyberneon: [4, "diamond"], deepocean: [0, "bubble"],
    solarflare: [1, "sun"], amethystvoid: [4, "star"], frozenaurora: [3, "flake"], steampunk: [4, "gear"], sakuradusk: [0, "blossom"], sandstorm: [3, "comet"] };
  const ARROWS = [
    "M3 2 3 23 9 18 13 27 18 25 14 16 22 16Z",            // كلاسيكي
    "M3 2 9 27 13 17 24 13Z",                              // حاد
    "M4 3Q3 2 3 4L4 21Q4 24 7 22L11 17 20 17Q23 16 21 14Z", // دائري
    "M3 2 24 13 14 15 10 25Z",                             // رأس سهم
    "M3 2H7V5H11V8H15V11H19V14H23V17H15V20H18V26H12V20H9V23H3Z" // بكسل
  ];
  const poly = (n, r, r2) => Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n, d = i % 2 ? r2 : r; return `${(d * Math.sin(a)).toFixed(1)},${(-d * Math.cos(a)).toFixed(1)}`; }).join(" ");
  const petals = (n, rx) => Array.from({ length: n }, (_, i) => `<ellipse cy="-3.500" rx="${rx}" ry="3.500" transform="rotate(${i * 360 / n})"/>`).join("");
  const P = d => `<path d="${d}"/>`, G = pts => `<polygon points="${pts}"/>`;
  const M = {
    dot: '<circle r="5"/>', sun: G(poly(8, 7, 4)), moon: P("M2-7A7 7 0 1 0 7 3 6 6 0 0 1 2-7Z"), net: P("M-6 4 0-6 6 4Z") + '<circle cy="1" r="2"/>',
    diamond: P("M0-7 5 0 0 7-5 0Z"), petal: P("M-7 0Q0-8 7 0 0 8-7 0Z"), leaf: P("M-6 6Q-7-6 6-6 6 7-6 6Z"), flame: P("M0-7Q7 0 5 4 3 8 0 7-6 6-5 1L-2 2Q-3-3 0-7Z"),
    star: G(poly(5, 7, 3)), bubble: '<circle r="6"/><circle cx="-2" cy="-2" r="1.500" fill="#fff" stroke="none"/>', heart: P("M0 6C-11-2-5-9 0-4 5-9 11-2 0 6Z"),
    crown: P("M-7 5-7-5-3 0 0-7 3 0 7-5 7 5Z"), orb: '<circle r="6" opacity=".7"/><circle r="3"/>', hex: G(poly(3, 7, 7)), blossom: petals(5, 2.6) + '<circle r="2" fill="#fde68a"/>',
    bolt: P("M2-8-5 1H0L-2 8 5-1H0Z"), cup: P("M-6-2H4V4Q4 7-1 7T-6 4ZM4-1H6Q8 1 4 3ZM-3-7Q-1-5-3-4M1-7Q3-5 1-4"), drop: P("M0-7Q6 1 5 3A5 5 0 0 1-5 3Q-6 1 0-7Z"),
    comet: P("M-7-7 4 0 0 4Z") + '<circle cx="3" cy="3" r="3.500"/>', flake: P("M0-7V7M-6-3.500 6 3.500M-6 3.500 6-3.500") , sparkle: G(poly(4, 8, 2)), gear: G(poly(8, 7, 5)) + '<circle r="2" fill="#222"/>'
  };
  const paint = (a, b) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`;
  // حدّان (داكن ثم أبيض) ليبقى المؤشر واضحاً على أي خلفية
  const edged = shape => `<g fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${shape}</g><g fill="url(#g)" stroke="#fff" stroke-width="1.400" stroke-linejoin="round" stroke-linecap="round">${shape}</g>`;
  const charm = (name, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${name === "flake" ? `<g stroke="#111" stroke-width="3.500">${M.flake}</g><g stroke="#fff" stroke-width="1.500">${M.flake}</g>` : edged(M[name])}</g>`;
  function make([arrow, motif], a, b) {
    const cur = (body, x, y, fallback) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${paint(a, b)}${body}</svg>`)}") ${x} ${y}, ${fallback}`;
    return {
      default: cur(edged(P(ARROWS[arrow])) + charm(motif, 24, 24, .8), 3, 2, "default"),
      pointer: cur(edged(P("M2 2 13 5 5 13Z")) + charm(motif, 18, 18, 1.55), 2, 2, "pointer"),
      text: cur(edged(P("M11 5H15L16 7 17 5H21V8H18V24H21V27H17L16 25 15 27H11V24H14V8H11Z")), 16, 16, "text"),
      no: cur(edged(P(ARROWS[arrow])) + `<g fill="none" stroke="#fff" stroke-width="4.500"><circle cx="23" cy="23" r="6"/></g><g fill="none" stroke="#dc2626" stroke-width="2.500"><circle cx="23" cy="23" r="6"/><path d="M19 19 27 27"/></g>`, 3, 2, "not-allowed")
    };
  }
  const clickable = new Set(["a[href]", "button", "select", "summary", "label[for]", "[role=button]", "input[type=checkbox]", "input[type=radio]", "input[type=range]", "input[type=file]", "input[type=submit]"]);
  const collect = rules => { for (const r of rules) { if (r.cssRules) collect(r.cssRules); if (r.style?.cursor === "pointer" && r.selectorText && !r.selectorText.includes("::")) clickable.add(r.selectorText); } };
  const style = document.createElement("style");
  function apply() {
    const theme = document.documentElement.dataset.theme, cfg = T[theme];
    if (!cfg) { style.textContent = ""; return; }
    const cs = getComputedStyle(document.documentElement);
    const c = make(cfg, cs.getPropertyValue("--accent").trim() || "#5865f2", cs.getPropertyValue("--accent2").trim() || "#a5b4fc");
    const pointer = [...clickable].filter(s => { try { document.querySelector(s); return true; } catch (e) { return false; } }).join(",");
    const root = `html[data-theme="${theme}"]`;
    const rule = (sel, v) => `${root} :is(${sel}), ${root} :is(${sel}) * { cursor: ${v} !important; }\n`;
    style.textContent = `${root}, ${root} * { cursor: ${c.default} !important; }\n` + rule(pointer, c.pointer) +
      rule("textarea, input:not([type]), input[type=text], input[type=password], input[type=search], input[type=number], [contenteditable=true]", c.text) +
      `${root} .nav-resizer { cursor: row-resize !important; }\n${root} [class*=resizer]:not(.nav-resizer) { cursor: col-resize !important; }\n` + rule(":disabled", c.no);
  }
  function start() {
    for (const sheet of document.styleSheets) { try { collect(sheet.cssRules); } catch (e) {} }
    document.head.append(style); apply();
    new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
  if (document.readyState === "complete") start(); else addEventListener("load", start);
})();
