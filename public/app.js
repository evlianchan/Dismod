const $ = id => document.getElementById(id);

// A small, theme-aware dialog system used instead of browser-native prompt/confirm.
// أيقونة النافذة: اسم كلاس من أيقوناتنا (ic:...) أو رمز نصي
function setDialogIcon(el,icon){
  if(String(icon).startsWith('ic:')){const i=document.createElement('i');i.className='ic '+icon.slice(3);el.replaceChildren(i);}
  else el.textContent=icon;
}
function appDialog({title='تنبيه',description='',icon='✨',mode='form',fields=[],actions=[],confirmText='حسناً',danger=false,note='',initialValue=''}){
  return new Promise(resolve=>{
    const root=$('appDialog'), body=$('appDialogBody'), footer=$('appDialogFooter');
    if(!root){resolve(null);return;}
    $('appDialogTitle').textContent=title;$('appDialogDesc').textContent=description;setDialogIcon($('appDialogIcon'),icon);
    body.innerHTML='';footer.innerHTML='';root.classList.remove('hidden');root.setAttribute('aria-hidden','false');
    let settled=false;
    const finish=value=>{if(settled)return;settled=true;root.classList.add('hidden');root.setAttribute('aria-hidden','true');body.innerHTML='';footer.innerHTML='';document.removeEventListener('keydown',onKey);resolve(value);};
    const onKey=e=>{if(e.key==='Escape')finish(null);};document.addEventListener('keydown',onKey);
    $('appDialogClose').onclick=()=>finish(null);root.onclick=e=>{if(e.target===root)finish(null);};
    if(mode==='actions'){
      const list=document.createElement('div');list.className='app-dialog-actions';
      actions.forEach(a=>{const b=document.createElement('button');b.type='button';b.className='app-dialog-action'+(a.danger?' danger':'');
        const ic=document.createElement('span');ic.className='action-icon';ic.textContent=a.icon||'•';
        const copy=document.createElement('span');const strong=document.createElement('b');strong.textContent=a.label;const small=document.createElement('small');small.textContent=a.description||'';copy.append(strong,small);b.append(ic,copy);b.onclick=()=>finish(a.value);list.append(b);});body.append(list);
      const cancel=document.createElement('button');cancel.type='button';cancel.className='app-dialog-cancel';cancel.textContent='إغلاق';cancel.onclick=()=>finish(null);footer.append(cancel);return;
    }
    const controls=[];
    fields.forEach((f,i)=>{const label=document.createElement('label');label.className='app-dialog-field';label.textContent=f.label;
      let input;if(f.type==='select'){input=document.createElement('select');(f.options||[]).forEach(o=>{const op=document.createElement('option');op.value=o.value;op.textContent=o.label;input.append(op);});}
      else{input=document.createElement('input');input.type=f.type||'text';input.placeholder=f.placeholder||'';input.maxLength=f.maxLength||160;input.value=f.value??(i===0?initialValue:'');}
      input.required=!!f.required;input.autocomplete='off';label.append(input);body.append(label);controls.push(input);});
    if(note){const n=document.createElement('div');n.className='app-dialog-note';n.textContent=note;body.append(n);}
    const cancel=document.createElement('button');cancel.type='button';cancel.className='app-dialog-cancel';cancel.textContent='Cancel';cancel.onclick=()=>finish(null);
    const submit=document.createElement('button');submit.type='button';submit.className='app-dialog-submit'+(danger?' danger':'');submit.textContent=confirmText;submit.onclick=()=>{const vals=controls.map(c=>c.value.trim());if(controls.some((c,i)=>c.required&&!vals[i])){controls.find((c,i)=>c.required&&!vals[i])?.focus();return;}finish(fields.length===1?vals[0]:vals);};footer.append(cancel,submit);
    controls[0]?.focus();
  });
}
// Branded confirmation dialog: never fall back to the browser native confirm().
function appConfirm({title='تأكيد العملية', description='هل أنت متأكد من المتابعة؟', icon='⚠️', confirmText='تأكيد', danger=true}={}) {
  return appDialog({title, description, icon, fields:[], confirmText, danger})
    .then(result => result !== null);
}

// الجلسة: التوكن يُحفظ في ذاكرة الصفحة فقط ولا يُكتب في localStorage أو sessionStorage أبداً،
// لذلك يجب تسجيل الدخول في كل مرة يُفتح فيها الموقع (أو تُحدَّث الصفحة)، ولا يمكن أن يدخل أحد حساب غيره تلقائياً.
function clearStoredToken() {
  try { localStorage.removeItem("dismod_token"); localStorage.removeItem("dismod_remember"); sessionStorage.removeItem("dismod_token"); } catch {}
}
clearStoredToken(); // تنظيف أي توكن قديم محفوظ من النسخ السابقة
let token = "";
// الرجوع/الأمام في المتصفح قد يستعيد الصفحة من الذاكرة مع الجلسة؛ نعيد التحميل لنطلب تسجيل الدخول من جديد
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });

// ===== Rich composer: shows emoji tokens as real images inside the message box =====
// The message box is a contenteditable element that keeps the same API as an <input>
// (value / focus), so the rest of the code works unchanged. The text sent to the
// server is still the token <:name:url>.
const COMPOSER_TOKEN_RE = /(<:[^:\n]+:(?:\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>|<s:[^>\s]+>)/g;
const COMPOSER_STICKER_ONE = /^<s:([^>\s]+)>$/;
const SAFE_STICKER_SRC = /^(?:\/(?:site|group)-stickers\/[\w.-]+|https?:\/\/[^\s]+)$/i;
const COMPOSER_TOKEN_ONE = /^<:([^:\n]+):(\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>$/;

function makeComposerEmoji(name, url, token) {
  const img = document.createElement('img');
  img.className = 'group-inline-emoji composer-emoji';
  img.alt = ':' + name + ':'; img.title = name; img.draggable = false;
  img.contentEditable = 'false';
  img.dataset.token = token;
  loadPrivateEmoji(img, url);
  return img;
}
function makeComposerSticker(url, token) {
  const img = document.createElement('img');
  img.className = 'composer-sticker';
  img.alt = 'ملصق'; img.title = 'ملصق'; img.draggable = false;
  img.contentEditable = 'false';
  img.dataset.token = token;
  if (SAFE_STICKER_SRC.test(url)) img.src = url;
  return img;
}
function composerFragment(text) {
  const frag = document.createDocumentFragment();
  String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').split(COMPOSER_TOKEN_RE).forEach(part => {
    if (!part) return;
    const st = part.match(COMPOSER_STICKER_ONE);
    if (st) { frag.append(makeComposerSticker(st[1], part)); return; }
    const hit = part.match(COMPOSER_TOKEN_ONE);
    if (hit) frag.append(makeComposerEmoji(hit[1], hit[2], part));
    else frag.append(document.createTextNode(part));
  });
  return frag;
}
function composerSerialize(node) {
  let out = '';
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) out += n.textContent.replace(/\u200b/g, '');
    else if (n.nodeType === 1) {
      if (n.dataset && n.dataset.token) out += n.dataset.token;
      else if (n.tagName === 'BR') out += '\n';
      else out += composerSerialize(n);
    }
  });
  return out;
}
function composerNormalize(el) {
  if (!el.querySelector('img') && !el.textContent.replace(/\u200b/g, '')) el.innerHTML = '';
}
function insertIntoComposer(el, text) {
  const max = Number(el.dataset.maxlength) || 4000;
  if (el.value.length + String(text).length > max) return;
  let range = null;
  const sel = window.getSelection();
  if (document.activeElement === el && sel.rangeCount && el.contains(sel.anchorNode)) range = sel.getRangeAt(0);
  else if (el._lastRange && el.contains(el._lastRange.startContainer)) range = el._lastRange;
  if (!range) { range = document.createRange(); range.selectNodeContents(el); range.collapse(false); }
  range.deleteContents();
  const frag = composerFragment(text);
  const last = frag.lastChild;
  range.insertNode(frag);
  if (last) range.setStartAfter(last);
  range.collapse(true);
  el.focus();
  sel.removeAllRanges(); sel.addRange(range);
  el._lastRange = range.cloneRange();
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
// يدرج سطراً جديداً داخل مربع الكتابة (علامة \u200b غير مرئية تُحذف عند الإرسال، وتجعل السطر الأخير ظاهراً)
function insertComposerNewline(el) {
  const max = Number(el.dataset.maxlength) || 4000;
  if (el.value.length >= max) return;
  const sel = window.getSelection();
  let range = null;
  if (sel.rangeCount && el.contains(sel.anchorNode)) range = sel.getRangeAt(0);
  else if (el._lastRange && el.contains(el._lastRange.startContainer)) range = el._lastRange;
  if (!range) { range = document.createRange(); range.selectNodeContents(el); range.collapse(false); }
  range.deleteContents();
  const nl = document.createTextNode('\n'), zw = document.createTextNode('\u200b');
  range.insertNode(zw);
  range.insertNode(nl);
  range.setStartAfter(nl);
  range.collapse(true);
  el.focus();
  sel.removeAllRanges(); sel.addRange(range);
  el._lastRange = range.cloneRange();
  el.scrollTop = el.scrollHeight;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
// استخراج الصور من الحافظة
function clipboardImageFiles(cd) {
  const out = [];
  if (!cd) return out;
  const seen = new Set();
  const add = f => { if (f && /^image\//i.test(f.type) && !seen.has(f.size + f.type)) { seen.add(f.size + f.type); out.push(f); } };
  Array.from(cd.files || []).forEach(add);
  if (!out.length) Array.from(cd.items || []).forEach(it => { if (it.kind === 'file') add(it.getAsFile()); });
  return out;
}
// إضافة الصور الملصوقة إلى مرفقات الدردشة المفتوحة (خاصة أو مجموعة)
function attachPastedImages(el, files) {
  const isGroup = el && el.id === 'groupMessageInput';
  const list = isGroup ? pendingGroupFiles : pendingComposerFiles;
  const room = 10 - list.length;
  if (room <= 0) { alert('يمكنك إرسال بحد أقصى 10 صور أو فيديوهات في المرة الواحدة.'); return; }
  if (files.length > room) alert('يمكنك إرسال بحد أقصى 10 صور أو فيديوهات في المرة الواحدة.');
  files.slice(0, room).forEach((f, i) => {
    const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
    list.push(new File([f], `pasted-${Date.now()}-${i}.${ext}`, { type: f.type }));
  });
  if (isGroup) renderGroupComposerPreviews(); else renderComposerPreviews();
}
// لصق صورة والتركيز ليس على مربع الكتابة: نرسلها للمحادثة المفتوحة
document.addEventListener('paste', e => {
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  const imgs = clipboardImageFiles(e.clipboardData);
  if (!imgs.length) return;
  const priv = document.getElementById('messageInput'), grp = document.getElementById('groupMessageInput');
  const visible = n => n && n.offsetParent !== null;
  const target = visible(grp) ? grp : visible(priv) ? priv : null;
  if (!target) return;
  e.preventDefault();
  attachPastedImages(target, imgs);
});
function initRichComposer(el) {
  if (!el || el._rich) return;
  el._rich = true;
  Object.defineProperty(el, 'value', {
    get() { return composerSerialize(el); },
    set(v) { el.innerHTML = ''; if (v) el.append(composerFragment(v)); el._lastRange = null; }
  });
  document.addEventListener('selectionchange', () => {
    const s = window.getSelection();
    if (s.rangeCount && el.contains(s.anchorNode)) el._lastRange = s.getRangeAt(0).cloneRange();
  });
  el.addEventListener('input', () => composerNormalize(el));
  // Enter لا يُدخل سطراً افتراضياً: Shift+Enter على الحاسوب، وEnter العادي على الجوال (الإرسال بزر الإرسال)
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.isComposing) return;
    if (e.shiftKey || window.matchMedia('(hover: none)').matches) insertComposerNewline(el);
  }, true);
  el.addEventListener('beforeinput', e => {
    // بعض لوحات مفاتيح الجوال تمرر صور GIF والملصقات هنا بدون حدث paste
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertReplacementText') {
      const imgs = clipboardImageFiles(e.dataTransfer);
      if (imgs.length) { e.preventDefault(); attachPastedImages(el, imgs); return; }
    }
    // لوحات مفاتيح الجوال لا ترسل keydown دائماً: نعالج السطر الجديد هنا أيضاً
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      e.preventDefault();
      if (window.matchMedia('(hover: none)').matches) insertComposerNewline(el);
      return;
    }
    const max = Number(el.dataset.maxlength) || 4000;
    if (e.inputType && e.inputType.startsWith('insert') && !e.isComposing && el.value.length >= max) e.preventDefault();
  });
  el.addEventListener('paste', e => {
    e.preventDefault();
    const cd = e.clipboardData || window.clipboardData;
    // صورة منسوخة (من الإنترنت أو الجهاز أو لقطة شاشة): تُرفق بالرسالة بدل لصق نص
    const imgs = clipboardImageFiles(cd);
    if (imgs.length && !/<table[\s>]/i.test(cd.getData('text/html') || '')) { attachPastedImages(el, imgs); return; }
    const text = cd.getData('text/plain');
    if (text) insertIntoComposer(el, text);
  });
  el.addEventListener('drop', e => {
    e.preventDefault();
    const text = e.dataTransfer && e.dataTransfer.getData('text/plain');
    if (text) insertIntoComposer(el, text);
  });
}
['messageInput', 'groupMessageInput'].forEach(id => initRichComposer(document.getElementById(id)));

// زر الإرسال على الجوال: نرسل عند رفع الإصبع مباشرة دون أن يفقد مربع الكتابة التركيز،
// وإلا قد تُغلق لوحة المفاتيح ويتحرك الزر قبل وصول الضغطة
document.querySelectorAll('#messageForm .send-btn, #groupMessageForm .send-btn').forEach(btn => {
  btn.addEventListener('mousedown', e => e.preventDefault());
  btn.addEventListener('touchend', e => {
    const t = e.changedTouches[0], r = btn.getBoundingClientRect();
    e.preventDefault(); // يمنع click إضافياً (حتى لا تُرسل الرسالة مرتين)
    if (t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom) btn.form.requestSubmit();
  });
});

let siteAdmin = false, siteOwner = false, siteAssets = { stickers: [], emojis: [], decorations: [], decorationCategories: [] };
let achievements = [];
function pickSiteAssets(d) { return { stickers: d.stickers || [], emojis: d.emojis || [], decorations: d.decorations || [], achievementFrames: d.achievementFrames || [], decorationCategories: d.decorationCategories || [] }; }
// هل الإطار ضمن الفلتر؟ (all = الكل، none = بدون مجموعة، أو رقم المجموعة)
function decoInFilter(d, f) { return f === "all" || (f === "none" ? !d.categoryId : String(d.categoryId) === String(f)); }
let me = null, friends = [], incomingRequests = [], outgoingRequests = [], activeFriend = null, socket = null, mode = "login";
let activeTab = "friends";
let unreadMap = {};
let groupPings = {}; // مجموعات فيها منشن أو رد عليّ ولم أفتحها بعد

function pingsMe(msg) {
  if (Number(msg.senderId) === Number(me.id)) return false;
  if (Number(msg.replySenderId) === Number(me.id)) return true;
  const text = String(msg.body || "").replace(/```[\s\S]*?```|`[^`]*`/g, "");
  return new RegExp(`(^|[^a-z0-9_@])@${me.username}(?![a-z0-9_])`, "i").test(text);
}
let pendingAvatarFile = null;
let pendingBannerFile = null;
let pendingCardBannerFile = null;
let activeContextMenuMsg = null;
let activeFriendMenuTarget = null;
let longPressTimer = null;
let friendLongPressTimer = null;
let editingMessageId = null;
let replyingToMessage = null;
let blockedUsers = [];
let pendingComposerFiles = []; // مصفوفة الملفات المختارة (حتى 10 ملفات)
let onlineUserIds = [];
let chatGroups = [], activeGroup = null;
let activeContextMenuIsGroup = false, groupReplyingTo = null, pendingGroupFiles = [];

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

document.addEventListener("click", () => getAudioContext(), { once: true });
document.addEventListener("keydown", () => getAudioContext(), { once: true });
document.addEventListener("touchstart", () => getAudioContext(), { once: true });

const headers = () => ({ Authorization: "Bearer " + token });

async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || "حدث خطأ ما."); err.status = res.status; throw err; }
  return data;
}

function playNotificationSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch (e) {
    console.log("Audio not allowed yet or not supported", e);
  }
}

// ===== إطارات الصورة الشخصية (Avatar Decorations) =====
// القائمة تأتي من الخادم (siteAssets.decorations) وتُدار من لوحة المشرف Ctrl + .
function decorationById(id) { return id ? (siteAssets.decorations || []).find(d => d.key === id) || (siteAssets.achievementFrames || []).find(d => d.key === id) || null : null; }
// الخادم يرسل في decorations الإطارات العادية + إطارات الإنجازات التي استلمها المستخدم فقط
function pickableDecorations() { return siteAssets.decorations || []; }
function applyAvatarDecoration(el, decorationId) {
  if (!el) return;
  el.dataset.decoKey = decorationId || ""; // لإعادة الرسم عند تغيّر قائمة الإطارات
  el.querySelectorAll(":scope > .avatar-decoration").forEach(n => n.remove());
  const deco = decorationById(decorationId);
  el.classList.toggle("has-decoration", Boolean(deco));
  if (!deco) return;
  const img = document.createElement("img");
  img.className = "avatar-decoration";
  img.src = deco.url;
  img.alt = ""; img.draggable = false; img.loading = "lazy";
  img.setAttribute("aria-hidden", "true");
  if (deco.scale) img.style.setProperty("--deco-scale", deco.scale); // حجم خاص بهذا الإطار
  el.append(img);
}
// يعيد رسم كل الصور المعروضة بعد إضافة/حذف/تغيير إطار
function refreshAllDecorations() {
  document.querySelectorAll("[data-deco-key]").forEach(el => applyAvatarDecoration(el, el.dataset.decoKey));
}

// ===== الشارات: يختارها المستخدم من إعدادات البروفايل (حتى 6) وتظهر في بطاقته =====
const BADGES = {
  gamer:    { icon: "🎮", label: "لاعب",          color: "#6366f1" },
  artist:   { icon: "🎨", label: "فنان",          color: "#ec4899" },
  music:    { icon: "🎧", label: "عاشق موسيقى",   color: "#8b5cf6" },
  reader:   { icon: "📚", label: "قارئ",          color: "#b45309" },
  coder:    { icon: "💻", label: "مبرمج",         color: "#0ea5e9" },
  anime:    { icon: "🌸", label: "أنمي",          color: "#f472b6" },
  night:    { icon: "🌙", label: "سهران",         color: "#4f46e5" },
  star:     { icon: "⭐", label: "نجم",           color: "#eab308" },
  fire:     { icon: "🔥", label: "متحمس",         color: "#f97316" },
  diamond:  { icon: "💎", label: "مميز",          color: "#06b6d4" },
  crown:    { icon: "👑", label: "ملكي",          color: "#d97706" },
  cat:      { icon: "🐱", label: "محب القطط",     color: "#f59e0b" },
  dog:      { icon: "🐶", label: "محب الكلاب",    color: "#a16207" },
  lightning:{ icon: "⚡", label: "سريع",          color: "#facc15" },
  shield:   { icon: "🛡️", label: "حامي",          color: "#2563eb" },
  heart:    { icon: "💖", label: "رومانسي",       color: "#e11d48" },
  movie:    { icon: "🎬", label: "سينمائي",       color: "#7c3aed" },
  sport:    { icon: "⚽", label: "رياضي",         color: "#16a34a" },
  travel:   { icon: "✈️", label: "مسافر",         color: "#0284c7" },
  photo:    { icon: "📷", label: "مصوّر",         color: "#64748b" },
  food:     { icon: "🍕", label: "عاشق الطعام",   color: "#ea580c" },
  coffee:   { icon: "☕", label: "قهوة",          color: "#92400e" },
  rocket:   { icon: "🚀", label: "طموح",          color: "#dc2626" },
  clover:   { icon: "🍀", label: "محظوظ",         color: "#15803d" },
  ghost:    { icon: "👻", label: "غامض",          color: "#94a3b8" },
  sparkle:  { icon: "✨", label: "لامع",          color: "#c026d3" }
};
const MAX_BADGES = 6;
function userBadges(u) { return (u && Array.isArray(u.badges) ? u.badges : []).filter(k => BADGES[k]).slice(0, MAX_BADGES); }
function renderBadges(container, keys) {
  if (!container) return;
  container.replaceChildren();
  for (const k of keys) {
    const b = BADGES[k]; if (!b) continue;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "badge-chip";
    chip.style.setProperty("--b", b.color);
    chip.dataset.tip = b.label;
    chip.setAttribute("aria-label", b.label);
    chip.textContent = b.icon;
    container.appendChild(chip);
  }
}

// تلميح اسم الشارة: عند مرور الماوس (الكمبيوتر) أو عند الضغط (الهاتف)
(function badgeTips() {
  const tip = document.createElement("div");
  tip.className = "badge-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  let timer = 0, current = null;
  let lastPointer = "mouse"; // نوع آخر مؤشر استُخدم: mouse | touch | pen
  function hide() { clearTimeout(timer); tip.classList.remove("show"); current = null; }
  function show(chip, autoHide) {
    clearTimeout(timer);
    current = chip;
    tip.textContent = chip.dataset.tip;
    tip.classList.add("show");
    const r = chip.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const top = r.bottom + 8 + h > window.innerHeight ? r.top - h - 8 : r.bottom + 8;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
    if (autoHide) timer = setTimeout(hide, 2200);
  }
  const chipOf = e => e.target.closest && e.target.closest(".badge-chip");
  document.addEventListener("pointerdown", e => { lastPointer = e.pointerType || "mouse"; }, true);
  document.addEventListener("pointerover", e => {
    lastPointer = e.pointerType || lastPointer;
    const chip = chipOf(e);
    if (chip && e.pointerType === "mouse") show(chip, false);
  });
  document.addEventListener("pointerout", e => {
    if (chipOf(e) && e.pointerType === "mouse") hide();
  });
  document.addEventListener("click", e => {
    const chip = chipOf(e);
    if (!chip) return hide();
    if (lastPointer === "mouse") return; // الماوس: التلميح يظهر بالمرور
    if (current === chip) hide(); else show(chip, true);
  });
  window.addEventListener("resize", hide);
  document.addEventListener("scroll", hide, true);
})();
let pendingBadges = [];
function refreshBadgeUI() {
  renderBadges($("badgePreview"), pendingBadges);
  $("badgePickCount").textContent = pendingBadges.length + "/" + MAX_BADGES;
  const full = pendingBadges.length >= MAX_BADGES;
  document.querySelectorAll("#badgeGrid .badge-opt").forEach(btn => {
    const on = pendingBadges.includes(btn.dataset.badge);
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.disabled = full && !on;
  });
}
function buildBadgeGrid() {
  const grid = $("badgeGrid");
  if (!grid || grid.childElementCount) return;
  for (const [key, b] of Object.entries(BADGES)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "badge-opt";
    btn.dataset.badge = key;
    btn.style.setProperty("--b", b.color);
    btn.innerHTML = `<span class="badge-opt-icon"></span><span class="badge-opt-label"></span>`;
    btn.firstChild.textContent = b.icon;
    btn.lastChild.textContent = b.label;
    btn.onclick = () => {
      const i = pendingBadges.indexOf(key);
      if (i >= 0) pendingBadges.splice(i, 1);
      else if (pendingBadges.length < MAX_BADGES) pendingBadges.push(key);
      refreshBadgeUI();
    };
    grid.appendChild(btn);
  }
}
buildBadgeGrid();

// ===== ثيم البروفايل: تدرّج من لونين يختارهما المستخدم بحرية =====
const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
function themeIsValid(u) { return Boolean(u) && HEX6_RE.test(u.themeColor1 || "") && HEX6_RE.test(u.themeColor2 || ""); }
function hexLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
// يطبّق التدرّج على العنصر ويختار لون نص (فاتح/داكن) يُقرأ فوقه تلقائياً
function applyProfileTheme(el, user) {
  if (!el) return;
  if (!themeIsValid(user)) {
    el.classList.remove("has-profile-theme", "pt-dark");
    el.style.removeProperty("--pt-bg");
    el.style.removeProperty("--pt-bg-v");
    return;
  }
  el.style.setProperty("--pt-bg", `linear-gradient(135deg, ${user.themeColor1}, ${user.themeColor2})`);
  el.style.setProperty("--pt-bg-v", `linear-gradient(180deg, ${user.themeColor1}, ${user.themeColor2})`);
  const lum = (hexLuminance(user.themeColor1) + hexLuminance(user.themeColor2)) / 2;
  el.classList.add("has-profile-theme");
  el.classList.toggle("pt-dark", lum > 0.4); // نص داكن فقط عندما تكون الخلفية فاتحة بوضوح، وإلا نص أبيض
}

function renderAvatar(el, user) {
  if (!el || !user) return;
  if (user.avatarUrl) {
    el.style.backgroundImage = `url('${user.avatarUrl}')`;
    el.textContent = "";
  } else {
    el.style.backgroundImage = "";
    el.textContent = (user.displayName || user.username || "?").slice(0, 1).toUpperCase();
  }
  applyAvatarDecoration(el, user.avatarDecoration);
}

// ===== لون وخط الاسم =====
const NAME_FONTS = {
  cairo:   { label: "Cairo",       css: "'Cairo', sans-serif" },
  amiri:   { label: "Amiri",       css: "'Amiri', serif" },
  lalezar: { label: "Lalezar",     css: "'Lalezar', cursive" },
  aref:    { label: "Aref Ruqaa",  css: "'Aref Ruqaa', serif" },
  reem:    { label: "Reem Kufi",   css: "'Reem Kufi', sans-serif" }
};
function applyNameStyle(el, user) {
  if (!el) return;
  const color = user && /^#[0-9a-fA-F]{6}$/.test(user.nameColor || "") ? user.nameColor : "";
  el.style.color = color;
  el.style.fontFamily = (user && NAME_FONTS[user.nameFont]) ? NAME_FONTS[user.nameFont].css : "";
}
// تحديث كل أسماء المستخدم الظاهرة حالياً في الرسائل عند تغيير لونه/خطه
function restyleUserNames(user) {
  if (!user) return;
  document.querySelectorAll(`[data-name-uid="${user.id}"]`).forEach(el => applyNameStyle(el, user));
}

function renderBanner(el, user) {
  if (!el || !user) return;
  if (user.bannerUrl) {
    el.style.backgroundImage = `url('${user.bannerUrl}')`;
  } else {
    el.style.backgroundImage = "";
  }
}

function updateStatusDot(indicatorEl, userId) {
  if (!indicatorEl) return;
  const isOnline = onlineUserIds.includes(userId);
  indicatorEl.className = "status-indicator " + (isOnline ? "online" : "offline");
}

function updateProfileUI() {
  if (!me) return;
  $("currentUser").textContent = me.displayName;
  $("dropdownDisplayName").textContent = me.displayName;
  applyNameStyle($("currentUser"), me);
  applyNameStyle($("dropdownDisplayName"), me);
  $("dropdownHandlePreview").textContent = "@" + me.username;
  
  const bioText = me.bio ? me.bio : "لا توجد سيرة ذاتية.";
  $("dropdownBioText").textContent = bioText;

  renderAvatar($("myTopAvatar"), me);
  renderAvatar($("dropdownAvatar"), me);
  renderBanner($("dropdownBanner"), me);
  applyProfileTheme($("profileMenuDropdown"), me);
  updateStatusDot($("myTopStatus"), me.id);
  updateStatusDot($("dropdownStatus"), me.id);
}

function showAuth() {
  $("authView").classList.remove("hidden");
  $("appView").classList.add("hidden");
}

function showApp() {
  $("authView").classList.add("hidden");
  $("appView").classList.remove("hidden");
}

function setMode(next) {
  mode = next;
  $("loginTab").classList.toggle("active", mode === "login");
  $("registerTab").classList.toggle("active", mode === "register");
  $("authSubmit").textContent = mode === "login" ? "تسجيل الدخول" : "إنشاء حساب";
  $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  
  if (mode === "login") {
    $("displayNameFieldWrap").classList.add("hidden");
    $("displayNameInputReg").required = false;
  } else {
    $("displayNameFieldWrap").classList.remove("hidden");
    $("displayNameInputReg").required = true;
  }
  $("authError").textContent = "";
}

$("loginTab").onclick = () => setMode("login");
$("registerTab").onclick = () => setMode("register");

$("authForm").onsubmit = async e => {
  e.preventDefault();
  $("authError").textContent = "";
  try {
    const payload = {
      username: $("username").value,
      password: $("password").value
    };
    if (mode === "register") {
      payload.displayName = $("displayNameInputReg").value;
    }
    const data = await fetch("/api/" + mode, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(async r => {
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      return d;
    });
    token = data.token;
    await boot();
  } catch (err) {
    $("authError").textContent = err.message;
  }
};

async function boot() {
  try {
    const data = await api("/api/me");
    me = data.user;
    siteAdmin = !!data.siteAdmin;
    siteOwner = !!data.siteOwner;
    syncSiteAdminBtn();
    updateProfileUI();
    setCoinState(data.coinState);
    showApp();
    loadThemes();
    await loadSiteAssets();
    loadFavorites(); // المفضلة (GIF / إيموجي / ملصقات)
    await loadFriendsAndRequests();
    await loadGroups();
    await loadAchievements();

    if (socket) socket.disconnect();
    socket = io({ auth: { token } });
    if (window.DismodCalls) window.DismodCalls.attach(socket);

    socket.on("presence-update", ids => {
      onlineUserIds = ids; renderGroupMembers();
      updateProfileUI();
      loadFriendsAndRequests();
      if (activeFriend) {
        updateStatusDot($("chatStatusIndicator"), activeFriend.id);
      }
    });

    socket.on("friend-update", () => { loadFriendsAndRequests(); });
    socket.on("site-assets-updated", () => { loadSiteAssets(); });
    socket.on("achievements-updated", () => { loadAchievements(); });
    // العملات: تُحدَّث الشارة فوراً، ويظهر إشعار صغير عند الحصول على مكافأة الرسائل
    socket.on("coins-updated", st => {
      setCoinState(st);
      if (st && st.earned > 0) miniToast(`🪙 +${st.earned} coins for your messages`, 2200);
    });
    socket.on("themes-updated", loadThemes);
    socket.on("shop-updated", () => { if (shopOpen()) loadShop(); if (shopAdminOpen()) loadAdminShop(false); });
    // تغيّرت صلاحية المشرف لهذا الحساب (إضافة/إزالة من القائمة المخفية)
    socket.on("admin-status-changed", async () => {
      try {
        const d = await api("/api/me");
        siteAdmin = !!d.siteAdmin; siteOwner = !!d.siteOwner; syncSiteAdminBtn();
        await loadThemes(); // الثيمات تُفتح أو تُقفل فوراً حسب الصلاحية
        if (!siteAdmin && siteAdminOpen()) closeSiteAdmin();
        else if (siteAdminOpen()) { if (siteAdminTab === "admins" && !siteOwner) siteAdminTab = "stickers"; renderSiteAdmin(); }
      } catch (_) {}
    });
    socket.on("group-updated", group => {
      const i=chatGroups.findIndex(g=>g.id===group.id); if(i>=0) chatGroups[i]=group; else chatGroups.unshift(group);
      if(activeGroup?.id===group.id) { activeGroup=group; renderGroupHeader(); renderGroupEmojiPicker(); } else renderGroupEmojiPicker();
      renderSidebarList();
    });
    socket.on("group-removed", data => {
      chatGroups=chatGroups.filter(g=>Number(g.id)!==Number(data.groupId));
      if(activeGroup&&Number(activeGroup.id)===Number(data.groupId)){
        activeGroup=null;$('activeGroupChat').classList.add('hidden');$('emptyChat').classList.remove('hidden');$('workspaceShell').classList.remove('mobile-in-chat');
        moveSharedPickersToGroup(false);
      }
      renderGroupEmojiPicker();
      renderSidebarList();
      if(data.reason) console.info(data.reason);
    });
    socket.on("group-message", msg => {
      loadGroups();
      if(activeGroup?.id===msg.groupId) appendGroupMessage(msg);
      const ping=pingsMe(msg);
      if(ping&&activeGroup?.id!==msg.groupId){ groupPings[msg.groupId]=true; renderSidebarList(); }
      if(msg.senderId!==me.id&&(ping||activeGroup?.id!==msg.groupId)) playNotificationSound();
    });
    socket.on("group-message-updated", msg => { if(activeGroup?.id===msg.groupId) replaceGroupMessage(msg); });
    socket.on("group-messages-cleared", data => { if(activeGroup?.id===data.groupId) { for (const id of data.ids) document.querySelector(`#groupMessages [data-msg-id="${id}"]`)?.remove(); refreshGroupMessageGrouping(); } });
    socket.on("group-message-deleted", data => { if(activeGroup?.id===data.groupId) { document.querySelector(`#groupMessages [data-msg-id="${data.id}"]`)?.remove(); refreshGroupMessageGrouping(); } });

    socket.on("typing", data => {
      if (!activeFriend || data.from !== activeFriend.id) return;
      setFriendTyping(!!data.typing);
    });

    socket.on("new-message", msg => {
      if (activeFriend && msg.senderId === activeFriend.id) setFriendTyping(false);
      const senderId = msg.senderId;
      const receiverId = msg.receiverId;
      const otherId = senderId === me.id ? receiverId : senderId;

      const isNote = isCallNote(msg);
      if (activeFriend && activeFriend.id === otherId) {
        appendOrUpdateMessage(msg);
      } else if (!isNote && senderId !== me.id) {
        unreadMap[senderId] = true;
      }
      if (senderId !== me.id && !isNote) {
        playNotificationSound();
      }

      loadFriendsAndRequests();
    });

    socket.on("update-message", msg => {
      if (activeFriend && (msg.senderId === activeFriend.id || msg.receiverId === activeFriend.id)) {
        appendOrUpdateMessage(msg);
      }
    });

    socket.on("delete-message", data => {
      const el = $("messages").querySelector(`[data-msg-id="${data.id}"]`);
      if (el) el.remove();
    });

    socket.on("user-updated", updatedUser => {
      if (me && me.id === updatedUser.id) {
        me = updatedUser;
        updateProfileUI();
      }
      if (typeof activeGroup !== "undefined" && activeGroup && Array.isArray(activeGroup.members)) {
        const gm = activeGroup.members.find(x => Number(x.id) === Number(updatedUser.id));
        if (gm) Object.assign(gm, updatedUser);
      }
      restyleUserNames(updatedUser);
      loadFriendsAndRequests();
      if (activeFriend && activeFriend.id === updatedUser.id) {
        activeFriend = updatedUser;
        renderAvatar($("chatAvatar"), activeFriend);
        $("chatDisplayName").textContent = activeFriend.displayName;
        applyNameStyle($("chatDisplayName"), activeFriend);
        $("chatHandlePreview").textContent = "@" + activeFriend.username;
        const statusEl = $("chatHeaderStatus");
        if (activeFriend.status) {
          statusEl.textContent = activeFriend.status;
          statusEl.classList.remove("hidden");
        } else {
          statusEl.classList.add("hidden");
        }
      }
    });

  } catch (err) {
    // نمسح الجلسة فقط إذا رفضها السيرفر (401/404)؛ أي خطأ آخر لا يجب أن يُخرج المستخدم من حسابه.
    console.error("boot error:", err);
    if (err && (err.status === 401 || err.status === 404)) {
      token = "";
      clearStoredToken();
      showAuth();
    } else if (!me) {
      showAuth();
      $("authError").textContent = "تعذر تحميل بياناتك الآن. حاول مرة أخرى.";
    }
  }
}

