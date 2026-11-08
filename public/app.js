const $ = id => document.getElementById(id);
let token = localStorage.getItem("dismod_token") || "";
let me = null, friends = [], incomingRequests = [], outgoingRequests = [], activeFriend = null, socket = null, mode = "login";
let activeTab = "friends";
let unreadMap = {};
let pendingAvatarFile = null;
let pendingBannerFile = null;
let pendingCardBannerFile = null;
let activeContextMenuMsg = null;
let longPressTimer = null;
let editingMessageId = null;
let onlineUserIds = [];
let activeGifCategory = "all";

const headers = () => ({ Authorization: "Bearer " + token });

async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حدث خطأ ما.");
  return data;
}

function playNotificationSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (e) {
    console.log("Audio not allowed yet or not supported", e);
  }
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
  $("dropdownHandlePreview").textContent = "@" + me.username;
  
  const bioText = me.bio ? me.bio : "لا توجد سيرة ذاتية.";
  $("dropdownBioText").textContent = bioText;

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
      if (activeFriend) {
        updateStatusDot($("chatStatusIndicator"), activeFriend.id);
      }
    });

    socket.on("friend-update", () => {
      loadFriendsAndRequests();
    });

    socket.on("new-message", msg => {
      const senderId = msg.senderId;
      const receiverId = msg.receiverId;
      const otherId = senderId === me.id ? receiverId : senderId;

      if (activeFriend && activeFriend.id === otherId) {
        appendOrUpdateMessage(msg);
      } else {
        if (senderId !== me.id) {
          unreadMap[senderId] = true;
          playNotificationSound();
        }
        if (activeFriend && (senderId === activeFriend.id || receiverId === activeFriend.id)) {
          appendOrUpdateMessage(msg);
        }
      }
      loadFriendsAndRequests();
    });

    socket.on("update-message", msg => {
      if (activeFriend && (msg.senderId === activeFriend.id || msg.receiverId === activeFriend.id)) {
        appendOrUpdateMessage(msg);
      }
    });

    socket.on("delete-message", data => {
      const el = document.querySelector(`[data-msg-id="${data.id}"]`);
      if (el) el.remove();
    });

    socket.on("user-updated", updatedUser => {
      if (me && me.id === updatedUser.id) {
        me = updatedUser;
        updateProfileUI();
      }
      loadFriendsAndRequests();
      if (activeFriend && activeFriend.id === updatedUser.id) {
        activeFriend = updatedUser;
        renderAvatar($("chatAvatar"), activeFriend);
        $("chatDisplayName").textContent = activeFriend.displayName;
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
      
      if (f.cardBannerUrl) {
        el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
        el.classList.add("has-card-banner");
      }

      const leftDiv = document.createElement("div");
      leftDiv.className = "friend-item-left";

      const container = document.createElement("div");
      container.className = "avatar-container friend-avatar-click";
      container.title = "انقر لعرض بروفايل " + f.displayName;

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

      const sub = document.createElement("p");
      sub.textContent = f.status ? "🏷️ " + f.status : ("@" + f.username);
      meta.append(name, sub);
      leftDiv.append(container, meta);
      el.append(leftDiv);

      el.onclick = () => selectFriend(f);
      listEl.append(el);
    });
  } else {
    const totalReqs = incomingRequests.length + outgoingRequests.length;
    if (!totalReqs) {
      listEl.innerHTML = '<div class="empty-small">لا توجد طلبات صداقة معلقة.</div>';
      return;
    }

    if (incomingRequests.length > 0) {
      const headerIn = document.createElement("div");
      headerIn.className = "muted tiny";
      headerIn.style.padding = "6px 8px";
      headerIn.textContent = "الطلبات الواردة (" + incomingRequests.length + ")";
      listEl.append(headerIn);

      incomingRequests.forEach(req => {
        const f = req.user;
        const el = document.createElement("div");
        el.className = "friend-item";
        if (f.cardBannerUrl) {
          el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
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
        const sub = document.createElement("p");
        sub.textContent = "@" + f.username;
        meta.append(name, sub);
        leftDiv.append(container, meta);

        const actDiv = document.createElement("div");
        actDiv.className = "friend-req-actions";
        
        const acceptBtn = document.createElement("button");
        acceptBtn.className = "req-btn req-accept";
        acceptBtn.title = "قبول الطلب";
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
        rejectBtn.title = "رفض الطلب";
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
      headerOut.textContent = "الطلبات المرسلة (" + outgoingRequests.length + ")";
      listEl.append(headerOut);

      outgoingRequests.forEach(req => {
        const f = req.user;
        const el = document.createElement("div");
        el.className = "friend-item";
        if (f.cardBannerUrl) {
          el.style.backgroundImage = `url('${f.cardBannerUrl}')`;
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
        const sub = document.createElement("p");
        sub.textContent = "في انتظار القبول...";
        meta.append(name, sub);
        leftDiv.append(container, meta);

        const actDiv = document.createElement("div");
        actDiv.className = "friend-req-actions";
        const cancelBtn = document.createElement("button");
        cancelBtn.className = "req-btn req-reject";
        cancelBtn.title = "إلغاء الطلب";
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

function openFriendProfile(friend) {
  renderAvatar($("friendProfileAvatar"), friend);
  renderBanner($("friendProfileBanner"), friend);
  $("friendProfileDisplayName").textContent = friend.displayName;
  $("friendProfileHandle").textContent = "@" + friend.username;
  $("friendProfileBio").textContent = friend.bio ? friend.bio : "لا توجد سيرة ذاتية.";
  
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

  const isExistingFriend = friends.some(f => f.id === friend.id);
  const msgBtn = $("friendProfileMessageBtn");
  if (isExistingFriend || friend.id === me.id) {
    msgBtn.textContent = "💬 بدء المحادثة";
    msgBtn.onclick = () => {
      $("friendProfileModal").classList.add("hidden");
      if (friend.id !== me.id) selectFriend(friend);
    };
  } else {
    msgBtn.textContent = "➕ إرسال طلب صداقة";
    msgBtn.onclick = async () => {
      try {
        await api("/api/friend-requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: friend.username })
        });
        $("friendProfileModal").classList.add("hidden");
        activeTab = "requests";
        await loadFriendsAndRequests();
      } catch (err) { alert(err.message); }
    };
  }

  $("friendProfileModal").classList.remove("hidden");
}

$("closeFriendProfileModal").onclick = () => $("friendProfileModal").classList.add("hidden");
$("friendProfileModal").onclick = e => {
  if (e.target === $("friendProfileModal")) {
    $("friendProfileModal").classList.add("hidden");
  }
};

async function selectFriend(friend) {
  activeFriend = friend;
  
  if (unreadMap[friend.id]) {
    delete unreadMap[friend.id];
  }

  $("emptyChat").classList.add("hidden");
  $("activeChat").classList.remove("hidden");
  $("chatDisplayName").textContent = friend.displayName;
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

  await loadFriendsAndRequests();
  await loadMessages(friend.id);
}

function appendOrUpdateMessage(m) {
  const box = $("messages");
  let existing = document.querySelector(`[data-msg-id="${m.id}"]`);
  const node = renderMessageNode(m);
  if (existing) {
    existing.replaceWith(node);
  } else {
    box.append(node);
  }
  box.scrollTop = box.scrollHeight;
}

function renderMessageNode(m) {
  const isMine = m.senderId === me.id;
  const row = document.createElement("div");
  row.className = "message-row" + (isMine ? " mine" : "");
  row.setAttribute("data-msg-id", m.id);

  const container = document.createElement("div");
  container.className = "avatar-container";

  const av = document.createElement("div");
  av.className = "avatar message-avatar";
  const userForAvatar = isMine ? me : (activeFriend || { id: m.senderId, displayName: m.senderDisplayName, username: m.senderUsername, avatarUrl: m.senderAvatar });
  renderAvatar(av, userForAvatar);

  const indicator = document.createElement("span");
  indicator.className = "status-indicator " + (onlineUserIds.includes(userForAvatar.id) ? "online" : "offline");
  container.append(av, indicator);

  const node = document.createElement("div");
  node.className = "message";

  if (m.imagePath) {
    const img = document.createElement("img");
    img.src = m.imagePath;
    img.alt = "صورة أو GIF";
    img.loading = "lazy";
    img.onclick = (e) => {
      e.stopPropagation();
      openImagePreview(m.imagePath);
    };
    node.append(img);
  }

  if (m.videoPath) {
    const video = document.createElement("video");
    video.src = m.videoPath;
    video.controls = true;
    video.className = "message-video";
    video.preload = "metadata";
    node.append(video);
  }

  if (m.body) {
    const p = document.createElement("p");
    p.textContent = m.body;
    node.append(p);
  }

  const footer = document.createElement("div");
  footer.className = "message-footer";

  if (Number(m.edited) === 1) {
    const editTag = document.createElement("span");
    editTag.className = "edited-tag";
    editTag.textContent = "(معدلة)";
    footer.append(editTag);
  }

  const time = document.createElement("time");
  time.textContent = new Date(m.createdAt + "Z").toLocaleString([], { hour: "2-digit", minute: "2-digit" });
  footer.append(time);

  node.append(footer);

  if (isMine) {
    node.oncontextmenu = e => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, m);
    };

    node.ontouchstart = () => {
      longPressTimer = setTimeout(() => {
        const rect = node.getBoundingClientRect();
        showContextMenu(rect.left + rect.width / 2, rect.top, m);
      }, 600);
    };
    node.ontouchend = () => { if (longPressTimer) clearTimeout(longPressTimer); };
    node.ontouchmove = () => { if (longPressTimer) clearTimeout(longPressTimer); };
  }

  row.append(container, node);
  return row;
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

function showContextMenu(x, y, message) {
  activeContextMenuMsg = message;
  const menu = $("msgContextMenu");
  menu.classList.remove("hidden");
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  menu.style.left = Math.min(x, vw - 170) + "px";
  menu.style.top = Math.min(y, vh - 100) + "px";
}

document.addEventListener("click", e => {
  if (!e.target.closest("#msgContextMenu")) {
    $("msgContextMenu").classList.add("hidden");
  }
  if (!e.target.closest(".profile-dropdown-wrapper")) {
    $("profileMenuDropdown").classList.add("hidden");
  }
  if (!e.target.closest(".emoji-picker-wrapper")) {
    $("emojiPickerMenu").classList.add("hidden");
  }
  if (!e.target.closest(".gif-picker-wrapper")) {
    $("gifPickerMenu").classList.add("hidden");
  }
});

$("toggleSidebarBtn").onclick = () => {
  $("workspaceShell").classList.toggle("sidebar-collapsed");
};

$("emojiToggleBtn").onclick = () => {
  $("emojiPickerMenu").classList.toggle("hidden");
  $("gifPickerMenu").classList.add("hidden");
};

// Expanded GIF List with Anime GIFs and Categories
const GIFS_LIST = [
  // Anime GIFs
  { title: "أنمي حماس ناروتو لوفي", category: "anime", url: "https://media.giphy.com/media/efn8Gilna2C7bza0Tl/giphy.gif" },
  { title: "أنمي صدمة مضحك", category: "anime", url: "https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif" },
  { title: "أنمي كيوت قطة لطيف", category: "anime", url: "https://media.giphy.com/media/MDJ9IbxxvDUQM/giphy.gif" },
  { title: "أنمي قتال حماس", category: "anime", url: "https://media.giphy.com/media/3ohzdWnIq7kG23j5Ww/giphy.gif" },
  { title: "أنمي فرحة تفجير", category: "anime", url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif" },
  { title: "أنمي استسلام ضحك", category: "anime", url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif" },
  { title: "أنمي حب قلوب", category: "anime", url: "https://media.giphy.com/media/3og0IPxMM0erATueVW/giphy.gif" },
  { title: "أنمي سلام تلويح", category: "anime", url: "https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif" },
  { title: "أنمي حزين دموع", category: "anime", url: "https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif" },
  { title: "أنمي تفكير ذكي", category: "anime", url: "https://media.giphy.com/media/d2W7eZX5z62ziqdi/giphy.gif" },

  // General & Reactions
  { title: "قطة مضحكة", category: "funny", url: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif" },
  { title: "تصفيق حار", category: "reactions", url: "https://media.giphy.com/media/13CoXNaVDsOaKA/giphy.gif" },
  { title: "رقص حماسي", category: "party", url: "https://media.giphy.com/media/26FPqLvqOq1NfKx2U/giphy.gif" },
  { title: "ضحك جنوني", category: "funny", url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif" },
  { title: "ترحيب حار", category: "reactions", url: "https://media.giphy.com/media/Lp71UXHSAy8EW7HCph/giphy.gif" },
  { title: "حب ورومانسي", category: "love", url: "https://media.giphy.com/media/26BRv0ThflsHCqDrG/giphy.gif" },
  { title: "حماس واحتفال", category: "party", url: "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif" },
  { title: "صدمة مذهولة", category: "reactions", url: "https://media.giphy.com/media/3oKIPnAiaMCws8nOsE/giphy.gif" },
  { title: "لا أستطيع التحمل", category: "funny", url: "https://media.giphy.com/media/ISOckXUyb1fQ4/giphy.gif" },
  { title: "حفلة وسعادة", category: "party", url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif" }
];

function renderGifGrid(filter = "", category = "all") {
  const grid = $("gifGrid");
  if (!grid) return;
  grid.innerHTML = "";
  
  const query = filter.trim().toLowerCase();
  const filtered = GIFS_LIST.filter(g => {
    const matchCat = (category === "all" || g.category === category);
    const matchQuery = (!query || g.title.toLowerCase().includes(query) || g.category.toLowerCase().includes(query));
    return matchCat && matchQuery;
  });
  
  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-small" style="grid-column: span 2; text-align: center; padding: 20px;">لا توجد صور مطابقة</div>';
    return;
  }

  filtered.forEach(gif => {
    const item = document.createElement("div");
    item.className = "gif-item";
    const img = document.createElement("img");
    img.src = gif.url;
    img.alt = gif.title;
    img.loading = "lazy";
    item.appendChild(img);

    item.onclick = async () => {
      if (!activeFriend) return;
      $("gifPickerMenu").classList.add("hidden");
      try {
        await api("/api/messages/" + activeFriend.id, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: "", imageUrl: gif.url })
        });
      } catch (err) {
        alert(err.message);
      }
    };
    grid.appendChild(item);
  });
}

$("gifToggleBtn").onclick = () => {
  $("gifPickerMenu").classList.toggle("hidden");
  $("emojiPickerMenu").classList.add("hidden");
  if (!$("gifPickerMenu").classList.contains("hidden")) {
    activeGifCategory = "all";
    document.querySelectorAll(".gif-cat-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === "all"));
    renderGifGrid("", "all");
    $("gifSearchInput").focus();
  }
};

$("gifSearchInput").oninput = e => {
  renderGifGrid(e.target.value, activeGifCategory);
};

document.querySelectorAll(".gif-cat-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".gif-cat-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeGifCategory = btn.dataset.cat;
    renderGifGrid($("gifSearchInput").value, activeGifCategory);
  };
});

document.querySelectorAll(".emoji-grid span").forEach(el => {
  el.onclick = () => {
    const input = $("messageInput");
    const emoji = el.textContent;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = input.value.substring(0, start) + emoji + input.value.substring(end);
    input.focus();
    input.setSelectionRange(start + emoji.length, start + emoji.length);
    $("emojiPickerMenu").classList.add("hidden");
  };
});

$("openProfileMenuBtn").onclick = () => {
  $("profileMenuDropdown").classList.toggle("hidden");
};

$("menuEditProfileBtn").onclick = () => {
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
  $("statusInput").value = me.status || "";
  $("bioInput").value = me.bio || "";
  $("charCount").textContent = ($("bioInput").value || "").length;
  $("profileStatus").textContent = "";
  pendingAvatarFile = null;
  pendingBannerFile = null;
  pendingCardBannerFile = null;
  $("settingsModal").classList.remove("hidden");
};

$("menuLogoutBtn").onclick = () => {
  $("profileMenuDropdown").classList.add("hidden");
  logoutUser();
};

$("ctxEditBtn").onclick = () => {
  $("msgContextMenu").classList.add("hidden");
  if (!activeContextMenuMsg) return;
  editingMessageId = activeContextMenuMsg.id;
  $("editInput").value = activeContextMenuMsg.body || "";
  $("editModal").classList.remove("hidden");
};

$("ctxDeleteBtn").onclick = async () => {
  $("msgContextMenu").classList.add("hidden");
  if (!activeContextMenuMsg) return;
  if (!confirm("هل أنت متأكد من حذف هذه الرسالة؟")) return;
  try {
    await api("/api/messages/" + activeContextMenuMsg.id, { method: "DELETE" });
  } catch (err) {
    alert(err.message);
  }
};

$("closeEditModal").onclick = () => $("editModal").classList.add("hidden");
$("editModal").onclick = e => { if (e.target === $("editModal")) $("editModal").classList.add("hidden"); };

$("editForm").onsubmit = async e => {
  e.preventDefault();
  if (!editingMessageId) return;
  const newBody = $("editInput").value.trim();
  try {
    await api("/api/messages/" + editingMessageId, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: newBody })
    });
    $("editModal").classList.add("hidden");
    editingMessageId = null;
  } catch (err) {
    $("editError").textContent = err.message;
  }
};

async function loadMessages(friendId) {
  try {
    const data = await api("/api/messages/" + friendId);
    const box = $("messages");
    box.innerHTML = "";
    data.messages.forEach(m => box.append(renderMessageNode(m)));
    box.scrollTop = box.scrollHeight;
  } catch (e) {
    console.error(e);
  }
}

$("messageForm").onsubmit = async e => {
  e.preventDefault();
  if (!activeFriend) return;

  const body = $("messageInput").value.trim();
  const file = $("imageInput").files[0];
  if (!body && !file) return;

  const fd = new FormData();
  fd.append("body", body);
  if (file) fd.append("image", file);

  try {
    await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    $("messageInput").value = "";
    clearComposerMedia();
  } catch (err) {
    alert(err.message);
  }
};

$("attachBtn").onclick = () => $("imageInput").click();

$("imageInput").onchange = () => {
  const file = $("imageInput").files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = e => {
      const isVideo = file.type.startsWith("video/");
      const previewContainer = $("composerMediaPreviewContainer");
      previewContainer.innerHTML = "";
      
      if (isVideo) {
        const video = document.createElement("video");
        video.src = e.target.result;
        video.controls = false;
        video.muted = true;
        previewContainer.appendChild(video);
      } else {
        const img = document.createElement("img");
        img.src = e.target.result;
        img.alt = "معاينة الملف";
        previewContainer.appendChild(img);
      }

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-preview-btn";
      removeBtn.title = "إزالة الملف";
      removeBtn.textContent = "✕";
      removeBtn.onclick = clearComposerMedia;
      previewContainer.appendChild(removeBtn);

      $("imagePreviewContainer").classList.remove("hidden");
    };
    reader.readAsDataURL(file);
    $("attachBtn").classList.add("has-file");
  }
};

function clearComposerMedia() {
  $("imageInput").value = "";
  $("composerMediaPreviewContainer").innerHTML = "";
  $("imagePreviewContainer").classList.add("hidden");
  $("attachBtn").classList.remove("has-file");
}

$("removeComposerImage").onclick = () => {
  clearComposerMedia();
};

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

$("avatarFileInput").onchange = () => {
  const file = $("avatarFileInput").files[0];
  if (file) {
    pendingAvatarFile = file;
    const reader = new FileReader();
    reader.onload = e => {
      $("settingsAvatarPreview").style.backgroundImage = `url('${e.target.result}')`;
      $("settingsAvatarPreview").textContent = "";
    };
    reader.readAsDataURL(file);
  }
};

$("bannerFileInput").onchange = () => {
  const file = $("bannerFileInput").files[0];
  if (file) {
    pendingBannerFile = file;
    const reader = new FileReader();
    reader.onload = e => {
      $("settingsBannerPreview").style.backgroundImage = `url('${e.target.result}')`;
    };
    reader.readAsDataURL(file);
  }
};

$("cardBannerFileInput").onchange = () => {
  const file = $("cardBannerFileInput").files[0];
  if (file) {
    pendingCardBannerFile = file;
    const reader = new FileReader();
    reader.onload = e => {
      $("settingsCardBannerPreview").style.backgroundImage = `url('${e.target.result}')`;
    };
    reader.readAsDataURL(file);
  }
};

$("bioInput").oninput = e => {
  $("charCount").textContent = e.target.value.length;
};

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
      localStorage.setItem("dismod_token", token);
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
    }
  } catch (err) {
    $("profileStatus").textContent = err.message;
    $("profileStatus").className = "status-msg error";
  }
};

$("themeToggle").onclick = () => $("themeMenu").classList.toggle("hidden");

document.querySelectorAll("[data-theme]").forEach(btn => {
  btn.onclick = () => {
    const theme = btn.dataset.theme;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("dismod_theme", theme);
    $("themeMenu").classList.add("hidden");
  };
});

document.addEventListener("click", e => {
  if (!e.target.closest("#themeMenu") && !e.target.closest("#themeToggle")) {
    $("themeMenu").classList.add("hidden");
  }
});

function logoutUser() {
  if (socket) socket.disconnect();
  token = "";
  me = null;
  activeFriend = null;
  localStorage.removeItem("dismod_token");
  showAuth();
}

const savedTheme = localStorage.getItem("dismod_theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

if (token) boot(); else showAuth();
