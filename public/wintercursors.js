// مؤشرات ثيم Winter
// Snow Petal Aurora Cursor Set © Cursors-4U.com (https://www.cursors-4u.com/)
// License: CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/) — converted from .ani to PNG frames.
(() => {
  if (!matchMedia("(pointer: fine)").matches) return; // لا مؤشر على أجهزة اللمس
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const FALLBACK = { default: "default", pointer: "pointer", text: "text", no: "not-allowed", help: "help", wait: "wait", progress: "progress", cross: "crosshair", move: "move", ns: "ns-resize", ew: "ew-resize" };
  const ROLES = ["no", "wait", "progress", "ns", "ew", "text", "move", "cross", "help", "pointer"];
  const root = 'html[data-theme="winter"]';
  const isWinter = () => document.documentElement.dataset.theme === "winter";
  let D = null, loading = false;
  const url = (role, i) => `url("${D[role].f[i]}") ${D[role].h.join(" ")}, ${FALLBACK[role]}`;
  // العناصر القابلة للنقر: نجمعها من ملفات التنسيق حتى لا يفوتنا زر
  const clickable = new Set(["a[href]", "button", "select", "summary", "label[for]", "[role=button]", "input[type=checkbox]", "input[type=radio]", "input[type=range]", "input[type=file]", "input[type=submit]"]);
  const SELECTORS = {
    text: "textarea, input:not([type]), input[type=text], input[type=password], input[type=search], input[type=number], [contenteditable=true]",
    no: ":disabled", help: "abbr[title]", ns: ".nav-resizer", ew: "[class*=resizer]:not(.nav-resizer)", cross: "canvas.cropper-canvas",
    move: ".cropper-move, [draggable=true].movable", wait: "[aria-busy=true]", progress: "[data-loading=true]"
  };
  function collect(rules) {
    for (const r of rules) {
      if (r.cssRules) collect(r.cssRules);
      if (r.style?.cursor !== "pointer" || !r.selectorText) continue;
      if (!r.selectorText.includes("::")) clickable.add(r.selectorText);
    }
  }
  function build() {
    for (const sheet of document.styleSheets) { try { collect(sheet.cssRules); } catch (e) {} }
    SELECTORS.pointer = [...clickable].filter(s => { try { document.querySelector(s); return true; } catch (e) { return false; } }).join(",");
    let css = `${root}, ${root} * { cursor: ${url("default", 0)} !important; }\n`;
    // الترتيب مهم: الأخير يغلب
    for (const role of [...ROLES].reverse()) {
      css += `${root} :is(${SELECTORS[role]}), ${root} :is(${SELECTORS[role]}) * { cursor: ${url(role, 0)} !important; }\n`;
    }
    const style = document.createElement("style"); style.textContent = css; document.head.append(style);
  }
  const roleOf = el => ROLES.find(r => SELECTORS[r] && el.closest(SELECTORS[r])) || "default";
  // نحرّك العنصر الذي تحت المؤشر فقط، حتى لا تتأثر سرعة الموقع
  let target = null, timer = 0;
  function release() {
    clearInterval(timer);
    target?.style.removeProperty("cursor");
    target = null;
  }
  function animate(el) {
    release();
    if (!D || !isWinter() || still.matches || !(el instanceof Element) || el.style.cursor) return;
    const role = roleOf(el), c = D[role];
    target = el;
    let i = 0;
    timer = setInterval(() => { i = (i + 1) % c.f.length; el.style.setProperty("cursor", url(role, i), "important"); }, c.ms);
  }
  // ملف الصور لا يُحمَّل إلا عند استخدام ثيم Winter
  async function load() {
    if (D || loading || !isWinter()) return;
    loading = true;
    try {
      const res = await fetch("/wintercursors.json?v=1");
      if (!res.ok) throw Error(res.status);
      D = await res.json();
      build();
    } catch (e) { console.error("winter cursors:", e); }
    loading = false;
  }
  addEventListener("pointerover", e => animate(e.target));
  document.documentElement.addEventListener("pointerleave", release);
  new MutationObserver(() => { release(); load(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (document.readyState === "complete") load(); else addEventListener("load", load);
})();
