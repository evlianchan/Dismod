const $ = id => document.getElementById(id);
let token = localStorage.getItem("dismod_token") || "";
let me = null, friends = [], activeFriend = null, socket = null, mode = "login";
let pendingAvatarFile = null;
let activeContextMenuMsg = null;
let longPressTimer = null;
let editingMessageId = null;

const headers = () => ({ Authorization: "Bearer " + token });

async function api(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حدث خطأ ما.");
  return data;
}

function renderAvatar(el, user) {
  if (!el || !user) return;
  if (user.avatarUrl) {
    el.style.backgroundImage = `url('${user.avatarUrl}')`;
    el.textContent = "";
  } else {
    el.style.backgroundImage = "";
    el.textContent = (user.username || "?").slice(0, 1).toUpperCase();
  }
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
  $("authError").textContent = "";
}

$("loginTab").onclick = () => setMode("login");
$("registerTab").onclick = () => setMode("register");

$("authForm").onsubmit = async e => {
  e.preventDefault();
  $("authError").textContent = "";
  try {
    const data = await fetch("/api/" + mode, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("username").value, password: $("password").value })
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
    $("currentUser").textContent = "@" + me.username;
    renderAvatar($("myTopAvatar"), me);
    renderAvatar($("settingsAvatarPreview"), me);
    showApp();
    await loadFriends();

    if (socket) socket.disconnect();
    socket = io({ auth: { token } });

    socket.on("new-message", msg => {
      if (activeFriend && (msg.senderId === activeFriend.id || msg.receiverId === activeFriend.id)) {
        appendOrUpdateMessage(msg);
      }
      loadFriends();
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
        renderAvatar($("myTopAvatar"), me);
        renderAvatar($("settingsAvatarPreview"), me);
      }
      const fIndex = friends.findIndex(f => f.id === updatedUser.id);
      if (fIndex !== -1) {
        friends[fIndex] = updatedUser;
        loadFriends();
      }
      if (activeFriend && activeFriend.id === updatedUser.id) {
        activeFriend = updatedUser;
        renderAvatar($("chatAvatar"), activeFriend);
      }
    });

  } catch {
    token = "";
    localStorage.removeItem("dismod_token");
    showAuth();
  }
}

async function loadFriends() {
  const data = await api("/api/friends");
  friends = data.friends;
  $("friendList").innerHTML = "";

  if (!friends.length) {
    $("friendList").innerHTML = '<div class="empty-small">أضف صديقاً لبدء المحادثة ✨</div>';
    return;
  }

  friends.forEach(f => {
    const el = document.createElement("div");
    el.className = "friend-item" + (activeFriend?.id === f.id ? " selected" : "");

    const av = document.createElement("div");
    av.className = "avatar";
    renderAvatar(av, f);

    const meta = document.createElement("div");
    meta.className = "friend-meta";
    const name = document.createElement("b");
    name.textContent = f.username;

    const sub = document.createElement("p");
    sub.textContent = "افتح المحادثة";
    meta.append(name, sub);
    el.append(av, meta);

    el.onclick = () => selectFriend(f);
    $("friendList").append(el);
  });
}

async function selectFriend(friend) {
  activeFriend = friend;
  $("emptyChat").classList.add("hidden");
  $("activeChat").classList.remove("hidden");
  $("chatName").textContent = friend.username;
  renderAvatar($("chatAvatar"), friend);

  await loadFriends();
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

  const av = document.createElement("div");
  av.className = "avatar message-avatar";
  const userForAvatar = isMine ? me : (activeFriend || { username: m.senderUsername, avatarUrl: m.senderAvatar });
  renderAvatar(av, userForAvatar);

  const node = document.createElement("div");
  node.className = "message";

  if (m.imagePath) {
    const img = document.createElement("img");
    img.src = m.imagePath;
    img.alt = "صورة مرافقة";
    img.loading = "lazy";
    node.append(img);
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

  // Bind Right Click / Long Press only for my messages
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

    node.ontouchend = () => {
      if (longPressTimer) clearTimeout(longPressTimer);
    };
    node.ontouchmove = () => {
      if (longPressTimer) clearTimeout(longPressTimer);
    };
  }

  row.append(av, node);
  return row;
}

