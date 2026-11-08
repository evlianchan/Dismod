const $ = id => document.getElementById(id);
let token = localStorage.getItem("dismod_token") || "";
let me = null, friends = [], activeFriend = null, socket = null, mode = "login";
let activeTab = "friends";
let pendingComposerFiles = [];
let onlineUserIds = [];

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
    el.textContent = (user.displayName || user.username || "?").slice(0, 1).toUpperCase();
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
  renderAvatar($("myTopAvatar"), me);
  renderAvatar($("dropdownAvatar"), me);
}

function showAuth() { $("authView").classList.remove("hidden"); $("appView").classList.add("hidden"); }
function showApp() { $("authView").classList.add("hidden"); $("appView").classList.remove("hidden"); }

$("authForm").onsubmit = async e => {
  e.preventDefault();
  try {
    const payload = { username: $("username").value, password: $("password").value };
    if (mode === "register") payload.displayName = $("displayNameInputReg").value;
    const data = await fetch("/api/" + mode, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(r => r.json());
    if (data.error) throw new Error(data.error);
    token = data.token;
    localStorage.setItem("dismod_token", token);
    await boot();
  } catch (err) { $("authError").textContent = err.message; }
};

async function boot() {
  try {
    const data = await api("/api/me");
    me = data.user;
    updateProfileUI();
    showApp();
    await loadFriends();

    if (socket) socket.disconnect();
    socket = io({ auth: { token } });

    socket.on("presence-update", ids => {
      onlineUserIds = ids;
      loadFriends();
    });

    socket.on("new-message", msg => {
      if (activeFriend && (msg.senderId === activeFriend.id || msg.receiverId === activeFriend.id)) {
        appendMessage(msg);
      }
    });

    socket.on("delete-message", data => {
      const el = document.querySelector(`[data-msg-id="${data.id}"]`);
      if (el) el.remove();
    });
  } catch {
    showAuth();
  }
}

async function loadFriends() {
  const data = await api("/api/friends");
  friends = data.friends;
  renderFriendsList();
}

function renderFriendsList() {
  const list = $("friendList");
  list.innerHTML = "";
  friends.forEach(f => {
    const el = document.createElement("div");
    el.className = "friend-item" + (activeFriend?.id === f.id ? " selected" : "");
    el.innerHTML = `
      <div class="friend-item-left">
        <div class="avatar-container">
          <div class="avatar">${(f.displayName || f.username)[0].toUpperCase()}</div>
          <span class="status-indicator ${onlineUserIds.includes(f.id) ? 'online' : 'offline'}"></span>
        </div>
        <div class="friend-meta">
          <b>${f.displayName}</b>
          <p>@${f.username}</p>
        </div>
      </div>
    `;
    el.onclick = () => selectFriend(f);
    list.append(el);
  });
}

async function selectFriend(f) {
  activeFriend = f;
  $("emptyChat").classList.add("hidden");
  $("activeChat").classList.remove("hidden");
  $("chatDisplayName").textContent = f.displayName;
  $("chatHandlePreview").textContent = "@" + f.username;
  renderAvatar($("chatAvatar"), f);
  updateStatusDot($("chatStatusIndicator"), f.id);
  await loadMessages(f.id);
}

async function loadMessages(friendId) {
  const data = await api("/api/messages/" + friendId);
  const box = $("messages");
  box.innerHTML = "";
  data.messages.forEach(m => box.append(renderMessageNode(m)));
  box.scrollTop = box.scrollHeight;
}

function renderMessageNode(m) {
  const isMine = m.senderId === me.id;
  const row = document.createElement("div");
  row.className = "message-row" + (isMine ? " mine" : "");
  row.setAttribute("data-msg-id", m.id);

  const node = document.createElement("div");
  node.className = "message";

  if (m.attachments && m.attachments.length > 0) {
    const gallery = document.createElement("div");
    gallery.className = "message-gallery count-" + Math.min(m.attachments.length, 4);

    m.attachments.forEach(att => {
      const img = document.createElement("img");
      img.src = att.filePath;
      img.alt = "مرفق";
      img.onclick = () => { $("fullPreviewImage").src = att.filePath; $("imagePreviewModal").classList.remove("hidden"); };
      gallery.append(img);
    });
    node.append(gallery);
  }

  if (m.body) {
    const p = document.createElement("p");
    p.textContent = m.body;
    node.append(p);
  }

  row.append(node);
  return row;
}

function appendMessage(m) {
  const box = $("messages");
  box.append(renderMessageNode(m));
  box.scrollTop = box.scrollHeight;
}

// تبديل بين قسم الإيموجي العادي والأنمي
$("tabStandardEmoji").onclick = () => {
  $("tabStandardEmoji").classList.add("active");
  $("tabAnimeEmoji").classList.remove("active");
  $("standardEmojiGrid").classList.remove("hidden");
  $("animeEmojiGrid").classList.add("hidden");
};

$("tabAnimeEmoji").onclick = () => {
  $("tabAnimeEmoji").classList.add("active");
  $("tabStandardEmoji").classList.remove("active");
  $("animeEmojiGrid").classList.remove("hidden");
  $("standardEmojiGrid").classList.add("hidden");
};

$("emojiToggleBtn").onclick = () => {
  $("emojiPickerMenu").classList.toggle("hidden");
};

document.querySelectorAll("#standardEmojiGrid span").forEach(el => {
  el.onclick = () => {
    $("messageInput").value += el.textContent;
    $("messageInput").focus();
    $("emojiPickerMenu").classList.add("hidden");
  };
});

// عند النقر على إيموجي الأنمي يتم إرساله كملصق فوراً
document.querySelectorAll("#animeEmojiGrid img").forEach(img => {
  img.onclick = async () => {
    const stickerPath = img.dataset.sticker;
    if (!activeFriend) return;
    
    const fd = new FormData();
    fd.append("stickerPath", stickerPath);

    try {
      await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
      $("emojiPickerMenu").classList.add("hidden");
    } catch (err) { alert(err.message); }
  };
});

$("attachBtn").onclick = () => $("imageInput").click();

$("imageInput").onchange = () => {
  const files = Array.from($("imageInput").files);
  pendingComposerFiles = files.slice(0, 10);
  renderComposerPreviews();
};

function renderComposerPreviews() {
  const container = $("composerMediaPreviewContainer");
  container.innerHTML = "";
  if (pendingComposerFiles.length === 0) {
    $("imagePreviewContainer").classList.add("hidden");
    return;
  }
  $("imagePreviewContainer").classList.remove("hidden");

  pendingComposerFiles.forEach((file, idx) => {
    const reader = new FileReader();
    reader.onload = e => {
      const thumb = document.createElement("div");
      thumb.className = "composer-thumb";
      thumb.innerHTML = `<img src="${e.target.result}"><button type="button" class="remove-thumb-btn">✕</button>`;
      thumb.querySelector("button").onclick = () => {
        pendingComposerFiles.splice(idx, 1);
        renderComposerPreviews();
      };
      container.appendChild(thumb);
    };
    reader.readAsDataURL(file);
  });
}

$("messageForm").onsubmit = async e => {
  e.preventDefault();
  if (!activeFriend) return;

  const body = $("messageInput").value.trim();
  if (!body && pendingComposerFiles.length === 0) return;

  const fd = new FormData();
  fd.append("body", body);
  pendingComposerFiles.forEach(f => fd.append("images", f));

  try {
    await api("/api/messages/" + activeFriend.id, { method: "POST", body: fd });
    $("messageInput").value = "";
    pendingComposerFiles = [];
    renderComposerPreviews();
  } catch (err) { alert(err.message); }
};

$("closeImagePreview").onclick = () => $("imagePreviewModal").classList.add("hidden");

if (token) boot(); else showAuth();
