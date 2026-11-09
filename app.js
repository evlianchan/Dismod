const $ = id => document.getElementById(id);
let token = localStorage.getItem("dismod_token") || "";
let me = null, friends = [], incomingRequests = [], outgoingRequests = [], activeFriend = null, socket = null, mode = "login";
let activeTab = "friends";
let unreadMap = {};
let pendingAvatarFile = null;
let pendingBannerFile = null;
let pendingCardBannerFile = null;
let activeContextMenuMsg = null;
let activeFriendMenuTarget = null;
let longPressTimer = null;
let friendLongPressTimer = null;
let editingMessageId = null;
let replyingToMessage = null;
let pendingComposerFiles = [];
let onlineUserIds = [];

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

document.addEventListener("click", () => getAudioContext(), { once: true });

const headers = () => ({ Authorization: "Bearer " + token });

async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حدث خطأ ما.");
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
  } catch (e) {}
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
}

function renderBanner(el, user) {
  if (!el || !user) return;
  if (user.bannerUrl) el.style.backgroundImage = `url('${user.bannerUrl}')`;
  else el.style.backgroundImage = "";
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
  $("dropdownHandlePreview").textContent = "@" + me.username;
  $("dropdownBioText").textContent = me.bio || "لا توجد سيرة ذاتية.";
  renderAvatar($("myTopAvatar"), me);
  renderAvatar($("dropdownAvatar"), me);
  renderBanner($("dropdownBanner"), me);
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
    const payload = { username: $("username").value, password: $("password").value };
    if (mode === "register") payload.displayName = $("displayNameInputReg").value;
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
    localStorage.setItem("dismod_token", token);
    await boot();
  } catch (err) {
    $("authError").textContent = err.message;
  }
};

async function boot() {
  try {
    const data = await api("/api/me");
    me = data.user;
    updateProfileUI();
    showApp();
    await loadFriendsAndRequests();

    if (socket) socket.disconnect();
    socket = io({ auth: { token } });

    socket.on("presence-update", ids => {
      onlineUserIds = ids;
      updateProfileUI();
      loadFriendsAndRequests();
      if (activeFriend) updateStatusDot($("chatStatusIndicator"), activeFriend.id);
    });

    socket.on("friend-update", () => loadFriendsAndRequests());

    socket.on("new-message", msg => {
      const otherId = msg.senderId === me.id ? msg.receiverId : msg.senderId;
      if (activeFriend && activeFriend.id === otherId) appendOrUpdateMessage(msg);
      else if (msg.senderId !== me.id) unreadMap[msg.senderId] = true;
      if (msg.senderId !== me.id) playNotificationSound();
      loadFriendsAndRequests();
    });

    socket.on("update-message", msg => {
      if (activeFriend && (msg.senderId === activeFriend.id || msg.receiverId === activeFriend.id)) appendOrUpdateMessage(msg);
    });

    socket.on("delete-message", data => {
      const el = document.querySelector(`[data-msg-id="${data.id}"]`);
      if (el) el.remove();
    });

    socket.on("user-updated", updatedUser => {
      if (me && me.id === updatedUser.id) { me = updatedUser; updateProfileUI(); }
      loadFriendsAndRequests();
      if (activeFriend && activeFriend.id === updatedUser.id) {
        activeFriend = updatedUser;
        renderAvatar($("chatAvatar"), activeFriend);
        $("chatDisplayName").textContent = activeFriend.displayName;
        $("chatHandlePreview").textContent = "@" + activeFriend.username;
        const statusEl = $("chatHeaderStatus");
        if (activeFriend.status) { statusEl.textContent = activeFriend.status; statusEl.classList.remove("hidden"); }
        else statusEl.classList.add("hidden");
      }
    });
  } catch {
    token = "";
    localStorage.removeItem("dismod_token");
    showAuth();
  }
}

async function loadFriendsAndRequests() {
  const data = await api("/api/friends");
  friends = data.friends;
  incomingRequests = data.incomingRequests;
  outgoingRequests = data.outgoingRequests;
  const totalReqs = incomingRequests.length + outgoingRequests.length;
  const mobileBadge = $("mobileReqsBadge");
  if (mobileBadge) {
    if (totalReqs > 0) { mobileBadge.textContent = totalReqs; mobileBadge.classList.remove("hidden"); }
    else mobileBadge.classList.add("hidden");
  }
  renderSidebarList();
}