async function loadFriendsAndRequests() {
  const data = await api("/api/friends");
  friends = data.friends;
  incomingRequests = data.incomingRequests;
  outgoingRequests = data.outgoingRequests;
  blockedUsers = data.blocked || [];
  // إن لم يعد الشخص صديقاً (حذف/حظر من أي طرف) نغلق محادثته المفتوحة
  if (activeFriend && !activeGroup && !friends.some(f => f.id === activeFriend.id)) closeMobileChatView();

  const totalReqs = incomingRequests.length + outgoingRequests.length;
  const mobileBadge = $("mobileReqsBadge");
  if (mobileBadge) {
    if (totalReqs > 0) {
      mobileBadge.textContent = totalReqs;
      mobileBadge.classList.remove("hidden");
    } else {
      mobileBadge.classList.add("hidden");
    }
  }

  renderSidebarList();
}

function updateGroupsTabPing() {
  const tab = $("filterGroupsTab");
  if (tab) tab.classList.toggle("has-ping", Object.keys(groupPings).length > 0);
}
function renderSidebarList() {
  updateGroupsTabPing();
  // الأحدث محادثةً في الأعلى
  friends.sort((a, b) => (b.lastMessageId || 0) - (a.lastMessageId || 0));
  chatGroups.sort((a, b) => (b.lastMessageId || 0) - (a.lastMessageId || 0));
  const listEl = $("friendList");
  listEl.innerHTML = "";

  let filterRow = document.querySelector(".filter-row");
  if (filterRow) {
    const totalReqs = incomingRequests.length + outgoingRequests.length;
    filterRow.innerHTML = `
      <span class="filter ${activeTab === 'friends' ? 'active' : ''}" id="filterFriendsTab"><i class="ic ic-people" aria-hidden="true"></i><span>Friends</span><small class="nav-count">${friends.length}</small></span>
      <span class="filter ${activeTab === 'requests' ? 'active' : ''}" id="filterRequestsTab"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3 21c0-4 3-6 7-6 1.500 0 2.800.300 4 1M18 14v7M14.500 17.500h7"/></svg><span>Requests</span><small class="nav-count">${totalReqs}</small></span>
      <span class="filter ${activeTab === 'groups' ? 'active' : ''}" id="filterGroupsTab"><i class="ic ic-people" aria-hidden="true"></i><span>Groups</span><small class="nav-count">${chatGroups.length}</small></span>
    `;
    $("filterFriendsTab").onclick = () => { activeTab = "friends"; renderSidebarList(); };
    $("filterRequestsTab").onclick = () => { activeTab = "requests"; renderSidebarList(); };
    $("filterGroupsTab").onclick = () => { activeTab = "groups"; renderSidebarList(); };
  }

  if (activeTab === "groups") {
    if(!chatGroups.length){listEl.innerHTML='<div class="empty-small">No groups yet. Create your first group 👥</div>';return;}
    chatGroups.forEach(g=>{const el=document.createElement('button');el.type='button';el.className='group-list-item'+(activeGroup?.id===g.id?' selected':'');if(groupPings[g.id]){const dot=document.createElement('span');dot.className='unread-dot';el.append(dot);}const gAv=document.createElement('span');gAv.className='avatar group-list-avatar';renderGroupAvatar(gAv,g);const gInfo=document.createElement('span');gInfo.className='group-list-info';const gName=document.createElement('b');gName.textContent=g.name;const gMeta=document.createElement('small');gMeta.textContent=g.members.length+' members';gInfo.append(gName,gMeta);el.append(gAv,gInfo);el.onclick=()=>selectGroup(g);listEl.append(el);});return;
  }
  if (activeTab === "friends") {
    if (!friends.length) {
      listEl.innerHTML = '<div class="empty-small">No chats or friends yet. Add a friend! ✨</div>';
      return;
    }

    friends.forEach(f => {
      const el = document.createElement("div");
      el.className = "friend-item" + (activeFriend?.id === f.id ? " selected" : "");
      
      if (f.cardBannerUrl) {
        el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
        el.style.setProperty("--card-banner", `url('${f.cardBannerUrl}')`);
        el.classList.add("has-card-banner");
      }

      const leftDiv = document.createElement("div");
      leftDiv.className = "friend-item-left";

      const container = document.createElement("div");
      container.className = "avatar-container friend-avatar-click";
      container.title = "Click to view the profile of " + f.displayName;

      const av = document.createElement("div");
      av.className = "avatar";
      renderAvatar(av, f);

      const indicator = document.createElement("span");
      indicator.className = "status-indicator " + (onlineUserIds.includes(f.id) ? "online" : "offline");
      
      container.append(av, indicator);

      if (unreadMap[f.id]) {
        const redDot = document.createElement("span");
        redDot.className = "unread-dot";
        container.append(redDot);
      }

      container.onclick = (e) => {
        e.stopPropagation();
        openFriendProfile(f);
      };

      const meta = document.createElement("div");
      meta.className = "friend-meta";
      const name = document.createElement("b");
      name.textContent = f.displayName;
      applyNameStyle(name, f);

      const sub = document.createElement("p");
      sub.textContent = f.status ? "🏷️ " + f.status : ("@" + f.username);
      meta.append(name, sub);
      leftDiv.append(container, meta);

      el.append(leftDiv);

      el.oncontextmenu = (e) => {
        e.preventDefault();
        showFriendContextMenu(e.clientX, e.clientY, f);
      };

      el.ontouchstart = (e) => {
        friendLongPressTimer = setTimeout(() => {
          const touch = e.touches[0];
          showFriendContextMenu(touch.clientX, touch.clientY, f);
        }, 500);
      };
      el.ontouchend = () => { if (friendLongPressTimer) clearTimeout(friendLongPressTimer); };
      el.ontouchmove = () => { if (friendLongPressTimer) clearTimeout(friendLongPressTimer); };

      el.onclick = () => selectFriend(f);
      listEl.append(el);
    });
  } else {
    const totalReqs = incomingRequests.length + outgoingRequests.length;
    if (!totalReqs) {
      listEl.innerHTML = '<div class="empty-small">No pending friend requests.</div>';
      return;
    }

    if (incomingRequests.length > 0) {
      const headerIn = document.createElement("div");
      headerIn.className = "muted tiny";
      headerIn.style.padding = "6px 8px";
      headerIn.textContent = "Incoming requests (" + incomingRequests.length + ")";
      listEl.append(headerIn);

      incomingRequests.forEach(req => {
        const f = req.user;
        const el = document.createElement("div");
        el.className = "friend-item";
        if (f.cardBannerUrl) {
          el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
        el.style.setProperty("--card-banner", `url('${f.cardBannerUrl}')`);
          el.classList.add("has-card-banner");
        }

        const leftDiv = document.createElement("div");
        leftDiv.className = "friend-item-left";

        const container = document.createElement("div");
        container.className = "avatar-container friend-avatar-click";
        const av = document.createElement("div");
        av.className = "avatar";
        renderAvatar(av, f);
        container.append(av);
        container.onclick = (e) => { e.stopPropagation(); openFriendProfile(f); };

        const meta = document.createElement("div");
        meta.className = "friend-meta";
        const name = document.createElement("b");
        name.textContent = f.displayName;
        applyNameStyle(name, f);
        const sub = document.createElement("p");
        sub.textContent = "@" + f.username;
        meta.append(name, sub);
        leftDiv.append(container, meta);

        const actDiv = document.createElement("div");
        actDiv.className = "friend-req-actions";
        
        const acceptBtn = document.createElement("button");
        acceptBtn.className = "req-btn req-accept";
        acceptBtn.title = "Accept request";
        acceptBtn.textContent = "✓";
        acceptBtn.onclick = async (e) => {
          e.stopPropagation();
          try {
            await api("/api/friend-requests/" + req.requestId + "/accept", { method: "POST" });
            await loadFriendsAndRequests();
          } catch (err) { alert(err.message); }
        };

        const rejectBtn = document.createElement("button");
        rejectBtn.className = "req-btn req-reject";
        rejectBtn.title = "Decline request";
        rejectBtn.textContent = "✕";
        rejectBtn.onclick = async (e) => {
          e.stopPropagation();
          try {
            await api("/api/friend-requests/" + req.requestId + "/reject", { method: "POST" });
            await loadFriendsAndRequests();
          } catch (err) { alert(err.message); }
        };

        actDiv.append(acceptBtn, rejectBtn);
        el.append(leftDiv, actDiv);
        listEl.append(el);
      });
    }

    if (outgoingRequests.length > 0) {
      const headerOut = document.createElement("div");
      headerOut.className = "muted tiny";
      headerOut.style.padding = "10px 8px 6px";
      headerOut.textContent = "Sent requests (" + outgoingRequests.length + ")";
      listEl.append(headerOut);

      outgoingRequests.forEach(req => {
        const f = req.user;
        const el = document.createElement("div");
        el.className = "friend-item";
        if (f.cardBannerUrl) {
          el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
        el.style.setProperty("--card-banner", `url('${f.cardBannerUrl}')`);
          el.classList.add("has-card-banner");
        }

        const leftDiv = document.createElement("div");
        leftDiv.className = "friend-item-left";

        const container = document.createElement("div");
        container.className = "avatar-container friend-avatar-click";
        const av = document.createElement("div");
        av.className = "avatar";
        renderAvatar(av, f);
        container.append(av);

        const meta = document.createElement("div");
        meta.className = "friend-meta";
        const name = document.createElement("b");
        name.textContent = f.displayName;
        applyNameStyle(name, f);
        const sub = document.createElement("p");
        sub.textContent = "Waiting for approval...";
        meta.append(name, sub);
        leftDiv.append(container, meta);

        const actDiv = document.createElement("div");
        actDiv.className = "friend-req-actions";
        const cancelBtn = document.createElement("button");
        cancelBtn.className = "req-btn req-reject";
        cancelBtn.title = "Cancel request";
        cancelBtn.textContent = "✕";
        cancelBtn.onclick = async (e) => {
          e.stopPropagation();
          try {
            await api("/api/friend-requests/" + req.requestId + "/reject", { method: "POST" });
            await loadFriendsAndRequests();
          } catch (err) { alert(err.message); }
        };
        actDiv.append(cancelBtn);

        el.append(leftDiv, actDiv);
        listEl.append(el);
      });
    }
  }
}

// ===== أفعال الصداقة والحظر (تُستخدم من البروفايل وقائمة الضغط الأيمن/المطول) =====
const isFriendOf = id => friends.some(f => f.id === id);
const isBlockedUser = id => blockedUsers.some(u => u.id === id);
async function addFriendAction(user) {
  await api("/api/friend-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: user.username }) });
  await loadFriendsAndRequests();
  miniToast("Friend request sent ✓", 1800);
}
async function removeFriendAction(user) {
  if (!(await appConfirm({ title: "حذف صديق", description: `هل أنت متأكد من حذف "${user.displayName}" من أصدقائك؟`, icon: "👤", confirmText: "حذف الصديق", danger: true }))) return false;
  await api("/api/friends/" + user.id, { method: "DELETE" });
  await loadFriendsAndRequests();
  miniToast("تم حذف الصديق", 1600);
  return true;
}
async function blockUserAction(user) {
  if (!(await appConfirm({ title: "حظر مستخدم", description: `سيُحذف "${user.displayName}" من أصدقائك ولن يستطيع أي منكما إرسال طلب صداقة للآخر حتى تلغي الحظر.`, icon: "🚫", confirmText: "حظر", danger: true }))) return false;
  await api("/api/blocks/" + user.id, { method: "POST" });
  await loadFriendsAndRequests();
  miniToast("تم حظر المستخدم", 1600);
  return true;
}
async function unblockUserAction(user) {
  await api("/api/blocks/" + user.id, { method: "DELETE" });
  await loadFriendsAndRequests();
  miniToast("تم إلغاء الحظر", 1600);
  return true;
}
// فتح قائمة المستخدم بزر الفأرة الأيمن أو الضغط المطول (الجوال) على أي عنصر يمثّل مستخدماً
function bindUserMenu(el, getUser) {
  if (!el || el._userMenuBound) return;
  el._userMenuBound = true;
  let timer = null, sx = 0, sy = 0, fired = false;
  const open = (x, y) => { const u = getUser(); if (!u || !me || u.id === me.id) return false; showFriendContextMenu(x, y, u); return true; };
  el.addEventListener("contextmenu", e => { if (open(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); } });
  el.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) return;
    fired = false; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    clearTimeout(timer);
    timer = setTimeout(() => { if (open(sx, sy)) { fired = true; if (navigator.vibrate) navigator.vibrate(15); } }, 500);
  }, { passive: true });
  el.addEventListener("touchmove", e => {
    const t = e.touches[0];
    if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) clearTimeout(timer);
  }, { passive: true });
  ["touchend", "touchcancel"].forEach(ev => el.addEventListener(ev, () => clearTimeout(timer), { passive: true }));
  el.addEventListener("click", e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}

function showFriendContextMenu(x, y, friend) {
  activeFriendMenuTarget = friend;
  const menu = $("friendContextMenu");
  const self = friend.id === me.id;
  const blocked = isBlockedUser(friend.id), isFr = isFriendOf(friend.id);
  const incoming = incomingRequests.some(r => r.user && r.user.id === friend.id);
  const outgoing = outgoingRequests.some(r => r.user && r.user.id === friend.id);
  $("friendCtxAddBtn").classList.toggle("hidden", self || blocked || isFr || outgoing);
  $("friendCtxAddBtn").textContent = incoming ? "✅ قبول طلب الصداقة" : "➕ إضافة صديق";
  $("friendCtxRemoveBtn").classList.toggle("hidden", !isFr);
  $("friendCtxBlockBtn").classList.toggle("hidden", self);
  $("friendCtxBlockBtn").textContent = blocked ? "🔓 إلغاء الحظر" : "🚫 حظر";
  // المنشن متاح فقط لمن هو مشارك في المحادثة المفتوحة
  $("friendCtxMentionBtn").classList.toggle("hidden", self || !friend.username || !mentionParticipants().some(u => u.id === friend.id));
  menu.classList.remove("hidden");
  const vw = window.innerWidth, vh = window.innerHeight;
  menu.style.left = Math.max(8, Math.min(x, vw - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, vh - menu.offsetHeight - 8)) + "px";
}

$("friendCtxProfileBtn").onclick = () => {
  $("friendContextMenu").classList.add("hidden");
  if (activeFriendMenuTarget) {
    openFriendProfile(activeFriendMenuTarget);
  }
};

// يكتب @username في مربع الكتابة بمكان المؤشر دون إرسال
$("friendCtxMentionBtn").onclick = e => {
  e.stopPropagation();
  $("friendContextMenu").classList.add("hidden");
  const u = activeFriendMenuTarget, input = activeComposerInput();
  if (!u?.username || !input) return;
  let before = input.value;
  if (input._lastRange && input.contains(input._lastRange.startContainer)) {
    const range = document.createRange();
    range.selectNodeContents(input);
    range.setEnd(input._lastRange.startContainer, input._lastRange.startOffset);
    before = range.toString().replace(/\u200b/g, "");
  }
  insertIntoComposer(input, `${before && !/\s$/.test(before) ? " " : ""}@${u.username} `);
};

const ctxRun = fn => async () => {
  $("friendContextMenu").classList.add("hidden");
  const u = activeFriendMenuTarget;
  if (!u) return;
  try { await fn(u); } catch (err) { alert(err.message); }
};
$("friendCtxAddBtn").onclick = ctxRun(async u => {
  const incoming = incomingRequests.find(r => r.user && r.user.id === u.id);
  if (incoming) { await api("/api/friend-requests/" + incoming.requestId + "/accept", { method: "POST" }); await loadFriendsAndRequests(); miniToast("تمت إضافة الصديق ✓", 1600); }
  else await addFriendAction(u);
});
$("friendCtxRemoveBtn").onclick = ctxRun(removeFriendAction);
$("friendCtxBlockBtn").onclick = ctxRun(u => isBlockedUser(u.id) ? unblockUserAction(u) : blockUserAction(u));

function formatProfileDate(raw) {
  if (!raw) return "—";
  const d = new Date(String(raw).includes("T") ? raw : String(raw).replace(" ", "T") + "Z");
  if (isNaN(d)) return "—";
  try { return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
  catch { return d.toISOString().slice(0, 10); }
}

let profileReqId = 0;
function renderProfileMutuals(list) {
  const box = $("pfMutualList");
  box.replaceChildren();
  $("pfMutualCount").textContent = String(list.length);
  if (!list.length) {
    const empty = document.createElement("p");
    empty.className = "pf-empty";
    empty.textContent = "لا يوجد أصدقاء مشتركون بعد.";
    box.appendChild(empty);
    return;
  }
  for (const u of list) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "pf-mutual";
    item.title = u.displayName;
    const wrap = document.createElement("div");
    wrap.className = "avatar-container";
    const av = document.createElement("div");
    av.className = "avatar avatar-md";
    renderAvatar(av, u);
    const dot = document.createElement("span");
    dot.className = "status-indicator " + (onlineUserIds.includes(u.id) ? "online" : "offline");
    wrap.append(av, dot);
    const nm = document.createElement("span");
    nm.className = "pf-mutual-name";
    nm.textContent = u.displayName;
    applyNameStyle(nm, u);
    item.append(wrap, nm);
    item.onclick = () => openFriendProfile(u);
    box.appendChild(item);
  }
}

// أزرار البروفايل: بدء المحادثة (للأصدقاء) / تعديل البروفايل (حسابي) / إضافة صديق (لغير الأصدقاء) مع حالة الطلب
function setupProfileActions(friend) {
  const msgBtn = $("friendProfileMessageBtn"), addBtn = $("friendProfileAddBtn");
  const more = $("friendProfileMoreActions"), rmBtn = $("friendProfileRemoveBtn"), blkBtn = $("friendProfileBlockBtn");
  const close = () => $("friendProfileModal").classList.add("hidden");
  const refresh = () => setupProfileActions(friend);
  const guard = (btn, fn) => async () => {
    btn.disabled = true;
    try { await fn(); } catch (err) { alert(err.message); }
    btn.disabled = false;
    refresh();
  };
  msgBtn.disabled = false; msgBtn.classList.remove("hidden");
  addBtn.classList.add("hidden"); addBtn.disabled = false; addBtn.onclick = null;
  more.classList.add("hidden");

  if (friend.id === me.id) {
    msgBtn.textContent = "✏️ تعديل البروفايل";
    msgBtn.onclick = () => { close(); openEditProfileModal(); };
    return;
  }

  const blocked = isBlockedUser(friend.id), isFr = isFriendOf(friend.id);
  more.classList.remove("hidden");
  blkBtn.disabled = false;
  blkBtn.textContent = blocked ? "🔓 إلغاء الحظر" : "🚫 حظر";
  blkBtn.onclick = guard(blkBtn, () => blocked ? unblockUserAction(friend) : blockUserAction(friend));
  rmBtn.classList.toggle("hidden", !isFr || blocked);
  rmBtn.disabled = false;
  rmBtn.onclick = guard(rmBtn, () => removeFriendAction(friend));

  if (blocked) { msgBtn.classList.add("hidden"); return; }
  if (isFr) {
    msgBtn.textContent = "💬 بدء المحادثة";
    msgBtn.onclick = () => { close(); selectFriend(friend); };
    return;
  }

  // ليس صديقاً: لا يمكن مراسلته، فيظهر زر إضافة صديق حسب حالة الطلب
  msgBtn.classList.add("hidden");
  addBtn.classList.remove("hidden");
  const incoming = incomingRequests.find(r => r.user && r.user.id === friend.id);
  const outgoing = outgoingRequests.find(r => r.user && r.user.id === friend.id);
  if (incoming) {
    addBtn.textContent = "✅ قبول طلب الصداقة";
    addBtn.onclick = guard(addBtn, async () => { await api("/api/friend-requests/" + incoming.requestId + "/accept", { method: "POST" }); await loadFriendsAndRequests(); });
  } else if (outgoing) {
    addBtn.textContent = "⏳ إلغاء طلب الصداقة";
    addBtn.onclick = guard(addBtn, async () => { await api("/api/friend-requests/" + outgoing.requestId + "/reject", { method: "POST" }); await loadFriendsAndRequests(); });
  } else {
    addBtn.textContent = "➕ إضافة صديق";
    addBtn.onclick = guard(addBtn, () => addFriendAction(friend));
  }
}

function openFriendProfile(friend) {
  const reqId = ++profileReqId;
  const card = document.querySelector("#friendProfileModal .friend-profile-card");
  renderAvatar($("friendProfileAvatar"), friend);
  renderBanner($("friendProfileBanner"), friend);
  applyProfileTheme(card, friend);
  $("friendProfileDisplayName").textContent = friend.displayName;
  applyNameStyle($("friendProfileDisplayName"), friend);
  $("friendProfileHandle").textContent = "@" + friend.username;
  renderBadges($("friendProfileBadges"), userBadges(friend));
  $("friendProfileBio").textContent = friend.bio ? friend.bio : "لا توجد سيرة ذاتية.";
  $("friendProfileBio").classList.toggle("is-empty", !friend.bio);
  $("pfMemberSince").textContent = formatProfileDate(friend.createdAt);
  $("pfFriendsSinceBox").classList.add("hidden");
  $("pfMutualSection").classList.add("hidden");

  const isOnline = onlineUserIds.includes(friend.id);
  $("friendProfileStatusIndicator").className = "status-indicator " + (isOnline ? "online" : "offline");
  $("friendProfileStatusText").textContent = isOnline ? "متصل الآن" : "غير متصل";

  const statusBadge = $("friendProfileStatusBadge");
  if (friend.status) {
    statusBadge.textContent = "🏷️ " + friend.status;
    statusBadge.classList.remove("hidden");
  } else {
    statusBadge.classList.add("hidden");
  }

  setupProfileActions(friend);

  const copyBtn = $("friendProfileCopyBtn");
  copyBtn.classList.toggle("hidden", friend.id === me.id);
  copyBtn.onclick = async () => {
    try { await navigator.clipboard.writeText(friend.username); copyBtn.textContent = "✅"; }
    catch { copyBtn.textContent = "⚠️"; }
    setTimeout(() => { copyBtn.textContent = "📋"; }, 1200);
  };

  $("friendProfileModal").classList.remove("hidden");

  // بيانات كاملة من الخادم: تاريخ الصداقة والأصدقاء المشتركون (للأصدقاء فقط). تعمل أيضاً مع النسخ الجزئية من المحادثات/المجموعات.
  api("/api/users/" + friend.id + "/profile").then(data => {
    if (reqId !== profileReqId || !data || !data.user) return;
    const u = data.user;
    renderAvatar($("friendProfileAvatar"), u);
    renderBanner($("friendProfileBanner"), u);
    applyProfileTheme(card, u);
    $("friendProfileDisplayName").textContent = u.displayName;
    applyNameStyle($("friendProfileDisplayName"), u);
    $("friendProfileHandle").textContent = "@" + u.username;
    renderBadges($("friendProfileBadges"), userBadges(u));
    $("friendProfileBio").textContent = u.bio ? u.bio : "لا توجد سيرة ذاتية.";
    $("friendProfileBio").classList.toggle("is-empty", !u.bio);
    $("pfMemberSince").textContent = formatProfileDate(u.createdAt);
    if (u.status) { statusBadge.textContent = "🏷️ " + u.status; statusBadge.classList.remove("hidden"); }
    else statusBadge.classList.add("hidden");
    if (data.isFriend) {
      $("pfFriendsSince").textContent = formatProfileDate(data.friendsSince);
      $("pfFriendsSinceBox").classList.remove("hidden");
      renderProfileMutuals(data.mutualFriends || []);
      $("pfMutualSection").classList.remove("hidden");
    }
  }).catch(() => {});
}

$("chatAvatar").classList.add("message-avatar-click");
$("chatAvatar").onclick = () => { if (activeFriend) openFriendProfile(activeFriend); };
bindUserMenu($("chatAvatar"), () => activeFriend);
bindUserMenu(document.querySelector("#activeChat .chat-head-info"), () => activeFriend);

$("closeFriendProfileModal").onclick = () => $("friendProfileModal").classList.add("hidden");
$("friendProfileModal").onclick = e => {
  if (e.target === $("friendProfileModal")) {
    $("friendProfileModal").classList.add("hidden");
  }
};

function openMobileChatView() {
  if (window.innerWidth <= 768) {
    $("workspaceShell").classList.add("mobile-in-chat");
  }
}

let lastMobileChat = null; // آخر محادثة، للعودة إليها بالسحب
function closeMobileChatView() {
  if (activeGroup || activeFriend) lastMobileChat = { group: !!activeGroup, id: Number((activeGroup || activeFriend).id) };
  $("workspaceShell").classList.remove("mobile-in-chat");
  if (activeGroup) { activeGroup = null; groupReplyingTo = null; $("groupReplyPreview")?.classList.add("hidden"); moveSharedPickersToGroup(false); renderSidebarList(); }
  stopMyTyping(); setFriendTyping(false); activeFriend = null;
  $("activeChat").classList.add("hidden");
  $("activeGroupChat").classList.add("hidden");
  $("emptyChat").classList.remove("hidden");
}

$("mobileBackBtn").onclick = () => {
  closeMobileChatView();
};
$("groupBackBtn").onclick = () => {
  closeMobileChatView();
};

async function selectFriend(friend) {
  stopMyTyping();
  setFriendTyping(false);
  activeFriend = friend;
  activeGroup = null;
  moveSharedPickersToGroup(false);
  renderGroupEmojiPicker();
  
  if (unreadMap[friend.id]) {
    delete unreadMap[friend.id];
  }

  $("emptyChat").classList.add("hidden");
  $("activeChat").classList.remove("hidden");
  $("activeGroupChat").classList.add("hidden");
  activeGroup = null;
  $("chatDisplayName").textContent = friend.displayName;
  applyNameStyle($("chatDisplayName"), friend);
  $("chatHandlePreview").textContent = "@" + friend.username;
  
  const statusEl = $("chatHeaderStatus");
  if (friend.status) {
    statusEl.textContent = friend.status;
    statusEl.classList.remove("hidden");
  } else {
    statusEl.classList.add("hidden");
  }

  renderAvatar($("chatAvatar"), friend);
  updateStatusDot($("chatStatusIndicator"), friend.id);

  openMobileChatView();
  await Promise.all([loadMessages(friend.id), loadFriendsAndRequests()]);
}

function appendOrUpdateMessage(m) {
  const box = $("messages");
  let existing = box.querySelector(`[data-msg-id="${m.id}"]`); // داخل الخاص فقط: أرقام رسائل القروب قد تتطابق
  const node = decorateMentions(renderMessageNode(m), m.senderId);
  if (existing) {
    existing.replaceWith(node);
  } else {
    box.append(node);
  }
  refreshMessageGrouping();
  box.scrollTop = box.scrollHeight;
}

const CALL_NOTE_MARK = "\u2063\u2063";
function isCallNote(m) { return !!(m && typeof m.body === "string" && m.body.startsWith(CALL_NOTE_MARK)); }

