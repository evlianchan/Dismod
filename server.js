const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const Database = require("better-sqlite3");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || "change-this-secret-before-deploying";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const AVATAR_DIR = path.join(DATA_DIR, "avatars");
const BANNER_DIR = path.join(DATA_DIR, "banners");
const CARD_BANNER_DIR = path.join(DATA_DIR, "card_banners");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_DIR, { recursive: true });
fs.mkdirSync(BANNER_DIR, { recursive: true });
fs.mkdirSync(CARD_BANNER_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "chat.sqlite"));
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 avatar_url TEXT DEFAULT NULL,
 banner_url TEXT DEFAULT NULL,
 card_banner_url TEXT DEFAULT NULL,
 bio TEXT DEFAULT '',
 status TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS friend_requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sender_id INTEGER NOT NULL,
 receiver_id INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(sender_id, receiver_id)
);
CREATE TABLE IF NOT EXISTS friendships (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL,
 friend_id INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sender_id INTEGER NOT NULL,
 receiver_id INTEGER NOT NULL,
 body TEXT,
 reply_to_id INTEGER DEFAULT NULL,
 edited INTEGER DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS message_attachments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 message_id INTEGER NOT NULL,
 file_path TEXT NOT NULL,
 file_type TEXT NOT NULL DEFAULT 'image',
 FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);
