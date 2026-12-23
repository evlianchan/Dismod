// إطارات بطاقة البروفايل: طبقة فوق البطاقة تتبع انحناء حوافها، مع رسمات SVG على الزوايا.
(() => {
  const P = (d, f, x = "") => `<path d="${d}" fill="${f}" ${x}/>`;
  const L = (d, c, w, x = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${x}/>`;
  const C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const flower = (x, y, r) => [0, 1, 2, 3, 4].map(i => C(x + r * Math.cos(i * 1.2566), y + r * Math.sin(i * 1.2566), r * .75, "#f9a8d4")).join("") + C(x, y, r * .45, "#fde047");
  const heart = (x, y, s, f) => P(`M${x} ${y + s}C${x - 2 * s} ${y - s * .4} ${x - s * .7} ${y - 1.6 * s} ${x} ${y - s * .5}C${x + s * .7} ${y - 1.6 * s} ${x + 2 * s} ${y - s * .4} ${x} ${y + s}Z`, f);
  const star = (x, y, r, f) => P(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, f);
  // قوس يوازي انحناء زاوية البطاقة (نصف قطرها 26px = 43.3 وحدة في رسمة 60×60 بحجم 36px)
  const arc = (i, c, w) => L(`M${i} 58V43.3A${43.3 - i} ${43.3 - i} 0 0 1 43.3 ${i}H58`, c, w);

  // band: لون وسمك الشريط، line: الخط الداخلي، dash: الزخرفة المتقطعة، corner: رسمة الزاوية، mid: رسمة المنتصف
  const FRAMES = {
    royal: { label: "👑 ملكي ذهبي", band: ["#d4a017", 8], line: "#fde68a", dash: "2px solid #3b2a06",
      corner: arc(12, "#fde68a", 5) + P("M25 8L42 25 25 42 8 25Z", "#f59e0b") + P("M25 16L34 25 25 34 16 25Z", "#dc2626") },
    sakura: { label: "🌸 ساكورا", band: ["#8a4a60", 9], line: "#f9a8d4", dash: "2px dashed #f9a8d4",
      corner: flower(26, 26, 11) + flower(48, 10, 5.5) + flower(10, 48, 5.5), mid: flower(12, 12, 5.5), sides: false },
    neon: { label: "⚡ نيون سايبر", band: ["#0b0720", 9], line: "#d946ef", dash: "2px solid #22d3ee",
      corner: arc(4, "#22d3ee", 7) + arc(16, "#f0abfc", 3.5) + C(26, 26, 4, "#fff") },
    hearts: { label: "💖 قلوب كيوت", band: ["#f472b6", 9], line: "#fbcfe8", dash: "2px dotted #fff",
      corner: heart(27, 27, 12, "#ec4899") + heart(23, 23, 3.5, "#fbcfe8") + heart(49, 11, 5.5, "#f9a8d4") + heart(11, 49, 5.5, "#f9a8d4"), mid: heart(12, 13, 6, "#fda4af"), sides: false },
    galaxy: { label: "🌙 ليلة النجوم", band: ["#312e81", 9], line: "#a5b4fc", dash: "1px solid #11123a",
      corner: C(27, 27, 15, "#fde68a") + C(34, 23, 13, "#312e81") + star(49, 10, 8, "#fff") + star(10, 49, 7, "#c4b5fd"), mid: star(12, 12, 9, "#fde68a"), sides: true }
  };
  const svg = (size, art) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${art}</svg>`)}")`;
  const css = Object.entries(FRAMES).map(([id, f]) => {
    const layers = [["left top", ""], ["right top", "translate(60 0) scale(-1 1)"], ["left bottom", "translate(0 60) scale(1 -1)"], ["right bottom", "translate(60 60) scale(-1 -1)"]]
      .map(([pos, t]) => `${svg(60, `<g transform="${t}">${f.corner}</g>`)} ${pos}/36px 36px no-repeat`);
    if (f.mid) for (const pos of ["center top -2px", "center bottom -2px", ...(f.sides ? ["left -2px center", "right -2px center"] : [])])
      layers.push(`${svg(24, f.mid)} ${pos}/16px 16px no-repeat`);
    const sel = `[data-frame="${id}"]>.pf-frame`;
    return `${sel}{border:${f.band[1]}px solid ${f.band[0]};box-shadow:inset 0 0 0 2px ${f.line}}` +
      `${sel}::before{inset:-${f.band[1]}px;background:${layers.join(",")}}` +
      `${sel}::after{inset:-${f.band[1] - 3}px;border:${f.dash}}`;
  }).join("");
  document.head.append(Object.assign(document.createElement("style"), { textContent:
    "[data-frame]{position:relative;overflow:hidden;border:0 !important}" +
    // الطبقة تأخذ نفس انحناء العنصر، ولا تتحرك مع التمرير ولا تمنع النقر
    ".pf-frame{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4}" +
    ".pf-frame::before,.pf-frame::after{content:\"\";position:absolute}" +
    ".pf-frame::after{border-radius:23px}" +
    "@media (max-width:600px){.pf-card>.pf-frame::after{border-bottom-left-radius:0;border-bottom-right-radius:0}}" +
    css +
    ".pf-card[data-frame] .pf-close{left:38px;top:18px}.pf-card[data-frame] .pf-scroll{scrollbar-width:none}.pf-card[data-frame] .pf-scroll::-webkit-scrollbar{display:none}" +
    ".theme-preview[data-frame]{padding:24px;min-height:84px;border-radius:26px}" +
    ".frame-picker{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.frame-picker button{padding:8px 12px;border-radius:10px;border:2px solid var(--line);background:var(--card-bg);color:var(--text);cursor:pointer}.frame-picker button[aria-pressed=true]{border-color:var(--accent)}.frame-title{flex-basis:100%;font-weight:700}" }));

  const card = () => document.querySelector("#friendProfileModal .friend-profile-card");
  function setFrame(el, id) {
    if (!el) return;
    let layer = el.querySelector(":scope > .pf-frame");
    if (!FRAMES[id]) { delete el.dataset.frame; layer?.remove(); return; }
    el.dataset.frame = id;
    if (!layer) {
      layer = Object.assign(document.createElement("div"), { className: "pf-frame" });
      layer.setAttribute("aria-hidden", "true");
      el.append(layer);
    }
  }
  let shownId = 0;
  async function show(userId) {
    shownId = userId;
    setFrame(card(), "");
    try {
      const r = await api("/api/profile-frame/" + Number(userId));
      if (shownId === userId) setFrame(card(), r.frame);
    } catch (e) { console.error(e); }
  }
  const open = window.openFriendProfile;
  window.openFriendProfile = function (friend) {
    const result = open.apply(this, arguments);
    if (friend?.id) show(friend.id);
    return result;
  };

  // اختيار الإطار داخل نافذة تعديل البروفايل (يُحفظ فوراً)
  const anchor = $("themePresets").parentElement;
  const picker = document.createElement("div");
  picker.className = "frame-picker";
  picker.innerHTML = '<span class="frame-title">إطار البروفايل</span>';
  const mark = id => picker.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
  for (const [id, label] of [["", "بدون"], ...Object.entries(FRAMES).map(([id, f]) => [id, f.label])]) {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: label });
    b.dataset.id = id;
    b.onclick = async () => {
      try {
        await api("/api/profile-frame", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: id }) });
        mark(id);
        setFrame($("themePreview"), id);
      } catch (e) { miniToast(e.message, 2500); }
    };
    picker.append(b);
  }
  anchor.after(picker);
  const openEdit = window.openEditProfileModal;
  window.openEditProfileModal = function () {
    const result = openEdit.apply(this, arguments);
    api("/api/profile-frame/" + me.id).then(r => { mark(r.frame); setFrame($("themePreview"), r.frame); }).catch(console.error);
    return result;
  };
})();