function renderMessageNode(m) {
  if (isCallNote(m)) { // رسالة نظام: انضمام/مغادرة مكالمة
    const note = document.createElement("div");
    note.className = "message-row call-note";
    note.setAttribute("data-msg-id", m.id);
    note.dataset.senderId = "sys";
    note.dataset.createdAt = m.createdAt;
    const txt = document.createElement("div");
    txt.className = "call-note-text";
    txt.textContent = m.body.slice(CALL_NOTE_MARK.length);
    const tm = document.createElement("span");
    tm.className = "call-note-time";
    try { const d = new Date(String(m.createdAt).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(m.createdAt)) ? "" : "Z")); tm.textContent = d.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }); } catch (e) {}
    txt.appendChild(tm);
    note.appendChild(txt);
    return note;
  }
  const isMine = m.senderId === me.id;
  const row = document.createElement("div");
  row.className = "message-row" + (isMine ? " mine" : "");
  row._msg = m;
  row.setAttribute("data-msg-id", m.id);
  row.dataset.senderId = m.senderId;
  row.dataset.createdAt = m.createdAt;

  const container = document.createElement("div");
  container.className = "avatar-container";

  const av = document.createElement("div");
  av.className = "avatar message-avatar";
  const userForAvatar = isMine ? me : (activeFriend || { id: m.senderId, displayName: m.senderDisplayName, username: m.senderUsername, avatarUrl: m.senderAvatar, avatarDecoration: m.senderDecoration, themeColor1: m.senderThemeColor1, themeColor2: m.senderThemeColor2 });
  renderAvatar(av, userForAvatar);

  const indicator = document.createElement("span");
  indicator.className = "status-indicator " + (onlineUserIds.includes(userForAvatar.id) ? "online" : "offline");
  container.append(av, indicator, buildHoverTime(m.createdAt));
  container.classList.add("message-avatar-click");
  bindUserMenu(container, () => userForAvatar);
  container.title = "عرض البروفايل";
  container.onclick = e => { e.stopPropagation(); openFriendProfile(userForAvatar); };

  const node = document.createElement("div");
  node.className = "message";

  const author = document.createElement("div");
  author.className = "message-author";
  const authorName = document.createElement("strong");
  authorName.textContent = isMine ? (me.displayName || me.username || "You") : (m.senderDisplayName || m.senderUsername || "مستخدم");
  authorName.dataset.nameUid = m.senderId;
  if (activeGroup?.members?.some(u => u.isBot && u.id === m.senderId)) authorName.dataset.bot = "1";
  applyNameStyle(authorName, isMine ? me : { nameColor: m.senderNameColor, nameFont: m.senderNameFont });
  const authorTime = document.createElement("time");
  authorTime.textContent = new Date(m.createdAt + "Z").toLocaleString("en-US", { hour: "2-digit", minute: "2-digit" });
  author.append(authorName, authorTime);
  node.append(author);

  if (m.replyToId && m.replyBody) {
    const quoteEl = document.createElement("div");
    quoteEl.className = "message-quote";
    const qSender = document.createElement("b");
    qSender.textContent = m.replySenderName || "مستخدم";
    const qText = document.createElement("p");
    qText.textContent = plainEmojiText(m.replyBody);
    quoteEl.append(qSender, qText);
    makeQuoteJumpable(quoteEl, m.replyToId, false);
    node.append(quoteEl);
  } else if (m.replyToId) {
    const quoteEl = document.createElement("div");
    quoteEl.className = "message-quote";
    const qSender = document.createElement("b");
    qSender.textContent = m.replySenderName || "مستخدم";
    const qText = document.createElement("p");
    qText.textContent = "[مرفق]";
    quoteEl.append(qSender, qText);
    makeQuoteJumpable(quoteEl, m.replyToId, false);
    node.append(quoteEl);
  }

  // عرض المرفقات المتعددة (صور أو فيديوهات) بشبكة أنيقة (Grid)
  if (m.attachments && m.attachments.length > 0) {
    const gallery = document.createElement("div");
    gallery.className = "message-gallery count-" + Math.min(m.attachments.length, 4);

    m.attachments.forEach(att => {
      if (att.fileType === "video") {
        const video = document.createElement("video");
        video.src = att.filePath;
        video.controls = true;
        video.className = "message-video-item";
        video.preload = "metadata";
        gallery.append(video);
      } else {
        const img = document.createElement("img");
        img.src = att.filePath;
        img.alt = "صورة مرفقة";
        img.loading = "lazy";
        img.onclick = (e) => {
          e.stopPropagation();
          openImagePreview(att.filePath);
        };
        gallery.append(img);
      }
    });
    node.append(gallery);
  }

  if (m.body && hasStickerToken(m.body)) {
    node.append(buildRichBodyEl(m.body));
  } else if (m.body) {
    const trimmedBody = m.body.trim();
    const isImageUrl = /^(?:https?:\/\/.+|\/(?:site|group)-stickers\/[\w.-]+)\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i.test(trimmedBody);

    if (isImageUrl && isStickerUrl(trimmedBody)) {
      node.append(buildStickerEl(trimmedBody));
    } else if (isImageUrl) {
      const gallery = document.createElement("div");
      gallery.className = "message-gallery count-1";
      const img = document.createElement("img");
      img.src = trimmedBody;
      img.alt = "صورة متحركة GIF";
      img.loading = "lazy";
      img.onclick = (e) => {
        e.stopPropagation();
        openImagePreview(trimmedBody);
      };
      gallery.append(img);
      node.append(gallery);
    } else {
      const p = document.createElement("p");
      appendTextWithGroupEmoji(p, m.body);
      node.append(p);
    }
  }

  const footer = document.createElement("div");
  footer.className = "message-footer";

  if (Number(m.edited) === 1) {
    const editTag = document.createElement("span");
    editTag.className = "edited-tag";
    editTag.textContent = "(معدلة)";
    footer.append(editTag);
  }

  if (footer.children.length) node.append(footer);

  const reactionBar = document.createElement("div");
  reactionBar.className = "message-reactions";
  (m.reactions || []).forEach(reaction => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "reaction-chip" + (reaction.userIds.includes(me.id) ? " reacted" : "");
    chip.append(reactionGlyph(reaction.emoji), ` ${reaction.count}`);
    chip.title = "إضافة أو إزالة التفاعل";
    chip.onclick = async e => {
      e.stopPropagation();
      await toggleMessageReaction(m.id, reaction.emoji);
    };
    reactionBar.append(chip);
  });
  if (reactionBar.children.length) node.append(reactionBar);

  // الجوال: الضغط المطوّل يُظهر أزرار التفاعل (انظر attachMessageToolbar)، والقائمة الكاملة عبر زر ⋯
  node.oncontextmenu = e => {
    e.preventDefault();
    if (isTouchDevice()) return;
    showContextMenu(e.clientX, e.clientY, m);
  };

  row.append(container, node);
  attachMessageToolbar(row, m, false);
  return row;
}