function renderSidebarList() {
  const listEl = $("friendList");
  listEl.innerHTML = "";
  let filterRow = document.querySelector(".filter-row");
  if (filterRow) {
    const totalReqs = incomingRequests.length + outgoingRequests.length;
    filterRow.innerHTML = `
      <span class="filter ${activeTab === 'friends' ? 'active' : ''}" id="filterFriendsTab">الأصدقاء (${friends.length})</span>
      <span class="filter ${activeTab === 'requests' ? 'active' : ''}" id="filterRequestsTab">الطلبات (${totalReqs})</span>
    `;
    $("filterFriendsTab").onclick = () => { activeTab = "friends"; renderSidebarList(); };
    $("filterRequestsTab").onclick = () => { activeTab = "requests"; renderSidebarList(); };
  }

  if (activeTab === "friends") {
    if (!friends.length) {
      listEl.innerHTML = '<div class="empty-small">لا توجد محادثات أو أصدقاء. أضف صديقاً! ✨</div>';
      return;
    }
    friends.forEach(f => {
      const el = document.createElement("div");
      el.className = "friend-item" + (activeFriend?.id === f.id ? " selected" : "");
      if (f.cardBannerUrl) { el.style.backgroundImage = `url('${f.cardBannerUrl}')`; el.classList.add("has-card-banner"); }

      const leftDiv = document.createElement("div");
      leftDiv.className = "friend-item-left";
      const container = document.createElement("div");
      container.className = "avatar-container friend-avatar-click";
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
      container.onclick = e => { e.stopPropagation(); openFriendProfile(f); };

      const meta = document.createElement("div");
      meta.className = "friend-meta";
      const name = document.createElement("b");
      name.textContent = f.displayName;
      const sub = document.createElement("p");
      sub.textContent = f.status ? "🏷️ " + f.status : ("@" + f.username);
      meta.append(name, sub);
      leftDiv.append(container, meta);
      el.append(leftDiv);

      el.oncontextmenu = e => { e.preventDefault(); showFriendContextMenu(e.clientX, e.clientY, f); };
      el.onclick = () => selectFriend(f);
      listEl.append(el);
    });
  } else {
    const totalReqs = incomingRequests.length + outgoingRequests.length;
    if (!totalReqs) {
      listEl.innerHTML = '<div class="empty-small">لا توجد طلبات صداقة معلقة.</div>';
      return;
    }
    incomingRequests.forEach(req => {
      const f = req.user;
      const el = document.createElement("div");
      el.className = "friend-item";
      if (f.cardBannerUrl) { el.style.backgroundImage = `url('${f.cardBannerUrl}')`; el.classList.add("has-card-banner"); }
      const leftDiv = document.createElement("div");
      leftDiv.className = "friend-item-left";
      const container = document.createElement("div");
      container.className = "avatar-container friend-avatar-click";
      const av = document.createElement("div");
      av.className = "avatar";
      renderAvatar(av, f);
      container.append(av);
      container.onclick = e => { e.stopPropagation(); openFriendProfile(f); };
      const meta = document.createElement("div");
      meta.className = "friend-meta";
      meta.innerHTML = `<b>${f.displayName}</b><p>@${f.username}</p>`;
      leftDiv.append(container, meta);

      const actDiv = document.createElement("div");
      actDiv.className = "friend-req-actions";
      const acceptBtn = document.createElement("button");
      acceptBtn.className = "req-btn req-accept";
      acceptBtn.textContent = "✓";
      acceptBtn.onclick = async e => {
        e.stopPropagation();
        await api("/api/friend-requests/" + req.requestId + "/accept", { method: "POST" });
        loadFriendsAndRequests();
      };
      const rejectBtn = document.createElement("button");
      rejectBtn.className = "req-btn req-reject";
      rejectBtn.textContent = "✕";
      rejectBtn.onclick = async e => {
        e.stopPropagation();
        await api("/api/friend-requests/" + req.requestId + "/reject", { method: "POST" });
        loadFriendsAndRequests();
      };
      actDiv.append(acceptBtn, rejectBtn);
      el.append(leftDiv, actDiv);
      listEl.append(el);
    });
  }
}

function showFriendContextMenu(x, y, friend) {
  activeFriendMenuTarget = friend;
  const menu = $("friendContextMenu");
  menu.classList.remove("hidden");
  menu.style.left = Math.min(x, window.innerWidth - 170) + "px";
  menu.style.top = Math.min(y, window.innerHeight - 100) + "px";
}

