// 10 أطقم أسطورية: إطار صورة + إطار بروفايل متطابقان (يستعمله المتصفح والسيرفر)
(function (root) {
  const SETS = [
    ["inferno","Flame Dragon","#fff1a8","#ff6a00","#8b0000","horns","flame",3],
    ["frost","Frost Queen","#ffffff","#67d4ff","#123a8f","crystal","blade",1],
    ["celestial","Celestial Throne","#fffbe6","#ffd24a","#a86b00","crown","feather",3],
    ["void","Moonlit Bats","#ffd7a1","#8b3fe0","#2a0a4a","horns","blade",2],
    ["emerald","Emerald Guard","#e6ffd9","#2fe08a","#04573a","crystal","feather",0],
    ["sakura","Sakura Empress","#fff0f6","#ff7ab8","#9c1656","moon","feather",1],
    ["thunder","Thunder King","#fdfdd0","#38bdf8","#3730a3","crown","flame",1],
    ["blood","Ghost Treats","#d9fff4","#23c9a4","#0b3b46","moon","blade",2],
    ["ocean","Ocean Prince","#d9fffb","#14c8c4","#08366b","crown","feather",0],
    ["shadow","Shadow Knight","#f4f4f5","#a1a1aa","#18181b","horns","flame",0]
  ].map(([k, name, a, b, c, top, wing, tier]) => ({ id: "spin-" + k, name, a, b, c, top, wing, tier }));
  // Common: حلقة وجوهرة، Rare: +أجنحة، Epic: +تاج، Legendary: +هالة وبريق
  const RARITY = [{ name: "Common", color: "#9ca3af", weight: 50 }, { name: "Rare", color: "#3b82f6", weight: 30 }, { name: "Epic", color: "#a855f7", weight: 15 }, { name: "Legendary", color: "#ffd700", weight: 5 }];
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
  // ---- طقما الهالوين (رسم أصلي) ----
  const at = (x, y, k, body) => `<g transform="translate(${x} ${y}) scale(${k})">${body}</g>`;
  const bat = `<path d="M0-3 3-8 4-3Q12-12 24-6Q18-5 18 2Q13-2 10 4Q6 0 0 7Q-6 0-10 4Q-13-2-18 2Q-18-5-24-6Q-12-12-4-3L-3-8Z" fill="#2a1045" stroke="#ff9a3d" stroke-width="1.4"/><circle cx="-2" cy="-1" r="1.2" fill="#ffd166"/><circle cx="2" cy="-1" r="1.2" fill="#ffd166"/>`;
  const moon = `<path d="M6-18A19 19 0 1 0 18 8A15 15 0 0 1 6-18Z" fill="#ffd166" stroke="#fff3c4" stroke-width="1.2"/><circle cx="-7" cy="0" r="3" fill="#e9a93a"/><circle cx="-1" cy="10" r="2" fill="#e9a93a"/>`;
  const web = `<path d="M0 0 34 0M0 0 30 15M0 0 21 27M0 0 8 33M12 0Q9 4 11 6Q6 7 7 9Q4 9 3 12M24 0Q19 8 21 11Q14 13 15 19Q8 19 6 24" fill="none" stroke="#d9c8ff" stroke-width="1"/>`;
  const ghost = `<path d="M-15 17V-3C-15-25 15-25 15-3V17L9 12 4 18 0 12-5 18-9 12Z" fill="#f4fffb" stroke="#1f8f7a" stroke-width="1.6"/><ellipse cx="-5" cy="-6" rx="2.6" ry="4" fill="#12332d"/><ellipse cx="6" cy="-6" rx="2.6" ry="4" fill="#12332d"/><ellipse cy="3" rx="3" ry="3.6" fill="#12332d"/><ellipse cx="-10" cy="1" rx="3" ry="2" fill="#ff9ebb"/><ellipse cx="11" cy="1" rx="3" ry="2" fill="#ff9ebb"/>`;
  const candy = c => `<path d="M-8 0-18-8-16 0-18 8ZM8 0 18-8 16 0 18 8Z" fill="${c}" stroke="#fff" stroke-width="1"/><circle r="9" fill="${c}" stroke="#fff" stroke-width="1.2"/><path d="M-5-6Q5 0-3 8M2-9Q10 0 4 8" fill="none" stroke="#fff" stroke-width="2"/>`;
  const HALLOWEEN = {
    "spin-void": {
      avatar: s => at(113, 113, .55, `<g transform="rotate(180)">${web}</g>`) + at(23, 26, 1, moon) + at(105, 30, .85, bat) + at(116, 58, .55, bat) + at(36, 112, .65, bat) + spark(s, 62, 9, 5),
      profile: s => at(42, 42, 1.4, moon) + at(252, 36, 1.3, bat) + at(276, 72, .75, bat) + at(34, 266, .9, bat) + at(229, 243, 1.7, web) + spark(s, 76, 20, 7)
    },
    "spin-blood": {
      avatar: s => at(104, 101, 1.05, ghost) + at(27, 27, .85, `<g transform="rotate(-35)">${candy("#ff8a1f")}</g>`) + at(15, 56, .55, candy("#b65cff")) + at(58, 12, .5, candy("#2ee6a8")) + spark(s, 103, 24, 6) + spark(s, 28, 104, 4),
      profile: s => at(252, 252, 1.75, ghost) + at(44, 42, 1.5, `<g transform="rotate(-35)">${candy("#ff8a1f")}</g>`) + at(262, 36, 1.1, candy("#b65cff")) + at(36, 262, 1.1, candy("#2ee6a8")) + spark(s, 80, 20, 7) + spark(s, 280, 74, 6)
    }
  };
  const base = (s, r, w) => `<circle cx="64" cy="64" r="${r}" fill="none" stroke="${s.b}" stroke-width="11" opacity=".22"/><circle cx="64" cy="64" r="${r}" fill="none" stroke="url(#g)" stroke-width="${w}"/>`;
  function avatar(s) {
    const t = s.tier;
    if (HALLOWEEN[s.id]) return wrap(s, 128, base(s, 52, 6) + HALLOWEEN[s.id].avatar(s));
    return wrap(s, 128, `${t > 1 ? `<circle cx="64" cy="64" r="54" fill="none" stroke="${s.b}" stroke-width="12" opacity=".22"/>` : ""}
<circle cx="64" cy="64" r="52" fill="none" stroke="url(#g)" stroke-width="${t ? 7 : 5}"/><circle cx="64" cy="64" r="48.5" fill="none" stroke="${s.a}" stroke-width=".9"/>
${t > 2 ? `<circle cx="64" cy="64" r="56.5" fill="none" stroke="${s.a}" stroke-width="1" stroke-dasharray="1 7"/>` : ""}
${t > 0 ? shape(s, WING[s.wing], "translate(103 92) scale(.85)") + shape(s, WING[s.wing], "translate(25 92) scale(-.85 .85)") : ""}
${t > 1 ? shape(s, TOP[s.top], "translate(64 13) scale(.95)") + gem(s, 64, 14, 6) : ""}${gem(s, 64, 116, t ? 10 : 7)}
${t > 2 ? spark(s, 20, 26, 6) + spark(s, 108, 30, 4.5) + spark(s, 45, 119, 3.5) : ""}`);
  }
  function profile(s) {
    const t = s.tier;
    if (HALLOWEEN[s.id]) return wrap(s, 300, `<rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="${s.b}" stroke-width="20" opacity=".25"/><rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="url(#g)" stroke-width="10"/>` + HALLOWEEN[s.id].profile(s));
    const corner = (t > 0 ? shape(s, WING[s.wing], "translate(36 52) rotate(-45) scale(1.15)") : "") + (t > 1 ? shape(s, TOP[s.top], "translate(34 34) rotate(-45) scale(1.1)") : "") + gem(s, 40, 40, t ? 11 : 8) + (t > 2 ? spark(s, 72, 24, 6) + spark(s, 22, 74, 5) : "");
    return wrap(s, 300, `${t > 1 ? `<rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="${s.b}" stroke-width="20" opacity=".25"/>` : ""}
<rect x="20" y="20" width="260" height="260" rx="34" fill="none" stroke="url(#g)" stroke-width="${t ? 10 : 7}"/><rect x="28" y="28" width="244" height="244" rx="28" fill="none" stroke="${s.a}" stroke-width="1.6"/>
${["", "translate(300 0) scale(-1 1)", "translate(0 300) scale(1 -1)", "translate(300 300) scale(-1)"].map(m => `<g transform="${m}">${corner}</g>`).join("")}`);
  }
  const uri = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const api = { SETS, RARITY, avatar, profile, uri };
  if (typeof module !== "undefined") module.exports = api;
  else {
    root.SpinArt = api;
    document.head.insertAdjacentHTML("beforeend", "<style>" + SETS.map(s => {
      const sel = `[data-frame="${s.id}"]>.pf-frame`;
      return `${sel}{filter:drop-shadow(0 0 ${s.tier * 3}px ${s.b})}${sel}::after{content:none}${sel}::before{content:"";position:absolute;inset:-9px;width:auto;height:auto;background:none;border:36px solid transparent;border-image:url("${uri(profile(s))}") 84 stretch}`;
    }).join("") + "</style>");
  }
})(this);