async function toggleMessageReaction(messageId, emoji, groupId = null) {
  try {
    await api(groupId ? `/api/groups/${groupId}/messages/${messageId}/reactions` : `/api/messages/${messageId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji })
    });
  } catch (err) { console.error(err); }
}

// ----- الرياكشن: إيموجيات الموقع، ومعها إيموجيات القروب داخل القروب فقط (تُقرأ عند الفتح فتظهر المضافة حديثاً) -----
function reactionSources(groupId) {
  const site = (siteAssets.emojis || []).map(e => ({ value: e.url || e.char, name: e.name })).filter(e => e.value);
  const sources = groupEmojiSources().map(s => ({ title: s.group.name, current: Number(s.group.id) === Number(groupId), items: s.emojis.map(e => ({ value: e.url, name: e.name })) }));
  return [
    ...sources.filter(s => s.current),
    { title: "إيموجيات الموقع", items: site },
    ...sources.filter(s => !s.current)
  ].filter(s => s.items.length);
}
function reactionName(value) {
  const all = [...(siteAssets.emojis || []), ...groupEmojiSources().flatMap(s => s.emojis)];
  return all.find(e => (e.url || e.char) === value)?.name || "";
}
function reactionGlyph(value) {
  if (!/^\/(site-emojis|api\/groups)\//.test(value)) return document.createTextNode(value);
  const img = document.createElement("img");
  img.className = "reaction-emoji"; img.alt = reactionName(value) || "emoji"; img.draggable = false;
  loadPrivateEmoji(img, value, () => img.replaceWith(document.createTextNode("▫️")));
  return img;
}
// آخر الإيموجيات المستخدمة أولاً، لأزرار التفاعل السريع
const RECENT_REACTIONS_KEY = "dismod_recent_reactions";
function recentReactions() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_REACTIONS_KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function rememberReaction(value) {
  try { localStorage.setItem(RECENT_REACTIONS_KEY, JSON.stringify([value, ...recentReactions().filter(v => v !== value)].slice(0, 12))); } catch (e) {}
}
function quickReactions(groupId) {
  const all = reactionSources(groupId).flatMap(s => s.items.map(i => i.value));
  return [...new Set([...recentReactions().filter(v => all.includes(v)), ...all])].slice(0, 3);
}

function showReactionPicker(messageId, anchor, groupId = null) {
  document.querySelector(".reaction-picker")?.remove();
  const anchorRect = anchor.getBoundingClientRect();
  const picker = document.createElement("div");
  picker.className = "reaction-picker";
  const search = document.createElement("input");
  search.type = "search"; search.placeholder = "ابحث عن إيموجي..."; search.autocomplete = "off";
  const list = document.createElement("div"); list.className = "reaction-picker-list";
  picker.append(search, list);
  const render = () => {
    const q = search.value.trim().toLowerCase();
    list.textContent = "";
    reactionSources(groupId).forEach(source => {
      const items = source.items.filter(i => !q || String(i.name).toLowerCase().includes(q) || i.value === q);
      if (!items.length) return;
      const title = document.createElement("div"); title.className = "reaction-picker-title"; title.textContent = source.title;
      const grid = document.createElement("div"); grid.className = "reaction-picker-grid";
      items.forEach(item => {
        const button = document.createElement("button");
        button.type = "button"; button.title = item.name;
        button.append(reactionGlyph(item.value));
        button.onclick = async () => { picker.remove(); rememberReaction(item.value); await toggleMessageReaction(messageId, item.value, groupId); };
        grid.append(button);
      });
      list.append(title, grid);
    });
    if (!list.children.length) list.textContent = "لا توجد إيموجيات.";
  };
  search.oninput = render;
  search.onkeydown = e => { e.stopPropagation(); if (e.key === "Escape") picker.remove(); };
  render();
  document.body.append(picker);
  const w = picker.offsetWidth, h = picker.offsetHeight;
  picker.style.left = `${Math.max(8, Math.min(anchorRect.left, window.innerWidth - w - 8))}px`;
  const above = anchorRect.top - h - 6;
  picker.style.top = `${Math.max(8, above >= 8 ? above : Math.min(anchorRect.bottom + 6, window.innerHeight - h - 8))}px`;
  setTimeout(() => {
    const close = e => {
      if (!picker.contains(e.target)) { picker.remove(); document.removeEventListener("pointerdown", close); }
    };
    document.addEventListener("pointerdown", close);
  }, 0);
}

function miniToast(text, ms = 2600) {
  const el = document.createElement("div");
  el.className = "mini-toast"; el.textContent = text;
  document.body.append(el);
  const timer = setTimeout(() => el.remove(), ms);
  el.remove = (orig => function () { clearTimeout(timer); orig.call(el); })(el.remove);
  return el;
}
// نسخ نص الرسالة إلى الحافظة (مع بديل للمتصفحات/الاتصالات غير الآمنة)
async function writeToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
  }
  const ta = document.createElement("textarea");
  ta.value = text; ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
  document.body.append(ta);
  ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) {}
  ta.remove();
  return ok;
}
async function copyMessage(m) {
  let text = "";
  if (m.body && isStickerUrl(m.body)) text = new URL(m.body, location.origin).href;
  else text = String(m.body ?? "").replace(/<s:([^>\s]+)>/g, (_x, u) => new URL(u, location.origin).href).replace(/<:([^:\n]+):(?:\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>/g, ":$1:");
  if (!text.trim() && m.attachments?.length) {
    text = m.attachments.map(a => new URL(a.filePath, location.origin).href).join("\n");
  }
  if (!text.trim()) { miniToast("لا يوجد نص لنسخه"); return; }
  miniToast(await writeToClipboard(text) ? "تم نسخ الرسالة ✓" : "تعذّر النسخ", 1800);
}
// ملصقات: تُرسل كرابط صورة، ونتعرف عليها من قائمة الملصقات لنعرضها كما في ديسكورد (صورة صغيرة بدون إطار).
let _stickerUrlSet = null;
function isStickerUrl(url) {
  const u = String(url || "").trim();
  if (u.startsWith("/site-stickers/") || u.startsWith("/group-stickers/")) return true;
  if (!_stickerUrlSet) _stickerUrlSet = new Set([...document.querySelectorAll(".sticker-item")].map(i => i.dataset.url).filter(Boolean));
  return _stickerUrlSet.has(u);
}
const STICKER_TOKEN_SPLIT = /(<s:[^>\s]+>)/g;
function hasStickerToken(body) { return /<s:[^>\s]+>/.test(String(body ?? "")); }
// رسالة فيها ملصق أو أكثر (مع نص/إيموجي): الملصقات المتتالية تظهر في صف واحد
// القفز إلى الرسالة التي تم الرد عليها وإبرازها لحظياً
function jumpToMessage(id, isGroup) {
  const box = $(isGroup ? "groupMessages" : "messages");
  const el = box && box.querySelector(`[data-msg-id="${id}"]`);
  if (!el) { miniToast("الرسالة الأصلية غير موجودة (ربما حُذفت)", 2400); return; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("msg-jump-highlight"); void el.offsetWidth; el.classList.add("msg-jump-highlight");
  setTimeout(() => el.classList.remove("msg-jump-highlight"), 2200);
}
function makeQuoteJumpable(quoteEl, replyToId, isGroup) {
  quoteEl.classList.add("jumpable");
  quoteEl.title = "الانتقال إلى الرسالة الأصلية";
  quoteEl.onclick = e => { e.stopPropagation(); jumpToMessage(replyToId, isGroup); };
}
function buildRichBodyEl(body) {
  const wrap = document.createElement("div");
  wrap.className = "message-rich";
  let row = null;
  String(body).split(STICKER_TOKEN_SPLIT).forEach(part => {
    if (!part) return;
    const hit = part.match(/^<s:([^>\s]+)>$/);
    if (hit) {
      if (!SAFE_STICKER_SRC.test(hit[1])) return;
      if (!row) { row = document.createElement("div"); row.className = "message-sticker-row"; wrap.append(row); }
      row.append(buildStickerEl(hit[1]));
    } else if (part.trim()) {
      row = null;
      const p = document.createElement("p");
      appendTextWithGroupEmoji(p, part.trim());
      wrap.append(p);
    }
  });
  wrap.querySelectorAll(".message-sticker-row").forEach(r => { if (r.children.length > 1) r.classList.add("multi"); });
  if (wrap.querySelector("p")) wrap.classList.add("has-text");
  return wrap;
}
function buildStickerEl(url) {
  const wrap = document.createElement("div");
  wrap.className = "message-sticker";
  const img = document.createElement("img");
  img.src = url; img.alt = "ملصق"; img.loading = "lazy"; img.draggable = false;
  wrap.append(img);
  return wrap;
}
// وقت الرسالة عند مرور الماوس (يظهر فقط للرسائل المتتالية من نفس الشخص، في مكان الصورة الرمزية).
function buildHoverTime(createdAt) {
  const t = document.createElement("time");
  t.className = "hover-time";
  t.textContent = new Date(createdAt + "Z").toLocaleString("en-US", { hour: "2-digit", minute: "2-digit" });
  return t;
}

// شريط أدوات التفاعل السريع الذي يظهر فوق الرسالة (على غرار ديسكورد).
function attachMessageToolbar(row, m, isGroup) {
  const groupId = isGroup && activeGroup ? activeGroup.id : null;
  const mine = Number(m.senderId) === Number(me.id);
  const bar = document.createElement("div");
  bar.className = "message-toolbar";
  const mk = (cls, text, title, handler) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls; b.textContent = text; b.title = title;
    b.onclick = e => { e.stopPropagation(); handler(b, e); };
    return b;
  };
  const useMenuAction = btnId => {
    activeContextMenuMsg = m; activeContextMenuIsGroup = isGroup;
    row.classList.remove("toolbar-open");
    $(btnId).click();
  };

  // الرد السريع: نقرتان على الكمبيوتر، أو سحب الرسالة من اليمين إلى اليسار على الجوال
  const quickReply = () => useMenuAction("ctxReplyBtn");
  row.addEventListener("dblclick", e => {
    if (isTouchDevice() || e.target.closest("a, button, img, video, .message-toolbar, .avatar-container, .message-reactions")) return;
    window.getSelection()?.removeAllRanges();
    quickReply();
  });
  let sx = 0, sy = 0, dx = 0, mode = "";
  row.addEventListener("touchstart", e => {
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0;
    mode = e.touches.length === 1 ? "wait" : "";
  }, { passive: true });
  row.addEventListener("touchmove", e => {
    if (!mode || mode === "scroll") return;
    const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
    if (mode === "wait") {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      mode = x < 0 && Math.abs(x) > Math.abs(y) * 1.5 ? "swipe" : "scroll";
      if (mode === "scroll") return;
    }
    dx = Math.max(-80, Math.min(0, x));
    row.style.transform = `translateX(${dx}px)`;
    row.classList.toggle("swipe-ready", dx <= -55);
  }, { passive: true });
  const endSwipe = e => {
    if (mode === "swipe" && dx <= -55 && e.type === "touchend") { e.preventDefault(); quickReply(); }
    mode = ""; dx = 0;
    row.style.transform = "";
    row.classList.remove("swipe-ready");
  };
  row.addEventListener("touchend", endSwipe);
  row.addEventListener("touchcancel", endSwipe);
  // تُملأ عند كل ظهور للشريط حتى تشمل الإيموجيات المضافة حديثاً
  const quick = document.createElement("span"); quick.className = "tb-quick";
  const fillQuick = () => {
    quick.textContent = "";
    quickReactions(groupId).forEach(value => {
      const b = mk("tb-emoji", "", "تفاعل " + (reactionName(value) || value), () => { row.classList.remove("toolbar-open"); rememberReaction(value); toggleMessageReaction(m.id, value, groupId); });
      b.append(reactionGlyph(value));
      quick.append(b);
    });
  };
  row.addEventListener("mouseenter", fillQuick);
  row.addEventListener("touchstart", () => { if (!row.classList.contains("toolbar-open")) fillQuick(); }, { passive: true });
  bar.append(quick);
  const sep = document.createElement("span"); sep.className = "tb-sep"; bar.append(sep);
  bar.append(mk("tb-icon", "☺", "إضافة تفاعل", b => showReactionPicker(m.id, b, groupId)));
  if (mine) bar.append(mk("tb-icon", "✏️", "تعديل الرسالة", () => useMenuAction("ctxEditBtn")));
  bar.append(mk("tb-icon", "📋", "نسخ الرسالة", () => { row.classList.remove("toolbar-open"); copyMessage(m); }));
  const gifAtt = (m.attachments || []).find(a => a.fileType !== "video" && /^\/uploads\/[\w.-]+\.gif$/i.test(a.filePath || ""));
  if (gifAtt) bar.append(mk("tb-icon", "⭐", "إضافة / إزالة هذا الـ GIF من المفضلة", async () => {
    row.classList.remove("toolbar-open");
    try {
      const r = await api("/api/favorites/gifs/toggle-attachment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filePath: gifAtt.filePath }) });
      await loadFavorites();
      miniToast(r.favorited ? "أُضيف GIF إلى المفضلة ⭐" : "أُزيل GIF من المفضلة", 1800);
    } catch (err) { alert(err.message || "تعذّر تحديث المفضلة."); }
  }));
  bar.append(mk("tb-icon", "↪", "الرد على الرسالة", () => useMenuAction("ctxReplyBtn")));
  window.DismodTranslate?.attach(row, bar, m, isGroup);
  bar.append(mk("tb-icon", "⋯", "المزيد", (b) => {
    const r = b.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, m, isGroup);
  }));
  row.append(bar);
  // على شاشات اللمس: الضغط المطوّل على الرسالة يُظهر الشريط، والضغط مرة واحدة في أي مكان آخر يُخفيه
  let lpTimer = null, lpX = 0, lpY = 0;
  const cancelLongPress = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
  row.addEventListener("touchstart", e => {
    cancelLongPress();
    if (!isTouchDevice() || e.touches.length !== 1) return;
    if (e.target.closest(".message-toolbar, .reaction-chip, video, a")) return;
    lpX = e.touches[0].clientX; lpY = e.touches[0].clientY;
    lpTimer = setTimeout(() => {
      lpTimer = null;
      document.querySelectorAll(".message-row.toolbar-open").forEach(r => { if (r !== row) r.classList.remove("toolbar-open"); });
      const box = row.parentElement;
      const nearTop = box && (row.getBoundingClientRect().top - box.getBoundingClientRect().top) < 44;
      row.classList.toggle("toolbar-inside", Boolean(nearTop));
      row.classList.add("toolbar-open");
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
    }, 450);
  }, { passive: true });
  row.addEventListener("touchmove", e => {
    if (!lpTimer) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - lpX) > 10 || Math.abs(t.clientY - lpY) > 10) cancelLongPress();
  }, { passive: true });
  row.addEventListener("touchend", cancelLongPress, { passive: true });
  row.addEventListener("touchcancel", cancelLongPress, { passive: true });
}

function isTouchDevice() { return window.matchMedia("(hover: none)").matches; }

// أي ضغطة (مرة واحدة) خارج شريط التفاعل تُخفيه
document.addEventListener("pointerdown", e => {
  if (e.target.closest(".message-toolbar")) return;
  document.querySelectorAll(".message-row.toolbar-open").forEach(r => r.classList.remove("toolbar-open"));
}, true);

function refreshMessageGrouping() {
  const rows = Array.from($("messages").querySelectorAll(".message-row"));
  let previous = null;
  rows.forEach(row => {
    const currentTime = new Date(row.dataset.createdAt + "Z").getTime();
    const previousTime = previous ? new Date(previous.dataset.createdAt + "Z").getTime() : 0;
    const sameGroup = previous &&
      previous.dataset.senderId === row.dataset.senderId &&
      currentTime - previousTime >= 0 && currentTime - previousTime <= 5 * 60 * 1000;
    row.classList.toggle("message-continuation", Boolean(sameGroup));
    previous = row;
  });
}

function openImagePreview(src) {
  $("fullPreviewImage").src = src;
  $("imagePreviewModal").classList.remove("hidden");
}

$("closeImagePreview").onclick = () => {
  $("imagePreviewModal").classList.add("hidden");
};
$("imagePreviewModal").onclick = (e) => {
  if (e.target === $("imagePreviewModal")) {
    $("imagePreviewModal").classList.add("hidden");
  }
};

function showContextMenu(x, y, message, isGroup = false) {
  activeContextMenuMsg = message;
  activeContextMenuIsGroup = isGroup;
  const menu = $("msgContextMenu");
  const isMine = message.senderId === me.id;
  $("ctxEditBtn").style.display = isMine ? "flex" : "none";
  $("ctxDeleteBtn").style.display = isMine ? "flex" : "none";

  menu.classList.remove("hidden");
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  menu.style.left = Math.min(x, vw - 170) + "px";
  menu.style.top = Math.max(8, Math.min(y, vh - 180)) + "px";
}

document.addEventListener("click", e => {
  if (!e.target.closest("#msgContextMenu")) {
    $("msgContextMenu").classList.add("hidden");
  }
  if (!e.target.closest("#friendContextMenu")) {
    $("friendContextMenu").classList.add("hidden");
  }
  if (!e.target.closest(".profile-dropdown-wrapper")) {
    $("profileMenuDropdown").classList.add("hidden");
  }
  if (!e.target.closest(".emoji-picker-wrapper")) {
    $("emojiPickerMenu").classList.add("hidden");
  }
});

$("toggleSidebarBtn").onclick = () => {
  $("workspaceShell").classList.toggle("sidebar-collapsed");
};

$("emojiToggleBtn").onclick = () => {
  $("emojiPickerMenu").classList.toggle("hidden");
  const gifMenu = $("gifPickerMenu");
  if (gifMenu) gifMenu.classList.add("hidden");
  if (!$("emojiPickerMenu").classList.contains("hidden")) {
    const si = $("emojiSearchInput");
    if (si) { si.value = ""; applyEmojiSearch(); if (window.matchMedia("(hover: hover)").matches) si.focus(); } // على اللمس لا نفتح الكيبورد تلقائياً
  }
};

// النقر على إيموجي من القائمة (تُبنى القائمة ديناميكياً من إعدادات الموقع، لذلك نستخدم تفويض الأحداث)
$("standardEmojiGrid").addEventListener("click", e => {
  const el = e.target.closest("span");
  if (!el) return;
  const input = activeComposerInput();
  const emoji = el.dataset.token || el.textContent;
  insertIntoComposer(input, emoji);
  $("emojiPickerMenu").classList.add("hidden");
});

$("openProfileMenuBtn").onclick = () => {
  $("profileMenuDropdown").classList.toggle("hidden");
  placeProfileMenu();
};
// زر إدارة الموقع في الشريط العلوي: يظهر للمشرفين فقط (غيرهم لا يرون أي أثر له). Ctrl + . يعمل أيضاً على الحاسوب.
function syncSiteAdminBtn() { const b = $("siteAdminBtn"); if (b) b.classList.toggle("hidden", !(me && siteAdmin)); }
$("siteAdminBtn").onclick = () => { if (siteAdmin) openSiteAdmin(); };

function openEditProfileModal() {
  $("profileMenuDropdown").classList.add("hidden");
  renderAvatar($("settingsAvatarPreview"), me);
  if (me.bannerUrl) {
    $("settingsBannerPreview").style.backgroundImage = `url('${me.bannerUrl}')`;
  } else {
    $("settingsBannerPreview").style.backgroundImage = "";
  }
  if (me.cardBannerUrl) {
    $("settingsCardBannerPreview").style.backgroundImage = `url('${me.cardBannerUrl}')`;
  } else {
    $("settingsCardBannerPreview").style.backgroundImage = "";
  }
  $("settingsUsernameInput").value = me.username || "";
  $("displayNameInput").value = me.displayName || "";
  pendingNameColor = me.nameColor || "";
  pendingNameFont = me.nameFont || "";
  pendingDecoration = me.avatarDecoration || "";
  pendingTheme1 = themeIsValid(me) ? me.themeColor1 : "";
  pendingTheme2 = themeIsValid(me) ? me.themeColor2 : "";
  pendingBadges = userBadges(me);
  refreshBadgeUI();
  closeDecoPicker();
  refreshDecorationUI();
  refreshThemeUI();
  refreshNameStyleUI();
  $("statusInput").value = me.status || "";
  $("bioInput").value = me.bio || "";
  $("charCount").textContent = ($("bioInput").value || "").length;
  $("profileStatus").textContent = "";
  pendingAvatarFile = null;
  pendingBannerFile = null;
  pendingCardBannerFile = null;
  $("settingsModal").classList.remove("hidden");
}

$("menuEditProfileBtn").onclick = openEditProfileModal;

// زر تسجيل الخروج داخل نافذة الإعدادات (يظهر على الجوال فقط)
$("settingsLogoutBtn").onclick = () => {
  $("settingsModal").classList.add("hidden");
  logoutUser();
};

$("menuLogoutBtn").onclick = () => {
  $("profileMenuDropdown").classList.add("hidden");
  logoutUser();
};

$("ctxCopyBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (activeContextMenuMsg) copyMessage(activeContextMenuMsg);
};

$("ctxReplyBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (!activeContextMenuMsg) return;
  if (activeContextMenuIsGroup) {
    groupReplyingTo = activeContextMenuMsg;
    $("groupReplyName").textContent = Number(activeContextMenuMsg.senderId) === Number(me.id) ? "You" : (activeContextMenuMsg.displayName || activeContextMenuMsg.username || "Member");
    $("groupReplyText").textContent = plainEmojiText(activeContextMenuMsg.body) || (activeContextMenuMsg.attachments?.length ? "[مرفق]" : "[رسالة]");
    $("groupReplyPreview").classList.remove("hidden");
    $("groupMessageInput").focus();
  } else setReplyingTo(activeContextMenuMsg);
};

function setReplyingTo(msg) {
  replyingToMessage = msg;
  const senderName = msg.senderId === me.id ? "You" : (activeFriend?.displayName || "الصديق");
  $("replyPreviewName").textContent = senderName;
  $("replyPreviewText").textContent = plainEmojiText(msg.body) || (msg.attachments && msg.attachments.length > 0 ? "[مرفق]" : "[رسالة]");
  $("replyPreviewContainer").classList.remove("hidden");
  $("messageInput").focus();
}

$("cancelReplyBtn").onclick = () => {
  cancelReply();
};

function cancelReply() {
  replyingToMessage = null;
  $("replyPreviewContainer").classList.add("hidden");
  $("replyPreviewText").textContent = "";
}

$("ctxEditBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (!activeContextMenuMsg) return;
  editingMessageId = activeContextMenuMsg.id;
  $("editInput").value = activeContextMenuMsg.body || "";
  $("editModal").dataset.groupId = activeContextMenuIsGroup ? String(activeGroup?.id || "") : "";
  $("editModal").classList.remove("hidden");
};

$("ctxDeleteBtn").onclick = async () => {
  $("msgContextMenu").classList.add("hidden");
  if (!activeContextMenuMsg) return;
  const confirmed = await appDialog({
    title: "حذف الرسالة",
    description: "هل أنت متأكد من حذف هذه الرسالة؟ لا يمكن التراجع عن هذا الإجراء.",
    icon: "🗑️",
    fields: [],
    confirmText: "حذف الرسالة",
    danger: true
  });
  if (confirmed === null) return;
  try {
    if (activeContextMenuIsGroup) await api(`/api/groups/${activeGroup.id}/messages/${activeContextMenuMsg.id}`, { method: "DELETE" });
    else await api("/api/messages/" + activeContextMenuMsg.id, { method: "DELETE" });
  } catch (err) {
    await appDialog({ title: "تعذر حذف الرسالة", description: err.message, icon: "⚠️", fields: [] });
  }
};

// ===== اختصارات الكمبيوتر =====
// سهم للأعلى والمربع فارغ: تعديل آخر رسالة نصية أرسلتها في المحادثة المفتوحة
["messageInput", "groupMessageInput"].forEach(id => $(id).addEventListener("keydown", e => {
  if (e.key !== "ArrowUp" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  if (isTouchDevice() || e.currentTarget.value.trim()) return;
  const isGroup = id === "groupMessageInput";
  const rows = [...$(isGroup ? "groupMessages" : "messages").querySelectorAll(".message-row.mine")];
  const row = rows.reverse().find(r => r._msg?.body);
  if (!row) return;
  e.preventDefault();
  activeContextMenuMsg = row._msg;
  activeContextMenuIsGroup = isGroup;
  $("ctxEditBtn").click();
  $("editInput").focus();
}));
$("editInput").addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  $("editModal").classList.add("hidden");
  activeComposerInput().focus();
});

// Ctrl + كليك يمين على رسالتي: حذف فوري بدون تأكيد
["messages", "groupMessages"].forEach(id => $(id).addEventListener("contextmenu", async e => {
  if (!e.ctrlKey || e.button !== 2 || isTouchDevice()) return; // button 2 يمنع حذفاً بالخطأ عبر Ctrl+كليك في ماك
  const row = e.target.closest(".message-row.mine");
  if (!row?._msg) return;
  e.preventDefault();
  e.stopPropagation();
  try {
    await api(id === "groupMessages" ? `/api/groups/${activeGroup.id}/messages/${row._msg.id}` : `/api/messages/${row._msg.id}`, { method: "DELETE" });
  } catch (err) { alert(err.message); }
}, true));

$("closeEditModal").onclick = () => $("editModal").classList.add("hidden");
$("editModal").onclick = e => { if (e.target === $("editModal")) $("editModal").classList.add("hidden"); };

$("editForm").onsubmit = async e => {
  e.preventDefault();
  if (!editingMessageId) return;
  const newBody = $("editInput").value.trim();
  try {
    await api($("editModal").dataset.groupId ? `/api/groups/${$("editModal").dataset.groupId}/messages/${editingMessageId}` : "/api/messages/" + editingMessageId, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: applyHeartShortcut(newBody) })
    });
    $("editModal").classList.add("hidden");
    editingMessageId = null;
  } catch (err) {
    $("editError").textContent = err.message;
  }
};

// ذاكرة مؤقتة: الدردشة التي فُتحت سابقاً تظهر فوراً ثم تُحدَّث من الخادم
const chatCache = new Map(), chatLimit = new Map(), chatSeq = {};
async function loadChat(key, url, box, draw, isActive) {
  const seq = chatSeq[box.id] = (chatSeq[box.id] || 0) + 1;
  const same = box.dataset.chat === key, cached = chatCache.get(key);
  const paint = (data, keep) => {
    const fromBottom = box.scrollHeight - box.scrollTop;
    box.innerHTML = "";
    if (data.more) {
      const older = document.createElement("button");
      older.type = "button"; older.className = "load-older"; older.textContent = "تحميل رسائل أقدم";
      older.onclick = () => { chatLimit.set(key, (chatLimit.get(key) || 60) + 100); older.disabled = true; loadChat(key, url, box, draw, isActive); };
      box.append(older);
    }
    draw(data.messages);
    box.scrollTop = keep ? box.scrollHeight - fromBottom : box.scrollHeight;
  };
  box.dataset.chat = key;
  if (!same) { box.innerHTML = ""; if (cached) paint(cached.data, false); }
  try {
    const data = await api(url + "?limit=" + (chatLimit.get(key) || 60));
    if (seq !== chatSeq[box.id] || !isActive()) return; // المستخدم انتقل لدردشة أخرى
    const text = JSON.stringify(data);
    chatCache.set(key, { data, text });
    if (!same && cached?.text === text) return;
    paint(data, same || Boolean(cached));
  } catch (e) {
    console.error(e);
  }
}
function loadMessages(friendId) {
  const box = $("messages");
  return loadChat("u" + friendId, "/api/messages/" + friendId, box, messages => {
    messages.forEach(m => box.append(decorateMentions(renderMessageNode(m), m.senderId)));
    refreshMessageGrouping();
  }, () => activeFriend?.id === friendId);
}

// ================== مؤشر "يكتب..." ==================
let friendTypingTimeout = null;
function setFriendTyping(on) {
  const box = $("typingIndicator");
  clearTimeout(friendTypingTimeout);
  if (!box) return;
  if (on && activeFriend) {
    $("typingText").textContent = `${activeFriend.displayName} يكتب...`;
    box.classList.remove("hidden");
    // أمان: إن انقطع الاتصال ولم يصل "توقف" نخفيه بعد 6 ثوانٍ
    friendTypingTimeout = setTimeout(() => box.classList.add("hidden"), 6000);
  } else {
    box.classList.add("hidden");
  }
}

let myTypingActive = false, myTypingLastSent = 0, myTypingIdleTimer = null, myTypingTarget = null;
function emitTyping(to, typing) {
  if (socket && socket.connected && to) socket.emit("typing", { to, typing });
}
async function loadGroups(){ const d=await api('/api/groups'); chatGroups=d.groups||[]; renderSidebarList(); if(activeFriend) renderGroupEmojiPicker(); }

// Keep one shared emoji/GIF picker so the group composer behaves exactly like DMs.
function moveSharedPickersToGroup(inGroup) {
  const privateForm = $('messageForm');
  const groupForm = $('groupMessageForm');
  const gifPicker = document.querySelector('#messageForm .gif-picker-wrapper') || document.querySelector('#groupMessageForm .gif-picker-wrapper');
  const emojiPicker = document.querySelector('#messageForm .emoji-picker-wrapper:not(.gif-picker-wrapper)') || document.querySelector('#groupMessageForm .emoji-picker-wrapper:not(.gif-picker-wrapper)');
  const target = inGroup ? groupForm : privateForm;
  if (gifPicker && gifPicker.parentElement !== target) target.insertBefore(gifPicker, target.firstChild);
  if (emojiPicker && emojiPicker.parentElement !== target) {
    const input = inGroup ? $('groupMessageInput') : $('messageInput');
    target.insertBefore(emojiPicker, input || null);
  }
  updateGroupEmojiTab();
}
function activeComposerInput() { return activeGroup ? $('groupMessageInput') : $('messageInput'); }
// يحوّل <3 إلى إيموجي gemheartred (من إيموجيات الموقع أو المجموعات). إن لم يوجد يبقى النص كما هو.
function applyHeartShortcut(text) {
  if (!text.includes("<3")) return text;
  const match = e => String(e.name || "").toLowerCase() === "gemheartred";
  let token = "";
  const site = (siteAssets.emojis || []).find(e => match(e) && e.url);
  if (site) token = `<:${site.name}:${site.url}>`;
  else for (const { group, emojis } of groupEmojiSources()) {
    const found = emojis.find(match);
    if (found) { token = groupEmojiToken(found, group); break; }
  }
  return token ? text.replace(/<3(?!\d)/g, () => token) : text;
}
function groupEmojiToken(e, group = activeGroup) { return `<:${e.name}:/api/groups/${group.id}/emojis/${e.id}>`; }
// Emoji sources for pickers and reactions: every group the user belongs to, the open group first.
function groupEmojiSources() {
  const others = chatGroups.filter(g => Number(g.id) !== Number(activeGroup?.id));
  return (activeGroup ? [activeGroup, ...others] : others).filter(g => (g.emojis || []).length).map(g => ({ group: g, emojis: g.emojis }));
}
// ملصقات المجموعات: تظهر في نفس قائمة الملصقات العامة (بعد الملصقات العامة)، ولصاحب المجموعة فقط زر الإضافة والحذف.
function groupStickerSources() {
  if (activeGroup) return [activeGroup];
  if (activeFriend) return chatGroups.filter(g => (g.stickers || []).length);
  return [];
}
function renderGroupStickers() {
  const sg = $('stickerGrid');
  if (!sg || !me) return;
  sg.querySelectorAll('[data-group-stickers]').forEach(n => n.remove());
  groupStickerSources().forEach(group => {
    const stickers = group.stickers || [];
    const isOwner = Boolean(activeGroup) && Number(activeGroup.id) === Number(group.id) && Number(group.ownerId) === Number(me.id);
    if (!stickers.length && !isOwner) return;
    const heading = document.createElement('div'); heading.className = 'group-emoji-subtitle group-sticker-heading'; heading.dataset.groupStickers = '1';
    const name = document.createElement('span'); name.textContent = '👥 ' + group.name;
    const right = document.createElement('span'); right.className = 'group-sticker-heading-actions';
    const count = document.createElement('small'); count.textContent = String(stickers.length); right.append(count);
    if (isOwner) {
      const add = document.createElement('button'); add.type = 'button'; add.className = 'group-sticker-add'; add.textContent = '＋ إضافة'; add.title = 'رفع ملصقات للمجموعة';
      add.onclick = ev => { ev.stopPropagation(); $('groupStickerFile').value = ''; $('groupStickerFile').click(); };
      right.append(add);
    }
    heading.append(name, right); sg.append(heading);
    stickers.forEach(st => {
      const d = document.createElement('div'); d.className = 'sticker-item group-sticker'; d.dataset.groupStickers = '1'; d.dataset.url = st.url; d.title = st.name || '';
      const img = document.createElement('img'); img.src = st.url; img.loading = 'lazy'; img.alt = st.name || 'ملصق'; img.draggable = false; d.append(img);
      if (isOwner) {
        const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'group-sticker-remove'; rm.textContent = '×'; rm.title = 'إزالة الملصق';
        rm.onclick = async ev => {
          ev.stopPropagation();
          if (!(await appConfirm({ title: 'إزالة ملصق المجموعة', description: `هل تريد إزالة الملصق ${st.name || ''} من هذه المجموعة؟`, icon: '🗑️', confirmText: 'إزالة الملصق', danger: true }))) return;
          try { const r = await api(`/api/groups/${group.id}/stickers/${st.id}`, { method: 'DELETE' }); activeGroup = r.group; await loadGroups(); renderGroupHeader(); renderGroupEmojiPicker(); }
          catch (err) { alert(err.message); }
        };
        d.append(rm);
      }
      sg.append(d);
    });
  });
  _stickerUrlSet = null;
}
function renderGroupEmojiPicker() {
  renderGroupStickers();
  const section = $('groupEmojiPickerSection'), grid = $('groupEmojiPickerGrid');
  if (!section || !grid) return;
  grid.innerHTML = '';
  const sources = groupEmojiSources();
  const total = sources.reduce((n, s) => n + s.emojis.length, 0);
  const groupTabActive = Boolean($('emojiTabGroup')?.classList.contains('active'));
  section.classList.toggle('hidden', !total || !groupTabActive);
  const countEl = $('groupEmojiCount'); if (countEl) countEl.textContent = total ? String(total) : '';
  const titleEl = section.querySelector('.group-emoji-picker-title span'); if (titleEl) titleEl.textContent = 'إيموجيات مجموعاتك';
  updateGroupEmojiTab();
  sources.forEach(({ group, emojis }) => {
    {
      const heading = document.createElement('div'); heading.className = 'group-emoji-subtitle';
      const name = document.createElement('span'); name.textContent = group.name;
      const count = document.createElement('small'); count.textContent = String(emojis.length);
      heading.append(name, count); grid.append(heading);
    }
    emojis.forEach(e => {
      const wrap = document.createElement('span'); wrap.className = 'group-picker-emoji-wrap'; wrap.dataset.token = groupEmojiToken(e, group); // مفتاح المفضلة
      const button = document.createElement('button'); button.type = 'button'; button.className = 'group-picker-emoji'; button.title = e.name;
      const img = document.createElement('img'); img.alt = e.name; loadPrivateEmoji(img, e.url); button.append(img);
      button.onclick = ev => { ev.stopPropagation(); const input = activeComposerInput(); const token = groupEmojiToken(e, group); insertIntoComposer(input, token); $('emojiPickerMenu').classList.add('hidden'); };
      wrap.append(button);
      if (activeGroup && Number(group.id) === Number(activeGroup.id) && activeGroup.ownerId === me.id) {
        const remove = document.createElement('button'); remove.type='button'; remove.className='group-picker-emoji-remove'; remove.textContent='×'; remove.title='إزالة الإيموجي';
        remove.onclick = async ev => { ev.stopPropagation(); if(!(await appConfirm({
          title: "إزالة إيموجي المجموعة",
          description: `هل تريد إزالة الإيموجي ${e.name} من هذه المجموعة؟`,
          icon: "🗑️", confirmText: "إزالة الإيموجي", danger: true
        }))) return; try { const d=await api(`/api/groups/${activeGroup.id}/emojis/${e.id}`,{method:'DELETE'}); activeGroup=d.group; renderGroupHeader(); renderGroupEmojiPicker(); } catch(err){ alert(err.message); } };
        wrap.append(remove);
      }
      grid.append(wrap);
    });
  });
}
// Render message text, turning group-emoji tokens into inline images (used by private chats).
const GROUP_EMOJI_SPLIT_RE = /(<:[^:\n]+:(?:\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>)/g;
const GROUP_EMOJI_ONE_RE = /^<:([^:\n]+):(\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>$/;
// تنسيق النص بالرموز: **غليظ**  __تحته خط__  --يتوسطه خط--  (بدون innerHTML فلا مجال لحقن HTML)
const FORMAT_RE = /(\*\*|__|--|\*|`)(?=\S)([\s\S]*?\S)\1/;
function appendFormatted(parent, text, depth = 0) {
  let rest = String(text ?? '');
  while (rest) {
    const m = depth < 4 ? FORMAT_RE.exec(rest) : null;
    if (!m) { parent.append(document.createTextNode(rest)); return; }
    if (m.index) parent.append(document.createTextNode(rest.slice(0, m.index)));
    const tag = { '**': 'strong', '__': 'u', '--': 's', '*': 'em', '`': 'code' }[m[1]];
    const el = document.createElement(tag);
    if (tag === 'code') el.textContent = m[2];          // الكود يُعرض كما هو بلا تنسيق داخلي
    else appendFormatted(el, m[2], depth + 1);
    parent.append(el);
    rest = rest.slice(m.index + m[0].length);
  }
}
function stripFormatting(text) {
  let t = String(text ?? '');
  for (let i = 0; i < 3; i++) t = t.replace(/(\*\*|__|--|\*|`)(?=\S)([\s\S]*?\S)\1/g, '$2');
  return t;
}
// الإيموجي وحده يبقى بحجمه الطبيعي، ومع النص يُصغّر (انظر emoji-with-text في style.css)
function markEmojiSize(p) {
  if (p.textContent.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200b\u200d\ufe0f\s]/gu, "")) p.classList.add("emoji-with-text");
}
function appendTextWithGroupEmoji(p, text) {
  String(text ?? '').split(GROUP_EMOJI_SPLIT_RE).forEach(part => {
    const hit = part.match(GROUP_EMOJI_ONE_RE);
    if (hit) {
      const img = document.createElement('img'); img.className = 'group-inline-emoji'; img.alt = hit[1]; img.title = hit[1];
      loadPrivateEmoji(img, hit[2], () => { img.replaceWith(document.createTextNode(':' + hit[1] + ':')); });
      p.append(img);
    } else if (part) appendFormatted(p, part);
  });
  markEmojiSize(p);
}
function plainEmojiText(text) { if (isStickerUrl(text)) return '[ملصق]'; return stripFormatting(text).replace(/\s*\n+\s*/g, ' ').replace(/<s:[^>\s]+>/g, '[ملصق]').replace(/<:([^:\n]+):(?:\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>/g, ':$1:'); }
function renderGroupAvatar(el, group) {
  if (!el || !group) return;
  if (group.avatarUrl) { el.style.backgroundImage = `url('${group.avatarUrl}')`; el.textContent = ''; }
  else { el.style.backgroundImage = ''; el.innerHTML = '<i class="ic ic-people" aria-hidden="true"></i>'; }
}
function renderGroupHeader(){
 if(!activeGroup)return;
 const isOwner=Number(activeGroup.ownerId)===Number(me.id);
 $('groupChatName').textContent=activeGroup.name;
 renderGroupAvatar($('groupChatAvatar'),activeGroup);
 renderGroupMembers();
 $('groupMemberCount').textContent=`${activeGroup.members.length} members · ${activeGroup.members.slice(0,5).map(m=>m.displayName).join(', ')}${activeGroup.members.length>5?' …':''}`;
 $('inviteGroupMemberBtn').classList.toggle('hidden',!isOwner);
 $('manageGroupBtn').classList.remove('hidden');
 $('groupEmojiFile').style.cssText='display:none !important';
 $('groupEmojiTray').innerHTML='';
 renderGroupEmojiPicker();
}
async function selectGroup(group){ delete groupPings[group.id]; renderSidebarList(); if(window.matchMedia('(max-width: 768px)').matches) setMembersPanel(false); activeGroup=group; activeFriend=null; renderSidebarList(); stopMyTyping(); moveSharedPickersToGroup(true); $('emptyChat').classList.add('hidden');$('activeChat').classList.add('hidden');$('activeGroupChat').classList.remove('hidden');renderGroupHeader();if(socket) socket.emit('join-group',group.id);openMobileChatView(); await loadGroupChat(group.id); }
function loadGroupChat(groupId){
 return loadChat('g'+groupId,`/api/groups/${groupId}/messages`,$('groupMessages'),messages=>{for(const m of messages)appendGroupMessage(m,false,true);refreshGroupMessageGrouping();},()=>activeGroup?.id===groupId);
}
function loadPrivateEmoji(img,url,onError){if(String(url).startsWith('/site-emojis/')){img.onerror=()=>{if(typeof onError==='function')onError();};img.src=url;return;}fetch(url,{headers:headers()}).then(r=>{if(!r.ok)throw new Error('emoji');return r.blob();}).then(blob=>{img.src=URL.createObjectURL(blob);}).catch(()=>{if(typeof onError==='function')onError();});}
function refreshGroupMessageGrouping() {
 const rows=Array.from($('groupMessages').querySelectorAll('.group-message-row')); let previous=null;
 rows.forEach(row=>{const currentTime=new Date(row.dataset.createdAt+'Z').getTime();const previousTime=previous?new Date(previous.dataset.createdAt+'Z').getTime():0;const continuation=previous&&previous.dataset.senderId===row.dataset.senderId&&currentTime-previousTime>=0&&currentTime-previousTime<=5*60*1000;row.classList.toggle('message-continuation',Boolean(continuation));previous=row;});
}
function replaceGroupMessage(m) {
 const old=$(`groupMessages`).querySelector(`[data-msg-id="${m.id}"]`); if(!old)return;
 const next=old.nextElementSibling; old.remove(); appendGroupMessage(m,false);
 if(next){const fresh=$('groupMessages').querySelector(`[data-msg-id="${m.id}"]`);if(fresh){next.before(fresh);refreshGroupMessageGrouping();}}
}
function appendGroupMessage(m,scroll=true,bulk=false){
 if(!activeGroup||Number(m.groupId)!==Number(activeGroup.id))return;
 if($(`groupMessages`).querySelector(`[data-msg-id="${m.id}"]`))return;
 const mine=Number(m.senderId)===Number(me.id), row=document.createElement('div');
 row.className='message-row group-message-row'+(mine?' mine':'');row.dataset.msgId=m.id;row.dataset.senderId=m.senderId;row._msg=m;row.dataset.createdAt=m.createdAt;
 const avatarWrap=document.createElement('div');avatarWrap.className='avatar-container';
 const avatar=document.createElement('div');avatar.className='avatar message-avatar';
 const sender=activeGroup.members.find(x=>Number(x.id)===Number(m.senderId))||{id:m.senderId,displayName:m.displayName,username:m.username,avatarUrl:m.avatarUrl,avatarDecoration:m.avatarDecoration};
 renderAvatar(avatar,mine?me:sender);const status=document.createElement('span');status.className='status-indicator '+(onlineUserIds.includes(sender.id)?'online':'offline');avatarWrap.append(avatar,status,buildHoverTime(m.createdAt));avatarWrap.classList.add('message-avatar-click');avatarWrap.title='عرض البروفايل';bindUserMenu(avatarWrap,()=>mine?me:sender);avatarWrap.onclick=e=>{e.stopPropagation();openFriendProfile(mine?me:sender);};
 const message=document.createElement('div');message.className='message';
 const author=document.createElement('div');author.className='message-author';const authorName=document.createElement('strong');authorName.textContent=mine?(me.displayName||me.username||'You'):(m.displayName||m.username||'Member');authorName.dataset.nameUid=m.senderId;applyNameStyle(authorName,mine?me:{nameColor:m.nameColor||sender.nameColor,nameFont:m.nameFont||sender.nameFont});const time=document.createElement('time');time.textContent=new Date(m.createdAt+'Z').toLocaleString("en-US",{hour:'2-digit',minute:'2-digit'});author.append(authorName,time);message.append(author);
 if(m.replyToId){const quote=document.createElement('div');quote.className='message-quote';const qn=document.createElement('b');qn.textContent=m.replySenderName||m.replySenderUsername||'Member';const qt=document.createElement('p');qt.textContent=plainEmojiText(m.replyBody)||'[مرفق]';quote.append(qn,qt);makeQuoteJumpable(quote,m.replyToId,true);message.append(quote);}
 if(m.attachments?.length){const gallery=document.createElement('div');const singleGif=m.attachments.length===1&&/\.gif(?:$|[?#])/i.test(m.attachments[0].filePath||'');gallery.className='message-gallery count-'+Math.min(m.attachments.length,4)+(singleGif?' gif-single':'');m.attachments.forEach(att=>{if(att.fileType==='video'){const v=document.createElement('video');v.src=att.filePath;v.controls=true;v.className='message-video-item';v.preload='metadata';gallery.append(v);}else{const img=document.createElement('img');img.src=att.filePath;img.alt='صورة مرفقة';img.loading='lazy';img.onclick=e=>{e.stopPropagation();openImagePreview(att.filePath);};gallery.append(img);}});message.append(gallery);}
 if(m.body&&hasStickerToken(m.body)){message.append(buildRichBodyEl(m.body));}else if(m.body){const body=String(m.body).trim();const directImage=/^(?:https?:\/\/.+|\/(?:site|group)-stickers\/[\w.-]+)\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i.test(body);if(directImage&&isStickerUrl(body)){message.append(buildStickerEl(body));}else if(directImage){const gallery=document.createElement('div');gallery.className='message-gallery count-1'+(/\.gif(\?.*)?$/i.test(body)?' gif-single':'');const img=document.createElement('img');img.src=body;img.alt='صورة مرفقة';img.loading='lazy';img.onclick=e=>{e.stopPropagation();openImagePreview(body);};gallery.append(img);message.append(gallery);}else{const p=document.createElement('p');const parts=body.split(/(<:[^:]+:(?:\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>)/g);parts.forEach(part=>{const hit=part.match(/^<:([^:]+):(\/api\/groups\/\d+\/emojis\/\d+|\/site-emojis\/[\w.-]+)>$/);if(hit){const img=document.createElement('img');img.className='group-inline-emoji';loadPrivateEmoji(img,hit[2]);img.alt=hit[1];img.title=hit[1];p.append(img);}else appendFormatted(p,part);});markEmojiSize(p);message.append(p);}}
 const footer=document.createElement('div');footer.className='message-footer';if(Number(m.edited)===1){const tag=document.createElement('span');tag.className='edited-tag';tag.textContent='(معدلة)';footer.append(tag);}if(footer.children.length)message.append(footer);
 const reactionBar=document.createElement('div');reactionBar.className='message-reactions';
 (m.reactions||[]).forEach(reaction=>{const chip=document.createElement('button');chip.type='button';chip.className='reaction-chip'+(reaction.userIds.includes(me.id)?' reacted':'');chip.append(reactionGlyph(reaction.emoji),` ${reaction.count}`);chip.title='إضافة أو إزالة التفاعل';chip.onclick=ev=>{ev.stopPropagation();toggleMessageReaction(m.id,reaction.emoji,activeGroup.id);};reactionBar.append(chip);});
 if(reactionBar.children.length)message.append(reactionBar);
 message.oncontextmenu=e=>{e.preventDefault();if(isTouchDevice())return;showContextMenu(e.clientX,e.clientY,m,true);};
 row.append(avatarWrap,message);attachMessageToolbar(row,m,true);decorateMentions(row,m.senderId);$('groupMessages').append(row);if(!bulk)refreshGroupMessageGrouping();if(scroll)$('groupMessages').scrollTop=$('groupMessages').scrollHeight;
}
async function showGroupCode(group){
 const ok=await appDialog({title:'كود القروب',description:'شارك هذا الكود مع من تريد دخوله إلى القروب.',icon:'🔑',fields:[{label:'الكود',value:group.inviteCode}],confirmText:'نسخ الكود'});
 if(ok===null)return;
 try{await navigator.clipboard.writeText(group.inviteCode);}catch{await appDialog({title:'تعذر النسخ',description:`انسخ الكود يدوياً: ${group.inviteCode}`,icon:'⚠️',fields:[]});}
}
$('joinGroupBtn').onclick=async()=>{const query=await appDialog({title:'دخول قروب',description:'اكتب اسم القروب أو الكود المكون من 6 خانات.',icon:'ic:ic-lock',fields:[{label:'اسم القروب أو الكود',placeholder:'مثال: Gamers أو A7K2Q9',required:true,maxLength:40}],confirmText:'دخول'});if(!query)return;try{const d=await api('/api/groups/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});await loadGroups();activeTab='groups';renderSidebarList();await selectGroup(d.group);}catch(e){await appDialog({title:'تعذر دخول القروب',description:e.message,icon:'⚠️',fields:[]});}};
$('createGroupBtn').onclick=async()=>{const name=await appDialog({title:'إنشاء مجموعة جديدة',description:'اختر اسماً واضحاً ليظهر لجميع أعضاء المجموعة.',icon:'ic:ic-people',fields:[{label:'اسم المجموعة',placeholder:'مثال: Gamers',required:true,maxLength:40}],confirmText:'إنشاء المجموعة'});if(!name)return;try{const d=await api('/api/groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});await loadGroups();activeTab='groups';renderSidebarList();await selectGroup(d.group);await showGroupCode(d.group);}catch(e){await appDialog({title:'تعذر إنشاء المجموعة',description:e.message,icon:'⚠️',mode:'form',fields:[],confirmText:'حسناً'});}};
$('manageGroupBtn').onclick=async()=>{
 if(!activeGroup)return;
 const isOwner=Number(activeGroup.ownerId)===Number(me.id);
 const codeAction={value:'code',icon:'🔑',label:'كود القروب',description:`${activeGroup.inviteCode} · اضغط لنسخه`};
 const actions=isOwner?[
   codeAction,
   {value:'rename',icon:'✏️',label:'تغيير اسم المجموعة',description:'تعديل الاسم الظاهر لجميع الأعضاء'},
   {value:'avatar',icon:'🖼️',label:'تغيير صورة المجموعة',description:'ارفع صورة تظهر في القائمة وأعلى المحادثة'},
   ...(activeGroup.avatarUrl?[{value:'removeAvatar',icon:'🧹',label:'إزالة صورة المجموعة',description:'الرجوع إلى الأيقونة الافتراضية'}]:[]),
   {value:'emojis',icon:'😊',label:'رفع إيموجيات',description:`أضف إيموجيات خاصة بالمجموعة (اختر أي عدد من الصور معاً، بدون حد أقصى) · الحالية: ${(activeGroup.emojis||[]).length}`},
   {value:'stickers',icon:'🎴',label:'رفع ملصقات',description:`أضف ملصقات تظهر في قائمة الملصقات لأعضاء المجموعة (بدون حد أقصى للعدد) · الحالية: ${(activeGroup.stickers||[]).length}`},
   activeGroup.members.some(m=>m.isBot)?{value:'botRemove',icon:'🤖',label:'إزالة ClearBot',description:'لن يعمل أمر /clear بعد إزالته'}:{value:'botAdd',icon:'🤖',label:'إضافة ClearBot',description:'بوت يحذف رسائل القروب بأمر /clear'},
   {value:'kick',icon:'👤',label:'طرد عضو',description:'إزالة عضو من هذه المجموعة'},
   {value:'delete',icon:'🗑️',label:'حذف المجموعة',description:'حذف المجموعة ومحتواها نهائياً',danger:true}
 ]:[
   codeAction,
   {value:'leave',icon:'🚪',label:'مغادرة المجموعة',description:'لن تتمكن من رؤية رسائلها أو إيموجياتها بعد المغادرة',danger:true}
 ];
 const choice=await appDialog({title:'إعدادات المجموعة',description:isOwner?`إدارة إعدادات «${activeGroup.name}» والأعضاء.`:`«${activeGroup.name}» · ${activeGroup.members.length} عضو`,icon:'⚙️',mode:'actions',actions});
 if(choice==='botAdd'||choice==='botRemove'){
  try{const d=await api(`/api/groups/${activeGroup.id}/bot`,{method:choice==='botAdd'?'POST':'DELETE'});activeGroup=d.group;await loadGroups();renderGroupHeader();}catch(e){alert(e.message);}
 }else if(choice==='code'){
  await showGroupCode(activeGroup);
 }else if(choice==='rename'){
  const name=await appDialog({title:'تغيير اسم المجموعة',description:'سيظهر الاسم الجديد لجميع أعضاء المجموعة.',icon:'✏️',fields:[{label:'الاسم الجديد',value:activeGroup.name,required:true,maxLength:40}],confirmText:'حفظ الاسم'});if(!name||name.trim()===activeGroup.name)return;
  try{const d=await api(`/api/groups/${activeGroup.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});activeGroup=d.group;await loadGroups();renderGroupHeader();}catch(e){await appDialog({title:'تعذر تغيير الاسم',description:e.message,icon:'⚠️',fields:[]});}
 }else if(choice==='avatar'){
   $('groupAvatarFile').value='';$('groupAvatarFile').click();
  }else if(choice==='removeAvatar'){
   const yes=await appDialog({title:'إزالة صورة المجموعة',description:'سيتم الرجوع إلى الأيقونة الافتراضية لجميع الأعضاء.',icon:'🧹',fields:[],confirmText:'إزالة الصورة',danger:true});if(yes===null)return;
   try{const d=await api(`/api/groups/${activeGroup.id}/avatar`,{method:'DELETE'});activeGroup=d.group;await loadGroups();renderGroupHeader();}catch(e){await appDialog({title:'تعذر إزالة الصورة',description:e.message,icon:'⚠️',fields:[]});}
  }else if(choice==='emojis'){
   $('groupEmojiFile').value='';$('groupEmojiFile').click();
  }else if(choice==='stickers'){
   $('groupStickerFile').value='';$('groupStickerFile').click();
  }else if(choice==='leave'){
   const yes=await appDialog({title:'مغادرة المجموعة',description:`هل تريد مغادرة «${activeGroup.name}»؟ لن تتمكن من رؤية رسائلها بعد ذلك، ويمكنك العودة إليها لاحقاً بالاسم أو الكود.`,icon:'🚪',fields:[],confirmText:'مغادرة المجموعة',danger:true});if(yes===null)return;
   try{const id=activeGroup.id;await api(`/api/groups/${id}/leave`,{method:'POST'});chatGroups=chatGroups.filter(g=>Number(g.id)!==Number(id));activeGroup=null;moveSharedPickersToGroup(false);$('activeGroupChat').classList.add('hidden');$('emptyChat').classList.remove('hidden');$('workspaceShell').classList.remove('mobile-in-chat');renderSidebarList();}catch(e){await appDialog({title:'تعذرت المغادرة',description:e.message,icon:'⚠️',fields:[]});}
  }else if(choice==='kick'){
  const options=activeGroup.members.filter(m=>Number(m.id)!==Number(activeGroup.ownerId));
  if(!options.length){await appDialog({title:'لا يوجد أعضاء',description:'لا يوجد أعضاء آخرون لطردهم من هذه المجموعة.',icon:'👥',fields:[]});return;}
  const targetId=await appDialog({title:'طرد عضو',description:'اختر العضو الذي تريد إزالته من المجموعة.',icon:'👤',fields:[{label:'أعضاء المجموعة',type:'select',options:options.map(m=>({value:String(m.id),label:`${m.displayName} (@${m.username})`}))}],confirmText:'متابعة'});if(!targetId)return;
  const target=options.find(m=>String(m.id)===targetId);if(!target)return;
  const yes=await appDialog({title:'تأكيد طرد العضو',description:`هل تريد طرد ${target.displayName} من المجموعة؟ لن يتمكن من رؤية رسائلها أو إيموجياتها بعد ذلك.`,icon:'⚠️',fields:[],confirmText:'طرد العضو',danger:true});if(yes===null)return;
  try{const d=await api(`/api/groups/${activeGroup.id}/members/${target.id}`,{method:'DELETE'});activeGroup=d.group;await loadGroups();renderGroupHeader();}catch(e){await appDialog({title:'تعذر طرد العضو',description:e.message,icon:'⚠️',fields:[]});}
 }else if(choice==='delete'){
  const yes=await appDialog({title:'حذف المجموعة نهائياً',description:`هل أنت متأكد من حذف «${activeGroup.name}»؟ سيتم حذف رسائلها ومرفقاتها وإيموجياتها وملصقاتها. لا يمكن التراجع عن هذه الخطوة.`,icon:'🗑️',fields:[],confirmText:'حذف المجموعة',danger:true});if(yes===null)return;
  try{const id=activeGroup.id;await api(`/api/groups/${id}`,{method:'DELETE'});activeGroup=null;await loadGroups();$('activeGroupChat').classList.add('hidden');$('emptyChat').classList.remove('hidden');moveSharedPickersToGroup(false);renderSidebarList();}catch(e){await appDialog({title:'تعذر حذف المجموعة',description:e.message,icon:'⚠️',fields:[]});}
 }
};
$('groupAvatarFile').onchange=async()=>{
  const raw=$('groupAvatarFile').files[0];$('groupAvatarFile').value='';
  if(!raw||!activeGroup||Number(activeGroup.ownerId)!==Number(me.id))return;
  if(!/^image\/(png|jpeg|gif|webp)$/.test(raw.type)){await appDialog({title:'صيغة غير مدعومة',description:'اختر صورة بصيغة PNG أو JPG أو GIF أو WebP.',icon:'⚠️',fields:[]});return;}
  const f=await openImageCropper({file:raw,aspect:1,outW:512,outH:512,shape:'circle',title:'قص صورة المجموعة'});
  if(!f||!activeGroup)return;
  if(f.size>5*1024*1024){await appDialog({title:'الصورة كبيرة',description:'الحد الأقصى لحجم صورة المجموعة هو 5 ميجابايت.',icon:'⚠️',fields:[]});return;}
  const fd=new FormData();fd.append('avatar',f);
  try{const d=await api(`/api/groups/${activeGroup.id}/avatar`,{method:'POST',body:fd});activeGroup=d.group;await loadGroups();renderGroupHeader();}
  catch(e){await appDialog({title:'تعذر تغيير الصورة',description:e.message,icon:'⚠️',fields:[]});}
 };
 $('inviteGroupMemberBtn').onclick=async()=>{if(!activeGroup)return;await loadFriendsAndRequests();const memberIds=new Set(activeGroup.members.map(m=>Number(m.id)));const candidates=friends.filter(f=>!memberIds.has(Number(f.id)));if(!candidates.length){await appDialog({title:'لا يوجد أصدقاء لإضافتهم',description:friends.length?'جميع أصدقائك أعضاء في هذه المجموعة بالفعل.':'يمكنك إضافة أصدقائك فقط إلى المجموعة. أضف أصدقاء أولاً ثم حاول مرة أخرى.',icon:'👥',fields:[]});return;}const userId=await appDialog({title:'إضافة عضو للمجموعة',description:'اختر أحد أصدقائك لإضافته إلى المجموعة.',icon:'➕',fields:[{label:'أصدقاؤك',type:'select',options:candidates.map(f=>({value:String(f.id),label:`${f.displayName} (@${f.username})`}))}],confirmText:'إضافة العضو'});if(!userId)return;const friend=candidates.find(f=>String(f.id)===userId);if(!friend)return;try{const d=await api(`/api/groups/${activeGroup.id}/members`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:friend.username})});activeGroup=d.group;await loadGroups();renderGroupHeader();await appDialog({title:'تمت إضافة العضو',description:'أصبح صديقك عضواً في المجموعة ويمكنه المشاركة في الدردشة.',icon:'✅',fields:[]});}catch(e){await appDialog({title:'تعذرت إضافة العضو',description:e.message,icon:'⚠️',fields:[]});}};