$("friendCtxProfileBtn").onclick = () => {
  $("friendContextMenu").classList.add("hidden");
  if (activeFriendMenuTarget) openFriendProfile(activeFriendMenuTarget);
};

$("friendCtxRemoveBtn").onclick = async () => {
  $("friendContextMenu").classList.add("hidden");
  if (!activeFriendMenuTarget) return;
  if (!confirm(`هل أنت متأكد من إزالة الصديق "${activeFriendMenuTarget.displayName}"؟`)) return;
  await api("/api/friends/" + activeFriendMenuTarget.id, { method: "DELETE" });
  if (activeFriend?.id === activeFriendMenuTarget.id) closeMobileChatView();
  loadFriendsAndRequests();
};

function openFriendProfile(friend) {
  renderAvatar($("friendProfileAvatar"), friend);
  renderBanner($("friendProfileBanner"), friend);
  $("friendProfileDisplayName").textContent = friend.displayName;
  $("friendProfileHandle").textContent = "@" + friend.username;
  $("friendProfileBio").textContent = friend.bio || "لا توجد سيرة ذاتية.";
  const isOnline = onlineUserIds.includes(friend.id);
  $("friendProfileStatusIndicator").className = "status-indicator " + (isOnline ? "online" : "offline");
  $("friendProfileStatusText").textContent = isOnline ? "متصل الآن" : "غير متصل";
  const badge = $("friendProfileStatusBadge");
  if (friend.status) { badge.textContent = "🏷️ " + friend.status; badge.classList.remove("hidden"); }
  else badge.classList.add("hidden");

  const msgBtn = $("friendProfileMessageBtn");
  msgBtn.textContent = friends.some(f => f.id === friend.id) || friend.id === me.id ? "💬 بدء المحادثة" : "➕ إرسال طلب صداقة";
  msgBtn.onclick = async () => {
    $("friendProfileModal").classList.add("hidden");
    if (friends.some(f => f.id === friend.id) || friend.id === me.id) {
      if (friend.id !== me.id) selectFriend(friend);
    } else {
      await api("/api/friend-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: friend.username }) });
      activeTab = "requests";
      loadFriendsAndRequests();
    }
  };
  $("friendProfileModal").classList.remove("hidden");
}

$("closeFriendProfileModal").onclick = () => $("friendProfileModal").classList.add("hidden");

function openMobileChatView() {
  if (window.innerWidth <= 768) $("workspaceShell").classList.add("mobile-in-chat");
}

function closeMobileChatView() {
  $("workspaceShell").classList.remove("mobile-in-chat");
  activeFriend = null;
  $("activeChat").classList.add("hidden");
  $("emptyChat").classList.remove("hidden");
}

$("mobileBackBtn").onclick = closeMobileChatView;

async function selectFriend(friend) {
  activeFriend = friend;
  delete unreadMap[friend.id];
  $("emptyChat").classList.add("hidden");
  $("activeChat").classList.remove("hidden");
  $("chatDisplayName").textContent = friend.displayName;
  $("chatHandlePreview").textContent = "@" + friend.username;
  const statusEl = $("chatHeaderStatus");
  if (friend.status) { statusEl.textContent = friend.status; statusEl.classList.remove("hidden"); }
  else statusEl.classList.add("hidden");
  renderAvatar($("chatAvatar"), friend);
  updateStatusDot($("chatStatusIndicator"), friend.id);
  openMobileChatView();
  loadFriendsAndRequests();
  await loadMessages(friend.id);
}

function appendOrUpdateMessage(m) {
  const box = $("messages");
  let existing = document.querySelector(`[data-msg-id="${m.id}"]`);
  const node = renderMessageNode(m);
  if (existing) existing.replaceWith(node);
  else box.append(node);
  box.scrollTop = box.scrollHeight;
}

// 🎯 دالة عرض الرسالة بالترتيب المطابق لـ Discord تماماً (الرد في الأعلى، ثم اسم/أفاتار/توقيت، ثم النص/الإيموجي)
function renderMessageNode(m) {
  const isMine = m.senderId === me.id;
  const row = document.createElement("div");
  row.className = "message-row" + (isMine ? " mine" : "");
  row.setAttribute("data-msg-id", m.id);

  const container = document.createElement("div");
  container.className = "discord-msg-container";

  // 1️⃣ أولاً: الرد المقتبس (إذا كان موجوداً) يظهر أعلى الرسالة تماماً
  if (m.replyToId) {
    const replyBar = document.createElement("div");
    replyBar.className = "discord-reply-bar";
    
    const spine = document.createElement("span");
    spine.className = "discord-reply-spine";
    
    const userSpan = document.createElement("span");
    userSpan.className = "discord-reply-username";
    userSpan.textContent = "↩ " + (m.replySenderName || "مستخدم");

    const textSpan = document.createElement("span");
    textSpan.className = "discord-reply-preview-text";
    textSpan.textContent = m.replyBody || (m.attachments && m.attachments.length > 0 ? "[مرفق]" : "رسالة");

    replyBar.append(spine, userSpan, textSpan);
    container.append(replyBar);
  }

  // 2️⃣ ثانياً: الجسم الرئيسي (الصورة الرمزية + [اسم المرسل + التوقيت] + محتوى الرسالة)
  const bodyWrap = document.createElement("div");
  bodyWrap.className = "discord-msg-body";

  const avatar = document.createElement("div");
  avatar.className = "avatar message-avatar";
  const userForAvatar = isMine ? me : (activeFriend || { id: m.senderId, displayName: m.senderDisplayName, username: m.senderUsername, avatarUrl: m.senderAvatar });
  renderAvatar(avatar, userForAvatar);

  const contentCol = document.createElement("div");
  contentCol.className = "discord-msg-content-column";

  // ترويسة اسم المرسل والتوقيت
  const metaHeader = document.createElement("div");
  metaHeader.className = "discord-msg-meta";
  
  const nameEl = document.createElement("b");
  nameEl.className = "discord-sender-name";
  nameEl.textContent = userForAvatar.displayName || userForAvatar.username || "مستخدم";

  const timeEl = document.createElement("time");
  timeEl.className = "discord-msg-time";
  timeEl.textContent = new Date(m.createdAt + "Z").toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  metaHeader.append(nameEl, timeEl);
  contentCol.append(metaHeader);

  // المرفقات (صور / فيديوهات)
  if (m.attachments && m.attachments.length > 0) {
    const gallery = document.createElement("div");
    gallery.className = "message-gallery count-" + Math.min(m.attachments.length, 4);
    m.attachments.forEach(att => {
      if (att.fileType === "video") {
        const video = document.createElement("video");
        video.src = att.filePath;
        video.controls = true;
        video.className = "message-video-item";
        gallery.append(video);
      } else {
        const img = document.createElement("img");
        img.src = att.filePath;
        img.alt = "صورة مرفقة";
        img.onclick = e => { e.stopPropagation(); openImagePreview(att.filePath); };
        gallery.append(img);
      }
    });
    contentCol.append(gallery);
  }

  // نص الرسالة أو الإيموجيات
  if (m.body) {
    const trimmed = m.body.trim();
    if (/^https?:\/\/.+\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i.test(trimmed)) {
      const gallery = document.createElement("div");
      gallery.className = "message-gallery count-1";
      const img = document.createElement("img");
      img.src = trimmed;
      img.onclick = e => { e.stopPropagation(); openImagePreview(trimmed); };
      gallery.append(img);
      contentCol.append(gallery);
    } else {
      const p = document.createElement("p");
      p.className = "discord-message-text";
      p.textContent = m.body;
      contentCol.append(p);
    }
  }

  if (Number(m.edited) === 1) {
    const editTag = document.createElement("span");
    editTag.className = "edited-tag";
    editTag.textContent = " (معدلة)";
    contentCol.append(editTag);
  }

  bodyWrap.append(avatar, contentCol);
  container.append(bodyWrap);

  container.oncontextmenu = e => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, m);
  };

  row.append(container);
  return row;
}