`);

try { db.exec("ALTER TABLE users ADD COLUMN display_name TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN banner_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN card_banner_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0;"); } catch (e) {}
try { db.exec("ALTER TABLE messages ADD COLUMN reply_to_id INTEGER DEFAULT NULL;"); } catch (e) {}

db.prepare("UPDATE users SET display_name = username WHERE display_name IS NULL OR display_name = '';").run();

app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/avatars", express.static(AVATAR_DIR));
app.use("/banners", express.static(BANNER_DIR));
app.use("/card_banners", express.static(CARD_BANNER_DIR));
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === "avatar") cb(null, AVATAR_DIR);
    else if (file.fieldname === "banner") cb(null, BANNER_DIR);
    else if (file.fieldname === "cardBanner") cb(null, CARD_BANNER_DIR);
    else cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    let ext = path.extname(file.originalname || "").toLowerCase();
    if (!ext) ext = ".jpg";
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

function tokenFor(user) {
  return jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: "30d" });
}

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "يرجى تسجيل الدخول مجدداً." });
  }
}

function safeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url || null,
    bannerUrl: row.banner_url || null,
    cardBannerUrl: row.card_banner_url || null,
    bio: row.bio || "",
    status: row.status || ""
  };
}

app.post("/api/register", async (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim() || username;
  const password = String(req.body.password || "");

  if (!/^[a-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "اسم الحساب (Handle) غير صالح." });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users(username,display_name,password_hash) VALUES(?,?,?)").run(username, displayName, hash);
    const user = { id: Number(result.lastInsertRowid), username, displayName, avatarUrl: null, bannerUrl: null, cardBannerUrl: null, bio: "", status: "" };
    res.json({ token: tokenFor(user), user });
  } catch {
    res.status(409).json({ error: "اسم الحساب (Handle) مستخدم بالفعل." });
  }
});

app.post("/api/login", async (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const row = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
  if (!row || !(await bcrypt.compare(password, row.password_hash))) return res.status(401).json({ error: "اسم الحساب أو كلمة المرور غير صحيحة." });
  res.json({ token: tokenFor(row), user: safeUser(row) });
});

app.get("/api/me", auth, (req, res) => {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: safeUser(row) });
});

app.post("/api/profile", auth, upload.fields([
  { name: "avatar", maxCount: 1 },
  { name: "banner", maxCount: 1 },
  { name: "cardBanner", maxCount: 1 }
]), (req, res) => {
  const newUsername = String(req.body.username || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim().slice(0, 30);
  const bio = String(req.body.bio || "").trim().slice(0, 2000);
  const status = String(req.body.status || "").trim().slice(0, 100);

  const cur = db.prepare("SELECT avatar_url, banner_url, card_banner_url FROM users WHERE id = ?").get(req.user.id);
  let avatarUrl = req.files?.avatar?.[0] ? "/avatars/" + req.files.avatar[0].filename : cur.avatar_url;
  let bannerUrl = req.files?.banner?.[0] ? "/banners/" + req.files.banner[0].filename : cur.banner_url;
  let cardBannerUrl = req.files?.cardBanner?.[0] ? "/card_banners/" + req.files.cardBanner[0].filename : cur.card_banner_url;

  db.prepare("UPDATE users SET username=?, display_name=?, avatar_url=?, banner_url=?, card_banner_url=?, bio=?, status=? WHERE id=?")
    .run(newUsername, displayName, avatarUrl, bannerUrl, cardBannerUrl, bio, status, req.user.id);

  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  const safe = safeUser(updated);
  io.emit("user-updated", safe);
  res.json({ token: tokenFor(safe), user: safe });
});

app.get("/api/friends", auth, (req, res) => {
  const friends = db.prepare("SELECT u.* FROM friendships f JOIN users u ON u.id=f.friend_id WHERE f.user_id=? ORDER BY u.display_name COLLATE NOCASE").all(req.user.id).map(safeUser);
  const incomingRequests = db.prepare("SELECT r.id AS requestId, u.* FROM friend_requests r JOIN users u ON u.id=r.sender_id WHERE r.receiver_id=? AND r.status='pending'").all(req.user.id).map(r => ({ requestId: r.requestId, user: safeUser(r) }));
  const outgoingRequests = db.prepare("SELECT r.id AS requestId, u.* FROM friend_requests r JOIN users u ON u.id=r.receiver_id WHERE r.sender_id=? AND r.status='pending'").all(req.user.id).map(r => ({ requestId: r.requestId, user: safeUser(r) }));
  res.json({ friends, incomingRequests, outgoingRequests });
});

app.delete("/api/friends/:friendId", auth, (req, res) => {
  const fid = Number(req.params.friendId);
  db.prepare("DELETE FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)").run(req.user.id, fid, fid, req.user.id);
  io.to("user:" + fid).emit("friend-update");
  io.to("user:" + req.user.id).emit("friend-update");
  res.json({ success: true });
});

app.post("/api/friend-requests", auth, (req, res) => {
  const handle = String(req.body.username || "").trim().toLowerCase();
  const target = db.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").get(handle);
  if (!target || target.id === req.user.id) return res.status(404).json({ error: "المستخدم غير موجود." });
  
  db.prepare("INSERT OR IGNORE INTO friend_requests(sender_id, receiver_id, status) VALUES(?,?, 'pending')").run(req.user.id, target.id);
  io.to("user:" + target.id).emit("friend-update");
  io.to("user:" + req.user.id).emit("friend-update");
  res.json({ success: true });
});

app.post("/api/friend-requests/:requestId/accept", auth, (req, res) => {
  const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id=? AND receiver_id=?").get(req.params.requestId, req.user.id);
  if (!reqRow) return res.status(404).json({ error: "الطلب غير موجود." });
  
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM friend_requests WHERE id=?").run(reqRow.id);
    db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?,?)").run(reqRow.sender_id, reqRow.receiver_id);
    db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?,?)").run(reqRow.receiver_id, reqRow.sender_id);
  });
  tx();
  io.to("user:" + reqRow.sender_id).emit("friend-update");
  io.to("user:" + reqRow.receiver_id).emit("friend-update");
  res.json({ success: true });
});

app.post("/api/friend-requests/:requestId/reject", auth, (req, res) => {
  db.prepare("DELETE FROM friend_requests WHERE id=? AND (receiver_id=? OR sender_id=?)").run(req.params.requestId, req.user.id, req.user.id);
  res.json({ success: true });
});

function enrichMessages(rows) {
  if (!rows.length) return [];
  const placeholders = rows.map(() => '?').join(',');
  const atts = db.prepare(`SELECT message_id AS messageId, file_path AS filePath, file_type AS fileType FROM message_attachments WHERE message_id IN (${placeholders})`).all(rows.map(r => r.id));
  const attMap = {};
  atts.forEach(a => {
    if (!attMap[a.messageId]) attMap[a.messageId] = [];
    attMap[a.messageId].push(a);
  });
  return rows.map(m => ({
    id: m.id,
    senderId: m.senderId,
    receiverId: m.receiverId,
    body: m.body,
    replyToId: m.replyToId,
    edited: m.edited,
    createdAt: m.createdAt,
    senderAvatar: m.senderAvatar,
    senderDisplayName: m.senderDisplayName,
    senderUsername: m.senderUsername,
    replyBody: m.replyBody,
    replySenderName: m.replySenderName,
    attachments: attMap[m.id] || []
  }));
}

app.get("/api/messages/:friendId", auth, (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername,
           rm.body AS replyBody, ru.display_name AS replySenderName
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.sender_id
    WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?)
    ORDER BY m.id ASC
  `).all(req.user.id, req.params.friendId, req.params.friendId, req.user.id);
  res.json({ messages: enrichMessages(rows) });
});