$('uploadGroupEmojiBtn').onclick=()=>$('groupEmojiFile').click();
// رفع دفعات كبيرة: يُقسَّم تلقائياً إلى طلبات صغيرة (20 ملفاً في الطلب) لتفادي انتهاء مهلة الاتصال.
// هذا تقسيم تقني فقط وليس حداً أقصى؛ يمكن اختيار أي عدد من الملفات.
const GROUP_UPLOAD_BATCH=20;
async function uploadGroupAssets(kind,field,files,noun,refreshPicker){
 const groupId=activeGroup.id,total=files.length,busy=miniToast(`⏳ جارٍ رفع ${total} ${noun}...`,3600000);
 let added=0,lastGroup=null,error=null;
 try{
  for(let i=0;i<total;i+=GROUP_UPLOAD_BATCH){
   const batch=files.slice(i,i+GROUP_UPLOAD_BATCH),fd=new FormData();
   batch.forEach(f=>{fd.append(field,f);fd.append('names',f.name.replace(/\.[^.]+$/,''));});
   try{
    const d=await api(`/api/groups/${groupId}/${kind}`,{method:'POST',body:fd});
    added+=(d[kind]||[]).length;lastGroup=d.group||lastGroup;
    busy.textContent=`⏳ ${added}/${total} ${noun}...`;
   }catch(e){error=e.message;break;}
  }
 }finally{busy.remove();}
 if(lastGroup&&activeGroup&&Number(activeGroup.id)===Number(groupId)){
  activeGroup=lastGroup;await loadGroups();renderGroupHeader();if(refreshPicker)renderGroupEmojiPicker();
 }
 return{added,error};
}
$('groupEmojiFile').onchange=async()=>{
 const input=$('groupEmojiFile'),files=[...input.files];input.value='';
 if(!files.length||!activeGroup)return;
 const MAX_SIZE=2*1024*1024;
 const valid=files.filter(f=>/^image\/(png|jpeg|gif|webp)$/.test(f.type)&&f.size<=MAX_SIZE),skipped=files.length-valid.length;
 if(!valid.length){alert('لم يتم قبول أي ملف: الصيغ المدعومة PNG وJPG وGIF وWebP وبحد أقصى 2 ميجابايت للإيموجي.');return;}
 const {added,error}=await uploadGroupAssets('emojis','emoji',valid,'إيموجي',false);
 if(error)alert(`تم رفع ${added} من ${valid.length} إيموجي قبل حدوث خطأ: ${error}`);
 else if(skipped>0)alert(`تم رفع ${added} من ${files.length}. تم تجاهل الملفات غير المدعومة أو الأكبر من 2 ميجابايت.`);
 else miniToast(`✅ تم رفع ${added} إيموجي`);
};
$('groupStickerFile').onchange=async()=>{
 const input=$('groupStickerFile'),files=[...input.files];input.value='';
 if(!files.length||!activeGroup||Number(activeGroup.ownerId)!==Number(me.id))return;
 const MAX_SIZE=5*1024*1024;
 const valid=files.filter(f=>/^image\/(png|jpeg|gif|webp)$/.test(f.type)&&f.size<=MAX_SIZE),skipped=files.length-valid.length;
 if(!valid.length){alert('لم يتم قبول أي ملف: الصيغ المدعومة PNG وJPG وGIF وWebP وبحد أقصى 5 ميجابايت للملصق.');return;}
 const {added,error}=await uploadGroupAssets('stickers','sticker',valid,'ملصق',true);
 if(error)alert(`تم رفع ${added} من ${valid.length} ملصق قبل حدوث خطأ: ${error}`);
 else if(skipped>0)alert(`تم رفع ${added} من ${files.length}. تم تجاهل الملفات غير المدعومة أو الأكبر من 5 ميجابايت.`);
 else miniToast(`✅ تم رفع ${added} ملصق`);
};
function clearGroupComposer(){pendingGroupFiles=[];$('groupImageInput').value='';$('groupComposerMediaPreview').innerHTML='';$('groupImagePreviewContainer').classList.add('hidden');}
function renderGroupComposerPreviews(){
 const box=$('groupComposerMediaPreview');box.innerHTML='';$('groupImagePreviewContainer').classList.toggle('hidden',!pendingGroupFiles.length);
 pendingGroupFiles.forEach((file,index)=>{const reader=new FileReader();reader.onload=e=>{const thumb=document.createElement('div');thumb.className='composer-thumb';if(file.type.startsWith('video/')){const v=document.createElement('video');v.src=e.target.result;thumb.append(v);}else{const img=document.createElement('img');img.src=e.target.result;thumb.append(img);}const rm=document.createElement('button');rm.type='button';rm.className='remove-thumb-btn';rm.textContent='✕';rm.onclick=()=>{pendingGroupFiles.splice(index,1);renderGroupComposerPreviews();};thumb.append(rm);box.append(thumb);};reader.readAsDataURL(file);});
}
$('groupAttachBtn').onclick=()=>$('groupImageInput').click();
$('groupImageInput').onchange=e=>{const files=Array.from(e.target.files||[]),allowed=files.slice(0,10-pendingGroupFiles.length);if(files.length>allowed.length)alert('يمكنك إرسال 10 صور أو فيديوهات كحد أقصى.');pendingGroupFiles.push(...allowed);renderGroupComposerPreviews();e.target.value='';};
$('cancelGroupReply').onclick=()=>{groupReplyingTo=null;$('groupReplyPreview').classList.add('hidden');};
// /clear  أو  /clear 20  أو  /clear 20 @username
async function runClearCommand(body,input){
  const notify=text=>typeof miniToast==='function'?miniToast(text,4000):alert(text);
  const m=body.match(/^\/clear(?:\s+(\d+))?(?:\s+@(\S+))?$/i);
  if(!m)return notify('الصيغة: /clear 20 أو /clear 20 @username');
  try{
    const r=await api(`/api/groups/${activeGroup.id}/clear`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:m[1]?Number(m[1]):100,username:m[2]||''})});
    input.value='';
  }catch(e){notify(e.message);}
}
$('groupMessageForm').onsubmit=async e=>{e.preventDefault();if(!activeGroup)return;const input=$('groupMessageInput'),body=input.value.trim();if(!body&&!pendingGroupFiles.length)return;if(/^\/clear(\s|$)/i.test(body))return runClearCommand(body,input);if(!sendAllowed())return;const fd=new FormData();fd.append('body',applyHeartShortcut(body));pendingGroupFiles.forEach(f=>fd.append('images',f));if(groupReplyingTo)fd.append('replyToId',groupReplyingTo.id);try{await api(`/api/groups/${activeGroup.id}/messages`,{method:'POST',body:fd});input.value='';groupReplyingTo=null;$('groupReplyPreview').classList.add('hidden');clearGroupComposer();}catch(err){alert(err.message);}};
$('groupMessageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!isTouchDevice()){e.preventDefault();$('groupMessageForm').requestSubmit();}});

function stopMyTyping() {
  clearTimeout(myTypingIdleTimer);
  if (myTypingActive) emitTyping(myTypingTarget, false);
  myTypingActive = false;
  myTypingLastSent = 0;
}
$("messageInput").addEventListener("input", () => {
  if (!activeFriend) return;
  if (!$("messageInput").value.trim()) return stopMyTyping();
  const now = Date.now();
  myTypingTarget = activeFriend.id;
  if (!myTypingActive || now - myTypingLastSent > 3000) {   // إرسال كل 3 ثوانٍ كحد أقصى
    emitTyping(myTypingTarget, true);
    myTypingActive = true;
    myTypingLastSent = now;
  }
  clearTimeout(myTypingIdleTimer);
  myTypingIdleTimer = setTimeout(stopMyTyping, 3500);
});

$("messageForm").onsubmit = async e => {
  e.preventDefault();
  stopMyTyping();
  if (!activeFriend) return;

  const body = $("messageInput").value.trim();
  if (!body && pendingComposerFiles.length === 0) return;
  if (!sendAllowed()) return;

  const fd = new FormData();
  fd.append("body", applyHeartShortcut(body));
  
  pendingComposerFiles.forEach(file => {
    fd.append("images", file);
  });

  if (replyingToMessage) {
    fd.append("replyToId", replyingToMessage.id);
  }

  try {
    await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    $("messageInput").value = "";
    cancelReply();
    clearComposerMedia();
  } catch (err) {
    alert(err.message);
  }
};

$("attachBtn").onclick = () => $("imageInput").click();

// بدون زر إرسال: الإرسال يتم بالضغط على Enter
$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !isTouchDevice()) {
    e.preventDefault();
    $("messageForm").requestSubmit();
  }
});

$("imageInput").onchange = () => {
  const files = Array.from($("imageInput").files);
  if (files.length === 0) return;

  // الحد الأقصى 10 صور
  const allowed = files.slice(0, 10 - pendingComposerFiles.length);
  if (pendingComposerFiles.length + files.length > 10) {
    alert("يمكنك إرسال بحد أقصى 10 صور أو فيديوهات في المرة الواحدة.");
  }

  pendingComposerFiles = pendingComposerFiles.concat(allowed);
  renderComposerPreviews();
  $("imageInput").value = "";
};

function renderComposerPreviews() {
  const container = $("composerMediaPreviewContainer");
  container.innerHTML = "";

  if (pendingComposerFiles.length === 0) {
    $("imagePreviewContainer").classList.add("hidden");
    $("attachBtn").classList.remove("has-file");
    return;
  }

  $("attachBtn").classList.add("has-file");
  $("imagePreviewContainer").classList.remove("hidden");

  pendingComposerFiles.forEach((file, index) => {
    const reader = new FileReader();
    reader.onload = e => {
      const isVideo = file.type.startsWith("video/");
      const thumb = document.createElement("div");
      thumb.className = "composer-thumb";

      if (isVideo) {
        const v = document.createElement("video");
        v.src = e.target.result;
        thumb.appendChild(v);
      } else {
        const img = document.createElement("img");
        img.src = e.target.result;
        thumb.appendChild(img);
      }

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "remove-thumb-btn";
      rmBtn.textContent = "✕";
      rmBtn.onclick = () => {
        pendingComposerFiles.splice(index, 1);
        renderComposerPreviews();
      };
      thumb.appendChild(rmBtn);

      container.appendChild(thumb);
    };
    reader.readAsDataURL(file);
  });
}

function clearComposerMedia() {
  pendingComposerFiles = [];
  $("imageInput").value = "";
  $("composerMediaPreviewContainer").innerHTML = "";
  $("imagePreviewContainer").classList.add("hidden");
  $("attachBtn").classList.remove("has-file");
}

$("addFriendOpen").onclick = () => $("friendModal").classList.remove("hidden");
$("closeModal").onclick = () => $("friendModal").classList.add("hidden");
$("friendModal").onclick = e => { if (e.target === $("friendModal")) $("friendModal").classList.add("hidden"); };

$("friendForm").onsubmit = async e => {
  e.preventDefault();
  $("friendError").textContent = "";
  try {
    await api("/api/friend-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("friendHandleInput").value })
    });
    $("friendModal").classList.add("hidden");
    $("friendHandleInput").value = "";
    activeTab = "requests";
    await loadFriendsAndRequests();
  } catch (err) {
    $("friendError").textContent = err.message;
  }
};

$("closeSettingsModal").onclick = () => $("settingsModal").classList.add("hidden");
$("settingsModal").onclick = e => { if (e.target === $("settingsModal")) $("settingsModal").classList.add("hidden"); };

$("chooseAvatarBtn").onclick = () => $("avatarFileInput").click();
$("chooseBannerBtn").onclick = () => $("bannerFileInput").click();
$("chooseCardBannerBtn").onclick = () => $("cardBannerFileInput").click();

$("avatarFileInput").onchange = async () => {
  const raw = $("avatarFileInput").files[0];
  $("avatarFileInput").value = "";
  if (!raw) return;
  const file = await openImageCropper({ file: raw, aspect: 1, outW: 512, outH: 512, shape: "circle", title: "قص الصورة الشخصية" });
  if (!file) return;
  pendingAvatarFile = file;
  const reader = new FileReader();
  reader.onload = e => {
    $("settingsAvatarPreview").style.backgroundImage = `url('${e.target.result}')`;
    $("settingsAvatarPreview").textContent = "";
    applyAvatarDecoration($("settingsAvatarPreview"), pendingDecoration);
  };
  reader.readAsDataURL(file);
};

$("bannerFileInput").onchange = async () => {
  const raw = $("bannerFileInput").files[0];
  $("bannerFileInput").value = "";
  if (!raw) return;
  const file = await openImageCropper({ file: raw, aspect: 3, outW: 1200, outH: 400, title: "قص بانر الملف الشخصي" });
  if (!file) return;
  pendingBannerFile = file;
  const reader = new FileReader();
  reader.onload = e => { $("settingsBannerPreview").style.backgroundImage = `url('${e.target.result}')`; };
  reader.readAsDataURL(file);
};

$("cardBannerFileInput").onchange = async () => {
  const raw = $("cardBannerFileInput").files[0];
  $("cardBannerFileInput").value = "";
  if (!raw) return;
  const file = await openImageCropper({ file: raw, aspect: 4, outW: 1200, outH: 300, title: "قص بانر البطاقة" });
  if (!file) return;
  pendingCardBannerFile = file;
  const reader = new FileReader();
  reader.onload = e => { $("settingsCardBannerPreview").style.backgroundImage = `url('${e.target.result}')`; };
  reader.readAsDataURL(file);
};

$("bioInput").oninput = e => {
  $("charCount").textContent = e.target.value.length;
};

// ===== واجهة اختيار لون وخط الاسم في الإعدادات =====
let pendingNameColor = "";
let pendingNameFont = "";
function refreshNameStyleUI() {
  const preview = $("nameStylePreview");
  const input = $("displayNameInput");
  preview.textContent = (input.value || "").trim() || me.displayName || "اسمك";
  applyNameStyle(preview, { nameColor: pendingNameColor, nameFont: pendingNameFont });
  $("nameColorInput").value = pendingNameColor || "#ffffff";
  $("nameColorResetBtn").classList.toggle("hidden", !pendingNameColor);
  const grid = $("nameFontGrid");
  if (!grid.children.length) {
    const options = [["", { label: "الافتراضي", css: "" }], ...Object.entries(NAME_FONTS)];
    options.forEach(([key, f]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "name-font-option";
      b.dataset.font = key;
      b.textContent = f.label;
      if (f.css) b.style.fontFamily = f.css;
      b.onclick = () => { pendingNameFont = key; refreshNameStyleUI(); };
      grid.append(b);
    });
  }
  grid.querySelectorAll(".name-font-option").forEach(b => {
    b.classList.toggle("active", b.dataset.font === pendingNameFont);
    b.style.color = pendingNameColor || "";
  });
}
// ===== اختيار إطار الصورة =====
let pendingDecoration = "";
let decoFilter = "all";
function renderDecoFilter() {
  const bar = $("decoFilterBar"); if (!bar) return;
  const decos = pickableDecorations();
  const cats = (siteAssets.decorationCategories || []).filter(c => decos.some(d => d.categoryId === c.id)); // لا نعرض مجموعة فارغة
  bar.textContent = "";
  if (!cats.length) { bar.classList.add("hidden"); decoFilter = "all"; return; }
  const hasOther = decos.some(d => !d.categoryId);
  if (!(decoFilter === "all" || (decoFilter === "none" && hasOther) || cats.some(c => String(c.id) === decoFilter))) decoFilter = "all";
  bar.classList.remove("hidden");
  const chip = (key, label) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "deco-chip" + (decoFilter === key ? " active" : ""); b.textContent = label;
    b.onclick = () => { decoFilter = key; renderDecoFilter(); applyDecoFilter(); };
    bar.append(b);
  };
  chip("all", "الكل"); cats.forEach(c => chip(String(c.id), c.name)); if (hasOther) chip("none", "أخرى");
}
function applyDecoFilter() {
  const grid = $("decorationGrid"); if (!grid) return;
  grid.querySelectorAll(".decoration-item").forEach(b => {
    const d = b.dataset.deco ? decorationById(b.dataset.deco) : null; // «بدون إطار» يظهر دائماً
    b.style.display = d && !decoInFilter(d, decoFilter) ? "none" : "";
  });
}
function refreshDecorationUI() {
  const grid = $("decorationGrid");
  if (!grid) return;
  if (!grid.children.length) {
    const mkItem = (id, label) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "decoration-item"; b.dataset.deco = id; b.title = label;
      const box = document.createElement("span"); box.className = "decoration-thumb";
      const deco = decorationById(id);
      if (deco) { const img = document.createElement("img"); img.src = deco.url; img.alt = label; img.draggable = false; box.append(img); }
      else box.textContent = "🚫";
      const name = document.createElement("span"); name.className = "decoration-name"; name.textContent = label;
      b.append(box, name);
      b.onclick = () => { pendingDecoration = id; refreshDecorationUI(); closeDecoPicker(); };
      return b;
    };
    grid.append(mkItem("", "بدون إطار"));
    pickableDecorations().forEach(d => grid.append(mkItem(d.key, d.name)));
  }
  grid.querySelectorAll(".decoration-item").forEach(b => b.classList.toggle("active", b.dataset.deco === pendingDecoration));
  renderDecoFilter(); applyDecoFilter();
  applyAvatarDecoration($("settingsAvatarPreview"), pendingDecoration);
  // زر الإطار بجانب الصورة يعرض الإطار المختار حالياً
  const thumb = $("decoOpenThumb");
  if (thumb) {
    thumb.textContent = "";
    const cur = decorationById(pendingDecoration);
    if (cur) { const img = document.createElement("img"); img.src = cur.url; img.alt = cur.name; img.draggable = false; thumb.append(img); }
    else thumb.textContent = "⭕";
  }
}
function openDecoPicker() { $("decoPickerModal").classList.remove("hidden"); }
function closeDecoPicker() { const m = $("decoPickerModal"); if (m) m.classList.add("hidden"); }
$("openDecoPickerBtn").onclick = openDecoPicker;
$("closeDecoPicker").onclick = closeDecoPicker;
$("decoPickerModal").addEventListener("mousedown", e => { if (e.target === $("decoPickerModal")) closeDecoPicker(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("decoPickerModal").classList.contains("hidden")) { e.stopPropagation(); closeDecoPicker(); }
}, true);

// ===== واجهة ثيم البروفايل في الإعدادات =====
let pendingTheme1 = "", pendingTheme2 = "";
const THEME_PRESETS = [["#5865f2", "#eb459e"], ["#06b6d4", "#3b82f6"], ["#f97316", "#ef4444"], ["#10b981", "#84cc16"], ["#8b5cf6", "#ec4899"], ["#0f172a", "#475569"]];
function refreshThemeUI() {
  const on = Boolean(pendingTheme1 && pendingTheme2);
  const prev = $("themePreview");
  applyProfileTheme(prev, on ? { themeColor1: pendingTheme1, themeColor2: pendingTheme2 } : null);
  $("themePreviewName").textContent = ($("displayNameInput").value || "").trim() || (me && me.displayName) || "اسمك";
  $("themePreviewHint").textContent = on ? "هكذا سيظهر بروفايلك" : "بدون ثيم";
  if (on) { $("themeColor1Input").value = pendingTheme1; $("themeColor2Input").value = pendingTheme2; }
  $("themeResetBtn").classList.toggle("hidden", !on);
  const box = $("themePresets");
  if (!box.children.length) {
    THEME_PRESETS.forEach(([a, b]) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "theme-preset"; btn.title = a + " ⇄ " + b;
      btn.style.background = `linear-gradient(135deg, ${a}, ${b})`;
      btn.onclick = () => { pendingTheme1 = a; pendingTheme2 = b; refreshThemeUI(); };
      box.append(btn);
    });
  }
}
// اختيار أي لون يفعّل الثيم؛ وإن لم يُختر اللون الآخر بعد نستخدم قيمته الحالية في الحقل
$("themeColor1Input").oninput = e => { pendingTheme1 = e.target.value; if (!pendingTheme2) pendingTheme2 = $("themeColor2Input").value; refreshThemeUI(); };
$("themeColor2Input").oninput = e => { pendingTheme2 = e.target.value; if (!pendingTheme1) pendingTheme1 = $("themeColor1Input").value; refreshThemeUI(); };
$("themeSwapBtn").onclick = () => {
  const a = pendingTheme1 || $("themeColor1Input").value, b = pendingTheme2 || $("themeColor2Input").value;
  pendingTheme1 = b; pendingTheme2 = a; refreshThemeUI();
};
$("themeResetBtn").onclick = () => { pendingTheme1 = ""; pendingTheme2 = ""; refreshThemeUI(); };
$("displayNameInput").addEventListener("input", () => refreshThemeUI());

function onDecorationsChanged() {
  const grid = $("decorationGrid");
  if (grid) grid.textContent = ""; // تُعاد بناؤها من القائمة الجديدة
  if (pendingDecoration && !decorationById(pendingDecoration)) pendingDecoration = "";
  refreshDecorationUI();
  refreshAllDecorations();
}
$("nameColorInput").oninput = e => { pendingNameColor = e.target.value; refreshNameStyleUI(); };
$("nameColorResetBtn").onclick = () => { pendingNameColor = ""; refreshNameStyleUI(); };
$("displayNameInput").addEventListener("input", refreshNameStyleUI);

$("profileForm").onsubmit = async e => {
  e.preventDefault();
  const usernameText = $("settingsUsernameInput").value.trim().toLowerCase();
  const displayNameText = $("displayNameInput").value.trim();
  const statusText = $("statusInput").value.trim();
  const bioText = $("bioInput").value.trim();

  const fd = new FormData();
  fd.append("username", usernameText);
  fd.append("displayName", displayNameText);
  fd.append("status", statusText);
  fd.append("bio", bioText);
  fd.append("nameColor", pendingNameColor);
  fd.append("nameFont", pendingNameFont);
  fd.append("avatarDecoration", pendingDecoration);
  fd.append("themeColor1", pendingTheme1);
  fd.append("themeColor2", pendingTheme2);
  fd.append("badges", pendingBadges.join(","));
  if (pendingAvatarFile) fd.append("avatar", pendingAvatarFile);
  if (pendingBannerFile) fd.append("banner", pendingBannerFile);
  if (pendingCardBannerFile) fd.append("cardBanner", pendingCardBannerFile);

  $("profileStatus").textContent = "جاري الحفظ...";
  $("profileStatus").className = "status-msg muted";

  try {
    const data = await api("/api/profile", { method: "POST", body: fd });
    me = data.user;
    if (data.token) {
      token = data.token;
    }
    updateProfileUI();
    $("profileStatus").textContent = "تم حفظ التغييرات وبانر البطاقة بنجاح! ✨";
    $("profileStatus").className = "status-msg";
    $("profileStatus").style.color = "#10b981";
    pendingAvatarFile = null;
    pendingBannerFile = null;
    pendingCardBannerFile = null;
    setTimeout(() => {
      $("settingsModal").classList.add("hidden");
    }, 1000);
    await loadFriendsAndRequests();
    if (activeFriend && activeFriend.id === me.id) {
      $("chatDisplayName").textContent = me.displayName;
      applyNameStyle($("chatDisplayName"), me);
    }
    restyleUserNames(me);
  } catch (err) {
    $("profileStatus").textContent = err.message;
    $("profileStatus").className = "status-msg error";
  }
};

let themeData = { free: ["discord", "light", "midnight"], prices: {}, owned: [] };
let previewTheme = null, previewTimer = 0;
const PREVIEW_MS = 30000;
const themeUnlocked = t => themeData.free.includes(t) || themeData.owned.includes(t);
const savedTheme = () => { try { return localStorage.getItem("dismod_theme"); } catch (e) { return null; } };
const themeName = t => document.querySelector(`#themeOptions [data-theme="${t}"] .theme-opt-name`)?.textContent || t;

function endPreview() {
  clearTimeout(previewTimer);
  if (!previewTheme) return;
  previewTheme = null;
  window.DismodTheme.preview(savedTheme());
  $("themePreviewBar").classList.add("hidden");
  markActiveTheme();
}
function startPreview(theme) {
  clearTimeout(previewTimer);
  previewTheme = theme;
  window.DismodTheme.preview(theme);
  $("themePreviewText").textContent = `Previewing ${themeName(theme)} (30s)`;
  $("themeBuyBtn").textContent = `Buy · ${themeData.prices[theme]} coins`;
  $("themePreviewBar").classList.remove("hidden");
  previewTimer = setTimeout(endPreview, PREVIEW_MS);
  markActiveTheme();
}
function applyThemeData(data) {
  themeData = data;
  if (previewTheme && themeUnlocked(previewTheme)) endPreview();
  // ثيم محفوظ على الجهاز لا يملكه هذا الحساب: نرجع للثيم المجاني
  const saved = savedTheme();
  if (saved && themeData.prices[saved] !== undefined && !themeUnlocked(saved)) {
    window.DismodTheme.set("discord");
    if (previewTheme) window.DismodTheme.preview(previewTheme);
  }
  const note = document.querySelector("#themeMenu .theme-menu-head span");
  if (note) note.textContent = siteAdmin ? "All themes free for admins" : "3 free · unlock more with coins";
  markActiveTheme();
}
async function loadThemes() {
  try { applyThemeData(await api("/api/themes")); } catch (e) { console.error(e); }
}
$("themeCancelBtn").onclick = e => { e.stopPropagation(); endPreview(); };
$("themeBuyBtn").onclick = async e => {
  e.stopPropagation();
  const theme = previewTheme;
  if (!theme) return;
  const price = themeData.prices[theme];
  clearTimeout(previewTimer);
  const ok = await appConfirm({ title: "Buy theme", description: `Buy ${themeName(theme)} for ${price} coins? You have ${fmtNum(coinState.coins)}.`, icon: "🎨", confirmText: "Buy" });
  if (!ok) { endPreview(); return; }
  try {
    const data = await api(`/api/themes/${theme}/buy`, { method: "POST" });
    endPreview();
    applyThemeData(data);
    setCoinState({ coins: data.coins, progress: data.progress });
    window.DismodTheme.set(theme);
    markActiveTheme();
  } catch (err) { endPreview(); alert(err.message); }
};

$("themeToggle").onclick = () => { markActiveTheme(); $("themeMenu").classList.toggle("hidden"); };

function markActiveTheme() {
  const cur = window.DismodTheme.current();
  document.querySelectorAll("#themeOptions .theme-opt").forEach(btn => {
    const on = btn.dataset.theme === cur;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    const locked = !themeUnlocked(btn.dataset.theme);
    btn.classList.toggle("locked", locked);
    const price = btn.querySelector(".theme-opt-price");
    price.textContent = locked ? `🔒 ${themeData.prices[btn.dataset.theme] ?? ""} · Preview` : "";
  });
}
document.querySelectorAll("#themeOptions [data-theme]").forEach(btn => {
  btn.onclick = () => {
    const theme = btn.dataset.theme;
    if (!themeUnlocked(theme)) startPreview(theme);
    else { endPreview(); window.DismodTheme.set(theme); }
    markActiveTheme();
    $("themeMenu").classList.add("hidden");
  };
});
markActiveTheme();

document.addEventListener("click", e => {
  if (!e.target.closest("#themeMenu") && !e.target.closest("#themeToggle")) {
    $("themeMenu").classList.add("hidden");
  }
});

function logoutUser() {
  lastMobileChat = null;
  endPreview();
  closeShop(); closeShopAdmin();
  coinState = { coins: 0, progress: 0, msgsPerReward: 5, reward: 2 }; shopData = { items: [], equipped: null };
  if (socket) socket.disconnect();
  token = "";
  me = null;
  stopMyTyping(); setFriendTyping(false); activeFriend = null;
  resetFavorites();
  clearStoredToken();
  showAuth();
}