function openImagePreview(src) {
  $("fullPreviewImage").src = src;
  $("imagePreviewModal").classList.remove("hidden");
}

$("closeImagePreview").onclick = () => $("imagePreviewModal").classList.add("hidden");

function showContextMenu(x, y, message) {
  activeContextMenuMsg = message;
  const menu = $("msgContextMenu");
  const isMine = message.senderId === me.id;
  $("ctxEditBtn").style.display = isMine ? "flex" : "none";
  $("ctxDeleteBtn").style.display = isMine ? "flex" : "none";
  menu.classList.remove("hidden");
  menu.style.left = Math.min(x, window.innerWidth - 170) + "px";
  menu.style.top = Math.min(y, window.innerHeight - 130) + "px";
}

document.addEventListener("click", e => {
  if (!e.target.closest("#msgContextMenu")) $("msgContextMenu").classList.add("hidden");
  if (!e.target.closest("#friendContextMenu")) $("friendContextMenu").classList.add("hidden");
  if (!e.target.closest(".profile-dropdown-wrapper")) $("profileMenuDropdown").classList.add("hidden");
  if (!e.target.closest(".emoji-picker-wrapper")) $("emojiPickerMenu").classList.add("hidden");
});

$("toggleSidebarBtn").onclick = () => $("workspaceShell").classList.toggle("sidebar-collapsed");
$("emojiToggleBtn").onclick = () => $("emojiPickerMenu").classList.toggle("hidden");

