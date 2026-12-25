// جزيئات متحركة خاصة بكل ثيم مدفوع (الثيمات المجانية بدون جزيئات).
(() => {
  // [الشكل, الاتجاه: 1 ينزل / -1 يصعد / 0 يطفو, السرعة, الحجم, العدد]
  const FX = {
    graphite: ["net", 0, 18, 2, 45],     amethyst: ["diamond", 0, 10, 6, 34],  rose: ["petal", 1, 34, 7, 30],
    emerald: ["leaf", 1, 28, 7, 26],     ember: ["ember", -1, 45, 2.5, 55],    amoled: ["star", 0, 3, 1.6, 90],
    ocean: ["bubble", -1, 30, 7, 32],    crimson: ["heart", -1, 26, 6, 26],    gold: ["sparkle", 0, 8, 6, 36],
    lavender: ["orb", 0, 12, 16, 18],    mint: ["hex", -1, 16, 8, 24],         sunset: ["firefly", 0, 22, 2.5, 38],
    sakura: ["blossom", 1, 30, 7, 26],   cyber: ["streak", 1, 130, 2, 40],     coffee: ["steam", -1, 18, 18, 20],
    slate: ["snow", 1, 26, 2.8, 70],     aurora: ["comet", 1, 90, 2, 14],
    winter: ["flake", 1, 30, 7, 46],       anime: ["anime", 0, 14, 7, 44],
    cyberneon: ["streak", 1, 90, 2, 22],
    deepocean: ["bubble", -1, 22, 6, 30],
    solarflare: ["ember", -1, 26, 2.5, 34],
    amethystvoid: ["diamond", 0, 8, 7, 24],
    frozenaurora: ["snow", 1, 18, 2, 55],
    steampunk: ["steam", -1, 14, 18, 14],
    sakuradusk: ["petal", 1, 24, 7, 28],
    sandstorm: ["ember", 0, 40, 1.4, 70],
    netrunner: ["data", 1, 55, 3, 60]
  };
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:25";
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  // طبقة داخل منطقة الرسائل تكون خلف النصوص والصور والفيديو
  const under = document.createElement("canvas"), uctx = under.getContext("2d");
  under.setAttribute("aria-hidden", "true");
  under.style.cssText = "position:sticky;top:0;display:block;flex:none;align-self:flex-start;max-width:none;pointer-events:none;z-index:-1";
  function behindMessages() {
    const box = ["messages", "groupMessages"].map(id => document.getElementById(id)).find(el => el && el.clientWidth && el.getClientRects().length);
    if (!box) { under.remove(); return; }
    if (box.firstChild !== under) { box.style.isolation = "isolate"; box.prepend(under); }
    const cs = getComputedStyle(box), bw = box.clientWidth, bh = box.clientHeight, k = canvas.width / w;
    if (under.width !== Math.round(bw * k) || under.height !== Math.round(bh * k)) {
      under.width = Math.round(bw * k); under.height = Math.round(bh * k);
    }
    // لا تأخذ الطبقة أي مساحة من الرسائل
    under.style.top = `-${cs.paddingTop}`;
    under.style.width = bw + "px"; under.style.height = bh + "px";
    under.style.margin = `-${cs.paddingTop} 0 -${bh - parseFloat(cs.paddingTop) + (parseFloat(cs.rowGap) || 0)}px -${cs.paddingLeft}`;
    const r = under.getBoundingClientRect(), outer = box.getBoundingClientRect();
    uctx.clearRect(0, 0, under.width, under.height);
    uctx.drawImage(canvas, r.left * k, r.top * k, r.width * k, r.height * k, 0, 0, under.width, under.height);
    ctx.clearRect(outer.left, outer.top, outer.width, outer.height); // نمسحها من الطبقة العلوية
  }
  let fx = null, colors = [], items = [], w = 0, h = 0, frame = 0, last = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // زر إخفاء الجزيئات في قائمة الثيمات (الاختيار يُحفظ على الجهاز)
  const toggle = document.getElementById("themeFxToggle");
  let off = false;
  try { off = localStorage.getItem("dismod_particles_off") === "1"; } catch (e) {}
  function syncToggle() {
    if (!toggle) return;
    toggle.textContent = off ? "Show particles" : "Hide particles";
    toggle.setAttribute("aria-pressed", String(off));
  }
  toggle?.addEventListener("click", () => {
    off = !off;
    try { localStorage.setItem("dismod_particles_off", off ? "1" : "0"); } catch (e) {}
    syncToggle();
    restart();
  });
  syncToggle();

  function make() {
    const [, dir, speed, size] = fx;
    const p = { x: rnd(0, w), y: rnd(0, h), s: size * rnd(.6, 1.4), a: rnd(0, 6.28), spin: rnd(-1, 1), c: colors[Math.floor(rnd(0, colors.length))],
      vx: dir ? rnd(-.25, .25) * speed : rnd(-1, 1) * speed, vy: dir ? dir * speed * rnd(.6, 1.4) : rnd(-1, 1) * speed };
    if (fx[0] === "comet") p.vx = -p.vy; // الشهب مائلة
    p.shape = Math.random();
    return p;
  }
  function path(points) { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); }
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); };

  function draw(p, t) {
    const kind = fx[0], s = p.s, pulse = .5 + .5 * Math.sin(t * 2 + p.a * 3);
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = ctx.strokeStyle = p.c; ctx.lineWidth = 1.5; ctx.globalAlpha = .55;
    if (kind === "net" || kind === "snow") { if (kind === "snow") ctx.fillStyle = "#e2e8f0"; circle(0, 0, s); ctx.fill(); }
    else if (kind === "star") { ctx.globalAlpha = .15 + .75 * pulse; circle(0, 0, s); ctx.fill(); }
    else if (kind === "ember" || kind === "firefly") { ctx.shadowColor = p.c; ctx.shadowBlur = 12; ctx.globalAlpha = .25 + .65 * pulse; circle(0, 0, s); ctx.fill(); }
    else if (kind === "bubble") { circle(0, 0, s); ctx.stroke(); ctx.fillStyle = "#fff"; circle(-s * .35, -s * .35, s * .18); ctx.fill(); }
    else if (kind === "orb") { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s); g.addColorStop(0, p.c); g.addColorStop(1, "transparent"); ctx.fillStyle = g; circle(0, 0, s); ctx.fill(); }
    else if (kind === "steam") { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s); g.addColorStop(0, "#f5e6d8"); g.addColorStop(1, "transparent"); ctx.fillStyle = g; ctx.globalAlpha = .13; ctx.scale(.7, 1.3); circle(0, 0, s); ctx.fill(); }
    else if (kind === "diamond") { ctx.globalAlpha = .2 + .6 * pulse; path([[0, -s], [s * .65, 0], [0, s], [-s * .65, 0]]); ctx.fill(); }
    else if (kind === "sparkle") { ctx.globalAlpha = .8 * pulse; const k = s * .18; path([[0, -s], [k, -k], [s, 0], [k, k], [0, s], [-k, k], [-s, 0], [-k, -k]]); ctx.fill(); }
    else if (kind === "hex") { ctx.rotate(p.a); path([0, 1, 2, 3, 4, 5].map(i => [s * Math.cos(i * 1.047), s * Math.sin(i * 1.047)])); ctx.stroke(); }
    else if (kind === "petal") { ctx.rotate(p.a); ctx.scale(1, .55 + .25 * Math.sin(t + p.a)); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s, s, 0); ctx.quadraticCurveTo(0, s, -s, 0); ctx.fill(); }
    else if (kind === "leaf") { ctx.rotate(p.a); ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s, 0, 0, s); ctx.quadraticCurveTo(-s, 0, 0, -s); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s * 1.3); ctx.stroke(); }
    else if (kind === "blossom") { ctx.rotate(p.a); for (let i = 0; i < 5; i++) { ctx.rotate(1.2566); ctx.beginPath(); ctx.ellipse(0, -s * .55, s * .34, s * .55, 0, 0, 6.2832); ctx.fill(); } ctx.fillStyle = "#fde68a"; circle(0, 0, s * .2); ctx.fill(); }
    else if (kind === "heart") { ctx.beginPath(); ctx.moveTo(0, s * .8); ctx.bezierCurveTo(-s * 1.5, -s * .2, -s * .6, -s * 1.2, 0, -s * .4); ctx.bezierCurveTo(s * .6, -s * 1.2, s * 1.5, -s * .2, 0, s * .8); ctx.fill(); }
    else if (kind === "flake") { // ندفة ثلج بستة أذرع
      ctx.rotate(p.a); ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 1.1; ctx.globalAlpha = .7; ctx.beginPath();
      for (let i = 0; i < 6; i++) { ctx.rotate(1.0472); ctx.moveTo(0, 0); ctx.lineTo(0, -s); ctx.moveTo(-s * .28, -s * .85); ctx.lineTo(0, -s * .55); ctx.lineTo(s * .28, -s * .85); }
      ctx.stroke(); }
    else if (kind === "anime") { // لمعات وقلوب ونجوم على طريقة الأنمي
      ctx.globalAlpha = .2 + .7 * pulse; ctx.shadowColor = p.c; ctx.shadowBlur = 8;
      if (p.shape < .55) { const k = s * .16; path([[0, -s * 1.3], [k, -k], [s * .8, 0], [k, k], [0, s * 1.3], [-k, k], [-s * .8, 0], [-k, -k]]); }
      else if (p.shape < .8) { ctx.beginPath(); ctx.moveTo(0, s * .6); ctx.bezierCurveTo(-s, -s * .1, -s * .4, -s * .9, 0, -s * .3); ctx.bezierCurveTo(s * .4, -s * .9, s, -s * .1, 0, s * .6); }
      else path([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const r = i % 2 ? s * .35 : s * .75; return [r * Math.sin(i * .6283), -r * Math.cos(i * .6283)]; }));
      ctx.fill(); }
    else if (kind === "data") { // مطر بيانات: مربعات بذيل، وأحياناً خط تشويش
      ctx.globalAlpha = .25 + .55 * pulse; ctx.shadowColor = p.c; ctx.shadowBlur = 8;
      if (p.shape < .1) ctx.fillRect(0, 0, s * 12, 1.5);
      else for (let i = 0; i < (p.shape < .55 ? 1 : 4); i++) { ctx.fillRect(0, -i * s * 2.2, s, s); ctx.globalAlpha *= .6; } }
    else { // streak و comet: خط يتلاشى خلف الجزيء
      const tail = kind === "comet" ? 1.1 : .2;
      const x = -p.vx * tail, y = -p.vy * tail, g = ctx.createLinearGradient(0, 0, x, y);
      g.addColorStop(0, p.c); g.addColorStop(1, "transparent");
      ctx.strokeStyle = g; ctx.lineWidth = s; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.restore();
  }
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    ctx.clearRect(0, 0, w, h);
    const dir = fx[1], m = 60;
    for (const p of items) {
      p.x += (p.vx + (dir ? Math.sin(now / 900 + p.a) * 10 : 0)) * dt; p.y += p.vy * dt; p.a += p.spin * dt;
      // الخروج من الشاشة يعيد الجزيء من الجهة المقابلة
      if (p.x < -m) p.x = w + m; else if (p.x > w + m) p.x = -m;
      if (p.y < -m) p.y = h + m; else if (p.y > h + m) p.y = -m;
      draw(p, now / 1000);
    }
    if (fx[0] === "net") {
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 130) { ctx.globalAlpha = .3 * (1 - d / 130); ctx.strokeStyle = a.c; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    }
    behindMessages();
    frame = requestAnimationFrame(tick);
  }
  function restart() {
    cancelAnimationFrame(frame);
    fx = FX[document.documentElement.dataset.theme] || null;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * ratio; canvas.height = h * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    canvas.hidden = !fx || still.matches || off;
    if (canvas.hidden) { under.remove(); return; }
    const css = getComputedStyle(document.documentElement);
    colors = ["--g1", "--g2", "--g3"].map(v => css.getPropertyValue(v).trim() || "#ffffff");
    // عدد أقل على الشاشات الصغيرة لتوفير البطارية
    items = Array.from({ length: Math.round(fx[4] * (w < 768 ? .5 : 1)) }, make);
    last = performance.now();
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  new MutationObserver(restart).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  let timer = 0, width = window.innerWidth;
  // تغيّر الارتفاع فقط (ظهور لوحة المفاتيح) لا يعيد توزيع الجزيئات بشكل ملحوظ
  window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => {
    if (window.innerWidth !== width) { width = window.innerWidth; restart(); }
    else { const ratio = Math.min(2, window.devicePixelRatio || 1); h = window.innerHeight; canvas.width = w * ratio; canvas.height = h * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0); }
  }, 150); });
  document.addEventListener("visibilitychange", () => { cancelAnimationFrame(frame); if (!document.hidden && !canvas.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } });
  still.addEventListener?.("change", restart);
  restart();
})();
