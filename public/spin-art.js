// 10 أطقم أسطورية: إطار صورة + إطار بروفايل متطابقان (يستعمله المتصفح والسيرفر)
(function (root) {
  const SETS = [
    ["inferno","تنين اللهب","#fff1a8","#ff6a00","#8b0000","horns","flame"],
    ["frost","ملكة الصقيع","#ffffff","#67d4ff","#123a8f","crystal","blade"],
    ["celestial","العرش السماوي","#fffbe6","#ffd24a","#a86b00","crown","feather"],
    ["void","سيد الفراغ","#f0c8ff","#a24bff","#1c0646","horns","blade"],
    ["emerald","حارس الزمرد","#e6ffd9","#2fe08a","#04573a","crystal","feather"],
    ["sakura","إمبراطورة الساكورا","#fff0f6","#ff7ab8","#9c1656","moon","feather"],
    ["thunder","ملك الرعد","#fdfdd0","#38bdf8","#3730a3","crown","flame"],
    ["blood","القمر الدموي","#ffd5d5","#ef233c","#3d0009","moon","blade"],
    ["ocean","أمير الأعماق","#d9fffb","#14c8c4","#08366b","crown","feather"],
    ["shadow","فارس الظل","#f4f4f5","#a1a1aa","#18181b","horns","flame"]
  ].map(([k, name, a, b, c, top, wing]) => ({ id: "spin-" + k, name, a, b, c, top, wing }));
  const TOP = {
    crown: "M-17 6-20-13-9-4 0-19 9-4 20-13 17 6Z",
    horns: "M-4 6Q-24 4-19-18-13-4-3-6L0-13 3-6Q13-4 19-18 24 4 4 6Z",
    crystal: "M0-21 7-6 0 8-7-6ZM-13-12-6-1-9 7-15-1ZM13-12 6-1 9 7 15-1Z",
    moon: "M-16-10Q-14 9 0 9T16-10Q9 1 0 0T-16-10ZM0-20 3-13 10-12 4-8 6-2 0-6-6-2-4-8-10-12-3-13Z"
  };
  const WING = {
    feather: "M0 14Q20 12 24-4L15 0Q24-10 21-22L11-9Q15-22 7-30 4-16-2-12Z",
    blade: "M0 14 26 2 10 1 24-18 8-9 12-32-2-10Z",
    flame: "M0 15Q26 13 20-10 17 0 11-1 22-18 8-31 12-15 2-13 6-22-1-25 1-10-3-6Z"
  };
  const grad = s => `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.a}"/><stop offset=".45" stop-color="${s.b}"/><stop offset=".7" stop-color="${s.c}"/><stop offset="1" stop-color="${s.b}"/></linearGradient>`;
  const shape = (s, d, t) => `<path d="${d}" transform="${t}" fill="url(#g)" stroke="${s.a}" stroke-width=".9" stroke-linejoin="round"/>`;
  const gem = (s, x, y, r) => `<g transform="translate(${x} ${y})"><path d="M0 ${-r} ${r * .75} 0 0 ${r} ${-r * .75} 0Z" fill="${s.b}" stroke="${s.a}" stroke-width="1.2"/><path d="M0 ${-r} ${r * .3} 0 0 ${r * .2} ${-r * .75} 0Z" fill="#fff" opacity=".7"/></g>`;
  const spark = (s, x, y, r) => `<path transform="translate(${x} ${y})" d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="${s.a}"/>`;
  const wrap = (s, size, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 2}" height="${size * 2}"><defs>${grad(s)}</defs>${body}</svg>`;
  function avatar(s) {
    return wrap(s, 128, `<circle cx="64" cy="64" r="54" fill="none" stroke="${s.b}" stroke-width="12" opacity=".22"/>
<circle cx="64" cy="64" r="52" fill="none" stroke="url(#g)" stroke-width="7"/><circle cx="64" cy="64" r="48.5" fill="none" stroke="${s.a}" stroke-width=".9"/>
<circle cx="64" cy="64" r="56.5" fill="none" stroke="${s.a}" stroke-width="1" stroke-dasharray="1 7"/>
${shape(s, WING[s.wing], "translate(103 92) scale(.85)")}${shape(s, WING[s.wing], "translate(25 92) scale(-.85 .85)")}
${shape(s, TOP[s.top], "translate(64 13) scale(.95)")}${gem(s, 64, 14, 6)}${gem(s, 64, 116, 10)}
${spark(s, 20, 26, 6)}${spark(s, 108, 30, 4.5)}${spark(s, 45, 119, 3.5)}`);
  }
  function profile(s) {
    const corner = shape(s, WING[s.wing], "translate(36 52) rotate(-45) scale(1.15)") + shape(s, TOP[s.top], "translate(34 34) rotate(-45) scale(1.1)") + gem(s, 40, 40, 11) + spark(s, 72, 24, 6) + spark(s, 22, 74, 5);
    return wrap(s, 300, `<rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="${s.b}" stroke-width="20" opacity=".25"/>
<rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="url(#g)" stroke-width="10"/><rect x="28" y="28" width="244" height="244" rx="28" fill="none" stroke="${s.a}" stroke-width="1.6"/>
${["", "translate(300 0) scale(-1 1)", "translate(0 300) scale(1 -1)", "translate(300 300) scale(-1)"].map(t => `<g transform="${t}">${corner}</g>`).join("")}`);
  }
  const uri = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const api = { SETS, avatar, profile, uri };
  if (typeof module !== "undefined") module.exports = api;
  else {
    root.SpinArt = api;
    document.head.insertAdjacentHTML("beforeend", "<style>" + SETS.map(s => {
      const sel = `[data-frame="${s.id}"]>.pf-frame`;
      return `${sel}{filter:drop-shadow(0 0 8px ${s.b})}${sel}::after{content:none}${sel}::before{content:"";position:absolute;inset:-9px;width:auto;height:auto;background:none;border:36px solid transparent;border-image:url("${uri(profile(s))}") 84 stretch}`;
    }).join("") + "</style>");
  }
})(this);