document.querySelectorAll(".emoji-grid span").forEach(el => {
  el.onclick = () => {
    const input = $("messageInput");
    const emoji = el.textContent;
    const start = input.selectionStart;
    input.value = input.value.substring(0, start) + emoji + input.value.substring(input.selectionEnd);
    input.focus();
    input.setSelectionRange(start + emoji.length, start + emoji.length);
    $("emojiPickerMenu").classList.add("hidden");
  };
});

$("openProfileMenuBtn").onclick = () => $("profileMenuDropdown").classList.toggle("hidden");

$("menuEditProfileBtn").onclick = () => {
  $("profileMenuDropdown").classList.add("hidden");
  renderAvatar($("settingsAvatarPreview"), me);
  $("settingsBannerPreview").style.backgroundImage = me.bannerUrl ? `url('${me.bannerUrl}')` : "";
  $("settingsCardBannerPreview").style.backgroundImage = me.cardBannerUrl ? `url('${me.cardBannerUrl}')` : "";
  $("settingsUsernameInput").value = me.username || "";
  $("displayNameInput").value = me.displayName || "";
  $("statusInput").value = me.status || "";
  $("bioInput").value = me.bio || "";
  pendingAvatarFile = pendingBannerFile = pendingCardBannerFile = null;
  $("profileStatus").textContent = "";
  $("settingsModal").classList.remove("hidden");
};

$("menuLogoutBtn").onclick = () => {
  $("profileMenuDropdown").classList.add("hidden");
  if (socket) socket.disconnect();
  token = "";
  me = null;
  activeFriend = null;
  localStorage.removeItem("dismod_token");
  showAuth();
};

$("navTabChats").onclick = () => {
  activeTab = "friends";
  $("navTabChats").classList.add("active");
  $("navTabRequests").classList.remove("active");
  $("navTabProfile").classList.remove("active");
  closeMobileChatView();
  renderSidebarList();
};

$("navTabRequests").onclick = () => {
  activeTab = "requests";
  $("navTabRequests").classList.add("active");
  $("navTabChats").classList.remove("active");
  $("navTabProfile").classList.remove("active");
  closeMobileChatView();
  renderSidebarList();
};

$("navTabProfile").onclick = () => $("menuEditProfileBtn").click();

$("ctxReplyBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (activeContextMenuMsg) {
    replyingToMessage = activeContextMenuMsg;
    $("replyPreviewName").textContent = activeContextMenuMsg.senderId === me.id ? "أنت" : (activeFriend?.displayName || "الصديق");
    $("replyPreviewText").textContent = activeContextMenuMsg.body || "[مرفق]";
    $("replyPreviewContainer").classList.remove("hidden");
    $("messageInput").focus();
  }
};

$("cancelReplyBtn").onclick = () => {
  replyingToMessage = null;
  $("replyPreviewContainer").classList.add("hidden");
};

$("ctxEditBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (activeContextMenuMsg) {
    editingMessageId = activeContextMenuMsg.id;
    $("editInput").value = activeContextMenuMsg.body || "";
    $("editModal").classList.remove("hidden");
  }
};

$("ctxDeleteBtn").onclick = async () => {
  $("msgContextMenu").classList.add("hidden");
  if (activeContextMenuMsg && confirm("هل أنت متأكد من حذف هذه الرسالة؟")) {
    await api("/api/messages/" + activeContextMenuMsg.id, { method: "DELETE" });
  }
};

$("closeEditModal").onclick = () => $("editModal").classList.add("hidden");

