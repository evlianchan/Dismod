/* ==========================================================================
   Dismod — تصميم مشابه لديسكورد
   يُحمَّل بعد كل ملفات الـ CSS. الألوان من ثيم "discord" (الافتراضي)،
   والهيكل المسطّح يعمل مع بقية الثيمات أيضاً.
   ========================================================================== */

/* ---------- ثيم ديسكورد ---------- */
:root[data-theme="discord"] {
  color-scheme: dark;
  --accent: #5865f2;
  --accent2: #7983f5;
  --accent-soft: rgba(88, 101, 242, 0.15);
  --accent-border: rgba(88, 101, 242, 0.45);
  --bg: #313338;
  --panel: #2b2d31;
  --card-bg: #1e1f22;
  --text: #dbdee1;
  --muted: #949ba4;
  --line: #3f4147;
  --shadow: 0 8px 16px rgba(0, 0, 0, 0.24);
  --msg-other-bg: #313338;
  --msg-other-text: #dbdee1;
  --msg-mine-bg: #313338;
  --msg-mine-text: #dbdee1;
  --msg-border: #3f4147;
  --hover: rgba(78, 80, 88, 0.45);
  --d-chat: #313338;
  --d-side: #2b2d31;
  --d-dark: #1e1f22;
  --d-foot: #232428;
  --d-input: #383a40;
  --d-hover: rgba(78, 80, 88, 0.3);
  --d-sel: rgba(78, 80, 88, 0.6);
  --d-line: #1f2023;
}

/* قيم افتراضية لبقية الثيمات */
:root {
  --d-chat: var(--bg);
  --d-side: var(--panel);
  --d-dark: var(--panel);
  --d-foot: var(--card-bg);
  --d-input: var(--card-bg);
  --d-hover: var(--accent-soft);
  --d-sel: var(--accent-soft);
  --d-line: var(--line);
  --hover: var(--accent-soft);
}

/* ---------- عام ---------- */
body { background-image: none !important; background-color: var(--d-chat); }
::-webkit-scrollbar { width: 14px; height: 14px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: #1a1b1e; border: 3px solid transparent; background-clip: content-box; border-radius: 8px; }
:root:not([data-theme="discord"]) ::-webkit-scrollbar-thumb { background: var(--line); background-clip: content-box; }
::-webkit-scrollbar-thumb:hover { background-clip: content-box; }

button.primary, .primary {
  background: var(--accent); border-radius: 4px; box-shadow: none; font-weight: 600;
}
button.primary:hover { background: #4752c4; filter: none; box-shadow: none; }
:root:not([data-theme="discord"]) button.primary:hover { background: var(--accent2); }
.secondary-btn { border-radius: 4px; }
.icon-btn { border-radius: 6px; }
.icon-btn:hover { background: var(--d-hover); }

input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]), textarea, select {
  border-radius: 4px;
}
:root[data-theme="discord"] input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]),
:root[data-theme="discord"] textarea, :root[data-theme="discord"] select {
  background: var(--d-dark); border: 0; color: var(--text);
}
:root[data-theme="discord"] input:focus, :root[data-theme="discord"] textarea:focus, :root[data-theme="discord"] select:focus {
  box-shadow: 0 0 0 2px var(--accent) !important; border-color: transparent;
}

