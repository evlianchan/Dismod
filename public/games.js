// ===== الألعاب: 5 ألعاب، والفوز يمنح إطاراً مميزاً =====
(function () {
  const INFO = {
    memory: { name: "لعبة الذاكرة", icon: "🧠", goal: "اكشف كل الأزواج بأقل من 18 محاولة" },
    snake:  { name: "الثعبان", icon: "🐍", goal: "كُل 12 تفاحة دون أن تصطدم" },
    xo:     { name: "XO", icon: "❌", goal: "اهزم الكمبيوتر مرة واحدة" },
    g2048:  { name: "2048", icon: "🔢", goal: "ادمج الأرقام حتى تصل إلى 256" },
    mole:   { name: "اضرب الخلد", icon: "🔨", goal: "20 إصابة خلال 30 ثانية" }
  };
  document.head.insertAdjacentHTML("beforeend", `<style>
  #gamesPage{position:fixed;inset:0;z-index:900;overflow:auto;background:#191c29;color:#eef;padding:16px}
  #gamesPage .g-head{max-width:1100px;margin:0 auto 24px}
  .g-box{width:min(440px,100%);margin:0 auto}
  .g-cards{display:flex;flex-wrap:wrap;justify-content:center;gap:110px 70px;padding:80px 0 40px;max-width:1100px;margin:0 auto}
  .gc{--h:330px;width:calc(var(--h) / 1.5);height:var(--h);position:relative;display:flex;justify-content:center;align-items:flex-end;padding:0 16px;perspective:2500px;border:0;background:none;color:#fff;font:inherit;cursor:pointer}
  .gc .wrapper{position:absolute;inset:0;z-index:-1;transition:all .5s}
  .gc .cover{width:100%;height:100%;object-fit:cover;border-radius:6px}
  .gc .wrapper::before,.gc .wrapper::after{content:"";position:absolute;left:0;width:100%;transition:all .5s}
  .gc .wrapper::before{top:0;height:100%;opacity:0;background:linear-gradient(to top,transparent 46%,rgba(12,13,19,.5) 68%,#0c0d13 97%)}
  .gc .wrapper::after{bottom:0;height:80px;background:linear-gradient(to bottom,transparent,rgba(12,13,19,.7) 45%,#0c0d13 97%)}
  .gc .title{width:100%;padding-bottom:14px;transition:transform .5s;text-shadow:0 2px 8px #000}
  .gc .title b{display:block;font-size:24px}.gc .title small{display:block;font-size:12px;opacity:.85}
  .gc .character{position:absolute;bottom:0;left:0;width:100%;z-index:-1;opacity:0;transition:all .5s;pointer-events:none}
  .gc .prize{position:absolute;top:6px;right:6px;width:46px;height:46px;object-fit:contain}
  .gc:is(:hover,:focus-visible) .wrapper{transform:perspective(900px) translateY(-5%) rotateX(25deg) translateZ(0);box-shadow:2px 35px 32px -8px rgba(0,0,0,.75)}
  .gc:is(:hover,:focus-visible) .wrapper::before{opacity:1}.gc:is(:hover,:focus-visible) .wrapper::after{height:120px}
  .gc:is(:hover,:focus-visible) .title{transform:translate3d(0,8px,100px)}
  .gc:is(:hover,:focus-visible) .character{opacity:1;transform:translate3d(0,-30%,100px)}
  @media (hover:none){.gc .character{opacity:1;transform:translateY(-22%)}}
  @media (prefers-reduced-motion:reduce){.gc *{transition:none!important}}
  .g-head{display:flex;align-items:center;gap:8px;margin-bottom:12px}.g-head h3{margin:0;flex:1;font-size:18px}
  .g-btn{min-height:40px;padding:8px 14px;border:0;border-radius:8px;background:var(--accent,#5865f2);color:#fff;font:inherit;cursor:pointer}
  .g-btn.ghost{background:rgba(127,127,127,.22);color:inherit}
  .g-card{display:flex;align-items:center;gap:12px;width:100%;margin-bottom:8px;padding:10px;border:1px solid var(--line,#444);border-radius:10px;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
  .g-card:hover{background:rgba(127,127,127,.15)}.g-card>span:nth-child(2){flex:1}.g-card small{display:block;opacity:.7}
  .g-emoji{font-size:28px}.g-reward{width:52px;height:52px;object-fit:contain}
  .g-status{text-align:center;margin:8px 0;min-height:22px}
  .g-grid{display:grid;gap:6px;width:min(100%,340px);margin:0 auto;direction:ltr;touch-action:none}
  .g-cell{aspect-ratio:1;display:grid;place-items:center;border:0;border-radius:8px;background:rgba(127,127,127,.22);color:inherit;font-size:28px;font-weight:700;cursor:pointer;padding:0;min-width:0}
  #gamesPage canvas{display:block;width:min(100%,340px);margin:0 auto;border-radius:10px;touch-action:none}
  .g-pad{display:grid;grid-template-columns:repeat(3,56px);gap:6px;justify-content:center;margin-top:10px;direction:ltr}
  </style>`);

  let modal, list = [], stop = () => {}, run = 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function remove() { stop(); stop = () => {}; run++; modal?.remove(); modal = null; }
  function close() { if (history.state?.games) history.back(); else remove(); }
  function shell(title, back) {
    stop(); stop = () => {}; run++;
    if (!modal) {
      modal = el("div"); modal.id = "gamesPage"; modal.dir = "rtl";
      document.body.append(modal);
      if (!history.state?.games) history.pushState({ games: true }, "", "#games");
    }
    const head = el("div", "g-head"), box = el("div", back ? "g-box" : "g-cards");
    const home = el("button", "g-btn ghost", back ? "كل الألعاب" : "العودة للدردشة");
    home.onclick = back ? menu : close;
    head.append(el("h3", "", title), home);
    modal.replaceChildren(head, box); modal.scrollTop = 0;
    return box;
  }
  async function menu() {
    const box = shell("الألعاب");
    const mine = run;
    try { list = (await api("/api/games")).games; }
    catch (e) { box.append(el("p", "g-status", e.message)); return; }
    if (mine !== run) return;
    for (const g of list) {
      const i = INFO[g.id];
      if (!i) continue; // لعبة مسجلة في السيرفر ولم تُكتب واجهتها بعد
      const card = el("button", "gc"), wrap = el("span", "wrapper"), title = el("span", "title");
      const img = (cls, src, alt = "") => { const e = el("img", cls); e.src = src; e.alt = alt; return e; };
      card.type = "button";
      wrap.append(img("cover", GameArt.cover(g.id)));
      title.append(el("b", "", i.name), el("small", "", i.goal), el("small", "", g.won ? "✅ ربحت الإطار" : "🎁 اربح الإطار"));
      card.append(wrap, title, img("character", GameArt.character(g.id)));
      if (g.reward) card.append(img("prize", g.reward.url, g.reward.name));
      card.onclick = () => play(g.id);
      box.append(card);
    }
  }
  async function play(id) {
    const box = shell(INFO[id].icon + " " + INFO[id].name, true);
    const status = el("p", "g-status", INFO[id].goal), area = el("div");
    box.append(status, area);
    const mine = run;
    try { await api(`/api/games/${id}/start`, { method: "POST" }); }
    catch (e) { status.textContent = e.message; return; }
    if (mine !== run) return;
    let over = false;
    const end = async (won, text) => {
      if (over || mine !== run) return;
      over = true; stop(); stop = () => {};
      const again = el("button", "g-btn", "العب مرة أخرى");
      again.onclick = () => play(id);
      box.append(again);
      if (!won) { status.textContent = text || "حظ أوفر المرة القادمة"; return; }
      status.textContent = "🏆 فزت! جارٍ منحك الإطار…";
      try {
        const r = await api(`/api/games/${id}/win`, { method: "POST" });
        status.textContent = r.fresh ? `🏆 فزت! حصلت على إطار "${r.reward.name}" وتم تجهيزه` : "🏆 فزت! هذا الإطار عندك من قبل";
      } catch (e) { status.textContent = e.message; }
    };
    stop = GAMES[id](area, status, end) || (() => {});
  }
  // أسهم لوحة المفاتيح + السحب باللمس + أزرار على الشاشة
  function directions(area, target, move) {
    const keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const onKey = e => { if (keys[e.key]) { e.preventDefault(); move(...keys[e.key]); } };
    let sx, sy;
    target.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; });
    target.addEventListener("pointerup", e => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) Math.abs(dx) > Math.abs(dy) ? move(Math.sign(dx), 0) : move(0, Math.sign(dy));
    });
    const pad = el("div", "g-pad");
    for (const [label, key] of [["", ""], ["▲", "ArrowUp"], ["", ""], ["◀", "ArrowLeft"], ["▼", "ArrowDown"], ["▶", "ArrowRight"]]) {
      if (!label) { pad.append(el("span")); continue; }
      const b = el("button", "g-btn ghost", label); b.onclick = () => move(...keys[key]); pad.append(b);
    }
    area.append(pad);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }
  const grid = (cols, count) => {
    const g = el("div", "g-grid"); g.style.gridTemplateColumns = `repeat(${cols},1fr)`;
    const cells = Array.from({ length: count }, () => { const c = el("button", "g-cell"); c.type = "button"; g.append(c); return c; });
    return [g, cells];
  };

  const GAMES = {
    memory(area, status, end) {
      const cards = shuffle([..."🍎🍌🍇🍉🍒🥝🍍🍓"].flatMap(x => [x, x])), [g, cells] = grid(4, 16);
      let open = [], found = 0, tries = 0, timer;
      area.append(g);
      cells.forEach((c, i) => c.onclick = () => {
        if (open.length === 2 || c.textContent) return;
        c.textContent = cards[i]; open.push(i);
        if (open.length < 2) return;
        const [a, b] = open; tries++;
        status.textContent = `المحاولات: ${tries} / 18`;
        if (cards[a] === cards[b]) { open = []; found += 2; if (found === 16) return end(true); }
        if (tries >= 18) return end(false, "انتهت المحاولات");
        if (open.length) timer = setTimeout(() => { cells[a].textContent = cells[b].textContent = ""; open = []; }, 700);
      });
      return () => clearTimeout(timer);
    },
    snake(area, status, end) {
      const N = 15, S = 20, cv = el("canvas"); cv.width = cv.height = N * S; area.append(cv);
      const ctx = cv.getContext("2d");
      let body = [[5, 7], [4, 7], [3, 7]], dir = [1, 0], next = dir, food = [10, 7], score = 0, started = false;
      const draw = () => {
        ctx.fillStyle = "#1e1f22"; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = "#ef4444"; ctx.fillRect(food[0] * S + 3, food[1] * S + 3, S - 6, S - 6);
        body.forEach(([x, y], i) => { ctx.fillStyle = i ? "#22c55e" : "#bef264"; ctx.fillRect(x * S + 1, y * S + 1, S - 2, S - 2); });
      };
      const off = directions(area, cv, (x, y) => { if (x !== -dir[0] || y !== -dir[1]) { next = [x, y]; started = true; } });
      status.textContent = "اضغط سهماً للبدء";
      draw();
      const timer = setInterval(() => {
        if (!started) return;
        dir = next;
        const head = [body[0][0] + dir[0], body[0][1] + dir[1]], eat = head[0] === food[0] && head[1] === food[1];
        const rest = eat ? body : body.slice(0, -1);
        if (head.some(v => v < 0 || v >= N) || rest.some(p => p[0] === head[0] && p[1] === head[1])) return end(false, "اصطدمت!");
        body = [head, ...rest];
        if (eat) {
          if (++score === 12) return end(true);
          do food = [Math.random() * N | 0, Math.random() * N | 0]; while (body.some(p => p[0] === food[0] && p[1] === food[1]));
        }
        status.textContent = `التفاح: ${score} / 12`;
        draw();
      }, 140);
      return () => { clearInterval(timer); off(); };
    },
    xo(area, status, end) {
      const [g, cells] = grid(3, 9), board = Array(9).fill(""), L = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
      let busy = false, timer;
      area.append(g);
      const wins = p => L.some(l => l.every(i => board[i] === p));
      const put = (i, p) => { board[i] = p; cells[i].textContent = p === "X" ? "❌" : "⭕"; };
      const spot = p => L.map(l => l.filter(i => !board[i]).length === 1 && l.filter(i => board[i] === p).length === 2 ? l.find(i => !board[i]) : -1).find(i => i >= 0);
      cells.forEach((c, i) => c.onclick = () => {
        if (busy || board[i]) return;
        put(i, "X");
        if (wins("X")) return end(true);
        if (board.every(Boolean)) return end(false, "تعادل");
        busy = true;
        timer = setTimeout(() => {
          const free = board.map((v, k) => v ? -1 : k).filter(k => k >= 0);
          // يخطئ الكمبيوتر أحياناً حتى يكون الفوز ممكناً
          let m = spot("O");
          if (m === undefined && Math.random() < .7) m = spot("X") ?? (board[4] ? undefined : 4);
          put(m ?? free[Math.random() * free.length | 0], "O");
          busy = false;
          if (wins("O")) end(false, "فاز الكمبيوتر");
          else if (board.every(Boolean)) end(false, "تعادل");
        }, 350);
      });
      return () => clearTimeout(timer);
    },
    g2048(area, status, end) {
      const [g, cells] = grid(4, 16), v = Array(16).fill(0);
      area.append(g);
      const add = () => { const f = v.map((x, i) => x ? -1 : i).filter(i => i >= 0); if (f.length) v[f[Math.random() * f.length | 0]] = Math.random() < .9 ? 2 : 4; };
      const draw = () => cells.forEach((c, i) => { c.textContent = v[i] || ""; c.style.background = v[i] ? `hsl(${50 - Math.log2(v[i]) * 6},80%,42%)` : ""; });
      const line = (k, x, y) => [0, 1, 2, 3].map(n => x ? k * 4 + (x > 0 ? 3 - n : n) : (y > 0 ? 3 - n : n) * 4 + k);
      const move = (x, y) => {
        let moved = false;
        for (let k = 0; k < 4; k++) {
          const ids = line(k, x, y), nums = ids.map(i => v[i]).filter(Boolean), out = [];
          for (let n = 0; n < nums.length; n++) out.push(nums[n] === nums[n + 1] ? nums[n++] * 2 : nums[n]);
          ids.forEach((i, n) => { const val = out[n] || 0; if (v[i] !== val) moved = true; v[i] = val; });
        }
        if (!moved) return;
        add(); draw();
        if (v.some(n => n >= 256)) return end(true);
        const stuck = v.every((n, i) => n && !(i % 4 < 3 && v[i + 1] === n) && !(i < 12 && v[i + 4] === n));
        if (stuck) end(false, "لا توجد حركات");
      };
      add(); add(); draw();
      return directions(area, g, move);
    },
    mole(area, status, end) {
      const [g, cells] = grid(3, 9);
      let hits = 0, mole = -1, left = 30, hop, clock;
      area.append(g);
      const halt = () => { clearInterval(hop); clearInterval(clock); };
      const jump = () => { if (mole >= 0) cells[mole].textContent = ""; mole = (mole + 1 + (Math.random() * 8 | 0)) % 9; cells[mole].textContent = "🐹"; };
      const show = () => status.textContent = `الإصابات: ${hits} / 20 — الوقت: ${left}`;
      cells.forEach((c, i) => c.onpointerdown = () => {
        if (!hop || i !== mole) return;
        hits++; show(); clearInterval(hop); jump(); hop = setInterval(jump, 800);
      });
      const go = el("button", "g-btn", "ابدأ"); area.append(go);
      go.onclick = () => {
        go.remove(); jump(); show();
        hop = setInterval(jump, 800);
        clock = setInterval(() => { left--; show(); if (left <= 0) end(hits >= 20, `انتهى الوقت: ${hits} / 20`); }, 1000);
      };
      return halt;
    }
  };

  $("gamesBtn").onclick = menu;
  addEventListener("keydown", e => { if (e.key === "Escape" && modal) close(); });
  addEventListener("popstate", () => { if (history.state?.games) menu(); else remove(); }); // زر الرجوع

  // ===== قسم المشرف داخل قائمة Ctrl + M =====
  window.loadGameAdmin = async function (data) {
    const host = $("shopAdminList")?.parentElement;
    if (!host) return;
    let box = $("gameAdminBox");
    if (!box) { box = el("div"); box.id = "gameAdminBox"; box.style.cssText = "margin-top:18px;border-top:1px solid var(--line);padding-top:12px"; host.append(box); }
    try { data = data || await api("/api/admin/games"); }
    catch (e) { box.textContent = e.message; return; }
    box.replaceChildren(el("h4", "", "🎮 Game reward frames"));
    for (const g of data.games) {
      const row = el("div"), img = el("img"), name = el("b", "", INFO[g.id].icon + " " + g.id.replace("g2048", "2048")), sel = el("select"), file = el("input");
      row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0";
      name.style.width = "90px"; img.style.cssText = "width:44px;height:44px;object-fit:contain"; img.src = g.reward?.url || ""; img.alt = "";
      for (const f of data.frames) sel.add(new Option(f.name, f.key, false, f.key === g.reward?.key));
      file.type = "file"; file.style.cssText = "width:auto;flex:1;min-width:180px"; file.accept = "image/png,image/gif,image/webp"; file.title = "Upload a new frame";
      const save = async body => {
        try {
          const res = await fetch(`/api/admin/games/${g.id}/frame`, { method: "POST", headers: { Authorization: headers().Authorization }, body });
          const d = await res.json();
          if (!res.ok) throw new Error(d.error);
          window.loadGameAdmin(d);
        } catch (e) { alert(e.message); }
      };
      sel.onchange = () => { const f = new FormData(); f.append("decoKey", sel.value); save(f); };
      file.onchange = () => { if (!file.files[0]) return; const f = new FormData(); f.append("files", file.files[0]); save(f); };
      row.append(img, name, sel, file);
      box.append(row);
    }
  };
})();