$("editForm").onsubmit = async e => {
  e.preventDefault();
  if (!editingMessageId) return;
  await api("/api/messages/" + editingMessageId, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body: $("editInput").value.trim() })
  });
  $("editModal").classList.add("hidden");
  editingMessageId = null;
};

async function loadMessages(friendId) {
  try {
    const data = await api("/api/messages/" + friendId);
    const box = $("messages");
    box.innerHTML = "";
    data.messages.forEach(m => box.append(renderMessageNode(m)));
    box.scrollTop = box.scrollHeight;
  } catch (e) {}
}

$("messageForm").onsubmit = async e => {
  e.preventDefault();
  if (!activeFriend) return;
  const body = $("messageInput").value.trim();
  if (!body && pendingComposerFiles.length === 0) return;

  const fd = new FormData();
  fd.append("body", body);
  pendingComposerFiles.forEach(f => fd.append("images", f));
  if (replyingToMessage) fd.append("replyToId", replyingToMessage.id);

  try {
    await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    $("messageInput").value = "";
    replyingToMessage = null;
    $("replyPreviewContainer").classList.add("hidden");
    pendingComposerFiles = [];
    $("imageInput").value = "";
    $("composerMediaPreviewContainer").innerHTML = "";
    $("imagePreviewContainer").classList.add("hidden");
    $("attachBtn").classList.remove("has-file");
  } catch (err) { alert(err.message); }
};

$("attachBtn").onclick = () => $("imageInput").click();

$("imageInput").onchange = () => {
  const files = Array.from($("imageInput").files);
  if (!files.length) return;
  pendingComposerFiles = pendingComposerFiles.concat(files.slice(0, 10 - pendingComposerFiles.length));
  const container = $("composerMediaPreviewContainer");
  container.innerHTML = "";
  if (pendingComposerFiles.length > 0) {
    $("attachBtn").classList.add("has-file");
    $("imagePreviewContainer").classList.remove("hidden");
    pendingComposerFiles.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = e => {
        const thumb = document.createElement("div");
        thumb.className = "composer-thumb";
        thumb.innerHTML = `<img src="${e.target.result}"><button type="button" class="remove-thumb-btn">✕</button>`;
        thumb.querySelector("button").onclick = () => {
          pendingComposerFiles.splice(idx, 1);
          $("imageInput").onchange();
        };
        container.appendChild(thumb);
      };
      reader.readAsDataURL(file);
    });
  } else {
    $("imagePreviewContainer").classList.add("hidden");
    $("attachBtn").classList.remove("has-file");
  }
};

$("addFriendOpen").onclick = () => $("friendModal").classList.remove("hidden");
$("closeModal").onclick = () => $("friendModal").classList.add("hidden");

