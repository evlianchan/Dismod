// ===== صفحة Spin: لفة واحدة يومياً (مبنية على شريط الدوران من codepen.io/hexbee/pen/vEGJLMp) =====
(function () {
  const { SETS, RARITY, avatar, profile, uri } = SpinArt;
  document.head.insertAdjacentHTML("beforeend", `<style>
  #spinPage{position:fixed;inset:0;z-index:900;overflow:auto;background:linear-gradient(to right,#24243e,#302b63,#0f0c29);color:#fff;padding:16px}
  .sp-wrap{max-width:1000px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:22px}
  .sp-head{width:100%;display:flex;justify-content:space-between;align-items:center}
  .sp-title{margin:0;font-size:clamp(28px,6vw,46px);background:linear-gradient(to right,#fbbf24,#ff4d4d,#8b5cf6);-webkit-background-clip:text;background-clip:text;color:transparent}
  .sp-roller{direction:ltr;position:relative;width:100%;height:250px;overflow:hidden;border-radius:20px;background:#0f0c29;border:1px solid #ffffff1a;box-shadow:inset 0 0 60px #000c,0 20px 50px #0008}
  .sp-roller::after{content:"";position:absolute;top:0;bottom:0;left:50%;width:4px;margin-left:-2px;background:#fbbf24;box-shadow:0 0 20px #fbbf24}
  .sp-strip{display:flex;align-items:center;height:100%}
  .sp-card{flex:none;width:150px;height:200px;margin:0 8px;border-radius:12px;border:2px solid #4caf50;box-shadow:inset 0 0 15px #4caf5066;background:#1a1a1a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-weight:700;text-align:center;color:#fff;font-family:inherit;padding:6px}
  .sp-card.item{border-color:var(--r);box-shadow:inset 0 0 18px var(--r)}.sp-tier{color:var(--r);font-size:12px;letter-spacing:2px;text-transform:uppercase}
  .sp-panel{width:100%;box-sizing:border-box;background:#ffffff0d;border:1px solid #ffffff1a;border-radius:16px;padding:24px}
  .sp-ph{display:flex;justify-content:space-between;border-bottom:1px solid #ffffff1a;padding-bottom:14px;margin-bottom:18px;font-weight:700}
  .sp-empty{text-align:center;color:#aaa;padding:30px;font-size:14px}.sp-empty span{display:block;font-size:44px}
  .sp-card img{width:96px;height:96px;object-fit:contain}.sp-coin{width:22px;height:22px;object-fit:contain;vertical-align:middle;margin-inline-start:6px}
  .sp-btn{padding:16px 56px;font-family:inherit;font-size:22px;font-weight:800;border:0;border-radius:8px;background:#fbbf24;color:#000;cursor:pointer;box-shadow:0 0 30px #fbbf2480}
  .sp-btn:disabled{background:#555;color:#bbb;box-shadow:none;cursor:default}
  .sp-small{padding:8px 16px;border:1px solid #ffffff4d;border-radius:6px;background:#ffffff14;color:#fff;font:inherit;cursor:pointer}
  .sp-grid{width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px}
  .sp-grid .sp-card{width:auto;height:auto;margin:0;padding:18px 8px 12px;justify-content:flex-start}
  .sp-prof{position:relative;width:84px;height:84px}.sp-prof img{width:100%;height:100%}
  .sp-card.locked img{filter:saturate(.6) brightness(.8)}
  .sp-result{min-height:28px;font-size:20px;text-align:center}
  </style>`);
  let page = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const pic = src => { const i = el("img"); i.src = src; i.alt = ""; return i; };
  const card = prize => {
    const set = SETS.find(s => s.id === prize.set), c = el("div", "sp-card" + (set ? " item" : ""));
    if (set) { const r = RARITY[set.tier]; c.style.setProperty("--r", r.color); c.append(pic(uri(avatar(set))), el("span", "", set.name), el("small", "sp-tier", r.name)); }
    else c.append(pic("/coin.png"), el("span", "", prize.coins + " Coins"));
    return c;
  };
  const balance = (box, n) => { const i = pic("/coin.png"); i.className = "sp-coin"; box.replaceChildren(`Balance: ${n}`, i); };
  const random = () => Math.random() < .3 ? { set: SETS[Math.random() * SETS.length | 0].id } : { coins: 500 + (Math.random() * 26 | 0) * 100 };
  const post = (url, body) => api(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  function remove() { page?.remove(); page = null; }
  function close() { if (history.state?.spin) history.back(); else remove(); }
  async function open(result) {
    remove();
    const mine = page = el("div"); mine.id = "spinPage"; mine.dir = "ltr"; mine.lang = "en";
    const wrap = el("div", "sp-wrap"), head = el("div", "sp-head"), back = el("button", "sp-small", "Back to chat");
    back.onclick = close; head.append(el("h2", "sp-title", "Lucky Spin"), back);
    wrap.append(head); mine.append(wrap); document.body.append(mine);
    if (!history.state?.spin) history.pushState({ spin: true }, "", "#spin");
    let data;
    try { data = await api("/api/spin"); } catch (e) { wrap.append(el("p", "", e.message)); return; }
    if (page !== mine) return;
    const roller = el("div", "sp-roller"), strip = el("div", "sp-strip"), msg = el("div", "sp-result", typeof result === "string" ? result : "");
    for (let i = 0; i < 12; i++) strip.append(card(random()));
    roller.append(strip);
    const coins = el("div");
    balance(coins, data.coins);
    const btn = el("button", "sp-btn", data.used ? "Come back tomorrow" : "Spin");
    btn.disabled = data.used;
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = "Spinning…";
      let r;
      try { r = await post("/api/spin"); } catch (e) { msg.textContent = e.message; btn.textContent = "Spin"; btn.disabled = false; return; }
      strip.replaceChildren(...Array.from({ length: 60 }, (_, i) => card(i === 50 ? r.prize : random())));
      strip.style.transition = "none"; strip.style.transform = "translateX(0)"; strip.offsetHeight;
      const win = strip.children[50];
      strip.style.transition = "transform 5s cubic-bezier(.1,.9,.2,1)";
      strip.style.transform = `translateX(${roller.clientWidth / 2 - (win.offsetLeft - strip.firstChild.offsetLeft + 8 + win.offsetWidth / 2)}px)`;
      setTimeout(() => {
        const set = SETS.find(s => s.id === r.prize.set);
        msg.textContent = set ? `🏆 You won the ${RARITY[set.tier].name} set "${set.name}"!` : `🎉 You won ${r.prize.coins} coins!`;
        balance(coins, r.coins); btn.textContent = "Come back tomorrow"; showCollection(r.history || []);
        if (set) setTimeout(() => { if (page === mine) open(msg.textContent); }, 1500);
      }, 5100);
    };
    const grid = el("div", "sp-grid");
    for (const s of [...SETS].sort((x, y) => x.tier - y.tier)) {
      const own = data.owned.includes(s.id), c = el("div", "sp-card item" + (own ? "" : " locked"));
      const prof = el("div", "sp-prof"); prof.append(pic(uri(profile(s))));
      const b = el("button", "sp-small", own ? "Equip set" : "🔒 Win it in Spin");
      b.disabled = !own;
      b.onclick = async () => { try { await post("/api/spin/equip", { id: s.id }); b.textContent = "✅ Equipped"; } catch (e) { msg.textContent = e.message; } };
      c.append(pic(uri(avatar(s))), prof, el("span", "", s.name), el("small", "sp-tier", RARITY[s.tier].name), b);
      c.style.setProperty("--r", RARITY[s.tier].color);
      grid.append(c);
    }
    const panel = el("div", "sp-panel");
    const showCollection = history => {
      const ph = el("div", "sp-ph"); ph.append(el("span", "", "🏆 MY COLLECTION"), el("span", "", `Total: ${history.length}`));
      const list = el("div", history.length ? "sp-grid" : "sp-empty");
      if (history.length) list.append(...history.map(card));
      else list.append(el("span", "", "📦"), "No items collected yet.");
      panel.replaceChildren(ph, list);
    };
    showCollection(data.history || []);
    wrap.append(coins, roller, btn, msg, panel, el("h3", "", "All sets: avatar + profile frame"), grid);
  }
  $("spinBtn").onclick = () => open();
  addEventListener("keydown", e => { if (e.key === "Escape" && page) close(); });
  addEventListener("popstate", () => { if (history.state?.spin) open(); else remove(); });
})();
