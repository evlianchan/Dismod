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
  // إطارات كبيرة تخرج رسماتها عن حدود البطاقة: صورتان (أعلى/أسفل) في /frames، و ring لون الحافة
  const ART = {
    bunny: { label: "🐰 Cute Bunny", ring: ["#ffd9e6", "#e8528a"], ext: "webp", fx: true },
    ocean: { label: "🪼 أعماق البحر", ring: ["#58cfff", "#2a1a66"], ext: "webp", fx: true },
    tiger: { label: "🐯 النمر الناري", ring: ["#ff8018", "#7a2a05"], ext: "webp", fx: true },
    snowtiger: { label: "🐯❄️ النمر الثلجي", ring: ["#60c4ff", "#16264a"], ext: "webp", fx: true },
    fox: { label: "🦊 الثعلب النائم", ring: ["#e8842c", "#a9501a"] },
    octopus: { label: "🐙 أخطبوط الأعماق", ring: ["#8b5cf6", "#3b1d7a"] },
    phoenix: { label: "🔥 العنقاء", ring: ["#f97316", "#b91c1c"] },
    wisteria: { label: "🦋 حديقة الوستيريا", ring: ["#a78bfa", "#4d7c0f"] },
    ice: { label: "❄️ مملكة الجليد", ring: ["#7dd3fc", "#4f46e5"] },
    angel: { label: "🪽 أجنحة الملاك", ring: ["#f8fafc", "#eab308"] },
    rose: { label: "🌹 الورد القوطي", ring: ["#be123c", "#4c0519"] },
    cat: { label: "🐾 القط المشاغب", ring: ["#f9a8d4", "#be185d"] },
    mushroom: { label: "🍄 غابة الفطر", ring: ["#65a30d", "#365314"] },
    moon: { label: "🌜 حلم القمر", ring: ["#818cf8", "#312e81"] },
    bolt: { label: "⚡ برق الانطلاق", ring: ["#3b82f6", "#1e3a8a"] },
    dragon: { label: "🐉 تنين الحبر", ring: ["#10b981", "#022c22"] },
    festival: { label: "🏮 ليلة المهرجان", ring: ["#dc2626", "#7f1d1d"] },
    manga: { label: "💥 صفحة مانجا", ring: ["#f8fafc", "#111827"] },
    magic: { label: "🪄 ساحرة النجوم", ring: ["#f472b6", "#7c3aed"] },
    whiterose: { label: "🤍 الورد الأبيض", ring: ["#d8b4fe", "#6d28d9"], sides: true }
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
  }).join("") + Object.entries(ART).map(([id, f]) =>
    `[data-frame="${id}"]{--ring:${f.ring[0]};--ring2:${f.ring[1]}}` +
    `[data-frame="${id}"]>.pf-frame::before{background-image:url("/frames/${id}-top.${f.ext || "svg"}?v=2")}` +
    `[data-frame="${id}"]>.pf-frame::after{background-image:url("/frames/${id}-bottom.${f.ext || "svg"}?v=2")}`
  ).join("");
  const big = Object.keys(ART).map(id => `[data-frame="${id}"]`).join(",");
  const BIG = `:is(${big})`;
  const bigCss =
    `${BIG}{overflow:visible}` +
    `${BIG}>.pf-frame{border:4px solid var(--ring);box-shadow:0 0 0 1px var(--ring2),inset 0 0 0 2px var(--ring2)}` +
    // عرض الرسمة 115% من البطاقة (460/400)، والإزاحة تجعل حافة الرسمة على حافة البطاقة
    `${BIG}>.pf-frame::before,${BIG}>.pf-frame::after{inset:auto;left:-13.5%;width:127%;margin:0;border:0;border-radius:0;background-size:100% 100%;background-repeat:no-repeat}` +
    `${BIG}>.pf-frame::before{top:-4px;aspect-ratio:508/312;transform:translateY(-39.1%)}` +
    `${BIG}>.pf-frame::after{bottom:-4px;aspect-ratio:508/224;transform:translateY(31.25%)}` +
    // مساحة حول البطاقة حتى لا تنقص الرسمات خارج الشاشة
    `.pf-card${BIG}{width:min(360px,calc((100vw - 12px) / 1.27));max-height:min(720px,calc(100dvh - 206px));margin:110px 0 68px;border-radius:26px;padding-bottom:0}` +
    `.pf-card${BIG} .pf-scroll{border-radius:inherit;padding-bottom:18px}` +
    `.pf-card${BIG} .friend-profile-banner{flex-shrink:0}` +
    `.pf-card${BIG} .pf-close{left:20px;top:44px;z-index:6}` +
    `#friendProfileModal:has(.pf-card${BIG}){place-items:center;padding:12px 0}` +
    `.theme-preview${BIG}{margin:100px auto 62px;width:min(78%,300px);min-height:190px}`;
  // مؤثرات إطاري النمر: ثلج/جمرات داخل البطاقة وشعاعان يدوران على الحافة
  const flake = (x, y, r) => [0, 60, 120].map(a => L(`M${x - r} ${y}H${x + r}`, "#eaf7ff", 1.3, `transform="rotate(${a} ${x} ${y})"`)).join("");
  const tile = (w, h, art) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${art}</svg>`)}")`;
  const snowA = tile(160, 320, [[20, 30, 7], [112, 82, 5], [58, 150, 6], [134, 210, 7], [34, 265, 5]].map(p => flake(...p)).join(""));
  const snowB = tile(110, 220, [[14, 40], [70, 18], [92, 112], [38, 146], [66, 198]].map(([x, y]) => C(x, y, 1.8, "#fff")).join(""));
  const emberA = tile(160, 320, [[14, 30, 3], [142, 90, 2.4], [24, 180, 2], [150, 240, 3.2], [8, 292, 2.2]].map(([x, y, r]) => C(x, y, r, "#ffb22e")).join(""));
  const emberB = tile(110, 220, [[9, 60, 1.6], [101, 130, 1.8], [18, 190, 1.4]].map(([x, y, r]) => C(x, y, r, "#ffe078")).join(""));
  const sel = id => `[data-frame=${id}]>.pf-frame`;
  const bubbles = tile(170, 340, [[18, 40, 5], [150, 130, 3.5], [60, 250, 4], [132, 300, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#96ebff" stroke-width="1.3"/>` + C(x - r * .35, y - r * .35, r * .22, "#fff")).join(""));
  const oceanCss =
    "@keyframes tg-bubble{to{background-position:0 -340px}}" +
    `${sel("ocean")}::before,${sel("ocean")}::after{z-index:2}${sel("ocean")}>i{position:absolute;pointer-events:none;z-index:1}` +
    `${sel("ocean")}>.fx{inset:0;border-radius:22px;opacity:.75;background-image:${bubbles};animation:tg-bubble 13s linear infinite}` +
    `${sel("ocean")}>.orbit{inset:-4px;border-radius:inherit;padding:4px;animation:tg-spin 4s linear infinite;` +
    "background:conic-gradient(from var(--tg-a),#28f0e6,#468cff,#a55fff,#ff6ec8,#fff,#28f0e6);" +
    "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}" +
    `@media (prefers-reduced-motion:reduce){${sel("ocean")}>i{animation:none}}`;
  const hearts = tile(170, 340, [[14, 40, 4], [154, 120, 3], [22, 230, 3.5], [146, 300, 4.5]].map(([x, y, r]) => heart(x, y, r, "#ff78aa")).join(""));
  const bunnyCss =
    "@keyframes tg-heart{to{background-position:0 -340px}}" +
    `${sel("bunny")}::before,${sel("bunny")}::after{z-index:2}${sel("bunny")}>i{position:absolute;pointer-events:none;z-index:1}` +
    // القلوب على الجانبين فقط حتى لا تغطي النص
    `${sel("bunny")}>.fx{inset:0;border-radius:22px;opacity:.8;background-image:${hearts};animation:tg-heart 12s linear infinite;-webkit-mask-image:linear-gradient(90deg,#000,transparent 20%,transparent 80%,#000);mask-image:linear-gradient(90deg,#000,transparent 20%,transparent 80%,#000)}` +
    `${sel("bunny")}>.orbit{inset:-4px;border-radius:inherit;padding:4px;animation:tg-spin 4s linear infinite;` +
    "background:conic-gradient(from var(--tg-a),transparent 0 36%,#ff6ea8 48%,#fff 50%,transparent 51% 86%,#ff6ea8 98%,#fff);" +
    "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}" +
    `@media (prefers-reduced-motion:reduce){${sel("bunny")}>i{animation:none}}`;
  const fxCss =
    "@property --tg-a{syntax:\"<angle>\";initial-value:0deg;inherits:false}" +
    "@keyframes tg-spin{to{--tg-a:360deg}}" +
    "@keyframes tg-fall{from{background-position:0 0,0 0}to{background-position:0 320px,0 220px}}" +
    "@keyframes tg-rise{from{background-position:0 0,0 0}to{background-position:0 -320px,0 -220px}}" +
    `${sel("tiger")}::before,${sel("tiger")}::after,${sel("snowtiger")}::before,${sel("snowtiger")}::after{z-index:2}` +
    `${sel("tiger")}>i,${sel("snowtiger")}>i{position:absolute;pointer-events:none;z-index:1}` +
    `${sel("tiger")}>.fx,${sel("snowtiger")}>.fx{inset:0;border-radius:22px;opacity:.85}` +
    `${sel("snowtiger")}>.fx{background-image:${snowA},${snowB};animation:tg-fall 14s linear infinite}` +
    // الجمرات على الجانبين فقط حتى لا تغطي النص
    `${sel("tiger")}>.fx{background-image:${emberA},${emberB};animation:tg-rise 11s linear infinite;-webkit-mask-image:linear-gradient(90deg,#000,transparent 22%,transparent 78%,#000);mask-image:linear-gradient(90deg,#000,transparent 22%,transparent 78%,#000)}` +
    `${sel("tiger")}{--beam:#ffe078}${sel("snowtiger")}{--beam:#c8f0ff}` +
    `${sel("tiger")}>.orbit,${sel("snowtiger")}>.orbit{inset:-4px;border-radius:inherit;padding:4px;animation:tg-spin 3s linear infinite;` +
    "background:conic-gradient(from var(--tg-a),transparent 0 36%,var(--beam) 48%,#fff 50%,transparent 51% 86%,var(--beam) 98%,#fff);" +
    "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}" +
    `@media (prefers-reduced-motion:reduce){${sel("tiger")}>i,${sel("snowtiger")}>i{animation:none}}`;
  document.head.append(Object.assign(document.createElement("style"), { textContent:
    "[data-frame]{position:relative;overflow:hidden;border:0 !important}" +
    // الطبقة تأخذ نفس انحناء العنصر، ولا تتحرك مع التمرير ولا تمنع النقر
    ".pf-frame{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4}" +
    ".pf-frame::before,.pf-frame::after{content:\"\";position:absolute}" +
    ".pf-frame::after{border-radius:23px}" +
    "@media (max-width:600px){.pf-card>.pf-frame::after{border-bottom-left-radius:0;border-bottom-right-radius:0}}" +
    css + bigCss + fxCss + oceanCss + bunnyCss +
    "[data-frame=whiterose]>.pf-frame>i{position:absolute;top:40px;bottom:30px;width:28px;left:-16px;background:url(/frames/whiterose-side.svg) center top/28px 78px repeat-y}" +
    "[data-frame=whiterose]>.pf-frame>i+i{left:auto;right:-16px;transform:scaleX(-1)}" +
    // على الشاشات العريضة تظهر البطاقة بجانب مكان الضغط بدل منتصف الشاشة
    "#friendProfileModal.pf-popout{display:block;background:transparent;backdrop-filter:none;padding:0}" +
    "#friendProfileModal.pf-popout .pf-scroll{flex:1}" +
    "#friendProfileModal.pf-popout .friend-profile-banner{height:auto;min-height:0;aspect-ratio:3/1;flex-shrink:0}" +
    // صورة شخصية أصغر تناسب ارتفاع البنر (إطار الصورة يصغر معها)
    "#friendProfileModal.pf-popout .pf-avatar{width:60px;height:60px;margin-top:-30px;margin-inline-start:4px}" +
    "#friendProfileModal.pf-popout .pf-avatar .status-indicator{width:14px;height:14px;right:0;bottom:0}" +
    "#friendProfileModal.pf-popout .pf-avatar .avatar{width:60px;height:60px;font-size:22px;border-width:3px}" +
    // نصوص وشارات وأزرار أصغر تناسب عرض القائمة المنبثقة
    "#friendProfileModal.pf-popout .pf-body{padding:0 14px 8px}" +
    "#friendProfileModal.pf-popout .pf-top .pf-badges{gap:4px;margin-top:8px}" +
    "#friendProfileModal.pf-popout .pf-top .badge-chip{width:22px;height:22px;font-size:12px;border-radius:7px}" +
    "#friendProfileModal.pf-popout .pf-name{font-size:17px;margin:6px 0 1px!important}" +
    "#friendProfileModal.pf-popout .pf-handle{font-size:12px}" +
    "#friendProfileModal.pf-popout .pf-online{font-size:11px;margin-top:2px}" +
    "#friendProfileModal.pf-popout .pf-status{font-size:11.5px;padding:6px 10px!important;margin-top:8px!important}" +
    "#friendProfileModal.pf-popout .pf-actions{margin-top:10px;gap:6px}" +
    "#friendProfileModal.pf-popout .pf-main-btn{min-height:32px;padding:6px 10px;font-size:12px}" +
    "#friendProfileModal.pf-popout .pf-icon-btn{width:32px;height:32px;font-size:13px}" +
    "#friendProfileModal.pf-popout .pf-danger-btn{font-size:11.5px;padding:6px 8px}" +
    "#friendProfileModal.pf-popout .pf-section{margin-top:10px}" +
    "#friendProfileModal.pf-popout .pf-section-title{font-size:11px;margin-bottom:4px}" +
    "#friendProfileModal.pf-popout .pf-bio{font-size:12px;line-height:1.6;max-height:130px}" +
    "#friendProfileModal.pf-popout .pf-meta{margin-top:10px;padding-top:8px;gap:8px}" +
    "#friendProfileModal.pf-popout .pf-meta-item b{font-size:12px}" +
    "#friendProfileModal.pf-popout .pf-meta-item small{font-size:10px}" +
    "#friendProfileModal.pf-popout .pf-mutual-name{font-size:10.5px}" +
    "#friendProfileModal.pf-popout .pf-empty{font-size:11.5px}" +
    "#friendProfileModal.pf-popout .pf-close{left:auto;right:10px;top:10px;width:26px;height:26px;font-size:18px}" +
    "#friendProfileModal.pf-popout .pf-card{position:fixed;margin:0;width:260px;box-shadow:0 12px 40px #0009}" +
    ".pf-card[data-frame] .pf-close{left:38px;top:18px}.pf-card[data-frame] .pf-scroll{scrollbar-width:none}.pf-card[data-frame] .pf-scroll::-webkit-scrollbar{display:none}" +
    ".theme-preview[data-frame]{padding:24px;min-height:84px;border-radius:26px}" +
    ".frame-open{display:block;width:100%;margin:12px 0;padding:11px;border-radius:10px;border:2px solid var(--line);background:var(--card-bg);color:var(--text);font-weight:700;cursor:pointer}.frame-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:14px;max-height:60vh;overflow-y:auto}.frame-item{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 0;border-radius:12px;border:2px solid transparent;background:none;color:var(--text);cursor:pointer;font-size:12px}.frame-item:hover{background:var(--hover)}.frame-item[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}.pf-mini{display:block;position:relative;zoom:.44;width:200px;height:290px;margin:66px 30px 42px;border-radius:26px;background:#2b2d31}.pf-mini>i{display:block;position:absolute;background-size:cover;background-position:center}.pf-mini>.m-banner{inset:0 0 auto;height:100px;border-radius:26px 26px 0 0;background-color:#5865f2}.pf-mini>.m-avatar{left:18px;top:66px;width:68px;height:68px;border-radius:50%;background-color:#b5bac1;border:5px solid #2b2d31}.pf-mini>.m-line{left:18px;top:156px;width:110px;height:14px;border-radius:7px;background:#dbdee1}.pf-mini>.m-line.b{top:182px;width:70px;height:10px;opacity:.5}.pf-mini>.m-line.c{top:214px;width:164px;height:44px;border-radius:12px;opacity:.15}" }));

  const ALL = { ...FRAMES, ...ART, ...Object.fromEntries(SpinArt.SETS.map(s => [s.id, { label: "🎰 " + s.name }])) };

  const card = () => document.querySelector("#friendProfileModal .friend-profile-card");
  function setFrame(el, id) {
    if (!el) return;
    let layer = el.querySelector(":scope > .pf-frame");
    if (!ALL[id]) { delete el.dataset.frame; layer?.remove(); return; }
    el.dataset.frame = id;
    if (!layer) {
      layer = Object.assign(document.createElement("div"), { className: "pf-frame" });
      layer.setAttribute("aria-hidden", "true");
      el.append(layer);
    }
    // بعض الإطارات لها زخرفة متصلة على الجانبين
    layer.innerHTML = ALL[id].fx ? '<i class="fx"></i><i class="orbit"></i>' : ALL[id].sides && ART[id] ? "<i></i><i></i>" : "";
  }
  // نحمّل رسومات الإطارات مسبقاً حتى لا تتأخر عند أول ظهور
  const preloaded = Object.keys(ART).flatMap(id => ["top", "bottom"].map(part => Object.assign(new Image(), { src: `/frames/${id}-${part}.${ART[id].ext || "svg"}?v=2` })));

  // إطارات كل المستخدمين محفوظة في الذاكرة، وتتحدث مباشرة عبر السوكت
  const frames = new Map();
  let loaded = false, shownId = 0, bound = null;
  async function loadAll() {
    try {
      const r = await api("/api/profile-frames");
      frames.clear();
      for (const [id, frame] of Object.entries(r.frames)) frames.set(Number(id), frame);
      loaded = true;
      if (shownId) setFrame(card(), frames.get(shownId) || "");
    } catch (e) { console.error(e); }
  }
  function onChange({ userId, frame }) {
    frames.set(Number(userId), frame);
    if (shownId === Number(userId)) setFrame(card(), frame);
  }
  setInterval(() => {
    if (!socket || socket === bound) return;
    bound = socket;
    loaded = false;
    bound.on("connect", loadAll); // يعيد التحميل بعد كل إعادة اتصال
    bound.on("profile-frame", onChange);
    loadAll();
  }, 200);

  async function frameOf(userId) {
    if (loaded) return frames.get(userId) || "";
    const r = await api("/api/profile-frame/" + userId);
    return r.frame;
  }
  async function show(userId) {
    shownId = userId;
    if (loaded) return setFrame(card(), frames.get(userId) || ""); // فوري بدون انتظار
    setFrame(card(), "");
    try {
      const frame = await frameOf(userId);
      if (shownId === userId) setFrame(card(), frame);
    } catch (e) { console.error(e); }
  }
  // القائمة تخرج بجانب الصورة أو الاسم المضغوط، وفي نفس جهته
  let anchorRect = null;
  document.addEventListener("click", e => {
    if (e.target.closest("#friendProfileModal")) return;
    anchorRect = (e.target.closest(".message-avatar-click, .avatar-container, .avatar") || e.target).getBoundingClientRect();
  }, true);
  function place() {
    const modal = $("friendProfileModal"), box = card();
    const pop = innerWidth > 768 && Boolean(anchorRect);
    modal.classList.toggle("pf-popout", pop);
    if (!pop) { box.style.left = box.style.top = box.style.maxHeight = box.style.minHeight = ""; return; }
    // الإطارات الكبيرة تحتاج مساحة إضافية حول البطاقة
    const big = Boolean(ART[box.dataset.frame]), w = box.offsetWidth;
    const mx = big ? w * .14 + 4 : 10, mt = big ? 98 : 10, mb = big ? 62 : 10;
    box.style.maxHeight = `${innerHeight - mt - mb}px`;
    box.style.minHeight = `${Math.min(580, innerHeight - mt - mb)}px`;
    const onRight = anchorRect.left + anchorRect.width / 2 > innerWidth / 2;
    const left = onRight ? anchorRect.left - w - mx : anchorRect.right + mx;
    box.style.left = Math.max(mx, Math.min(left, innerWidth - w - mx)) + "px";
    box.style.top = Math.max(mt, Math.min(anchorRect.top - 80, innerHeight - box.offsetHeight - mb)) + "px";
  }
  const replace = () => { if (!$("friendProfileModal").classList.contains("hidden")) place(); };
  new ResizeObserver(replace).observe(card());
  new MutationObserver(replace).observe(card(), { attributeFilter: ["data-frame"] });
  addEventListener("resize", replace);
  const open = window.openFriendProfile;
  window.openFriendProfile = function (friend) {
    const result = open.apply(this, arguments);
    if (friend?.id) show(Number(friend.id));
    place();
    return result;
  };

  // قائمة إطارات البروفايل: كل عنصر معاينة مصغرة للبروفايل
  const modal = Object.assign(document.createElement("div"), { className: "modal hidden" });
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.innerHTML = '<div class="modal-card deco-picker-card"><button type="button" class="close" aria-label="إغلاق">×</button><h3>إطارات البروفايل</h3><div class="frame-grid"></div></div>';
  document.body.append(modal);
  const grid = modal.querySelector(".frame-grid");
  const openBtn = Object.assign(document.createElement("button"), { type: "button", className: "frame-open" });
  const close = () => modal.classList.add("hidden");
  modal.querySelector(".close").onclick = close;
  modal.addEventListener("mousedown", e => { if (e.target === modal) close(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) { e.stopPropagation(); close(); }
  }, true);

  const mark = id => {
    grid.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    openBtn.textContent = "🖼️ إطارات البروفايل: " + (ALL[id]?.label || "بدون");
  };
  for (const [id, label] of [["", "بدون إطار"], ...Object.entries(ALL).map(([id, f]) => [id, f.label])]) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "frame-item" });
    b.dataset.id = id;
    b.innerHTML = '<span class="pf-mini"><i class="m-banner"></i><i class="m-avatar"></i><i class="m-line"></i><i class="m-line b"></i><i class="m-line c"></i></span><span></span>';
    b.lastElementChild.textContent = label;
    setFrame(b.firstElementChild, id);
    b.onclick = async () => {
      try {
        await api("/api/profile-frame", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: id }) });
        onChange({ userId: me.id, frame: id });
        mark(id);
        setFrame($("themePreview"), id);
        close();
      } catch (e) { miniToast(e.message, 2500); }
    };
    grid.append(b);
  }
  openBtn.onclick = () => {
    // المعاينات تستخدم صورة وبنر المستخدم نفسه
    for (const [sel, url] of [[".m-avatar", me.avatarUrl], [".m-banner", me.bannerUrl]])
      if (url) grid.querySelectorAll(sel).forEach(el => { el.style.backgroundImage = `url("${encodeURI(decodeURI(url))}")`; });
    modal.classList.remove("hidden");
  };
  mark("");
  $("themePresets").parentElement.after(openBtn);
  const openEdit = window.openEditProfileModal;
  window.openEditProfileModal = function () {
    const result = openEdit.apply(this, arguments);
    frameOf(me.id).then(frame => { mark(frame); setFrame($("themePreview"), frame); }).catch(console.error);
    return result;
  };
})();