if (token) boot(); else showAuth();
// تبديل الأقسام في قائمة الإيموجيات (إيموجي / أنمي)
const tabStd = $("emojiTabStandard");
const tabAnime = $("emojiTabAnime");
const gridStd = $("standardEmojiGrid");
const gridAnime = $("animeEmojiGrid");

if (tabStd && tabAnime) {
  tabStd.onclick = (e) => {
    e.stopPropagation();
    tabStd.classList.add("active");
    tabAnime.classList.remove("active");
    gridStd.classList.remove("hidden");
    gridAnime.classList.add("hidden");
  };
  tabAnime.onclick = (e) => {
    e.stopPropagation();
    tabAnime.classList.add("active");
    tabStd.classList.remove("active");
    gridAnime.classList.remove("hidden");
    gridStd.classList.add("hidden");
  };
}

// النقر على إيموجي الأنمي لإضافته كمرفق وإرساله في الدردشة
document.querySelectorAll(".anime-emoji-item").forEach(item => {
  item.onclick = async (e) => {
    e.stopPropagation();
    const src = item.dataset.src;
    if (!src) return;

    if (pendingComposerFiles.length >= 10) {
      alert("يمكنك إرسال بحد أقصى 10 صور أو فيديوهات في المرة الواحدة.");
      return;
    }

    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const filename = src.split("/").pop();
      const file = new File([blob], filename, { type: blob.type });

      pendingComposerFiles.push(file);
      renderComposerPreviews();
      $("emojiPickerMenu").classList.add("hidden");
    } catch (err) {
      console.error("Error loading anime emoji file:", err);
    }
  };
});

// ================== منتقي صور GIF (بحث + رائج + تمرير لا نهائي) ==================
const gifToggleBtn = $("gifToggleBtn");
const gifPickerMenu = $("gifPickerMenu");
const gifSearchInput = $("gifSearchInput");
const gifSearchClear = $("gifSearchClear");
const gifResults = $("gifResults");
const gifColA = $("gifColA");
const gifColB = $("gifColB");
const gifStatus = $("gifStatus");
const gifChips = $("gifChips");

const gifState = { query: "", next: null, loading: false, reqId: 0, loadedOnce: false, heights: [0, 0], fallback: false, favMode: false };

function setGifStatus(text) {
  gifStatus.textContent = text || "";
  gifStatus.classList.toggle("hidden", !text);
}

function resetGifResults() {
  gifColA.innerHTML = "";
  gifColB.innerHTML = "";
  gifState.heights = [0, 0];
  gifState.next = null;
  gifResults.scrollTop = 0;
}

function appendGifs(list) {
  list.forEach(g => {
    const ratio = (g.height || 100) / (g.width || 100);
    const col = gifState.heights[0] <= gifState.heights[1] ? 0 : 1;
    gifState.heights[col] += ratio;

    const item = document.createElement("div");
    item.className = "gif-item";
    item.dataset.url = g.url;
    item.title = g.title || "";
    item.style.aspectRatio = `${g.width || 1} / ${g.height || 1}`;

    const img = document.createElement("img");
    img.src = g.preview;
    img.alt = g.title || "GIF";
    img.loading = "lazy";
    item.append(img);

    // نجمة المفضلة (تظهر عند المرور، وتبقى ظاهرة للعناصر المفضلة)
    const gd = { url: g.url, preview: g.preview, width: g.width || 0, height: g.height || 0, title: g.title || "" };
    item._gif = gd;
    const star = document.createElement("button");
    star.type = "button"; star.className = "fav-star-btn"; star.setAttribute("aria-label", "المفضلة");
    const on = typeof isFav === "function" && isFav("gifs", g.url);
    item.classList.toggle("is-fav", on); star.textContent = on ? "★" : "☆";
    star.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); toggleFavorite("gifs", gd.url, gd); };
    item.append(star);

    item.onclick = (e) => {
      e.stopPropagation();
      sendGifUrl(g.url);
    };
    (col === 0 ? gifColA : gifColB).append(item);
  });
}

// مهلة الإرسال 0.7 ثانية (يفرضها الخادم أيضاً). عند الضغط أسرع من ذلك يبقى النص في الحقل ولا يُرسل
const SEND_COOLDOWN_MS = 700;
let lastSendAt = 0;
function sendAllowed() {
  const now = Date.now();
  if (now - lastSendAt < SEND_COOLDOWN_MS) return false;
  lastSendAt = now;
  return true;
}

async function sendGifUrl(url) {
  if (!url || (!activeFriend && !activeGroup)) return;
  if (!sendAllowed()) return;
  gifPickerMenu.classList.add("hidden");
  try {
    const replyToId = (activeGroup ? groupReplyingTo : replyingToMessage)?.id || null;
    const opts = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, replyToId }) };
    if (activeGroup) {
      await api(`/api/gifs/send-group/${activeGroup.id}`, opts);
      groupReplyingTo = null; $("groupReplyPreview").classList.add("hidden");
    } else {
      await api(`/api/gifs/send-dm/${activeFriend.id}`, opts);
      cancelReply();
    }
  } catch (err) { alert(err.message); }
}

async function loadGifs(reset) {
  if (gifState.loading && !reset) return;
  if (!reset && gifState.next === null) return;

  const myReq = ++gifState.reqId;
  gifState.loading = true;

  if (reset) {
    gifState.favMode = false;
    resetGifResults();
    gifState.fallback = false;
  }
  setGifStatus(reset ? "جارٍ التحميل..." : "");

  try {
    const params = new URLSearchParams({ page: String(reset ? 1 : gifState.next) });
    if (gifState.query) params.set("q", gifState.query);
    const data = await api("/api/gifs?" + params.toString());
    if (myReq !== gifState.reqId) return;   // تم استبدال الطلب بطلب أحدث

    if (data.configured === false) {
      // لا يوجد مفتاح API في السيرفر: نعرض القائمة الاحتياطية
      gifState.fallback = true;
      appendGifs((window.FALLBACK_GIFS || []).map(u => ({ url: u, preview: u, width: 16, height: 10 })));
      setGifStatus("تعذر الاتصال بمصادر GIF.");
      gifState.next = null;
    } else {
      appendGifs(data.results);
      gifState.next = data.next;
      const credit = $("gifCredit");
      if (credit && data.sources) credit.textContent = "Powered by " + data.sources.map(n => n.toUpperCase()).join(" · ");
      setGifStatus(reset && data.results.length === 0 ? "لا توجد نتائج 😕 جرّب كلمة أخرى" : "");
    }
    gifState.loadedOnce = true;
  } catch (err) {
    if (myReq !== gifState.reqId) return;
    setGifStatus(err.message || "تعذر تحميل الصور المتحركة.");
  } finally {
    if (myReq === gifState.reqId) gifState.loading = false;
  }
}

function runGifSearch(query) {
  gifState.favMode = false;
  gifState.query = query.trim();
  gifSearchClear.classList.toggle("hidden", !gifSearchInput.value);
  // مزامنة الشرائح السريعة
  gifChips.querySelectorAll(".gif-chip").forEach(c => {
    c.classList.toggle("active", c.dataset.q === gifState.query);
  });
  loadGifs(true);
}

let gifSearchTimer = null;
if (gifSearchInput) {
  gifSearchInput.addEventListener("input", () => {
    clearTimeout(gifSearchTimer);
    gifSearchTimer = setTimeout(() => runGifSearch(gifSearchInput.value), 400);
    gifSearchClear.classList.toggle("hidden", !gifSearchInput.value);
  });
  gifSearchInput.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(gifSearchTimer);
      runGifSearch(gifSearchInput.value);
    }
  });
  gifSearchClear.onclick = (e) => {
    e.stopPropagation();
    gifSearchInput.value = "";
    runGifSearch("");
    gifSearchInput.focus();
  };
}

gifChips.addEventListener("click", e => {
  const chip = e.target.closest(".gif-chip");
  if (!chip) return;
  e.stopPropagation();
  if (chip.dataset.fav === "1") { // زر المفضلة: يعرض الصور المتحركة المفضلة في نفس القائمة
    clearTimeout(gifSearchTimer);
    gifSearchInput.value = "";
    gifSearchClear.classList.add("hidden");
    showGifFavorites();
    return;
  }
  gifSearchInput.value = chip.dataset.q;
  clearTimeout(gifSearchTimer);
  runGifSearch(chip.dataset.q);
});

// تمرير لا نهائي
gifResults.addEventListener("scroll", () => {
  if (gifResults.scrollTop + gifResults.clientHeight >= gifResults.scrollHeight - 160) {
    loadGifs(false);
  }
});

if (gifToggleBtn && gifPickerMenu) {
  gifToggleBtn.onclick = (e) => {
    e.stopPropagation();
    const opening = gifPickerMenu.classList.contains("hidden");
    gifPickerMenu.classList.toggle("hidden");
    const emojiMenu = $("emojiPickerMenu");
    if (emojiMenu) emojiMenu.classList.add("hidden");
    if (opening) {
      if (!gifState.loadedOnce) loadGifs(true);
      if (window.matchMedia("(hover: hover)").matches) gifSearchInput.focus();
    }
  };
}

// إغلاق قائمة GIFs عند النقر خارجها
document.addEventListener("click", e => {
  if (!e.target.closest("#gifPickerMenu") && !e.target.closest("#gifToggleBtn")) {
    if (gifPickerMenu) gifPickerMenu.classList.add("hidden");
  }
});

// تبديل التبويبات داخل قائمة الإيموجي (إيموجي / ملصقات)
const emojiTabEmoji = $("emojiTabEmoji");
const emojiTabGroup = $("emojiTabGroup");
const emojiTabStickers = $("emojiTabStickers");
const standardEmojiGrid = $("standardEmojiGrid");
const stickerGrid = $("stickerGrid");

function updateGroupEmojiTab() {
  if (!emojiTabGroup) return;
  const visible = groupEmojiSources().length > 0;
  emojiTabGroup.classList.toggle("hidden", !visible);
  emojiTabGroup.textContent = visible ? "✨ مجموعاتي" : "";
  emojiTabGroup.title = "إيموجيات مجموعاتك";
  if (!visible && emojiTabGroup.classList.contains("active")) showEmojiTab("emoji");
}

function showEmojiTab(tab) {
  const showStickers = tab === "stickers";
  const showGroup = tab === "group" && groupEmojiSources().length > 0;
  stickerGrid.classList.toggle("hidden", !showStickers);
  standardEmojiGrid.classList.toggle("hidden", showStickers || showGroup);
  if ($('groupEmojiPickerSection')) $('groupEmojiPickerSection').classList.toggle('hidden', !showGroup);
  emojiTabStickers.classList.toggle("active", showStickers);
  emojiTabEmoji.classList.toggle("active", !showStickers && !showGroup);
  if (emojiTabGroup) emojiTabGroup.classList.toggle("active", showGroup);
  applyEmojiSearch();
}

if (emojiTabEmoji && emojiTabStickers && stickerGrid) {
  emojiTabEmoji.onclick = (e) => { e.stopPropagation(); showEmojiTab("emoji"); };
  emojiTabStickers.onclick = (e) => { e.stopPropagation(); showEmojiTab("stickers"); };
  if (emojiTabGroup) emojiTabGroup.onclick = (e) => { e.stopPropagation(); showEmojiTab("group"); };
  updateGroupEmojiTab();
}

// النقر على الملصق يضيفه إلى مربع الكتابة (يمكن إضافة عدة ملصقات وخلطها مع النص ثم الإرسال بـ Enter).
// إن كنت ترد على رسالة فسيُرسل الرد مع الملصقات تلقائياً.
stickerGrid.addEventListener("click", e => {
  const item = e.target.closest(".sticker-item");
  if (!item || e.target.closest("button")) return;
  e.stopPropagation();
  const url = item.dataset.url;
  if (!url || (!activeFriend && !activeGroup)) return;
  insertIntoComposer(activeComposerInput(), `<s:${url}>`);
});
// groupAttachBtn is wired to the hidden multi-file input above; do not override it here.


// ================== ملصقات وإيموجيات الموقع + لوحة الإدارة السرية (Ctrl + .) ==================
async function loadSiteAssets() {
  try {
    siteAssets = pickSiteAssets(await api("/api/site-assets"));
    renderSiteAssets();
    if (siteAdminOpen()) renderSiteAdmin();
  } catch (err) { console.error("site assets:", err); }
}

function renderSiteAssets() {
  _stickerUrlSet = null;
  const eg = $("standardEmojiGrid"), sg = $("stickerGrid");
  if (eg) {
    eg.textContent = "";
    siteAssets.emojis.forEach(em => {
      const span = document.createElement("span");
      if (em.url) {
        span.dataset.token = `<:${em.name}:${em.url}>`;
        span.title = em.name;
        const img = document.createElement("img");
        img.src = em.url; img.alt = em.name; img.className = "group-inline-emoji site-emoji-img"; img.draggable = false;
        span.append(img);
      } else span.textContent = em.char;
      eg.append(span);
    });
  }
  if (sg) {
    sg.textContent = "";
    siteAssets.stickers.forEach(st => {
      const d = document.createElement("div");
      d.className = "sticker-item"; d.dataset.url = st.url; d.title = st.name || "";
      const img = document.createElement("img");
      img.src = st.url; img.loading = "lazy"; img.alt = st.name || "ملصق";
      d.append(img); sg.append(d);
    });
    renderGroupStickers();
  }
  onDecorationsChanged();
}


// ---------- الإنجازات (للمستخدمين + إدارة المشرف) ----------
let achievementsMessagesSent = 0;
async function loadAchievements() {
  try {
    const data = await api("/api/achievements");
    achievements = Array.isArray(data.achievements) ? data.achievements : [];
    achievementsMessagesSent = Number(data.messagesSent || 0);
    loadSiteAssets();
    renderAchievementsModal();
    if (siteAdminOpen() && siteAdminTab === "achievements") renderSiteAdmin();
  } catch (err) { console.error("achievements:", err); }
}

// نص الجائزة: عملات و/أو إطار
function achRewardText(a) {
  const parts = [];
  if (Number(a.rewardCoins) > 0) parts.push(`${Number(a.rewardCoins).toLocaleString("en-US")} coins`);
  if (a.rewardUrl) parts.push(a.rewardName || "frame");
  return parts.join(" + ") || "—";
}
function achRewardIcon(a, imgClass) { // صورة الجائزة: الإطار إن وُجد، وإلا صورة العملة
  const img = document.createElement("img");
  img.src = a.rewardUrl || "/coin.png"; img.alt = a.rewardUrl ? (a.rewardName || "frame") : "coins"; img.loading = "lazy";
  if (imgClass) img.className = imgClass;
  return img;
}

function renderAchievementsModal() {
  const list = $("achievementsList");
  if (!list) return;
  list.textContent = "";

  const summary = document.createElement("div");
  summary.className = "achievements-summary";
  summary.innerHTML = `<div class="ach-summary-top"><span class="ach-summary-title">🎯 Your tasks and rewards</span><span class="ach-summary-pill">Your messages: ${achievementsMessagesSent}</span></div><div class="ach-summary-sub muted tiny">Complete the requirements and claim your reward: coins added to your balance and a frame added to your profile.</div>`;
  list.append(summary);

  if (!achievements.length) {
    const empty = document.createElement("div");
    empty.className = "ach-empty";
    empty.textContent = "لا توجد مهام حالياً. سيتم عرض المهام هنا عند إضافتها.";
    list.append(empty);
    return;
  }

  achievements.forEach(a => {
    const target = Number(a.targetCount || 0);
    const progress = Number(a.progress || 0);
    const done = !!a.claimed;
    const claimable = !!a.claimable;
    const pct = target > 0 ? Math.min(100, Math.round((progress / target) * 100)) : (done ? 100 : 0);

    const card = document.createElement("div");
    card.className = "achievement-item" + (done ? " claimed" : "") + (claimable ? " claimable" : "");

    const reward = document.createElement("div");
    reward.className = "achievement-reward";
    const ring = document.createElement("div");
    ring.className = "achievement-reward-ring";
    ring.append(achRewardIcon(a));
    reward.append(ring);

    const info = document.createElement("div");
    info.className = "achievement-info";
    const titleEl = document.createElement("b");
    titleEl.className = "achievement-title";
    titleEl.textContent = a.title || "مهمة";
    info.append(titleEl);

    if (a.description) {
      const desc = document.createElement("p");
      desc.className = "achievement-desc";
      desc.textContent = a.description;
      info.append(desc);
    }

    if (target > 0) {
      const row = document.createElement("div");
      row.className = "ach-progress-row";
      const bar = document.createElement("div");
      bar.className = "ach-progress-bar";
      const fill = document.createElement("span");
      fill.style.width = pct + "%";
      bar.append(fill);
      const progText = document.createElement("span");
      progText.className = "ach-progress-text";
      progText.textContent = done ? "مكتمل ✓" : `${progress} / ${target} رسالة`;
      row.append(bar, progText);
      info.append(row);
    }

    const meta = document.createElement("div");
    meta.className = "achievement-meta";
    if (target <= 0) {
      const special = document.createElement("span");
      special.className = "achievement-chip subtle";
      special.textContent = "مهمة خاصة";
      meta.append(special);
    }
    const rewardLabel = document.createElement("span");
    rewardLabel.className = "achievement-chip";
    rewardLabel.textContent = (Number(a.rewardCoins) > 0 && !a.rewardUrl ? "🪙 Reward: " : "🎁 Reward: ") + achRewardText(a);
    meta.append(rewardLabel);
    info.append(meta);

    const actions = document.createElement("div");
    actions.className = "achievement-actions";
    if (done) {
      const badge = document.createElement("span");
      badge.className = "achievement-badge done";
      badge.textContent = "✓ تم الاستلام";
      actions.append(badge);
    } else if (claimable) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "primary";
      btn.textContent = "استلام";
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const data = await api(`/api/achievements/${a.id}/claim`, { method: "POST" });
          achievements = Array.isArray(data.achievements) ? data.achievements : achievements;
          achievementsMessagesSent = Number(data.messagesSent || achievementsMessagesSent);
          if (data.user) { me = data.user; updateProfileUI(); }
          loadSiteAssets();
          renderAchievementsModal();
          if (siteAdminOpen() && siteAdminTab === "achievements") renderSiteAdmin();
          const gotCoins = Number(data.coinsAwarded || 0);
          miniToast(gotCoins > 0 ? `🪙 Reward claimed: +${gotCoins.toLocaleString("en-US")} coins` + (a.rewardUrl ? " and a new frame" : "") : "Reward claimed and frame added to your profile", 2600);
        } catch (err) {
          btn.disabled = false;
          alert(err.message || "تعذّر استلام المكافأة.");
          loadAchievements();
        }
      };
      actions.append(btn);
    } else {
      const badge = document.createElement("span");
      badge.className = "achievement-badge pending";
      badge.textContent = target > 0 ? `متبقي ${Math.max(0, target - progress)}` : "غير متاح";
      actions.append(badge);
    }

    card.append(reward, info, actions);
    list.append(card);
  });
}

function openAchievementsModal() {
  const m = $("achievementsModal");
  if (!m) return;
  renderAchievementsModal();
  m.classList.remove("hidden");
  loadAchievements();
}
function closeAchievementsModal() { const m = $("achievementsModal"); if (m) m.classList.add("hidden"); }

$("achievementsBtn").onclick = openAchievementsModal;
$("closeAchievementsModal").onclick = closeAchievementsModal;
$("achievementsModal").addEventListener("click", e => { if (e.target === $("achievementsModal")) closeAchievementsModal(); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("achievementsModal").classList.contains("hidden")) {
    if (siteAdminOpen()) return;
    closeAchievementsModal();
  }
});

const siteAdminOverlay = $("siteAdminOverlay");
let siteAdminTab = "stickers";
function siteAdminOpen() { return siteAdminOverlay && !siteAdminOverlay.classList.contains("hidden"); }
function setSiteAdminMsg(text, bad) {
  const el = $("siteAdminMsg"); if (!el) return;
  el.textContent = text || ""; el.classList.toggle("bad", !!bad);
}
function openSiteAdmin() { if (siteAdminTab === "admins" && !siteOwner) siteAdminTab = "stickers"; setSiteAdminMsg(""); renderSiteAdmin(); siteAdminOverlay.classList.remove("hidden"); }
function closeSiteAdmin() { closeDecoCatMenu(); siteAdminOverlay.classList.add("hidden"); }

const SA_KINDS = {
  stickers:     { label: "ملصق",   tab: "saTabStickers",      add: "saAddStickers" },
  emojis:       { label: "إيموجي", tab: "saTabEmojis",        add: "saAddEmojis" },
  decorations:  { label: "frame",   tab: "saTabDecos",         add: "saAddDecos" },
  achievements: { label: "إنجاز",  tab: "saTabAchievements",  add: "saAddAchievements" }
};
// ----- فلتر ومجموعات الإطارات في لوحة المشرف -----
let saDecoFilter = "all";
const SA_JSON = { "Content-Type": "application/json" };
function renderSaDecoCats() {
  const box = $("saDecoCats"); if (!box) return;
  box.textContent = "";
  const decos = (siteAssets.decorations || []).filter(d => !d.locked), cats = siteAssets.decorationCategories || [];
  if (saDecoFilter !== "all" && saDecoFilter !== "none" && !cats.some(c => String(c.id) === saDecoFilter)) saDecoFilter = "all"; // المجموعة حُذفت
  const chip = (key, label, count) => {
    const b = document.createElement("button"); b.type = "button";
    b.className = "sa-cat" + (saDecoFilter === key ? " active" : "");
    b.textContent = `${label} (${count})`;
    b.onclick = () => { saDecoFilter = key; renderSiteAdmin(); };
    return b;
  };
  box.append(chip("all", "الكل", decos.length));
  cats.forEach(c => {
    const wrap = document.createElement("span"); wrap.className = "sa-cat-wrap";
    const del = document.createElement("button"); del.type = "button"; del.className = "sa-cat-del"; del.textContent = "×"; del.title = "حذف المجموعة (تبقى إطاراتها بدون مجموعة)";
    let armed = null;
    del.onclick = () => {
      if (armed) { clearTimeout(armed); saRequest(`/api/admin/deco-categories/${c.id}`, { method: "DELETE" }); return; }
      del.classList.add("armed"); del.textContent = "حذف؟";
      armed = setTimeout(() => { armed = null; del.classList.remove("armed"); del.textContent = "×"; }, 2500);
    };
    wrap.append(chip(String(c.id), c.name, decos.filter(d => d.categoryId === c.id).length), del);
    box.append(wrap);
  });
  if (cats.length) box.append(chip("none", "بدون مجموعة", decos.filter(d => !d.categoryId).length));
  const add = document.createElement("button"); add.type = "button"; add.className = "sa-cat sa-cat-add"; add.textContent = "＋ مجموعة جديدة";
  add.onclick = () => {
    const input = document.createElement("input"); input.className = "sa-cat-input"; input.maxLength = 32; input.placeholder = "اسم المجموعة مثل Animals";
    const ok = document.createElement("button"); ok.type = "button"; ok.className = "sa-cat active"; ok.textContent = "إنشاء";
    const submit = () => { const name = input.value.trim(); if (!name) { input.focus(); return; } saRequest("/api/admin/deco-categories", { method: "POST", headers: SA_JSON, body: JSON.stringify({ name }) }); };
    ok.onclick = submit;
    input.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); submit(); } else if (e.key === "Escape") renderSiteAdmin(); };
    add.replaceWith(input, ok); input.focus();
  };
  box.append(add);
}
// قائمة كليك يمين على إطار: أزرار بأسماء المجموعات لوضع الإطار فيها (مع إنشاء مجموعة جديدة وإسناد الإطار لها مباشرة)
let saDecoMenuCleanup = null;
function closeDecoCatMenu() { if (saDecoMenuCleanup) { saDecoMenuCleanup(); saDecoMenuCleanup = null; } }
function openDecoCatMenu(ev, item) {
  closeDecoCatMenu();
  const cats = siteAssets.decorationCategories || [];
  const menu = document.createElement("div"); menu.className = "sa-deco-menu"; menu.dir = "ltr";
  const title = document.createElement("div"); title.className = "sa-deco-menu-title"; title.textContent = `مجموعة «${item.name || "frame"}»`;
  menu.append(title);
  const assign = categoryId => { closeDecoCatMenu(); saRequest(`/api/admin/decorations/${item.id}/category`, { method: "PUT", headers: SA_JSON, body: JSON.stringify({ categoryId }) }); };
  cats.forEach(c => {
    const cur = item.categoryId === c.id;
    const b = document.createElement("button"); b.type = "button"; b.className = "sa-deco-menu-btn" + (cur ? " current" : "");
    b.textContent = (cur ? "✓ " : "") + c.name;
    b.onclick = () => (cur ? closeDecoCatMenu() : assign(c.id));
    menu.append(b);
  });
  if (!cats.length) { const h = document.createElement("div"); h.className = "sa-deco-menu-hint"; h.textContent = "لا توجد مجموعات بعد، أنشئ أولاً من الأسفل."; menu.append(h); }
  if (item.categoryId) {
    const rm = document.createElement("button"); rm.type = "button"; rm.className = "sa-deco-menu-btn danger"; rm.textContent = "✖ إزالة من المجموعة";
    rm.onclick = () => assign(null); menu.append(rm);
  }
  const row = document.createElement("div"); row.className = "sa-deco-menu-new";
  const input = document.createElement("input"); input.maxLength = 32; input.placeholder = "＋ مجموعة جديدة…";
  const ok = document.createElement("button"); ok.type = "button"; ok.textContent = "إنشاء";
  const create = () => { const name = input.value.trim(); if (!name) { input.focus(); return; } closeDecoCatMenu(); saRequest("/api/admin/deco-categories", { method: "POST", headers: SA_JSON, body: JSON.stringify({ name, decorationId: item.id }) }); };
  ok.onclick = create;
  input.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); create(); } };
  row.append(input, ok); menu.append(row);
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(ev.clientX, innerWidth - r.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(ev.clientY, innerHeight - r.height - 8)) + "px";
  const onDown = e => { if (!menu.contains(e.target)) closeDecoCatMenu(); };
  const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); closeDecoCatMenu(); } }; // Escape يغلق القائمة فقط لا اللوحة
  const list = $("saList");
  document.addEventListener("mousedown", onDown, true); document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", closeDecoCatMenu); window.addEventListener("blur", closeDecoCatMenu); list.addEventListener("scroll", closeDecoCatMenu);
  saDecoMenuCleanup = () => {
    menu.remove();
    document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", closeDecoCatMenu); window.removeEventListener("blur", closeDecoCatMenu); list.removeEventListener("scroll", closeDecoCatMenu);
  };
}

// ----- حجم كل إطار: شريط تمرير مع معاينة مباشرة، والحفظ عند ترك الشريط -----
const DECO_SCALE_DEFAULT = 132; // يطابق --deco-scale في style.css
// setPreview تعرض الحجم أثناء السحب، و save تحفظه (null = الافتراضي)
function decoSizeControl(item, setPreview, save) {
  const box = document.createElement("div"); box.className = "sa-size";
  const range = document.createElement("input");
  range.type = "range"; range.min = "80"; range.max = "160"; range.step = "1";
  range.value = item.scale ? Math.round(item.scale * 100) : DECO_SCALE_DEFAULT;
  range.title = "حجم الإطار"; range.setAttribute("aria-label", "حجم الإطار " + (item.name || ""));
  const value = document.createElement("button");
  value.type = "button"; value.className = "sa-size-value"; value.title = "إعادة للحجم الافتراضي"; value.dir = "ltr";
  const preview = () => {
    value.textContent = range.value + "%";
    setPreview(Number(range.value));
  };
  range.oninput = preview;
  range.onchange = () => save(Number(range.value) / 100);
  value.onclick = () => { range.value = DECO_SCALE_DEFAULT; preview(); save(null); };
  preview();
  box.append(range, value);
  return box;
}

// ---- تبويب المشرفين (للمالك فقط) ----
async function renderSaAdmins() {
  const list = $("saList");
  list.textContent = "";
  $("saCount").textContent = "";
  let data;
  try { data = await api("/api/admin/admins"); }
  catch (err) { setSiteAdminMsg(err.message, true); return; }
  if (siteAdminTab !== "admins") return;
  list.textContent = "";
  $("saCount").textContent = data.admins.length + " مشرف";
  data.admins.forEach(a => {
    const row = document.createElement("div"); row.className = "sa-admin-row";
    const av = document.createElement("div"); av.className = "avatar sa-admin-avatar";
    renderAvatar(av, { id: a.id, username: a.username, displayName: a.displayName, avatarUrl: a.avatarUrl });
    const info = document.createElement("div"); info.className = "sa-admin-info";
    const nm = document.createElement("strong"); nm.textContent = a.displayName;
    const hd = document.createElement("span"); hd.className = "sa-admin-handle"; hd.dir = "ltr"; hd.textContent = "@" + a.username;
    info.append(nm, hd);
    row.append(av, info);
    if (a.isOwner) {
      const tag = document.createElement("span"); tag.className = "sa-admin-owner"; tag.textContent = "👑 المالك";
      row.append(tag);
    } else {
      const rm = document.createElement("button"); rm.type = "button"; rm.className = "sa-admin-remove"; rm.textContent = "إزالة";
      rm.onclick = async () => {
        if (!(await appConfirm({ title: "إزالة مشرف", description: `هل تريد إزالة @${a.username} من المشرفين؟ لن يستطيع فتح القائمة المخفية بعد الآن.`, icon: "🛡️", confirmText: "إزالة", danger: true }))) return;
        try { await api("/api/admin/admins/" + a.id, { method: "DELETE" }); setSiteAdminMsg("تمت الإزالة ✓"); renderSaAdmins(); }
        catch (err) { setSiteAdminMsg(err.message, true); }
      };
      row.append(rm);
    }
    list.append(row);
  });
}

