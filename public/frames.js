// إطارات بطاقة البروفايل: رسمة SVG (200×200) تُقطّع على حدود البطاقة، فتبقى الزوايا بشكلها.
(() => {
  const P = (d, f, x = "") => `<path d="${d}" fill="${f}" ${x}/>`;
  const L = (d, c, w, x = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${x}/>`;
  const C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  // الزاوية تُرسم مرة وتُعكس على الزوايا الأربع
  const corners = s => ["", "translate(200 0) scale(-1 1)", "translate(0 200) scale(1 -1)", "translate(200 200) scale(-1 -1)"].map(t => `<g transform="${t}">${s}</g>`).join("");
  const ring = (i, c, w, x) => L(`M${i} ${i}H${200 - i}V${200 - i}H${i}Z`, c, w, x);
  const flower = (x, y, r) => [0, 1, 2, 3, 4].map(i => C(x + r * Math.cos(i * 1.2566), y + r * Math.sin(i * 1.2566), r * .75, "#f9a8d4")).join("") + C(x, y, r * .45, "#fde047");
  const heart = (x, y, s, f) => P(`M${x} ${y + s}C${x - 2 * s} ${y - s * .4} ${x - s * .7} ${y - 1.6 * s} ${x} ${y - s * .5}C${x + s * .7} ${y - 1.6 * s} ${x + 2 * s} ${y - s * .4} ${x} ${y + s}Z`, f);
  const star = (x, y, r, f) => P(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, f);

  const FRAMES = {
    royal: ["👑 ملكي ذهبي", "#3b2a06", ring(9, "#d4a017", 10) + ring(19, "#fde68a", 3) + corners(L("M14 58V14H58", "#fde68a", 8) + L("M24 52Q52 52 52 24Q36 24 36 38Q44 40 44 34", "#fbbf24", 4) + P("M26 6L46 26 26 46 6 26Z", "#f59e0b") + P("M26 15L37 26 26 37 15 26Z", "#dc2626"))],
    sakura: ["🌸 ساكورا", "#3f1a2c", ring(10, "#8a4a60", 8) + ring(10, "#f9a8d4", 2, 'stroke-dasharray="4 12"') + corners(flower(24, 24, 13) + flower(48, 12, 7) + flower(12, 49, 7)) + flower(100, 10, 6) + flower(100, 190, 6)],
    neon: ["⚡ نيون سايبر", "#0b0720", [[14, "#22d3ee"], [24, "#d946ef"]].map(([i, c]) => ring(i - 4, c, 7, 'opacity=".25"')).join("") + ring(10, "#22d3ee", 3) + ring(20, "#d946ef", 2) + corners(P("M0 0H52L40 12H12V40L0 52Z", "#22d3ee") + L("M18 46V26L26 18H46", "#f0abfc", 4) + C(30, 30, 5, "#fff"))],
    hearts: ["💖 قلوب كيوت", "#4a1433", ring(10, "#f472b6", 12) + ring(10, "#fff", 3, 'stroke-dasharray="1 11"') + corners(heart(26, 26, 14, "#ec4899") + heart(23, 22, 4, "#fbcfe8") + heart(50, 11, 6, "#f9a8d4") + heart(11, 50, 6, "#f9a8d4")) + heart(100, 10, 7, "#fda4af") + heart(100, 190, 7, "#fda4af")],
    galaxy: ["🌙 ليلة النجوم", "#11123a", ring(10, "#312e81", 16) + ring(19, "#a5b4fc", 2) + corners(C(27, 27, 19, "#fde68a") + C(36, 22, 17, "#11123a") + star(52, 11, 9, "#fff") + star(11, 53, 7, "#c4b5fd")) + star(100, 10, 8, "#fde68a") + star(100, 190, 8, "#fde68a") + star(10, 100, 7, "#fff") + star(190, 100, 7, "#fff")]
  };
  const css = Object.entries(FRAMES).map(([id, [, , art]]) => {
    const url = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${art}</svg>`);
    return `[data-frame="${id}"]{border:28px solid transparent !important;border-image:url("${url}") 60 round !important;border-radius:0 !important}`;
  }).join("");
  document.head.append(Object.assign(document.createElement("style"), { textContent: css +
    ".frame-picker{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.frame-picker button{padding:8px 12px;border-radius:10px;border:2px solid var(--line);background:var(--card-bg);color:var(--text);cursor:pointer}.frame-picker button[aria-pressed=true]{border-color:var(--accent)}.frame-title{flex-basis:100%;font-weight:700}" }));

  const card = () => document.querySelector("#friendProfileModal .friend-profile-card");
  function setFrame(el, id) {
    if (!el) return;
    if (FRAMES[id]) el.dataset.frame = id; else delete el.dataset.frame;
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
  for (const [id, label] of [["", "بدون"], ...Object.entries(FRAMES).map(([id, f]) => [id, f[0]])]) {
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