/* ---------- شاشة الدخول ---------- */
:root[data-theme="discord"] .auth-wrap {
  background: radial-gradient(1200px 700px at 20% 0%, #7983f5 0%, transparent 60%), #5865f2;
}
:root[data-theme="discord"] .auth-card {
  background: var(--d-chat); border: 0; border-radius: 5px; box-shadow: 0 2px 10px rgba(0, 0, 0, .2);
}

/* ---------- الهيكل (حاسوب) ---------- */
@media (min-width: 769px) {
  .app-shell:not(.hidden) { max-width: none; margin: 0; padding: 0; background: var(--d-chat); }

  .topbar {
    height: 48px; margin: 0; padding: 0 12px; border-radius: 0; border: 0;
    background: var(--d-dark); box-shadow: none;
    -webkit-backdrop-filter: none; backdrop-filter: none;
    border-bottom: 1px solid var(--d-line);
  }
  .brand-icon-sm { border-radius: 8px; background: var(--accent-soft); }
  .user-profile-btn { border-radius: 6px; padding: 4px 10px 4px 6px; }
  .user-profile-btn:hover { background: var(--d-hover); }
  .topbar-ach, .coin-pill { background: transparent; border: 0; }
  .topbar-ach:hover { background: var(--d-hover); }

  .workspace { gap: 0; grid-template-columns: 280px minmax(0, 1fr); background: var(--d-chat); }
  @media (min-width: 1500px) { .workspace { grid-template-columns: 300px minmax(0, 1fr); } }
  @media (max-width: 1024px) { .workspace { grid-template-columns: 240px minmax(0, 1fr); gap: 0; } }

  .sidebar, .chat-panel { border-radius: 0; box-shadow: none; border: 0; }
  .sidebar { background: var(--d-side); padding: 0; border-inline-start: 1px solid var(--d-line); }
  .chat-panel { background: var(--d-chat); }

  /* رأس القائمة (مثل مربع البحث في ديسكورد) */
  .side-heading { padding: 0 12px; height: 48px; flex: none; border-bottom: 1px solid var(--d-line); box-shadow: 0 1px 0 rgba(0,0,0,.08); }
  .side-heading h2 { font-size: 15px; font-weight: 700; }
  .side-heading p { display: none; }
  .side-actions .icon-btn { width: 30px; height: 30px; background: transparent; border: 0; border-radius: 4px; font-size: 16px; }
  .side-actions .icon-btn:hover { background: var(--d-hover); }
  .filter-row { display: flex; gap: 4px; padding: 8px 8px 4px; margin: 0; background: transparent; border-radius: 0; flex: none; }
  .filter { padding: 6px 12px; border-radius: 4px; font-size: 14px; font-weight: 600; color: var(--muted); }
  .filter:hover { background: var(--d-hover); color: var(--text); }
  .filter.active { background: var(--d-sel); color: var(--text); box-shadow: none; }

  .friend-list { padding: 4px 8px; }
  .friend-item {
    border: 0; border-radius: 4px; padding: 6px 8px; margin: 0 0 2px; box-shadow: none;
    background: transparent !important; transition: background .1s;
  }
  .friend-item::before { display: none; }
  .friend-item:hover { background: var(--d-hover) !important; }
  .friend-item.selected { background: var(--d-sel) !important; box-shadow: none; }
  .friend-item.selected .friend-meta b, .friend-item.selected b { color: #fff; }
  :root:not([data-theme="discord"]) .friend-item.selected b { color: var(--text); }
  .friend-item .avatar { width: 32px; height: 32px; }
  .friend-meta b { font-size: 15px; font-weight: 500; }

  #createGroupBtn, #joinGroupBtn { width: auto !important; margin: 6px 8px 8px !important; background: var(--d-dark); border: 0; border-radius: 4px; color: var(--text); font-size: 13px; }
  #createGroupBtn:hover, #joinGroupBtn:hover { background: #111214; }
  .sidebar-foot { margin: 0; padding: 0 12px; height: 52px; flex: none; background: var(--d-foot); border-top: 0; font-size: 12px; }

  /* رأس المحادثة */
  .chat-head {
    height: 48px; padding: 0 16px; background: var(--d-chat);
    border-bottom: 0; box-shadow: 0 1px 0 rgba(0, 0, 0, .2), 0 1.5px 0 rgba(0,0,0,.05);
    -webkit-backdrop-filter: none; backdrop-filter: none; flex: none; position: relative; z-index: 2;
  }
  .chat-head .avatar-md { width: 24px; height: 24px; font-size: 11px; }
  .chat-head-info b { font-size: 16px; font-weight: 700; display: inline; }
  .chat-head-info p { display: inline; margin-inline-start: 8px; font-size: 13px; }
  .chat-head-status { background: transparent; border: 0; color: var(--muted); padding: 0 6px; }

  /* الرسائل: صفوف مسطّحة بعرض كامل */
  .messages { padding: 16px 0 12px; gap: 0; background: var(--d-chat); }
  .messages > .message-row, .messages > .message-row.mine {
    max-width: none; width: 100%; box-sizing: border-box; padding: 2px 16px 2px 16px; margin-top: 0; gap: 14px;
  }
  .messages > .message-row:not(.message-continuation) { margin-top: 16px; padding-top: 2px; }
  .messages > .message-row:hover { background: rgba(2, 2, 2, .06); }
  :root:not([data-theme="discord"]) .messages > .message-row:hover { background: var(--d-hover); }
  .message-row .avatar-container .avatar { width: 40px; height: 40px; }
  .message { font-size: 16px; line-height: 1.375; }
  .message-author strong { font-size: 16px; font-weight: 500; }
  .message-author time { font-size: 12px; }

  /* صندوق الكتابة */
  .composer { padding: 0 16px 24px; border-top: 0; background: var(--d-chat); gap: 8px; align-items: center; }
  .composer .rich-input, .composer input:not([type=file]) {
    min-height: 44px; border-radius: 8px; background: var(--d-input); border: 0; font-size: 16px; padding: 10px 14px;
  }
  .attach-btn { width: 40px; height: 40px; border-radius: 50%; background: var(--d-input); color: var(--muted); border: 0; }
  .attach-btn:hover { background: var(--d-sel); color: var(--text); }
  .send-btn { height: 44px; border-radius: 8px; padding: 0 20px; font-size: 14px; }
}

/* ---------- الجوال ---------- */
@media (max-width: 768px) {
  .app-shell { background: var(--d-chat); }
  .topbar { background: var(--d-dark); border-bottom: 1px solid var(--d-line); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .sidebar { background: var(--d-side); }
  .chat-panel, .messages, .composer { background: var(--d-chat); }
  .chat-head { background: var(--d-chat); box-shadow: 0 1px 0 rgba(0, 0, 0, .2); }
  .friend-item { border: 0 !important; border-radius: 6px; background: transparent !important; box-shadow: none; }
  .friend-item::before { display: none; }
  .friend-item.selected, .friend-item:active { background: var(--d-sel) !important; }
  .filter-row { background: var(--d-dark); }
  .filter.active { background: var(--d-sel); color: var(--text); }
  .composer .rich-input, .composer input:not([type=file]) { background: var(--d-input); border: 0; border-radius: 8px; }
}

/* ---------- نوافذ وقوائم ---------- */
.app-dialog-card, .site-admin { border-radius: 8px; }
.profile-dropdown, .theme-menu, .context-menu { border-radius: 8px; box-shadow: 0 8px 16px rgba(0, 0, 0, .4); }
:root[data-theme="discord"] .profile-dropdown, :root[data-theme="discord"] .theme-menu,
:root[data-theme="discord"] .context-menu, :root[data-theme="discord"] .reaction-picker { background: #111214; border-color: #1e1f22; }
.context-menu button { border-radius: 4px; }
.reaction-chip, .reaction-add { border-radius: 8px; }
.reaction-chip.reacted { background: rgba(88,101,242,.2); border-color: var(--accent); }
.status-indicator { border-color: var(--d-side); }

/* ---------- تحسينات إضافية ---------- */
.topbar .icon-btn, .topbar .user-profile-btn, .topbar .coin-pill, .topbar .topbar-ach { border: 0; background: transparent; box-shadow: none; }
.topbar .icon-btn:hover, .topbar .user-profile-btn:hover, .topbar .coin-pill:hover { background: var(--d-hover); }
.filter-row .filter { border: 0; white-space: nowrap; }
@media (min-width: 769px) {
  .filter { padding: 6px 10px; font-size: 13.5px; }
  #chatAvatar, #groupChatAvatar { width: 28px !important; height: 28px !important; font-size: 12px; }
  .chat-head .status-indicator { width: 9px; height: 9px; }
  .composer .send-btn { width: 44px; min-width: 44px; padding: 0; border-radius: 8px; box-shadow: none; display: grid; place-items: center; }
  .composer .send-btn:hover { background: #4752c4; }
  .composer-hint { color: var(--muted); opacity: .7; font-size: 11.5px; background: var(--d-chat); }
}

/* النوافذ المنبثقة (إضافة صديق، الإعدادات...) تظهر فوق كل عناصر الصفحة والقوائم */
.modal { z-index: 10040; }
.modal > .modal-card { z-index: auto; }

/* ===== قائمة أعضاء القروب ===== */
#activeGroupChat { position: relative; }
.group-members-panel { display: none; position: absolute; top: 0; bottom: 0; right: 0; width: 260px; z-index: 30; background: var(--panel); border-left: 1px solid rgba(128,128,128,.25); }
.group-members-list { height: 100%; overflow-y: auto; padding: 10px 8px; box-sizing: border-box; overscroll-behavior: contain; }
.group-members-title { font-size: 12px; font-weight: 700; opacity: .65; padding: 10px 8px 4px; }
.group-members-backdrop { display: none; }
@media (min-width: 769px) {
  #activeGroupChat.members-open { padding-right: 260px; }
  #activeGroupChat.members-open .group-members-panel { display: block; }
}
@media (max-width: 768px) {
  #groupMembersBtn { display: none; }
  .group-members-panel { display: block; position: fixed; width: min(280px, 82vw); z-index: 61; border-left: 0; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); transform: translateX(100%); visibility: hidden; transition: transform .22s ease, visibility .22s; }
  .members-open .group-members-panel { transform: none; visibility: visible; }
  .members-open .group-members-backdrop { display: block; position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.5); }
}
.group-members-list .friend-item { display: flex; align-items: center; justify-content: space-between; }
.group-members-list .friend-item-left { min-width: 0; }
.member-more { flex: none; position: relative; z-index: 2; background: none; border: 0; color: var(--text); font-size: 20px; line-height: 1; padding: 8px 10px; cursor: pointer; opacity: .7; }
.member-more:hover { opacity: 1; }
#friendContextMenu { z-index: 1000 !important; }
/* ===== شعار الموقع ===== */
.auth-logo { display: block; width: 96px; height: 96px; margin: 0 auto 14px; }
.topbar-logo { width: 30px; height: 30px; flex: none; margin-inline-end: 6px; user-select: none; }

/* ==========================================================================
   مقاسات وأزرار القائمة مثل تطبيق Discord
   ========================================================================== */
.ic { width: 24px; height: 24px; flex: none; display: inline-block; object-fit: contain; vertical-align: middle; }
/* people.png أبيض: نستخدمه كقناع ليأخذ لون النص في كل الثيمات */
.ic-people { background: currentColor; -webkit-mask: url(/icons/people.png) center / contain no-repeat; mask: url(/icons/people.png) center / contain no-repeat; }
/* القفل ثابت، ويتحرك فقط عند مرور الماوس عليه أو على زر Join group */
.ic-lock { background: url(/icons/lock-still.png) center / contain no-repeat; }
.ic-lock:hover, #joinGroupBtn:hover .ic-lock { background-image: url(/icons/lock.gif); }
.ic-emoji { font-style: normal; font-size: 19px; line-height: 24px; text-align: center; }
.gh-ic .ic, .user-gear .ic { width: 20px; height: 20px; }

#sidebarPanel .side-nav { flex: none; padding: 8px 8px 0; display: flex; flex-direction: column; gap: 2px; }
#sidebarPanel .side-nav .filter-row { display: flex !important; flex-direction: column; flex-wrap: nowrap; gap: 2px; margin: 0; padding: 0; background: none; border-radius: 0; }
#sidebarPanel .side-nav .filter, #sidebarPanel .side-nav .nav-row {
  display: flex; align-items: center; justify-content: flex-start; gap: 12px; box-sizing: border-box;
  width: 100%; height: 40px; min-height: 0; margin: 0; padding: 0 10px; border: 0; border-radius: 8px;
  background: transparent; box-shadow: none; color: var(--muted); font: inherit; font-size: 15px; font-weight: 600;
  text-align: start; cursor: pointer;
}
#sidebarPanel .side-nav .filter:hover, #sidebarPanel .side-nav .nav-row:hover { background: var(--d-hover); color: var(--text); }
#sidebarPanel .side-nav .filter.active { background: var(--d-sel); color: var(--text); }
.nav-count { margin-inline-start: auto; font-size: 12px; opacity: .75; }
#sidebarPanel .dm-head { flex: none; display: flex; align-items: center; justify-content: space-between; margin-top: 8px; padding: 12px 16px 4px 12px; border-top: 1px solid var(--line); font-size: 13px; font-weight: 600; color: var(--muted); }
.dm-head button { width: 22px; height: 22px; padding: 0; border: 0; background: none; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.dm-head button:hover { color: var(--text); }
#sidebarPanel .friend-list { flex: 1 1 0; min-height: 0; overflow-y: auto; }
@media (max-height: 640px) { #sidebarPanel .side-nav .filter, #sidebarPanel .side-nav .nav-row { height: 34px; } }

@media (min-width: 769px) {
  /* 72px شريط السيرفرات + 240px قائمة الرسائل في ديسكورد = 312px */
  .app-shell:not(.hidden) .topbar { height: 32px; min-height: 32px; }
  .topbar .icon-btn, .topbar .coin-pill, .topbar .user-profile-btn { height: 28px; min-height: 0; padding-block: 0; }
  .topbar .icon-btn { width: 28px; font-size: 16px; }
  .topbar .topbar-logo { width: 22px; height: 22px; }
  .topbar .coin-pill img { width: 18px; height: 18px; }
  .app-shell .workspace { grid-template-columns: 312px minmax(0, 1fr); }
  #sidebarPanel { padding: 0; }
  #sidebarPanel .side-heading { height: 48px; min-height: 48px; margin: 0; padding: 0 16px; box-sizing: border-box; display: flex; align-items: center; }
  #sidebarPanel .friend-list { padding: 0 8px 8px; }
  #sidebarPanel .friend-item, #sidebarPanel .group-list-item { box-sizing: border-box; height: 42px; min-height: 42px; flex: none; padding: 5px 8px; margin-bottom: 2px; border-radius: 8px; }
  #sidebarPanel .friend-item .avatar, #sidebarPanel .group-list-item .avatar { width: 32px !important; height: 32px !important; min-width: 32px; font-size: 13px; }
  #sidebarPanel .friend-meta b { display: block; font-size: 14px; line-height: 17px; }
  #sidebarPanel .friend-meta p { margin: 0; font-size: 11.5px; line-height: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #sidebarPanel #userPanel.sidebar-foot { height: 52px; box-sizing: border-box; margin: 0 8px 8px; border-radius: 8px; }
  .app-shell .chat-head { height: 48px; min-height: 48px; }
}
@media (min-width: 769px) and (max-width: 1024px) { .app-shell .workspace { grid-template-columns: 240px minmax(0, 1fr); } }
#sidebarPanel .side-nav .nav-row { width: 100% !important; margin: 0 !important; }
#sidebarPanel .side-nav .filter-row { border: 0; box-shadow: none; }
#sidebarPanel .friend-list .empty-small { padding: 8px 4px; font-size: 13px; }
/* أيقونة الإعدادات مضمّنة: لا تحتاج ملفاً منفصلاً */
.ic-wrench { background: url(data:image/png;base64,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) center / contain no-repeat; }

/* سحب أزرار القائمة للأعلى والأسفل */
#sidebarPanel .side-nav { overflow-y: auto; min-height: 0; scrollbar-width: none; }
#sidebarPanel .side-nav::-webkit-scrollbar { display: none; }
#sidebarPanel .side-nav > * { flex-shrink: 0; }
.nav-resizer { flex: none; position: relative; height: 10px; margin-top: 4px; cursor: row-resize; touch-action: none; }
.nav-resizer::after { content: ""; position: absolute; left: 12px; right: 12px; top: 4px; height: 2px; border-radius: 2px; background: var(--line); }
.nav-resizer:hover::after, .nav-resizer.dragging::after, .nav-resizer:focus-visible::after { background: var(--accent); }
#sidebarPanel .dm-head { border-top: 0; margin-top: 0; padding-top: 6px; }

/* أيقونات الإنجازات والثيمات والإيموجي (مضمّنة) */
.ic-ach { background: url(data:image/png;base64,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) center / contain no-repeat; }
.ic-themes { background: url(data:image/png;base64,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) center / contain no-repeat; }
.ic-squee { background: url(data:image/png;base64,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) center / contain no-repeat; }
.ic-ach { border-radius: 5px; }
.topbar .icon-btn .ic { width: 24px; height: 24px; }
#emojiToggleBtn .ic { width: 24px; height: 24px; }
#achievementsBtn, #themeToggle { display: grid; place-items: center; padding: 0; }

/* ==========================================================================
   الجوال فقط: البروفايل بملء الشاشة
   ========================================================================== */
.profile-menu-close { display: none; }
@media (max-width: 768px) {
  /* بطاقة البروفايل */
  #friendProfileModal { display: block; padding: 0; }
  #friendProfileModal.hidden { display: none; }
  #friendProfileModal .pf-card, #friendProfileModal .pf-card[data-frame] {
    position: relative; box-sizing: border-box; width: 100%; max-width: none; height: 100vh; height: 100dvh;
    min-height: 0; max-height: none; margin: 0; padding: 0; overflow: hidden; border-radius: 26px;
  }
  #friendProfileModal .pf-card:not([data-frame]) { border-width: 2px; border-style: solid; }
  #friendProfileModal .pf-scroll { flex: 1; border-radius: inherit; padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px)); }
  #friendProfileModal .friend-profile-banner { flex-shrink: 0; height: calc(170px + env(safe-area-inset-top, 0px)); }
  #friendProfileModal .pf-card .pf-close { left: 14px; top: calc(14px + env(safe-area-inset-top, 0px)); width: 40px; height: 40px; z-index: 6; }
  #friendProfileModal .pf-card > .pf-frame::after { border-radius: 23px; }

  /* الإطارات الكبيرة: الرسمة كاملة داخل الشاشة حتى لا تُقص */
  #friendProfileModal .pf-card { --art-w: min(100vw, 480px); }
  #friendProfileModal .pf-card[data-frame]:is([data-frame=bunny],[data-frame=ocean],[data-frame=tiger],[data-frame=snowtiger],[data-frame=fox],[data-frame=octopus],[data-frame=phoenix],[data-frame=wisteria],[data-frame=ice],[data-frame=angel],[data-frame=rose],[data-frame=cat],[data-frame=mushroom],[data-frame=moon],[data-frame=bolt],[data-frame=dragon],[data-frame=festival],[data-frame=manga],[data-frame=magic],[data-frame=whiterose]) {
    & > .pf-frame::before, & > .pf-frame::after { left: 50%; width: var(--art-w); transform: translateX(-50%); }
    & > .pf-frame::before { top: 0; }
    & > .pf-frame::after { bottom: 0; }
    & .friend-profile-banner { height: max(190px, calc(var(--art-w) * .5)); }
    & .pf-close { top: calc(var(--art-w) * .39); }
    & .pf-scroll { padding-bottom: calc(var(--art-w) * .3); }
  }
  #friendProfileModal .pf-card[data-frame=whiterose] > .pf-frame > i { left: 0; }
  #friendProfileModal .pf-card[data-frame=whiterose] > .pf-frame > i + i { left: auto; right: 0; }

  /* قائمة بروفايلي: القائمة الجانبية ترتفع فوق الشريط العلوي أثناء فتحها */
  .sidebar:has(#profileMenuDropdown:not(.hidden)) { z-index: 100; transform: none !important; will-change: auto; transition: none; }
  .workspace:has(#profileMenuDropdown:not(.hidden)) { z-index: 100; }
  #userPanel #profileMenuDropdown {
    position: fixed; inset: 0 !important; box-sizing: border-box; width: auto; max-width: none; height: 100dvh; max-height: 100dvh;
    border-radius: 26px; border: 2px solid var(--accent-border); box-shadow: none; overflow-y: auto; z-index: 100;
  }
  #userPanel #profileMenuDropdown.has-profile-theme { border-color: var(--pt-line); }
  #profileMenuDropdown .profile-menu-banner { min-height: 160px; flex-shrink: 0; }
  #userPanel #profileMenuDropdown .profile-menu-close {
    display: grid; place-items: center; position: absolute; z-index: 5; left: 14px; top: calc(14px + env(safe-area-inset-top, 0px));
    width: 40px; height: 40px; min-height: 40px; padding: 0; border: 0; border-radius: 50%; background: rgba(0,0,0,.5); color: #fff; font-size: 24px;
  }
}
@media (max-width: 768px) {
  /* خلفية معتمة، وزر الإغلاق على اليمين حتى لا يغطي الصورة الشخصية */
  #friendProfileModal .pf-card { background-color: var(--panel); }
  #friendProfileModal .pf-card .pf-close, #friendProfileModal .pf-card[data-frame] .pf-close { left: auto; right: 14px; }
}
/* يلغي هامش 12px الخاص بالإطارات الكبيرة حتى لا ينقص الحد السفلي */
@media (max-width: 768px) { #friendProfileModal { padding: 0 !important; } }