app.post("/api/messages/:friendId", auth, upload.array("images", 10), (req, res) => {
  const friendId = Number(req.params.friendId);
  const body = String(req.body.body || "").trim();
  const replyToId = req.body.replyToId ? Number(req.body.replyToId) : null;
  const files = req.files || [];

  const tx = db.transaction(() => {
    const resMsg = db.prepare("INSERT INTO messages(sender_id, receiver_id, body, reply_to_id) VALUES(?,?,?,?)").run(req.user.id, friendId, body || null, replyToId);
    const msgId = Number(resMsg.lastInsertRowid);
    const insAtt = db.prepare("INSERT INTO message_attachments(message_id, file_path, file_type) VALUES(?,?,?)");
    files.forEach(f => insAtt.run(msgId, "/uploads/" + f.filename, /^video\//.test(f.mimetype) ? "video" : "image"));
    return msgId;
  });

  const msgId = tx();
  const msg = db.prepare(`
    SELECT m.*, u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername,
           rm.body AS replyBody, ru.display_name AS replySenderName
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.sender_id
    WHERE m.id = ?
  `).get(msgId);
  const enriched = enrichMessages([msg])[0];

  io.to("user:" + friendId).emit("new-message", enriched);
  io.to("user:" + req.user.id).emit("new-message", enriched);
  res.json({ message: enriched });
});

app.delete("/api/messages/:messageId", auth, (req, res) => {
  const msg = db.prepare("SELECT * FROM messages WHERE id=? AND sender_id=?").get(req.params.messageId, req.user.id);
  if (!msg) return res.status(404).json({ error: "الرسالة غير موجودة." });
  db.prepare("DELETE FROM messages WHERE id=?").run(msg.id);
  io.to("user:" + msg.receiver_id).emit("delete-message", { id: msg.id });
  io.to("user:" + msg.sender_id).emit("delete-message", { id: msg.id });
  res.json({ success: true });
});

io.use((socket, next) => {
  try { socket.user = jwt.verify(socket.handshake.auth?.token, SECRET); next(); } catch { next(new Error("Unauthorized")); }
});

const onlineUsers = new Set();
io.on("connection", socket => {
  onlineUsers.add(socket.user.id);
  socket.join("user:" + socket.user.id);
  io.emit("presence-update", Array.from(onlineUsers));
  socket.on("disconnect", () => { onlineUsers.delete(socket.user.id); io.emit("presence-update", Array.from(onlineUsers)); });
});

server.listen(PORT, () => console.log("Server running on port " + PORT));
