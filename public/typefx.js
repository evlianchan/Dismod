// حركات كتابة خاصة بكل ثيم: (1) مؤشر "يكتب..." (2) أثر يخرج من المؤشر أثناء كتابتك
(function () {
  // ثيم: [الرموز, نوع الحركة, اللون1, اللون2]
  var FX = {
    discord:      ["●",   "bounce",  "#5865f2", "#949cf7"],
    light:        ["✎",   "scribble","#3b82f6", "#1e40af"],
    midnight:     ["★✦",  "twinkle", "#e0f2fe", "#38bdf8"],
    graphite:     ["▮",   "press",   "#818cf8", "#9ca3af"],
    amethyst:     ["◆",   "spin",    "#a78bfa", "#8b5cf6"],
    rose:         ["❤",   "beat",    "#f472b6", "#ec4899"],
    emerald:      ["❖",   "grow",    "#34d399", "#10b981"],
    ember:        ["▲",   "flame",   "#fbbf24", "#f97316"],
    amoled:       ["•",   "flash",   "#ffffff", "#38bdf8"],
    ocean:        ["○",   "bubble",  "#67e8f9", "#0891b2"],
    crimson:      ["♦",   "drip",    "#ef4444", "#b91c1c"],
    gold:         ["✦$",  "flip",    "#fde047", "#b7860b"],
    lavender:     ["✿",   "float",   "#c4b5fd", "#8b7cf6"],
    mint:         ["❧",   "leaf",    "#5eead4", "#0d9488"],
    sunset:       ["☀",   "sink",    "#fb923c", "#e11d48"],
    sakura:       ["❀",   "petal",   "#fbcfe8", "#f472b6"],
    cyber:        ["01",  "matrix",  "#22d3ee", "#c026d3"],
    coffee:       ["~",   "steam",   "#d6b08c", "#a9713f"],
    slate:        ["—",   "slide",   "#94a3b8", "#527394"],
    aurora:       ["▍",   "wave",    "#34d399", "#818cf8"],
    winter:       ["❄",   "snow",    "#ffffff", "#7dd3fc"],
    anime:        ["✧♪♡", "pop",     "#f9a8d4", "#a78bfa"],
    cyberneon:    ["⚡",   "neon",    "#f0abfc", "#22d3ee"],
    netrunner:    ["▚▞#/","glitch",  "#ff5c57", "#5ef6ff"],
    deepocean:    ["><>", "swim",    "#38bdf8", "#2dd4bf"],
    solarflare:   ["✺",   "burst",   "#fdba74", "#ea580c"],
    amethystvoid: ["◉",   "vortex",  "#d8b4fe", "#7e22ce"],
    frozenaurora: ["❅✧",  "crystal", "#a5f3fc", "#6ee7b7"],
    steampunk:    ["⚙",   "gear",    "#eab308", "#a16207"],
    sakuradusk:   ["✾",   "lantern", "#fda4af", "#be185d"],
    sandstorm:    ["∙∴",  "gust",    "#fcd34d", "#a16207"]
  };

  // إطارات حركة الأثر: [dx, dy, دوران, حجم] عند المنتصف ثم النهاية، والمدة
  var MOVES = {
    bounce:[[0,-22,0,1.2],[4,4,0,.6]],      scribble:[[10,-6,-25,1],[24,-2,20,.7]],
    twinkle:[[-4,-20,0,1.7],[-8,-34,90,0]], press:[[0,6,0,1.3],[0,16,0,.2]],
    spin:[[8,-24,180,1.2],[16,-40,360,.3]], beat:[[0,-16,0,1.8],[0,-42,0,.8]],
    grow:[[0,-14,45,1.6],[0,-30,90,.4]],    flame:[[5,-22,-8,1.3],[-5,-46,8,.2]],
    flash:[[0,-4,0,3],[0,-6,0,0]],          bubble:[[9,-24,0,1],[-6,-52,0,1.5]],
    drip:[[0,8,0,1.2],[0,40,0,.5]],         flip:[[6,-30,360,1.2],[12,4,720,.6]],
    float:[[-14,-22,90,1.1],[8,-46,200,.6]],leaf:[[16,-10,120,1],[-6,28,260,.7]],
    sink:[[0,-26,45,1.5],[0,6,120,.3]],     petal:[[20,2,140,1],[34,36,320,.6]],
    matrix:[[0,16,0,1],[0,38,0,.8]],        steam:[[-7,-22,-20,1.4],[7,-48,25,1.9]],
    slide:[[-20,0,0,1.6],[-44,0,0,.2]],     wave:[[12,-24,30,1.4],[28,-14,-30,.3]],
    snow:[[-12,10,120,1],[6,38,260,.5]],    pop:[[10,-30,20,1.7],[18,-38,-20,0]],
    neon:[[-8,-18,-20,1.8],[10,-26,20,.4]], glitch:[[-16,-10,0,1.3],[14,-18,0,.6]],
    swim:[[-22,-12,10,1.1],[-52,-4,-10,.7]],burst:[[0,-20,90,2],[0,-30,180,0]],
    vortex:[[18,-20,270,1.2],[0,0,720,0]],  crystal:[[14,-24,60,1.4],[20,-30,120,0]],
    gear:[[10,-18,180,1.2],[20,6,540,.7]],  lantern:[[-6,-26,-15,1.2],[6,-56,15,.8]],
    gust:[[30,-6,90,1],[64,-12,200,.3]]
  };

  var root = document.documentElement, last = 0, live = 0;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  function theme() { return FX[root.dataset.theme] || FX.discord; }
  function pick(s, i) { var a = Array.from(s); return a[(i == null ? Math.floor(Math.random() * a.length) : i % a.length)]; }

  function paintIndicator() {
    var box = document.querySelector("#typingIndicator .typing-dots");
    if (!box) return;
    var fx = theme();
    box.className = "typing-dots fx fx-" + fx[1];
    box.querySelectorAll("i").forEach(function (el, i) {
      el.textContent = pick(fx[0], i);
      el.style.color = i === 1 ? fx[3] : fx[2];
    });
  }

  function caretPoint(input) {
    var sel = window.getSelection();
    if (sel.rangeCount && input.contains(sel.anchorNode)) {
      var r = sel.getRangeAt(0).getClientRects()[0];
      if (r) return { x: r.left, y: r.top + r.height / 2 };
    }
    var b = input.getBoundingClientRect();
    var rtl = getComputedStyle(input).direction === "rtl";
    return { x: rtl ? b.right - 16 : b.left + 16, y: b.top + b.height / 2 };
  }

  function spark(input) {
    var now = Date.now(), off = false;
    try { off = localStorage.getItem("dismod_particles_off") === "1"; } catch (e) {}
    if (off || still.matches || now - last < 60 || live > 18) return;
    last = now;
    var fx = theme(), m = MOVES[fx[1]], p = caretPoint(input);
    var el = document.createElement("span");
    el.className = "type-spark";
    el.setAttribute("aria-hidden", "true");
    el.textContent = pick(fx[0]);
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    el.style.color = Math.random() < .5 ? fx[2] : fx[3];
    el.style.textShadow = "0 0 6px " + fx[3];
    document.body.appendChild(el);
    live++;
    var side = Math.random() < .5 ? -1 : 1;
    function frame(v, o) {
      return { transform: "translate(-50%,-50%) translate(" + v[0] * side + "px," + v[1] + "px) rotate(" + v[2] + "deg) scale(" + v[3] + ")", opacity: o };
    }
    var done = function () { el.remove(); live--; };
    el.animate([frame([0, 0, 0, .5], 1), frame(m[0], 1), frame(m[1], 0)],
      { duration: 750, easing: fx[1] === "glitch" || fx[1] === "matrix" ? "steps(6)" : "ease-out" })
      .onfinish = done;
  }

  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("rich-input") && t.textContent) spark(t);
  });
  new MutationObserver(paintIndicator).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  paintIndicator();
})();