function renderSiteAdmin() {
  closeDecoCatMenu();
  if (siteAdminTab === "admins" && !siteOwner) siteAdminTab = "stickers";
  const onAdmins = siteAdminTab === "admins";
  const onAchievements = siteAdminTab === "achievements";
  $("saTabAdmins").classList.toggle("hidden", !siteOwner);
  $("saTabAdmins").classList.toggle("active", onAdmins);
  $("saAddAdmins").classList.toggle("hidden", !onAdmins);
  $("saClearAllBtn").classList.toggle("hidden", onAdmins || onAchievements);
  $("saList").classList.toggle("sa-list-admins", onAdmins);
  $("saList").classList.toggle("sa-list-ach", onAchievements);
  $("saDecoCats").classList.add("hidden");

  if (onAdmins) {
    Object.values(SA_KINDS).forEach(c => { $(c.tab).classList.remove("active"); $(c.add).classList.add("hidden"); });
    $("saAddAdmins").classList.remove("hidden");
    $("saTabAdmins").classList.add("active");
    renderSaAdmins();
    return;
  }

  Object.entries(SA_KINDS).forEach(([k, cfg]) => {
    $(cfg.tab).classList.toggle("active", k === siteAdminTab);
    $(cfg.add).classList.toggle("hidden", k !== siteAdminTab);
  });

  const list = $("saList"); list.textContent = "";

  if (onAchievements) {
    $("saCount").textContent = achievements.length + " مهمة";
    achievements.forEach(a => {
      const target = Number(a.targetCount || 0);
      const card = document.createElement("div");
      card.className = "sa-item sa-achievement";
      const pic = document.createElement("div"); pic.className = "sa-pic";
      const img = achRewardIcon(a, "sa-deco-img");
      if (a.rewardUrl) { const circle = document.createElement("span"); circle.className = "sa-deco-avatar"; pic.append(circle); }
      pic.append(img);
      const body = document.createElement("div"); body.className = "sa-ach-body";
      const t = document.createElement("b"); t.textContent = a.title || "مهمة";
      const d = document.createElement("p"); d.className = "sa-ach-desc" + (a.description ? "" : " none"); d.textContent = a.description || "بدون وصف";
      const chips = document.createElement("div"); chips.className = "sa-ach-chips";
      const c1 = document.createElement("span"); c1.className = "sa-chip" + (target > 0 ? "" : " subtle");
      c1.textContent = target > 0 ? `المطلوب: ${target} رسالة` : "بدون شرط رسائل";
      const c2 = document.createElement("span"); c2.className = "sa-chip";
      c2.textContent = (Number(a.rewardCoins) > 0 && !a.rewardUrl ? "🪙 " : "🎁 ") + achRewardText(a);
      chips.append(c1, c2);
      body.append(t, d, chips);
      const del = document.createElement("button");
      del.type = "button"; del.className = "sa-del"; del.textContent = "🗑"; del.title = "حذف";
      let armed = null;
      del.onclick = () => {
        if (armed) {
          clearTimeout(armed);
          (async () => {
            setSiteAdminMsg("جارٍ الحذف…");
            try {
              const data = await api(`/api/admin/achievements/${a.id}`, { method: "DELETE" });
              achievements = Array.isArray(data.achievements) ? data.achievements : achievements;
              renderAchievementsModal();
              renderSiteAdmin();
              setSiteAdminMsg("تم حذف المهمة ✓");
            } catch (err) { setSiteAdminMsg(err.message, true); }
          })();
          return;
        }
        del.classList.add("armed"); del.textContent = "تأكيد؟";
        armed = setTimeout(() => { armed = null; del.classList.remove("armed"); del.textContent = "🗑"; }, 2500);
      };
      card.append(pic, body, del);
      list.append(card);
    });
    if (!achievements.length) { const p = document.createElement("p"); p.className = "sa-empty"; p.textContent = "لا توجد مهام بعد. أضف مهمة وحدد عدد الرسائل المطلوبة (اختياري)."; list.append(p); }
    return;
  }
  const isSt = siteAdminTab === "stickers", isDeco = siteAdminTab === "decorations";
  const allItems = (siteAssets[siteAdminTab] || []).filter(x => !x.locked);
  $("saDecoCats").classList.toggle("hidden", !isDeco);
  if (isDeco) renderSaDecoCats();
  const items = isDeco ? allItems.filter(d => decoInFilter(d, saDecoFilter)) : allItems;
  $("saCount").textContent = (items.length !== allItems.length ? items.length + " من " : "") + allItems.length + " " + SA_KINDS[siteAdminTab].label;
  items.forEach(item => {
    const card = document.createElement("div");
    card.className = "sa-item" + (isSt ? " sa-sticker" : "") + (isDeco ? " sa-deco" : "");
    const pic = document.createElement("div"); pic.className = "sa-pic";
    if (item.char) pic.textContent = item.char;
    else {
      const img = document.createElement("img"); img.src = item.url; img.alt = item.name || ""; img.loading = "lazy";
      if (isDeco) {
        const circle = document.createElement("span"); circle.className = "sa-deco-avatar";
        pic.append(circle); img.className = "sa-deco-img";
      }
      pic.append(img);
    }
    card.append(pic);
    const sizeControl = isDeco ? decoSizeControl(item,
      pct => { const img = pic.querySelector(".sa-deco-img"); img.style.width = img.style.height = pct + "%"; },
      scale => saRequest(`/api/admin/decorations/${item.id}/scale`, { method: "PUT", headers: SA_JSON, body: JSON.stringify({ scale }) })) : null;
    if (isDeco) {
      card.title = "كليك يمين لوضع الإطار في مجموعة";
      card.oncontextmenu = ev => { ev.preventDefault(); openDecoCatMenu(ev, item); };
    }
    if (!item.char) {
      const name = document.createElement("input");
      name.className = "sa-name"; name.value = item.name || ""; name.maxLength = 32; name.title = "الاسم (اضغط Enter للحفظ)";
      name.onchange = () => saRequest(`/api/admin/${siteAdminTab}/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.value }) });
      card.append(name);
    }
    if (sizeControl) card.append(sizeControl);
    const del = document.createElement("button");
    del.type = "button"; del.className = "sa-del"; del.textContent = "🗑"; del.title = "حذف";
    let armed = null;
    del.onclick = () => {
      if (armed) { clearTimeout(armed); saRequest(`/api/admin/${siteAdminTab}/${item.id}`, { method: "DELETE" }); return; }
      del.classList.add("armed"); del.textContent = "تأكيد؟";
      armed = setTimeout(() => { armed = null; del.classList.remove("armed"); del.textContent = "🗑"; }, 2500);
    };
    if (isDeco) {
      const cat = (siteAssets.decorationCategories || []).find(c => c.id === item.categoryId);
      if (cat) { const badge = document.createElement("span"); badge.className = "sa-cat-badge"; badge.textContent = cat.name; badge.title = cat.name; card.append(badge); }
    }
    card.append(del); list.append(card);
  });
  if (!items.length) { const p = document.createElement("p"); p.className = "sa-empty"; p.textContent = allItems.length ? "لا توجد إطارات في هذه المجموعة." : "لا توجد عناصر بعد."; list.append(p); }
}

// رفع أي عدد من الملفات: يُقسَّم تلقائياً إلى طلبات (20 ملفاً في الطلب) تقنياً فقط، وليس حداً أقصى للعدد.
// الحقول الإضافية (رابط أو إيموجيات نصية) تُرسل مع آخر دفعة.
async function saUploadBatches(url, files, extra) {
  const SIZE = 20, chunks = [];
  for (let i = 0; i < files.length; i += SIZE) chunks.push(files.slice(i, i + SIZE));
  if (!chunks.length) chunks.push([]); // رابط أو إيموجيات نصية بلا ملفات
  let uploaded = 0;
  for (let i = 0; i < chunks.length; i++) {
    const fd = new FormData();
    chunks[i].forEach(f => fd.append("files", f));
    if (i === chunks.length - 1) Object.entries(extra || {}).forEach(([k, v]) => fd.append(k, v));
    if (files.length) setSiteAdminMsg(`جارٍ الرفع… ${uploaded}/${files.length}`);
    try {
      const data = await api(url, { method: "POST", body: fd });
      siteAssets = pickSiteAssets(data);
      renderSiteAssets(); renderSiteAdmin();
      uploaded += chunks[i].length;
    } catch (err) {
      setSiteAdminMsg(files.length ? `تم رفع ${uploaded} من ${files.length} قبل حدوث خطأ: ${err.message}` : err.message, true);
      return false;
    }
  }
  setSiteAdminMsg("Saved ✓");
  return true;
}
async function saRequest(url, options) {
  setSiteAdminMsg("جارٍ التنفيذ…");
  try {
    const data = await api(url, options);
    siteAssets = pickSiteAssets(data);
    renderSiteAssets(); renderSiteAdmin(); setSiteAdminMsg("Saved ✓");
    return true;
  } catch (err) { setSiteAdminMsg(err.message, true); return false; }
}

if (siteAdminOverlay) {
  $("saTabStickers").onclick = () => { siteAdminTab = "stickers"; renderSiteAdmin(); };
  $("saTabEmojis").onclick = () => { siteAdminTab = "emojis"; renderSiteAdmin(); };
  $("saTabDecos").onclick = () => { siteAdminTab = "decorations"; renderSiteAdmin(); };
  $("saTabAchievements").onclick = () => { siteAdminTab = "achievements"; setSiteAdminMsg(""); renderSiteAdmin(); };
  $("saTabAdmins").onclick = () => { siteAdminTab = "admins"; setSiteAdminMsg(""); renderSiteAdmin(); };
  const addAdmin = async () => {
    const name = $("saAdminName").value.trim();
    if (!name) { setSiteAdminMsg("اكتب اسم المستخدم (Handle) أولاً.", true); return; }
    setSiteAdminMsg("جارٍ التنفيذ…");
    try {
      await api("/api/admin/admins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: name }) });
      $("saAdminName").value = ""; setSiteAdminMsg("تمت إضافة المشرف ✓"); renderSaAdmins();
    } catch (err) { setSiteAdminMsg(err.message, true); }
  };
  $("saAdminAddBtn").onclick = addAdmin;
  $("saAdminName").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addAdmin(); } });
  $("saClearAllBtn").onclick = async () => {
    const n = (siteAssets.stickers || []).length, m = (siteAssets.emojis || []).length;
    const ok = await appConfirm({
      title: "حذف كل الإيموجيات والملصقات",
      description: `سيتم حذف ${m} إيموجي و${n} ملصق من الموقع نهائياً، ولن يستطيع المستخدمون استخدامها. ما أُرسل منها سابقاً في الرسائل قد لا يظهر. لا يشمل ذلك إيموجيات وملصقات المجموعات ولا إطارات الصور. لا يمكن التراجع.`,
      icon: "🗑️", confirmText: "حذف الكل", danger: true
    });
    if (ok) saRequest("/api/admin/clear-emojis-stickers", { method: "DELETE" });
  };
  $("siteAdminClose").onclick = closeSiteAdmin;
  siteAdminOverlay.addEventListener("click", e => { if (e.target === siteAdminOverlay) closeSiteAdmin(); });

  $("saStickerAddBtn").onclick = async () => {
    const files = [...$("saStickerFiles").files], url = $("saStickerUrl").value.trim();
    if (await saUploadBatches("/api/admin/stickers", files, url ? { url } : {})) { $("saStickerFiles").value = ""; $("saStickerUrl").value = ""; }
  };
  $("saEmojiAddBtn").onclick = async () => {
    const files = [...$("saEmojiFiles").files], chars = $("saEmojiChars").value;
    if (await saUploadBatches("/api/admin/emojis", files, chars.trim() ? { chars } : {})) { $("saEmojiFiles").value = ""; $("saEmojiChars").value = ""; }
  };

  $("saDecoAddBtn").onclick = async () => {
    const files = [...$("saDecoFiles").files];
    if (!files.length) { setSiteAdminMsg("اختر صور الإطارات أولاً.", true); return; }
    if (await saUploadBatches("/api/admin/decorations", files)) $("saDecoFiles").value = "";
  };

  const saAchFileUi = () => {
    const f = $("saAchFrameFile") && $("saAchFrameFile").files[0];
    const nameEl = $("saAchFrameName"), prev = $("saAchPreview");
    if (!nameEl || !prev) return;
    if (prev.dataset.url) { URL.revokeObjectURL(prev.dataset.url); delete prev.dataset.url; }
    if (f) {
      const url = URL.createObjectURL(f);
      prev.dataset.url = url; prev.src = url; prev.classList.remove("hidden");
      nameEl.textContent = f.name;
    } else {
      prev.removeAttribute("src"); prev.classList.add("hidden");
      nameEl.textContent = "📁 Choose frame image · PNG, GIF or WebP";
    }
  };
  if ($("saAchFrameFile")) $("saAchFrameFile").addEventListener("change", saAchFileUi);
  if ($("saAchAddBtn")) $("saAchAddBtn").onclick = async () => {
    const title = $("saAchTitle").value.trim();
    const description = $("saAchDesc").value.trim();
    const targetCount = Math.max(0, parseInt($("saAchTarget").value, 10) || 0);
    const rewardName = $("saAchRewardName").value.trim();
    const file = $("saAchFrameFile").files[0];
    if (!title) { setSiteAdminMsg("اكتب عنوان المهمة / الإنجاز.", true); return; }
    const coinsRaw = $("saAchCoins").value.trim();
    if (coinsRaw !== "" && !/^\d+$/.test(coinsRaw)) { setSiteAdminMsg("The coin reward must be a whole number.", true); return; }
    const rewardCoins = coinsRaw === "" ? 0 : parseInt(coinsRaw, 10);
    if (!file && rewardCoins <= 0) { setSiteAdminMsg("Set a task reward: coins, a frame image, or both.", true); return; }
    const fd = new FormData();
    fd.append("rewardCoins", String(rewardCoins));
    fd.append("title", title);
    fd.append("description", description);
    fd.append("targetCount", String(targetCount));
    fd.append("rewardName", rewardName || title);
    if (file) fd.append("files", file);
    setSiteAdminMsg("Adding…");
    try {
      const data = await api("/api/admin/achievements", { method: "POST", body: fd });
      achievements = Array.isArray(data.achievements) ? data.achievements : achievements;
      $("saAchTitle").value = ""; $("saAchDesc").value = ""; $("saAchTarget").value = ""; $("saAchRewardName").value = ""; $("saAchCoins").value = ""; $("saAchFrameFile").value = ""; saAchFileUi();
      renderAchievementsModal();
      renderSiteAdmin();
      setSiteAdminMsg("تمت إضافة المهمة ✓");
    } catch (err) { setSiteAdminMsg(err.message, true); }
  };
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && siteAdminOpen()) { closeSiteAdmin(); return; }
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== "Period") return;
    if (!me || !siteAdmin) return;
    e.preventDefault();
    if (siteAdminOpen()) closeSiteAdmin(); else openSiteAdmin();
  });
}



// ================== البحث في قائمة الإيموجي والملصقات ==================
// كلمات مفتاحية (عربي + إنجليزي) للإيموجيات النصية الافتراضية؛ إيموجيات الصور والملصقات تُبحث بأسمائها.
const EMOJI_KEYWORDS = {
  "😀": "ابتسامة سعيد وجه smile grin happy", "😃": "ابتسامة سعيد فرح smile happy", "😄": "ابتسامة ضحك فرح laugh smile", "😁": "ابتسامة اسنان grin teeth",
  "😆": "ضحك قهقهة laugh lol", "😅": "عرق ارتباك ضحك nervous sweat laugh", "😂": "ضحك دموع بكاء من الضحك laugh cry tears lol", "🤣": "ضحك يتدحرج rofl laugh",
  "😊": "ابتسامة خجل سعيد blush smile", "😇": "ملاك بريء angel innocent", "🙂": "ابتسامة خفيفة slight smile", "🙃": "مقلوب عكس upside down",
  "😉": "غمزة wink", "😌": "ارتياح راحة relieved calm", "😍": "حب عيون قلوب اعجاب love heart eyes", "🥰": "حب قلوب وجه love hearts adore",
  "😘": "قبلة بوسة kiss", "😗": "قبلة kiss", "😙": "قبلة kiss", "😚": "قبلة kiss", "😋": "لذيذ طعم yum tasty delicious", "😛": "لسان tongue",
  "😝": "لسان غمز tongue", "😜": "لسان غمزة مزاح tongue wink", "🤪": "مجنون جنون crazy zany", "🤨": "شك حاجب suspicious eyebrow", "🧐": "تفحص نظارة monocle",
  "🤓": "غبي مهووس نظارة nerd", "😎": "كول نظارة شمسية cool sunglasses", "🤩": "نجوم اعجاب انبهار star struck wow", "🥳": "حفلة احتفال party celebrate", "😏": "غرور سخرية smirk",
  "😒": "ملل استياء unamused", "😞": "حزين sad disappointed", "😔": "حزين متأمل pensive sad", "😟": "قلق worried", "😕": "حيرة confused", "🙁": "حزين sad",
  "☹️": "حزين عبوس sad frown", "😣": "معاناة persevere", "😖": "ارتباك confounded", "😫": "تعب tired", "😩": "تعب ارهاق weary", "🥺": "رجاء عطوف توسل pleading puppy",
  "😢": "بكاء دمعة cry sad tear", "😭": "بكاء شديد نحيب sob cry", "😤": "غضب عصبية huff angry", "😠": "غضب زعل angry", "😡": "غضب عصبي angry mad rage", "🤬": "شتم سب غضب curse swear",
  "🤯": "صدمة انفجار mind blown shock", "😳": "خجل صدمة flushed embarrassed", "🥵": "حر حرارة hot", "🥶": "برد جليد cold freezing", "😱": "صراخ خوف scream fear shock",
  "😨": "خوف fear scared", "😰": "قلق عرق anxious", "😥": "حزن راحة sad relieved", "😓": "عرق تعب sweat", "🤗": "عناق حضن hug", "🤔": "تفكير يفكر think thinking",
  "🤭": "ضحك خفي hand over mouth giggle", "🤫": "صمت اسكت shush quiet", "🤥": "كذب pinocchio lie", "😶": "صامت بدون فم silent no mouth", "😐": "محايد neutral",
  "😑": "بلا تعبير expressionless", "😬": "توتر grimace", "🙄": "تدوير عيون ملل eye roll", "😯": "دهشة hushed", "😦": "عبوس frown", "😧": "قلق anguished",
  "😮": "دهشة فم مفتوح wow open mouth", "😲": "ذهول astonished", "😴": "نوم نعاس sleep zzz", "🤤": "سيلان لعاب drool", "😪": "نعاس sleepy", "😵‍💫": "دوخة دوار dizzy",
  "🤐": "سحاب فم صمت zipper mouth", "🥴": "دوخة woozy", "❤️": "قلب حب احمر heart love red", "🧡": "قلب برتقالي orange heart", "💛": "قلب اصفر yellow heart",
  "💚": "قلب اخضر green heart", "💙": "قلب ازرق blue heart", "💜": "قلب بنفسجي purple heart", "🖤": "قلب اسود black heart", "🤍": "قلب ابيض white heart", "🤎": "قلب بني brown heart",
  "💔": "قلب مكسور حزن broken heart", "❤️‍🔥": "قلب نار حب heart fire", "❤️‍🩹": "قلب شفاء heart mending", "❣️": "قلب تعجب heart exclamation", "💕": "قلبين حب two hearts",
  "💞": "قلوب تدور revolving hearts", "💓": "نبض قلب heartbeat", "💗": "قلب ينمو growing heart", "💖": "قلب لامع sparkling heart", "✨": "بريق لمعان نجوم sparkles shine",
  "🌟": "نجمة لامعة glowing star", "💫": "دوخة نجمة dizzy star", "🔥": "نار حريق fire hot lit", "⭐": "نجمة star", "💥": "انفجار صدمة boom collision",
  "🎉": "احتفال حفلة مبروك party tada congrats", "🎊": "احتفال كرة confetti", "🎈": "بالون balloon", "🎁": "هدية gift present", "🏆": "كأس جائزة بطولة trophy winner",
  "👑": "تاج ملك ملكة crown king queen", "🐱": "قطة قط cat", "🐶": "كلب dog"
};
function normSearch(t) {
  return String(t || "").toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")   // التشكيل والتطويل
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/\uFE0F/g, "").trim();
}
const _normKeywords = {};
function emojiKeywordText(ch) {
  if (!(ch in _normKeywords)) _normKeywords[ch] = normSearch((EMOJI_KEYWORDS[ch] || EMOJI_KEYWORDS[ch.replace(/\uFE0F/g, "")] || ""));
  return _normKeywords[ch];
}
function searchTextOf(el, isStd) {
  const parts = [el.title, el.getAttribute("aria-label"), el.dataset && el.dataset.name];
  const img = el.querySelector && el.querySelector("img"); if (img) parts.push(img.alt);
  const titled = el.querySelector && el.querySelector("[title]"); if (titled) parts.push(titled.title);
  if (isStd) { const ch = el.textContent.trim(); if (ch) { parts.push(ch); parts.push(emojiKeywordText(ch)); } }
  return normSearch(parts.filter(Boolean).join(" "));
}
function activeEmojiTabKind() {
  if (emojiTabStickers && emojiTabStickers.classList.contains("active")) return "stickers";
  if (emojiTabGroup && emojiTabGroup.classList.contains("active")) return "group";
  return "emoji";
}
function filterPickerGrid(grid, q, isStd) {
  if (!grid) return 0;
  let visible = 0, heading = null, headingHas = false;
  const closeHeading = () => { if (heading) heading.classList.toggle("search-hidden", Boolean(q) && !headingHas); };
  [...grid.children].forEach(el => {
    if (el.classList.contains("picker-aux")) { // عناوين المفضلة / زر النجمة العائم: ليست نتائج بحث
      if (el.classList.contains("fav-heading")) el.classList.toggle("search-hidden", Boolean(q));
      return;
    }
    if (el.classList.contains("group-emoji-subtitle")) { closeHeading(); heading = el; headingHas = false; return; }
    const match = !q || searchTextOf(el, isStd).includes(q);
    el.classList.toggle("search-hidden", !match);
    if (match) { visible++; headingHas = true; }
  });
  closeHeading();
  return visible;
}
function applyEmojiSearch() {
  const input = $("emojiSearchInput"); if (!input) return;
  const q = normSearch(input.value);
  $("emojiSearchClear")?.classList.toggle("hidden", !input.value);
  const counts = {
    emoji: filterPickerGrid($("standardEmojiGrid"), q, true),
    stickers: filterPickerGrid($("stickerGrid"), q, false),
    group: filterPickerGrid($("groupEmojiPickerGrid"), q, false)
  };
  const empty = $("emojiSearchEmpty");
  if (empty) empty.classList.toggle("hidden", !q || counts[activeEmojiTabKind()] > 0);
}
(function initEmojiSearch() {
  const input = $("emojiSearchInput"); if (!input) return;
  input.addEventListener("input", applyEmojiSearch);
  input.addEventListener("click", e => e.stopPropagation());
  input.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") { // أول ضغطة تمسح النص، وإن كان فارغاً تُغلق القائمة
      e.preventDefault();
      if (input.value) { input.value = ""; applyEmojiSearch(); } else $("emojiPickerMenu").classList.add("hidden");
    } else if (e.key === "Enter") { // Enter يختار أول نتيجة ظاهرة
      e.preventDefault();
      const kind = activeEmojiTabKind();
      const grid = kind === "stickers" ? $("stickerGrid") : kind === "group" ? $("groupEmojiPickerGrid") : $("standardEmojiGrid");
      const first = [...grid.children]
        .filter(el => !el.classList.contains("search-hidden") && !el.classList.contains("group-emoji-subtitle") && !el.classList.contains("picker-aux"))
        .sort((a, b) => (parseInt(a.style.order, 10) || 0) - (parseInt(b.style.order, 10) || 0))[0]; // المفضلة تظهر أولاً بصرياً (CSS order)
      if (first) (first.querySelector("button.group-picker-emoji") || first).click();
    }
  });
  $("emojiSearchClear").onclick = e => { e.stopPropagation(); input.value = ""; applyEmojiSearch(); input.focus(); };
  // القوائم تُعاد بناؤها ديناميكياً (ملصقات الموقع/المجموعات، تغيّر المجموعة النشطة…) فنعيد تطبيق البحث تلقائياً
  const obs = new MutationObserver(() => { applyFavoriteOrder(); applyEmojiSearch(); }); // القوائم تُعاد بناؤها: نعيد ترتيب المفضلة تلقائياً
  ["standardEmojiGrid", "stickerGrid", "groupEmojiPickerGrid"].forEach(id => { const g = $(id); if (g) obs.observe(g, { childList: true }); });
})();



// ================== المفضلة: GIFs / إيموجي / ملصقات ==================
// تُحفظ في الخادم لكل مستخدم. الإيموجي والملصقات المفضلة تصعد إلى مقدمة قوائمها (CSS order)، والـ GIFs لها زر "المفضلة" في قائمتها.
const favs = { gifs: [], emojis: [], stickers: [] }; // الأحدث أولاً (gifs: كائنات، والباقي مفاتيح)
const emojiFavKey = el => el.dataset.token || el.textContent.trim();
function isFav(kind, key) { return kind === "gifs" ? favs.gifs.some(g => g.url === key) : favs[kind].includes(key); }

async function loadFavorites() {
  try {
    const d = await api("/api/favorites");
    favs.gifs = d.gifs || []; favs.emojis = d.emojis || []; favs.stickers = d.stickers || [];
  } catch (e) { console.error("favorites:", e); }
  refreshFavoriteUI();
}
function resetFavorites() { favs.gifs = []; favs.emojis = []; favs.stickers = []; refreshFavoriteUI(); }

async function toggleFavorite(kind, key, data) {
  const snapshot = { gifs: favs.gifs.slice(), emojis: favs.emojis.slice(), stickers: favs.stickers.slice() };
  const had = isFav(kind, key);
  // تحديث فوري ثم مزامنة مع الخادم (مع تراجع إذا فشلت)
  if (kind === "gifs") favs.gifs = had ? favs.gifs.filter(g => g.url !== key) : [data, ...favs.gifs];
  else favs[kind] = had ? favs[kind].filter(k => k !== key) : [key, ...favs[kind]];
  refreshFavoriteUI();
  try {
    if (had) await api(`/api/favorites/${kind}?key=${encodeURIComponent(key)}`, { method: "DELETE" });
    else await api(`/api/favorites/${kind}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, data }) });
  } catch (err) {
    favs.gifs = snapshot.gifs; favs.emojis = snapshot.emojis; favs.stickers = snapshot.stickers;
    refreshFavoriteUI();
    alert(err.message || "تعذّر تحديث المفضلة.");
  }
}

function refreshFavoriteUI() {
  favFloat.style.display = "none"; // موضعه يتغير بعد إعادة الترتيب
  applyFavoriteOrder();
  syncGifFavorites();
  if (gifState.favMode) { const st = gifResults.scrollTop; showGifFavorites(); gifResults.scrollTop = st; } // نحافظ على موضع التمرير
}

// --- الإيموجي والملصقات: المفضلة في المقدمة ---
const FAV_GRIDS = [
  { id: "standardEmojiGrid", kind: "emojis", isItem: el => el.tagName === "SPAN", key: emojiFavKey },
  { id: "stickerGrid", kind: "stickers", isItem: el => el.classList.contains("sticker-item"), key: el => el.dataset.url },
  { id: "groupEmojiPickerGrid", kind: "emojis", isItem: el => el.classList.contains("group-picker-emoji-wrap"), key: el => el.dataset.token }
];
function applyFavoriteOrder() {
  ensureFavAux();
  FAV_GRIDS.forEach(({ id, kind, isItem, key }) => {
    const grid = $(id); if (!grid) return;
    const index = new Map(favs[kind].map((k, i) => [k, i]));
    let count = 0;
    [...grid.children].filter(isItem).forEach(el => {
      const i = index.get(key(el));
      const on = i !== undefined;
      if (on) count++;
      const order = on ? String(i - 100000) : ""; // سالب = قبل الجميع، والأحدث إضافةً أولاً
      if (el.style.order !== order) el.style.order = order;
      el.classList.toggle("is-fav", on);
      const star = el.querySelector(":scope > .fav-star-btn");
      if (star && star.textContent !== (on ? "★" : "☆")) star.textContent = on ? "★" : "☆";
    });
    syncFavHeadings(grid, count);
    if (id === "groupEmojiPickerGrid") { // في المحادثة الخاصة: لا نترك عنوان مجموعة فارغاً بعد نقل إيموجياتها للمفضلة
      let sub = null, rest = 0;
      const close = () => { if (sub) sub.style.display = rest ? "" : "none"; };
      [...grid.children].forEach(el => {
        if (el.classList.contains("group-emoji-subtitle")) { close(); sub = el; rest = 0; }
        else if (isItem(el) && !el.classList.contains("is-fav")) rest++;
      });
      close();
    }
  });
}
function syncFavHeadings(grid, count) {
  let top = grid.querySelector(":scope > .fav-heading:not(.fav-heading-all)");
  let all = grid.querySelector(":scope > .fav-heading-all");
  if (!count) { if (top) top.remove(); if (all) all.remove(); return; }
  if (!top) { top = document.createElement("div"); top.className = "picker-aux fav-heading"; top.textContent = "⭐ المفضلة"; top.style.order = "-100001"; grid.prepend(top); }
  if (!all) { all = document.createElement("div"); all.className = "picker-aux fav-heading fav-heading-all"; all.textContent = "الكل"; grid.prepend(all); } // order 0: أول عناصر الباقي
}
// نجمة على كل ملصق (إضافة idempotent لأن القوائم تُعاد بناؤها)
function ensureFavAux() {
  const sg = $("stickerGrid");
  if (sg) sg.querySelectorAll(":scope > .sticker-item").forEach(it => {
    if (it.querySelector(":scope > .fav-star-btn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "fav-star-btn"; b.textContent = "☆"; b.setAttribute("aria-label", "المفضلة");
    b.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); if (it.dataset.url) toggleFavorite("stickers", it.dataset.url); };
    it.append(b);
  });
  const gg = $("groupEmojiPickerGrid");
  if (gg) gg.querySelectorAll(":scope > .group-picker-emoji-wrap").forEach(w => {
    if (w.querySelector(":scope > .fav-star-btn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "fav-star-btn"; b.textContent = "☆"; b.setAttribute("aria-label", "المفضلة");
    b.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); if (w.dataset.token) toggleFavorite("emojis", w.dataset.token); };
    w.append(b);
  });
  const eg = $("standardEmojiGrid");
  if (eg && !favFloat.isConnected) eg.append(favFloat);
}

// نجمة عائمة واحدة تظهر عند المرور على إيموجي (لا نضيف عناصر داخل الإيموجي حتى لا يتغير نصه عند الإدراج)
const favFloat = document.createElement("button");
favFloat.type = "button"; favFloat.className = "picker-aux fav-star-btn fav-float-btn"; favFloat.setAttribute("aria-label", "المفضلة"); favFloat.style.display = "none";
let favFloatTarget = null;
favFloat.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); if (favFloatTarget) toggleFavorite("emojis", emojiFavKey(favFloatTarget)); };
(function initFavFloat() {
  const g = $("standardEmojiGrid");
  if (!g || !window.matchMedia("(hover: hover)").matches) return;
  g.addEventListener("mouseover", e => {
    const sp = e.target.closest("span");
    if (!sp || sp.parentElement !== g) return;
    const on = isFav("emojis", emojiFavKey(sp));
    favFloatTarget = sp;
    favFloat.textContent = on ? "★" : "☆"; favFloat.classList.toggle("on", on);
    favFloat.style.left = sp.offsetLeft + "px"; favFloat.style.top = sp.offsetTop + "px"; favFloat.style.display = "grid";
  });
  g.addEventListener("mouseleave", () => { favFloat.style.display = "none"; favFloatTarget = null; });
})();