function showContextMenu(x, y, message) {
  activeContextMenuMsg = message;
  const menu = $("msgContextMenu");
  menu.classList.remove("hidden");
  
  // Position menu
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  menu.style.left = Math.min(x, vw - 170) + "px";
  menu.style.top = Math.min(y, vh - 100) + "px";
}

document.addEventListener("click", e => {
  if (!e.target.closest("#msgContextMenu")) {
    $("msgContextMenu").classList.add("hidden");
  }
});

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
    $("imageInput").value = "";
    $("messageInput").placeholder = "اكتب رسالتك هنا...";
    $("attachBtn").classList.remove("has-file");
  } catch (err) {
    alert(err.message);
  }
};

$("attachBtn").onclick = () => $("imageInput").click();
$("imageInput").onchange = () => {
  if ($("imageInput").files[0]) {
    $("messageInput").placeholder = "تم اختيار صورة — اكتب رسالة أو اضغط إرسال";
    $("attachBtn").classList.add("has-file");
  } else {
    $("messageInput").placeholder = "اكتب رسالتك هنا...";
    $("attachBtn").classList.remove("has-file");
  }
};

// Add Friend Modal
$("addFriendOpen").onclick = () => $("friendModal").classList.remove("hidden");
$("closeModal").onclick = () => $("friendModal").classList.add("hidden");
$("friendModal").onclick = e => { if (e.target === $("friendModal")) $("friendModal").classList.add("hidden"); };

$("friendForm").onsubmit = async e => {
  e.preventDefault();
  $("friendError").textContent = "";
  try {
    const d = await api("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("friendUsername").value })
    });
    $("friendModal").classList.add("hidden");
    $("friendUsername").value = "";
    await loadFriends();
    await selectFriend(d.friend);
  } catch (err) {
    $("friendError").textContent = err.message;
  }
};

// Settings Modal & Avatar Upload
$("openSettingsBtn").onclick = () => {
  renderAvatar($("settingsAvatarPreview"), me);
  $("avatarStatus").textContent = "";
  $("saveAvatarBtn").disabled = true;
  $("settingsModal").classList.remove("hidden");
};

$("closeSettingsModal").onclick = () => $("settingsModal").classList.add("hidden");
$("settingsModal").onclick = e => { if (e.target === $("settingsModal")) $("settingsModal").classList.add("hidden"); };

$("chooseAvatarBtn").onclick = () => $("avatarFileInput").click();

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
    $("saveAvatarBtn").disabled = false;
  }
};

$("avatarForm").onsubmit = async e => {
  e.preventDefault();
  if (!pendingAvatarFile) return;

  const fd = new FormData();
  fd.append("avatar", pendingAvatarFile);
  $("avatarStatus").textContent = "جاري رفع الصورة...";
  $("avatarStatus").className = "status-msg muted";

  try {
    const data = await api("/api/avatar", { method: "POST", body: fd });
    me = data.user;
    renderAvatar($("myTopAvatar"), me);
    renderAvatar($("settingsAvatarPreview"), me);
    $("avatarStatus").textContent = "تم تحديث الصورة الشخصية بنجاح! ✨";
    $("avatarStatus").className = "status-msg";
    $("avatarStatus").style.color = "#10b981";
    $("saveAvatarBtn").disabled = true;
    pendingAvatarFile = null;
    await loadFriends();
    if (activeFriend) await loadMessages(activeFriend.id);
  } catch (err) {
    $("avatarStatus").textContent = err.message;
    $("avatarStatus").className = "status-msg error";
  }
};

// Theme Selector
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

// Logout
$("logoutBtn").onclick = () => {
  if (socket) socket.disconnect();
  token = "";
  me = null;
  activeFriend = null;
  localStorage.removeItem("dismod_token");
  showAuth();
};

const savedTheme = localStorage.getItem("dismod_theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

if (token) boot(); else showAuth();
