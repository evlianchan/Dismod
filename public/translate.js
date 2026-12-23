// ترجمة رسائل الدردشة: زر على كل رسالة، واختيار اللغة من أيقونة 🌐 في رأس المحادثة.
(() => {
  const LANGS = { ar: "العربية", en: "English", ku: "کوردی (کورمانجی)", ckb: "کوردی (سۆرانی)", fa: "فارسی", tr: "Türkçe", ur: "اردو", hi: "हिन्दी", fr: "Français", de: "Deutsch", es: "Español", pt: "Português", it: "Italiano", ru: "Русский", "zh-CN": "中文", ja: "日本語", ko: "한국어", id: "Bahasa Indonesia" };
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const nav = (navigator.language || "ar").slice(0, 2);
  let lang = LANGS[read("dismod_tr_lang")] ? read("dismod_tr_lang") : LANGS[nav] ? nav : "ar";
  let auto = read("dismod_tr_auto") === "1";
  const rows = new WeakMap(); // row -> { message, isGroup }

  const originals = row => [...row.querySelectorAll("p")].filter(p => !p.closest(".message-quote, .message-toolbar, .translation-box"));
  function showOriginal(row) {
    row.querySelector(".translation-box")?.remove();
    originals(row).forEach(p => p.classList.remove("tr-hidden"));
  }

  async function translate(row, manual) {
    const info = rows.get(row), ps = originals(row);
    if (!info || !ps.length || row.dataset.translating) return;
    const wanted = lang;
    row.dataset.translating = "1";
    try {
      const r = await api("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: info.message.id, group: info.isGroup, target: wanted }) });
      if (wanted !== lang || !row.isConnected) return;
      showOriginal(row);
      if (r.same) { if (manual) miniToast("الرسالة بنفس اللغة أو لا تحتوي نصاً", 1800); return; }
      const box = document.createElement("div"); box.className = "translation-box"; box.dir = "auto";
      const p = document.createElement("p"); appendTextWithGroupEmoji(p, r.text);
      const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "translation-toggle";
      toggle.textContent = `🌐 ${LANGS[wanted]} · عرض الأصل`;
      toggle.onclick = e => {
        e.stopPropagation();
        const showing = !p.classList.toggle("tr-hidden");
        originals(row).forEach(o => o.classList.toggle("tr-hidden", showing));
        toggle.textContent = `🌐 ${LANGS[wanted]} · ${showing ? "عرض الأصل" : "عرض الترجمة"}`;
      };
      box.append(p, toggle);
      ps[ps.length - 1].after(box);
      ps.forEach(o => o.classList.add("tr-hidden"));
    } catch (err) {
      if (manual) miniToast(err.message || "تعذّرت الترجمة", 2500);
    } finally { delete row.dataset.translating; }
  }

  // زر الترجمة في شريط أدوات الرسالة
  window.DismodTranslate = {
    attach(row, bar, message, isGroup) {
      rows.set(row, { message, isGroup });
      if (!String(message.body || "").trim()) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "tb-icon tb-translate"; b.textContent = "🌐"; b.title = "ترجمة الرسالة";
      b.onclick = e => { e.stopPropagation(); row.classList.remove("toolbar-open"); translate(row, true); };
      bar.append(b);
      watch(row);
    }
  };

  // الترجمة التلقائية: رسائل الآخرين فقط، وعند ظهورها على الشاشة
  const seen = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting || !auto) return;
    seen.unobserve(en.target);
    translate(en.target, false);
  }), { threshold: 0.2 });
  function watch(row) {
    const info = rows.get(row);
    if (auto && info && Number(info.message.senderId) !== Number(me.id)) seen.observe(row);
  }
  function refreshAll() {
    seen.disconnect();
    document.querySelectorAll("#messages .message-row, #groupMessages .message-row").forEach(row => { showOriginal(row); watch(row); });
  }

  // قائمة اختيار اللغة
  const menu = document.createElement("div");
  menu.className = "translate-menu hidden";
  menu.innerHTML = '<label>لغة الترجمة<select></select></label><label class="translate-auto"><input type="checkbox"> ترجمة تلقائية للرسائل الواردة</label><small>يُرسل نص الرسالة إلى Google أو MyMemory لترجمته.</small>';
  const select = menu.querySelector("select"), check = menu.querySelector("input");
  for (const [code, name] of Object.entries(LANGS)) select.add(new Option(name, code));
  select.value = lang; check.checked = auto; menu.dir = "rtl";
  select.onchange = () => { lang = select.value; write("dismod_tr_lang", lang); refreshAll(); };
  check.onchange = () => { auto = check.checked; write("dismod_tr_auto", auto ? "1" : "0"); refreshAll(); };
  document.body.append(menu);
  document.querySelectorAll(".translate-head-btn").forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    if (!menu.classList.toggle("hidden")) menu.style.top = btn.getBoundingClientRect().bottom + 8 + "px";
  });
  document.addEventListener("pointerdown", e => {
    if (!menu.contains(e.target) && !e.target.closest(".translate-head-btn")) menu.classList.add("hidden");
  });
})();