// --- كليك يمين (ماوس) / ضغط مطوّل (لمس) على أي عنصر لتبديل المفضلة ---
function setupFavGestures(container, resolve) {
  if (!container) return;
  let timer = null, lastLong = 0, suppress = false, touchActive = false, sx = 0, sy = 0;
  const cancel = () => clearTimeout(timer);
  container.addEventListener("contextmenu", e => {
    const r = resolve(e.target); if (!r) return;
    e.preventDefault(); cancel();
    if (Date.now() - lastLong < 900) return; // منع التبديل مرتين (ضغط مطوّل يطلق contextmenu أيضاً على بعض الأجهزة)
    lastLong = Date.now();
    if (touchActive) suppress = true;
    toggleFavorite(r.kind, r.key, r.data);
  });
  container.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") return;
    touchActive = true;
    const r = resolve(e.target); if (!r) return;
    sx = e.clientX; sy = e.clientY; cancel();
    timer = setTimeout(() => {
      if (Date.now() - lastLong < 900) return;
      lastLong = Date.now(); suppress = true;
      if (navigator.vibrate) navigator.vibrate(15);
      toggleFavorite(r.kind, r.key, r.data);
    }, 520);
  });
  const end = () => { cancel(); setTimeout(() => { touchActive = false; }, 60); };
  container.addEventListener("pointerup", end);
  container.addEventListener("pointercancel", end);
  container.addEventListener("pointermove", e => { if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) cancel(); });
  // بعد الضغط المطوّل لا نُنفّذ النقر (حتى لا يُرسَل الملصق / يُدرج الإيموجي)
  container.addEventListener("click", e => { if (suppress) { suppress = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
setupFavGestures($("standardEmojiGrid"), t => {
  const sp = t.closest("span"); if (!sp || sp.parentElement !== $("standardEmojiGrid")) return null;
  const key = emojiFavKey(sp); return key ? { kind: "emojis", key } : null;
});
setupFavGestures($("groupEmojiPickerGrid"), t => {
  const w = t.closest(".group-picker-emoji-wrap"); return w && w.dataset.token ? { kind: "emojis", key: w.dataset.token } : null;
});
setupFavGestures($("stickerGrid"), t => {
  const it = t.closest(".sticker-item"); return it && it.dataset.url ? { kind: "stickers", key: it.dataset.url } : null;
});
setupFavGestures($("gifResults"), t => {
  const it = t.closest(".gif-item"); return it && it._gif ? { kind: "gifs", key: it._gif.url, data: it._gif } : null;
});

// --- GIFs: زر "المفضلة" داخل نفس قائمة الـ GIFs ---
function syncGifFavorites() {
  document.querySelectorAll("#gifResults .gif-item").forEach(it => {
    const on = isFav("gifs", it.dataset.url);
    it.classList.toggle("is-fav", on);
    const star = it.querySelector(":scope > .fav-star-btn");
    if (star && star.textContent !== (on ? "★" : "☆")) star.textContent = on ? "★" : "☆";
  });
}
function showGifFavorites() {
  gifState.favMode = true;
  gifState.reqId++; gifState.loading = false; // يلغي أي تحميل جارٍ حتى لا يختلط بالمفضلة
  resetGifResults();
  appendGifs(favs.gifs);
  setGifStatus(favs.gifs.length ? "" : "لا توجد صور متحركة مفضلة بعد ⭐ اضغط النجمة على أي صورة لإضافتها هنا");
  gifChips.querySelectorAll(".gif-chip").forEach(c => c.classList.toggle("active", c.dataset.fav === "1"));
}
applyFavoriteOrder();


// ================== المتجر والعملات ==================
// المستخدم: زر 🛍️ بجانب إضافة صديق ← صفحة المتجر. المشرف: Ctrl + M ← قائمة مخفية لإدارة الإطارات وأسعارها وربح العملات.
let coinState = { coins: 0, progress: 0, msgsPerReward: 5, reward: 2 };
let shopData = { items: [], equipped: null };
let adminShop = { items: [], settings: { msgsPerReward: 5, reward: 2 } };
const shopOpen = () => !$("shopView").classList.contains("hidden");
const shopAdminOpen = () => !$("shopAdminOverlay").classList.contains("hidden");
const fmtNum = n => Number(n || 0).toLocaleString("en-US");

function setCoinState(st) {
  if (!st) return;
  coinState = { ...coinState, ...st };
  $("coinPillCount").textContent = fmtNum(coinState.coins);
  $("shopBalance").textContent = fmtNum(coinState.coins);
  const per = Math.max(1, coinState.msgsPerReward), done = Math.min(coinState.progress, per);
  $("shopEarnText").textContent = `Every ${per} messages you send = ${coinState.reward} coins`;
  $("shopProgressBar").style.width = Math.round((done / per) * 100) + "%";
  $("shopProgressText").textContent = `${done} / ${per} messages until the next reward`;
  if (shopOpen()) renderShop();
}

// صورة شخصية للمعاينة مع إطار مباشر (لا تعتمد على قائمة الإطارات المحمّلة حتى تظهر فوراً بعد الإضافة)
function shopAvatar(sizeClass, frameUrl, scale) {
  const av = document.createElement("div");
  av.className = "avatar " + sizeClass;
  if (me && me.avatarUrl) av.style.backgroundImage = `url('${me.avatarUrl}')`;
  else av.textContent = ((me && (me.displayName || me.username)) || "?").slice(0, 1).toUpperCase();
  if (frameUrl) {
    const img = document.createElement("img");
    img.className = "avatar-decoration"; img.src = frameUrl; img.alt = ""; img.draggable = false;
    if (scale) img.style.setProperty("--deco-scale", scale);
    img.setAttribute("aria-hidden", "true");
    av.classList.add("has-decoration"); av.append(img);
  }
  return av;
}

async function loadShop() {
  try {
    const d = await api("/api/shop");
    shopData = { items: d.items || [], equipped: d.equipped || null };
    setCoinState({ coins: d.coins, progress: d.progress, msgsPerReward: d.msgsPerReward, reward: d.reward });
    renderShop();
  } catch (err) { console.error("shop:", err); }
}

function renderShop() {
  const grid = $("shopGrid"); if (!grid) return;
  grid.textContent = "";
  if (!shopData.items.length) {
    const p = document.createElement("p"); p.className = "shop-empty";
    p.textContent = "The shop is empty for now. Items added by the admin will appear here ✨";
    grid.append(p); return;
  }
  shopData.items.forEach(item => {
    const card = document.createElement("article");
    card.className = "shop-item" + (item.owned ? " owned" : "");
    const pic = document.createElement("div"); pic.className = "shop-item-pic";
    pic.append(shopAvatar("avatar-xl", item.url, item.scale));
    const name = document.createElement("b"); name.className = "shop-item-name"; name.textContent = item.name;
    const price = document.createElement("div"); price.className = "shop-price";
    if (item.free) {
      const pn = document.createElement("span"); pn.textContent = "مجاني للمشرفين"; price.append(pn);
    } else {
      price.innerHTML = '<img src="/coin.png" alt="" draggable="false">';
      const pn = document.createElement("span"); pn.textContent = fmtNum(item.price); price.append(pn);
    }
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "shop-buy";
    if (item.owned) {
      const on = shopData.equipped === item.decoKey;
      btn.textContent = on ? "✓ مُجهّز — إزالة" : "تجهيز الإطار";
      btn.classList.add(on ? "equipped" : "equip");
      btn.onclick = () => shopEquip(item, !on, btn);
    } else {
      const afford = coinState.coins >= item.price;
      btn.textContent = afford ? "Buy" : "رصيد غير كافٍ";
      btn.disabled = !afford;
      btn.onclick = () => shopBuy(item, btn);
    }
    card.append(pic, name, price, btn);
    grid.append(card);
  });
}

async function shopBuy(item, btn) {
  const ok = await appConfirm({ title: "Confirm purchase", description: `Buy the frame “${item.name}” for ${fmtNum(item.price)} coins?`, icon: "🛍️", confirmText: "Buy", danger: false });
  if (!ok) return;
  btn.disabled = true;
  try {
    const d = await api(`/api/shop/${item.id}/buy`, { method: "POST" });
    shopData = { items: d.items || [], equipped: d.equipped || null };
    setCoinState({ coins: d.coins, progress: d.progress, msgsPerReward: d.msgsPerReward, reward: d.reward });
    renderShop();
    miniToast(`تم شراء «${item.name}» ✓ يمكنك تجهيزه الآن`, 2600);
  } catch (err) { miniToast(err.message, 3000); loadShop(); }
}

async function shopEquip(item, equip, btn) {
  btn.disabled = true;
  try {
    const d = await api(`/api/shop/${item.id}/equip`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ equip }) });
    shopData = { items: d.items || [], equipped: d.equipped || null };
    if (d.user) { me = d.user; updateProfileUI(); }
    renderShop();
    miniToast(equip ? "تم تجهيز الإطار ✓" : "تمت إزالة الإطار", 1800);
  } catch (err) { miniToast(err.message, 3000); loadShop(); }
}

function openShop() {
  if (!me) return;
  $("profileMenuDropdown").classList.add("hidden");
  $("workspaceShell").classList.add("hidden");
  $("shopView").classList.remove("hidden");
  renderShop();
  loadShop();
}
function closeShop() {
  $("shopView").classList.add("hidden");
  $("workspaceShell").classList.remove("hidden");
}
$("shopBtn").onclick = openShop;
$("coinPill").onclick = () => (shopOpen() ? closeShop() : openShop());
$("shopBackBtn").onclick = closeShop;

// ----- القائمة المخفية لإدارة المتجر (Ctrl + M) -----
function setShopAdminMsg(text, bad) {
  const el = $("shopAdminMsg"); if (!el) return;
  el.textContent = text || ""; el.classList.toggle("bad", !!bad);
}
function applyAdminShop(d) {
  adminShop = { items: d.items || [], settings: d.settings || adminShop.settings };
  renderShopAdmin();
}
async function loadAdminShop(fillRates) {
  try {
    const d = await api("/api/admin/shop");
    adminShop = { items: d.items || [], settings: d.settings || adminShop.settings };
    if (fillRates) { $("shopRatePer").value = adminShop.settings.msgsPerReward; $("shopRateReward").value = adminShop.settings.reward; }
    renderShopAdmin();
  } catch (err) { setShopAdminMsg(err.message, true); }
}
function openShopAdmin() {
  if (siteAdminOpen()) closeSiteAdmin();
  setShopAdminMsg("");
  $("shopAdminOverlay").classList.remove("hidden");
  window.loadGameAdmin?.();
  renderShopAdmin();
  loadAdminShop(true);
}
function closeShopAdmin() { $("shopAdminOverlay").classList.add("hidden"); }

function renderShopAdmin() {
  const list = $("shopAdminList"); if (!list) return;
  list.textContent = "";
  $("shopAdminCount").textContent = adminShop.items.length + " frames in the shop";
  if (!adminShop.items.length) {
    const p = document.createElement("p"); p.className = "sa-empty"; p.textContent = "No frames in the shop yet. Add the first one using the form above.";
    list.append(p); return;
  }
  adminShop.items.forEach(item => {
    const row = document.createElement("div"); row.className = "shop-admin-row";
    const pic = document.createElement("div"); pic.className = "shop-admin-pic"; pic.append(shopAvatar("avatar-md", item.url, item.scale));
    const fields = document.createElement("div"); fields.className = "shop-admin-fields";
    const name = document.createElement("input"); name.type = "text"; name.value = item.name; name.maxLength = 32; name.setAttribute("aria-label", "اسم الإطار");
    const priceWrap = document.createElement("label"); priceWrap.className = "shop-admin-price";
    priceWrap.innerHTML = '<img src="/coin.png" alt="" draggable="false">';
    const price = document.createElement("input"); price.type = "number"; price.min = "0"; price.step = "1"; price.value = item.price; price.setAttribute("aria-label", "السعر");
    priceWrap.append(price);
    const save = async patch => {
      try { applyAdminShop(await api(`/api/admin/shop/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) })); setShopAdminMsg("Saved ✓"); }
      catch (err) { setShopAdminMsg(err.message, true); renderShopAdmin(); }
    };
    name.onchange = () => save({ name: name.value });
    price.onchange = () => save({ price: price.value });
    [name, price].forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") i.blur(); }));
    const size = decoSizeControl(item,
      pct => pic.querySelector(".avatar-decoration").style.setProperty("--deco-scale", pct / 100),
      scale => save({ scale }));
    fields.append(name, priceWrap, size);
    const del = document.createElement("button"); del.type = "button"; del.className = "sa-del"; del.textContent = "🗑 حذف";
    let armed = null;
    del.onclick = async () => {
      if (!armed) {
        del.classList.add("armed"); del.textContent = "تأكيد الحذف؟";
        armed = setTimeout(() => { armed = null; del.classList.remove("armed"); del.textContent = "🗑 حذف"; }, 3000);
        return;
      }
      clearTimeout(armed); armed = null; del.disabled = true;
      try { applyAdminShop(await api(`/api/admin/shop/${item.id}`, { method: "DELETE" })); setShopAdminMsg("Frame removed from the shop ✓"); }
      catch (err) { setShopAdminMsg(err.message, true); renderShopAdmin(); }
    };
    row.append(pic, fields, del);
    list.append(row);
  });
}

function shopAddFileUi() {
  const f = $("shopAddFile").files[0], pv = $("shopAddPreview");
  if (pv.dataset.url) { URL.revokeObjectURL(pv.dataset.url); pv.dataset.url = ""; }
  if (f) { const u = URL.createObjectURL(f); pv.dataset.url = u; pv.src = u; pv.classList.remove("hidden"); $("shopAddFileName").textContent = f.name; }
  else { pv.removeAttribute("src"); pv.classList.add("hidden"); $("shopAddFileName").textContent = "📁 Choose frame image · PNG, GIF or WebP"; }
}
$("shopAddFile").onchange = shopAddFileUi;
$("shopAddBtn").onclick = async () => {
  const file = $("shopAddFile").files[0], name = $("shopAddName").value.trim(), price = $("shopAddPrice").value.trim();
  if (!file) return setShopAdminMsg("Choose a frame image first.", true);
  if (price === "" || !/^\d+$/.test(price)) return setShopAdminMsg("Enter a valid price (a whole number, 0 or more).", true);
  const fd = new FormData();
  fd.append("name", name); fd.append("price", price); fd.append("files", file);
  const btn = $("shopAddBtn"); btn.disabled = true; setShopAdminMsg("Adding…");
  try {
    applyAdminShop(await api("/api/admin/shop", { method: "POST", body: fd }));
    $("shopAddName").value = ""; $("shopAddPrice").value = ""; $("shopAddFile").value = ""; shopAddFileUi();
    setShopAdminMsg("Frame added to the shop ✓");
  } catch (err) { setShopAdminMsg(err.message, true); }
  btn.disabled = false;
};
$("shopRateSave").onclick = async () => {
  try {
    const d = await api("/api/admin/coin-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ msgsPerReward: $("shopRatePer").value, reward: $("shopRateReward").value }) });
    adminShop.settings = d.settings || adminShop.settings;
    $("shopRatePer").value = adminShop.settings.msgsPerReward; $("shopRateReward").value = adminShop.settings.reward;
    setShopAdminMsg(`Saved ✓ — every ${adminShop.settings.msgsPerReward} messages = ${adminShop.settings.reward} coins`);
  } catch (err) { setShopAdminMsg(err.message, true); }
};
$("giveCoinsBtn").onclick = async () => {
  const username = $("giveCoinsUser").value.trim(), amount = $("giveCoinsAmount").value.trim();
  if (!username || !amount) { setShopAdminMsg("Enter the account name and number of coins.", true); return; }
  const btn = $("giveCoinsBtn"); btn.disabled = true; setShopAdminMsg("Giving…");
  try {
    const d = await api("/api/admin/give-coins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, amount }) });
    $("giveCoinsAmount").value = "";
    setShopAdminMsg(`Gave ${d.given} coins to ${d.displayName || d.username} (@${d.username}) ✓ — new balance: ${d.coins}`);
  } catch (err) { setShopAdminMsg(err.message, true); }
  finally { btn.disabled = false; }
};
$("giveCoinsAmount").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("giveCoinsBtn").click(); } });
$("giveCoinsUser").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("giveCoinsAmount").focus(); } });
$("shopAdminClose").onclick = closeShopAdmin;
$("shopAdminOverlay").addEventListener("mousedown", e => { if (e.target === $("shopAdminOverlay")) closeShopAdmin(); });

document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (shopAdminOpen()) { closeShopAdmin(); return; }
    // Esc يغلق صفحة المتجر فقط إن لم تكن هناك نافذة أخرى مفتوحة
    if (shopOpen() && !document.querySelector(".modal:not(.hidden), #appDialog:not(.hidden), .site-admin-overlay:not(.hidden)")) closeShop();
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== "KeyM") return;
  if (!me || !siteAdmin) return; // غير المشرفين لا يرون شيئاً
  e.preventDefault();
  if (shopAdminOpen()) closeShopAdmin(); else openShopAdmin();
});

// قائمة البروفايل تفتح على يمين لوحة المستخدم
function placeProfileMenu() {
  const menu = $("profileMenuDropdown");
  const r = $("userPanel").getBoundingClientRect();
  const left = Math.min(r.right + 8, window.innerWidth - menu.offsetWidth - 8);
  menu.style.left = Math.max(8, left) + "px";
}
$("userSettingsBtn").onclick = () => { if (me) openEditProfileModal(); };

// سحب حافة القائمة اليسرى لتكبيرها أو تصغيرها (نقرتان لإعادة الحجم الافتراضي)
(function () {
  const ws = document.querySelector(".workspace"), side = ws && ws.querySelector(".sidebar");
  if (!side) return;
  const handle = document.createElement("div");
  handle.className = "side-resizer";
  side.appendChild(handle);
  const apply = w => {
    ws.style.setProperty("--side-w", Math.min(480, Math.max(200, w)) + "px");
    ws.classList.add("resizable");
  };
  try { const w = Number(localStorage.getItem("sideWidth2")); if (w) apply(w); } catch (e) {}
  handle.onpointerdown = e => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("dragging");
    const left = side.getBoundingClientRect().left;
    handle.onpointermove = ev => apply(ev.clientX - left);
    handle.onpointerup = handle.onpointercancel = () => {
      handle.onpointermove = null;
      handle.classList.remove("dragging");
      try { localStorage.setItem("sideWidth2", parseInt(ws.style.getPropertyValue("--side-w"), 10) || ""); } catch (er) {}
    };
  };
  handle.ondblclick = () => {
    ws.classList.remove("resizable");
    try { localStorage.removeItem("sideWidth2"); } catch (e) {}
  };
})();

// سحب الفاصل بين أزرار القائمة والمحادثات للأعلى والأسفل (نقرتان للإرجاع)
(function () {
  const nav = document.querySelector("#sidebarPanel .side-nav"), handle = $("navResizer");
  if (!nav || !handle) return;
  const MIN = 48; // صف واحد على الأقل
  const apply = h => { nav.style.maxHeight = Math.round(Math.min(nav.scrollHeight || h, Math.max(MIN, h))) + "px"; };
  const save = () => { try { localStorage.setItem("navHeight", parseInt(nav.style.maxHeight, 10) || ""); } catch (e) {} };
  const reset = () => { nav.style.maxHeight = ""; save(); };
  // القائمة مخفية عند التحميل (scrollHeight = 0) لذلك نطبّق القيمة المحفوظة مباشرة
  try { const h = Number(localStorage.getItem("navHeight")); if (h) nav.style.maxHeight = Math.max(MIN, h) + "px"; } catch (e) {}
  handle.onpointerdown = e => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("dragging");
    const startY = e.clientY, startH = nav.getBoundingClientRect().height;
    handle.onpointermove = ev => apply(startH + ev.clientY - startY);
    handle.onpointerup = handle.onpointercancel = () => {
      handle.onpointermove = null;
      handle.classList.remove("dragging");
      save();
    };
  };
  handle.ondblclick = reset;
  handle.onkeydown = e => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    apply(nav.getBoundingClientRect().height + (e.key === "ArrowUp" ? -40 : 40));
    save();
  };
})();

// زر إغلاق قائمة البروفايل (يظهر في الجوال حيث القائمة بملء الشاشة)
$("closeProfileMenuBtn").onclick = e => { e.stopPropagation(); $("profileMenuDropdown").classList.add("hidden"); };

// ===== قائمة أعضاء القروب =====
function renderGroupMembers() {
  const list = $('groupMembersList');
  if (!list || !activeGroup) return;
  const isOnline = m => Number(m.id) === Number(me.id) || onlineUserIds.includes(m.id);
  list.innerHTML = '';
  [['متصل', true], ['غير متصل', false]].forEach(([label, online]) => {
    const members = activeGroup.members.filter(m => isOnline(m) === online);
    if (!members.length) return;
    const title = document.createElement('div');
    title.className = 'group-members-title';
    title.textContent = `${label} — ${members.length}`;
    list.append(title);
    members.forEach(m => {
      const user = Number(m.id) === Number(me.id) ? me : m;
      const el = document.createElement('div');
      el.className = 'friend-item';
      if (user.cardBannerUrl) {
        el.style.backgroundImage = `url('${user.cardBannerUrl}')`;
        el.style.setProperty('--card-banner', `url('${user.cardBannerUrl}')`);
        el.classList.add('has-card-banner');
      }
      const left = document.createElement('div'); left.className = 'friend-item-left';
      const wrap = document.createElement('div'); wrap.className = 'avatar-container';
      const av = document.createElement('div'); av.className = 'avatar'; renderAvatar(av, user);
      const dot = document.createElement('span'); dot.className = 'status-indicator ' + (online ? 'online' : 'offline');
      wrap.append(av, dot);
      const meta = document.createElement('div'); meta.className = 'friend-meta';
      const name = document.createElement('b');
      name.textContent = user.displayName + (m.isBot ? ' [BOT]' : '') + (Number(m.id) === Number(activeGroup.ownerId) ? ' 👑' : '');
      applyNameStyle(name, user);
      const sub = document.createElement('p'); sub.textContent = user.status ? '🏷️ ' + user.status : '@' + user.username;
      meta.append(name, sub); left.append(wrap, meta); el.append(left);
      bindUserMenu(el, () => user);
      el.onclick = () => openFriendProfile(user);
      if (Number(m.id) !== Number(me.id)) {
        const more = document.createElement('button');
        more.type = 'button'; more.className = 'member-more'; more.textContent = '⋮'; more.title = 'خيارات';
        more.onclick = e => {
          e.stopPropagation();
          const r = more.getBoundingClientRect();
          showFriendContextMenu(r.left, r.bottom + 4, user);
        };
        el.append(more);
      }
      list.append(el);
    });
  });
}
function setMembersPanel(open) {
  $('activeGroupChat').classList.toggle('members-open', open);
  $('groupMembersBtn').setAttribute('aria-expanded', String(open));
}
$('groupMembersBtn').onclick = () => setMembersPanel(!$('activeGroupChat').classList.contains('members-open'));
$('groupMembersBackdrop').onclick = () => setMembersPanel(false);
// الجوال: السحب من الطرف الأيمن لليسار يفتح القائمة، ومن اليسار لليمين يغلقها
(() => {
  const chat = $('activeGroupChat');
  let start = null;
  chat.addEventListener('touchstart', e => {
    start = null;
    if (!window.matchMedia('(max-width: 768px)').matches || e.touches.length !== 1) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const open = chat.classList.contains('members-open');
    if (!open && x < window.innerWidth - 60) return;
    start = { x, y, open };
    // حتى لا تتعارض مع سحب الرسالة للرد
    if (!open) e.stopPropagation();
  }, { capture: true, passive: true });
  chat.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (!start.open && dx < 0) setMembersPanel(true);
      if (start.open && dx > 0) setMembersPanel(false);
    }
    start = null;
  }, { capture: true, passive: true });
})();

// ================== المنشن (@username) في الخاص والقروب ==================
const MENTION_RE = /(^|[^a-z0-9_@])@([a-z0-9_]{3,20})(?![a-z0-9_])/gi;

// المشاركون في المحادثة المفتوحة (القروب: كل الأعضاء، الخاص: أنا والطرف الآخر)
function mentionParticipants() {
  if (activeGroup) return activeGroup.members.map(m => Number(m.id) === Number(me.id) ? me : m);
  return activeFriend ? [activeFriend, me] : [];
}

// يلوّن أسماء المنشن داخل الرسالة، ويميّز الرسالة كاملة إذا كان المنشن لي
function decorateMentions(row, senderId) {
  if (!me) return row;
  const names = new Set(mentionParticipants().map(u => String(u.username || "").toLowerCase()));
  let forMe = false;
  row.querySelectorAll(".message > p, .message > .message-rich > p").forEach(p => {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest("code")) texts.push(walker.currentNode);
    texts.forEach(node => {
      const text = node.textContent, frag = document.createDocumentFragment();
      let last = 0;
      for (const hit of text.matchAll(MENTION_RE)) {
        const name = hit[2].toLowerCase();
        if (!names.has(name)) continue;
        const start = hit.index + hit[1].length;
        const tag = document.createElement("span");
        tag.className = "mention"; tag.dir = "ltr"; tag.textContent = "@" + hit[2];
        frag.append(text.slice(last, start), tag);
        last = start + hit[2].length + 1;
        if (name === String(me.username).toLowerCase()) forMe = true;
      }
      if (!last) return;
      frag.append(text.slice(last));
      node.replaceWith(frag);
    });
  });
  // الرد على رسالتي يُعتبر منشن أيضاً
  if (Number(row._msg?.replySenderId) === Number(me.id)) forMe = true;
  if (forMe && Number(senderId) !== Number(me.id)) row.classList.add("mentioned");
  return row;
}

// ----- القائمة التي تظهر عند كتابة @ -----
let mentionState = null; // { input, node, start, end, items, index }
const mentionBox = document.createElement("div");
mentionBox.className = "mention-box hidden";
mentionBox.setAttribute("role", "listbox");
document.body.append(mentionBox);

function closeMentionBox() { mentionState = null; mentionBox.classList.add("hidden"); }

function updateMentionBox(input) {
  const sel = window.getSelection();
  const node = sel.rangeCount && sel.isCollapsed ? sel.anchorNode : null;
  if (!node || node.nodeType !== 3 || !input.contains(node)) return closeMentionBox();
  const before = node.textContent.slice(0, sel.anchorOffset);
  const hit = before.match(/(^|[\s\u200b])@([^\s@\u200b]{0,30})$/);
  if (!hit) return closeMentionBox();
  const q = hit[2].toLowerCase();
  const items = mentionParticipants()
    .filter(u => Number(u.id) !== Number(me.id))
    .filter(u => String(u.username).toLowerCase().includes(q) || String(u.displayName || "").toLowerCase().includes(q));
  if (!items.length) return closeMentionBox();
  mentionState = { input, node, start: sel.anchorOffset - q.length - 1, end: sel.anchorOffset, items, index: 0 };
  renderMentionBox();
}

function renderMentionBox() {
  const { input, items, index } = mentionState;
  mentionBox.textContent = "";
  items.forEach((u, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "mention-item" + (i === index ? " active" : "");
    b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(i === index));
    const av = document.createElement("div"); av.className = "avatar"; renderAvatar(av, u);
    const name = document.createElement("b"); name.textContent = u.displayName || u.username;
    const handle = document.createElement("span"); handle.dir = "ltr"; handle.textContent = "@" + u.username;
    b.append(av, name, handle);
    b.onpointerdown = e => e.preventDefault(); // حتى لا يفقد مربع الكتابة التركيز
    b.onclick = () => pickMention(i);
    mentionBox.append(b);
  });
  mentionBox.classList.remove("hidden");
  const r = input.closest("form").getBoundingClientRect();
  mentionBox.style.left = r.left + 8 + "px";
  mentionBox.style.width = Math.min(360, r.width - 16) + "px";
  mentionBox.style.bottom = window.innerHeight - r.top + 6 + "px";
  mentionBox.querySelector(".active")?.scrollIntoView({ block: "nearest" });
}

function pickMention(i) {
  const { input, node, start, end, items } = mentionState;
  const text = document.createTextNode("@" + items[i].username + " ");
  const range = document.createRange();
  range.setStart(node, start); range.setEnd(node, end);
  range.deleteContents(); range.insertNode(text);
  range.setStartAfter(text); range.collapse(true);
  closeMentionBox();
  input.focus();
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  input._lastRange = range.cloneRange();
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

["messageInput", "groupMessageInput"].forEach(id => {
  const input = $(id);
  input.addEventListener("input", () => updateMentionBox(input));
  input.addEventListener("click", () => updateMentionBox(input));
  input.addEventListener("blur", () => setTimeout(() => { if (mentionState?.input === input && document.activeElement !== input) closeMentionBox(); }, 150));
});

// يسبق معالجات Enter الخاصة بالإرسال: أثناء ظهور القائمة، Enter أو Tab يختاران الاسم
document.addEventListener("keydown", e => {
  if (!mentionState || e.target !== mentionState.input || e.isComposing) return;
  const n = mentionState.items.length;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    mentionState.index = (mentionState.index + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
    renderMentionBox();
  } else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") pickMention(mentionState.index);
  else if (e.key === "Escape") closeMentionBox();
  else return;
  e.preventDefault(); e.stopPropagation();
}, true);

// ================== الجوال: السحب بين المحادثة وقائمة الأصدقاء ==================
// من اليسار لليمين داخل المحادثة: رجوع للقائمة. من اليمين لليسار في القائمة: العودة لآخر محادثة.
(() => {
  const shell = $("workspaceShell");
  const panel = shell.querySelector(".chat-panel"), side = shell.querySelector(".sidebar");
  const chatKey = () => activeGroup ? "g" + activeGroup.id : activeFriend ? "f" + activeFriend.id : "";
  let g = null;

  // لا نسحب فوق مربعات الكتابة أو المشغّلات أو عنصر يتمرر أفقياً
  function blocked(el, root) {
    if (el.closest("input, textarea, select, audio, video, [contenteditable='true']")) return true;
    for (; el && el !== root; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  }
  function clearDrag() {
    for (const el of [panel, side]) { el.style.transition = ""; el.style.transform = ""; }
  }
  function start(e) {
    g = null;
    if (!window.matchMedia("(max-width: 768px)").matches || e.touches.length !== 1) return;
    const root = e.currentTarget, inChat = shell.classList.contains("mobile-in-chat");
    if (inChat !== (root === panel) || blocked(e.target, root)) return;
    if (inChat && $("activeGroupChat").classList.contains("members-open")) return;
    const t = e.touches[0];
    g = { x: t.clientX, y: t.clientY, dx: 0, inChat, mode: "wait", time: Date.now() };
  }
  function move(e) {
    if (!g || g.mode === "no") return;
    if (e.touches.length !== 1) { g.mode = "no"; clearDrag(); return; }
    const x = e.touches[0].clientX - g.x, y = e.touches[0].clientY - g.y;
    if (g.mode === "wait") {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      const right = g.inChat ? x > 0 : x < 0;
      g.mode = right && Math.abs(x) > Math.abs(y) * 1.5 ? "drag" : "no";
      if (g.mode === "no") return;
    }
    if (e.cancelable) e.preventDefault();
    g.dx = x;
    if (g.inChat) { // الشاشة تتحرك مع الإصبع
      const d = Math.max(0, x);
      panel.style.transition = side.style.transition = "none";
      panel.style.transform = `translateX(${d}px)`;
      side.style.transform = `translateX(calc(-100% + ${d}px))`;
    }
  }
  function end(e) {
    const s = g; g = null;
    if (!s || s.mode !== "drag") return;
    clearDrag();
    const distance = s.inChat ? s.dx : -s.dx;
    const fast = distance > 40 && Date.now() - s.time < 250;
    if (e.type !== "touchend" || (!fast && distance < window.innerWidth * 0.3)) return;
    if (s.inChat) {
      const key = chatKey();
      shell.classList.remove("mobile-in-chat");
      // ننتظر انتهاء الحركة قبل تفريغ المحادثة
      setTimeout(() => { if (!shell.classList.contains("mobile-in-chat") && chatKey() === key) closeMobileChatView(); }, 260);
    } else if (lastMobileChat) {
      const list = lastMobileChat.group ? chatGroups : friends;
      const target = list.find(i => Number(i.id) === lastMobileChat.id);
      if (target) (lastMobileChat.group ? selectGroup : selectFriend)(target);
    }
  }
  for (const root of [panel, side]) {
    root.addEventListener("touchstart", start, { passive: true });
    root.addEventListener("touchmove", move, { passive: false });
    root.addEventListener("touchend", end);
    root.addEventListener("touchcancel", end);
  }
})();