$("friendForm").onsubmit = async e => {
  e.preventDefault();
  try {
    await api("/api/friend-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: $("friendHandleInput").value }) });
    $("friendModal").classList.add("hidden");
    $("friendHandleInput").value = "";
    activeTab = "requests";
    loadFriendsAndRequests();
  } catch (err) { $("friendError").textContent = err.message; }
};

$("closeSettingsModal").onclick = () => $("settingsModal").classList.add("hidden");
$("chooseAvatarBtn").onclick = () => $("avatarFileInput").click();
$("chooseBannerBtn").onclick = () => $("bannerFileInput").click();
$("chooseCardBannerBtn").onclick = () => $("cardBannerFileInput").click();

$("avatarFileInput").onchange = () => {
  const f = $("avatarFileInput").files[0];
  if (f) {
    pendingAvatarFile = f;
    const r = new FileReader();
    r.onload = e => { $("settingsAvatarPreview").style.backgroundImage = `url('${e.target.result}')`; $("settingsAvatarPreview").textContent = ""; };
    r.readAsDataURL(f);
  }
};

$("bannerFileInput").onchange = () => {
  const f = $("bannerFileInput").files[0];
  if (f) {
    pendingBannerFile = f;
    const r = new FileReader();
    r.onload = e => { $("settingsBannerPreview").style.backgroundImage = `url('${e.target.result}')`; };
    r.readAsDataURL(f);
  }
};

$("cardBannerFileInput").onchange = () => {
  const f = $("cardBannerFileInput").files[0];
  if (f) {
    pendingCardBannerFile = f;
    const r = new FileReader();
    r.onload = e => { $("settingsCardBannerPreview").style.backgroundImage = `url('${e.target.result}')`; };
    r.readAsDataURL(f);
  }
};

$("profileForm").onsubmit = async e => {
  e.preventDefault();
  const fd = new FormData();
  fd.append("username", $("settingsUsernameInput").value.trim().toLowerCase());
  fd.append("displayName", $("displayNameInput").value.trim());
  fd.append("status", $("statusInput").value.trim());
  fd.append("bio", $("bioInput").value.trim());
  if (pendingAvatarFile) fd.append("avatar", pendingAvatarFile);
  if (pendingBannerFile) fd.append("banner", pendingBannerFile);
  if (pendingCardBannerFile) fd.append("cardBanner", pendingCardBannerFile);

  $("profileStatus").textContent = "جاري الحفظ...";
  try {
    const data = await api("/api/profile", { method: "POST", body: fd });
    me = data.user;
    if (data.token) { token = data.token; localStorage.setItem("dismod_token", token); }
    updateProfileUI();
    $("profileStatus").textContent = "تم حفظ التغييرات بنجاح! ✨";
    setTimeout(() => $("settingsModal").classList.add("hidden"), 1000);
    loadFriendsAndRequests();
  } catch (err) { $("profileStatus").textContent = err.message; }
};

$("themeToggle").onclick = () => $("themeMenu").classList.toggle("hidden");

document.querySelectorAll("[data-theme]").forEach(btn => {
  btn.onclick = () => {
    const t = btn.dataset.theme;
    document.documentElement.dataset.theme = t;
    localStorage.setItem("dismod_theme", t);
    $("themeMenu").classList.add("hidden");
  };
});

if (localStorage.getItem("dismod_theme")) document.documentElement.dataset.theme = localStorage.getItem("dismod_theme");
if (token) boot(); else showAuth();

// Emoji tabs & stickers logic
const tabStd = $("emojiTabStandard"), tabAnime = $("emojiTabAnime"), tabStickers = $("emojiTabStickers");
const gridStd = $("standardEmojiGrid"), gridAnime = $("animeEmojiGrid"), gridStickers = $("stickerEmojiGrid");

if (tabStd && tabAnime && tabStickers) {
  tabStd.onclick = e => { e.stopPropagation(); tabStd.classList.add("active"); tabAnime.classList.remove("active"); tabStickers.classList.remove("active"); gridStd.classList.remove("hidden"); gridAnime.classList.add("hidden"); gridStickers.classList.add("hidden"); };
  tabAnime.onclick = e => { e.stopPropagation(); tabAnime.classList.add("active"); tabStd.classList.remove("active"); tabStickers.classList.remove("active"); gridAnime.classList.remove("hidden"); gridStd.classList.add("hidden"); gridStickers.classList.add("hidden"); };
  tabStickers.onclick = e => { e.stopPropagation(); tabStickers.classList.add("active"); tabStd.classList.remove("active"); tabAnime.classList.remove("active"); gridStickers.classList.remove("hidden"); gridStd.classList.add("hidden"); gridAnime.classList.add("hidden"); };
}

document.querySelectorAll(".anime-emoji-item").forEach(item => {
  item.onclick = async e => {
    e.stopPropagation();
    const src = item.dataset.src;
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      pendingComposerFiles.push(new File([blob], src.split("/").pop(), { type: blob.type }));
      $("imageInput").onchange();
      $("emojiPickerMenu").classList.add("hidden");
    } catch (err) {}
  };
});

const gifToggleBtn = $("gifToggleBtn"), gifPickerMenu = $("gifPickerMenu");
if (gifToggleBtn && gifPickerMenu) {
  gifToggleBtn.onclick = e => { e.stopPropagation(); gifPickerMenu.classList.toggle("hidden"); $("emojiPickerMenu").classList.add("hidden"); };
}

document.querySelectorAll(".gif-item").forEach(item => {
  item.onclick = async e => {
    e.stopPropagation();
    const url = item.dataset.url;
    if (url && activeFriend) {
      gifPickerMenu.classList.add("hidden");
      const fd = new FormData();
      fd.append("body", url);
      await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    }
  };
});

document.querySelectorAll(".sticker-item").forEach(item => {
  item.onclick = async e => {
    e.stopPropagation();
    const url = item.dataset.url;
    if (url && activeFriend) {
      $("emojiPickerMenu").classList.add("hidden");
      const fd = new FormData();
      fd.append("body", url);
      await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    }
  };
});
