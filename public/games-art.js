// رسومات أصلية لشخصيات وأغلفة صفحة الألعاب (SVG)
(function () {
  const uri = s => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  const INK = "#24142f";
  const P = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" ${extra}/>`;
  const eye = (x, c) => `<g transform="translate(${x} 104)"><ellipse rx="10" ry="12" fill="#fff"/><ellipse cy="1" rx="7.5" ry="10.5" fill="${c}"/><ellipse cy="2" rx="4" ry="6.5" fill="${INK}"/><circle cx="-3" cy="-4" r="3.2" fill="#fff"/><circle cx="3" cy="6" r="1.6" fill="#fff"/><path d="M-12-8Q0-18 12-9" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g>`;
  const star = (x, y, r, c) => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0-10 3-3 10 0 3 3 0 10-3 3-10 0-3-3Z" fill="${c}"/>`;
  const HAIR = {
    long:  { back: "M100 30C35 30 38 100 42 150Q40 210 22 250Q70 245 78 190L122 190Q130 245 178 250Q160 210 158 150C162 100 165 30 100 30Z" },
    pony:  { back: "M100 34C50 34 48 90 56 135L144 135C148 100 190 90 186 160Q184 200 160 225Q205 205 205 140C204 70 160 60 140 55Q128 34 100 34Z" },
    twin:  { back: "M60 70Q5 70 12 150Q18 200 2 232Q55 215 52 150L60 100ZM140 70Q195 70 188 150Q182 200 198 232Q145 215 148 150L140 100Z" },
    short: { back: "M100 32C45 32 45 95 52 140L75 150L125 150L148 140C155 95 155 32 100 32Z" },
    spiky: { back: "M100 40 72 18 74 45 36 38 56 66 26 84 54 92 36 128 70 118 130 118 164 128 146 92 176 84 144 66 166 36 126 45 130 14Z" }
  };
  const PROP = {
    wand: c => `<g transform="rotate(20 165 200)"><rect x="162" y="150" width="6" height="95" rx="3" fill="#7a4a2b" stroke="${INK}"/>${star(165, 143, 22, c)}</g>${star(30, 70, 9, c)}${star(178, 75, 7, "#fff")}`,
    snake: () => P("M40 262C10 200 60 175 100 190S185 185 170 140L182 136C210 190 150 215 100 205S40 225 60 262Z", "#a3e635") + `<circle cx="174" cy="132" r="14" fill="#a3e635" stroke="${INK}" stroke-width="1.6"/><circle cx="170" cy="129" r="2.5" fill="${INK}"/><circle cx="180" cy="129" r="2.5" fill="${INK}"/><path d="M175 144v10l-4 6m4-6 4 6" stroke="#ef4444" stroke-width="2" fill="none"/>`,
    xo: () => `<g fill="none" stroke-width="7" stroke-linecap="round"><path d="M18 168l28 28M46 168l-28 28" stroke="#f9a8d4"/><circle cx="173" cy="182" r="17" stroke="#7dd3fc"/></g>`,
    crown: () => P("M68 40 62 8 84 24 100 2 116 24 138 8 132 40Z", "#fde047") + `<circle cx="100" cy="28" r="5" fill="#ef4444"/>` + ["2", "4", "8"].map((n, i) => `<g transform="translate(${[8, 162, 20][i]} ${[150, 165, 215][i]}) rotate(${[-12, 12, 8][i]})"><rect width="30" height="30" rx="6" fill="#f59e0b" stroke="${INK}"/><text x="15" y="22" font-size="19" font-weight="700" font-family="sans-serif" text-anchor="middle" fill="#fff">${n}</text></g>`).join(""),
    hammer: () => `<g transform="rotate(28 170 180)"><rect x="165" y="140" width="10" height="100" rx="4" fill="#a16207" stroke="${INK}"/><rect x="140" y="112" width="60" height="38" rx="9" fill="#94a3b8" stroke="${INK}" stroke-width="2"/><rect x="140" y="112" width="13" height="38" rx="5" fill="#ef4444" stroke="${INK}"/></g>`
  };
  const CHARS = {
    memory: { hair: "long",  h: "#a78bfa", d: "#6d28d9", e: "#06b6d4", top: "#4c1d95", trim: "#67e8f9", prop: "wand",   mouth: "smile" },
    snake:  { hair: "pony",  h: "#34d399", d: "#047857", e: "#ca8a04", top: "#14532d", trim: "#bef264", prop: "snake",  mouth: "smile" },
    xo:     { hair: "twin",  h: "#60a5fa", d: "#1d4ed8", e: "#db2777", top: "#1e293b", trim: "#f9a8d4", prop: "xo",     mouth: "smirk" },
    g2048:  { hair: "short", h: "#fcd34d", d: "#b45309", e: "#b91c1c", top: "#7c2d12", trim: "#fde68a", prop: "crown",  mouth: "smirk" },
    mole:   { hair: "spiky", h: "#fb7185", d: "#be123c", e: "#ea580c", top: "#991b1b", trim: "#fdba74", prop: "hammer", mouth: "grin" }
  };
  const MOUTH = {
    smile: `<path d="M91 126Q100 134 109 126" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
    smirk: `<path d="M92 128Q104 133 111 123" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
    grin: P("M87 123Q100 145 113 123Z", "#9f1239")
  };
  function character(id) {
    const c = CHARS[id];
    return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 270" width="420" height="540">
<defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="${c.h}"/><stop offset="1" stop-color="${c.d}"/></linearGradient></defs>
${P(HAIR[c.hair].back, "url(#h)")}
${P("M88 130h24v32H88Z", "#f3bfa5")}
${P("M35 270Q38 180 88 158L100 170 112 158Q162 180 165 270Z", c.top)}
${P("M88 158 100 205 112 158 100 168Z", "#fff")}${P("M88 158 66 172 100 215 134 172 112 158 100 205Z", c.trim)}
<circle cx="100" cy="222" r="8" fill="${c.trim}" stroke="${INK}"/>
${P("M58 78C55 120 75 140 100 152C125 140 145 120 142 78C135 40 65 40 58 78Z", "#ffe0cc")}
${eye(79, c.e)}${eye(121, c.e)}
<g fill="#fb7185" opacity=".4"><ellipse cx="68" cy="120" rx="9" ry="4"/><ellipse cx="132" cy="120" rx="9" ry="4"/></g>
<path d="M99 115l3 4h-3" fill="none" stroke="#c9836a" stroke-width="1.5"/>${MOUTH[c.mouth]}
${P("M55 105C45 55 68 30 100 30S155 55 145 105L137 76 131 95Q126 72 116 62Q110 84 90 94Q98 78 96 64Q84 84 66 90L70 74Q60 86 55 105Z", "url(#h)")}
<path d="M72 50Q98 34 126 48" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
${c.hair === "twin" ? P("M52 62l-14-12v24ZM52 62l14-12v24ZM148 62l-14-12v24ZM148 62l14-12v24Z", c.trim) : ""}
${PROP[c.prop](c.trim)}
</svg>`);
  }
  function cover(id) {
    const c = CHARS[id];
    const dots = Array.from({ length: 22 }, (_, i) => star((i * 73) % 196 + 2, (i * 131) % 290 + 4, 2 + i % 4, c.trim)).join("");
    return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" width="400" height="600"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.d}"/><stop offset="1" stop-color="${c.top}"/></linearGradient></defs>
<rect width="200" height="300" fill="url(#b)"/><circle cx="100" cy="125" r="72" fill="${c.trim}" opacity=".22"/><circle cx="100" cy="125" r="50" fill="${c.trim}" opacity=".3"/>
<path d="M0 230 45 180 75 215 125 160 165 210 200 185V300H0Z" fill="#0c0d13" opacity=".55"/>${dots}</svg>`);
  }
  window.GameArt = { character, cover };
})();
