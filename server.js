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

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_DIR, { recursive: true });
fs.mkdirSync(BANNER_DIR, { recursive: true });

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
 bio TEXT DEFAULT '',
 status TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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
 image_path TEXT,
 edited INTEGER DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS messages_pair ON messages(sender_id, receiver_id, id);
`);

try {
  db.exec("ALTER TABLE users ADD COLUMN display_name TEXT DEFAULT '';");
} catch (e) {}

try {
  db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT NULL;");
} catch (e) {}

try {
  db.exec("ALTER TABLE users ADD COLUMN banner_url TEXT DEFAULT NULL;");
} catch (e) {}

try {
  db.exec("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT '';");
} catch (e) {}

try {
  db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT '';");
} catch (e) {}

try {
  db.exec("ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0;");
} catch (e) {}

db.prepare("UPDATE users SET display_name = username WHERE display_name IS NULL OR display_name = '';").run();

app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/avatars", express.static(AVATAR_DIR));
app.use("/banners", express.static(BANNER_DIR));
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === "avatar") {
      cb(null, AVATAR_DIR);
    } else if (file.fieldname === "banner") {
      cb(null, BANNER_DIR);
    } else {
      cb(null, UPLOAD_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(png|jpeg|jpg|gif|webp)$/.test(file.mimetype)) {
      return cb(new Error("مسموح برفع الصور فقط."));
    }
    cb(null, true);
  }
});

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
    bio: row.bio || "",
    status: row.status || ""
  };
}

app.post("/api/register", async (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim() || username;
  const password = String(req.body.password || "");

  if (!/^[a-z0-9_]{3,20}$/.test(username))
    return res.status(400).json({ error: "اسم الحساب (Handle) يجب أن يكون بأحرف إنجليزية صغيرة وأرقام (3 إلى 20 حرفاً)." });
  if (displayName.length < 1 || displayName.length > 30)
    return res.status(400).json({ error: "الاسم المعروض يجب أن يكون بين 1 و 30 حرفاً." });
  if (password.length < 6 || password.length > 72)
    return res.status(400).json({ error: "كلمة المرور يجب أن تكون بين 6 و 72 حرفاً." });

  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users(username,display_name,password_hash) VALUES(?,?,?)").run(username, displayName, hash);
    const user = { id: Number(result.lastInsertRowid), username, displayName, avatarUrl: null, bannerUrl: null, bio: "", status: "" };
    res.json({ token: tokenFor(user), user });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return res.status(409).json({ error: "اسم الحساب (Handle) هذا مُستعمل بالفعل." });
    res.status(500).json({ error: "تعذّر إنشاء الحساب." });
  }
});

app.post("/api/login", async (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const row = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
  if (!row || !(await bcrypt.compare(password, row.password_hash)))
    return res.status(401).json({ error: "اسم الحساب أو كلمة المرور غير صحيحة." });
  const user = safeUser(row);
  res.json({ token: tokenFor(user), user });
});

app.get("/api/me", auth, (req, res) => {
  const row = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, bio, status FROM users WHERE id = ?").get(req.user.id);
  if (!row) return res.status(404).json({ error: "المستخدم غير موجود." });
  res.json({ user: safeUser(row) });
});

app.post("/api/profile", auth, upload.fields([{ name: "avatar", maxCount: 1 }, { name: "banner", maxCount: 1 }]), (req, res) => {
  const newUsername = String(req.body.username || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim().slice(0, 30);
  const bio = String(req.body.bio !== undefined ? req.body.bio : "").trim().slice(0, 200);
  const status = String(req.body.status !== undefined ? req.body.status : "").trim().slice(0, 100);
  
  if (!/^[a-z0-9_]{3,20}$/.test(newUsername))
    return res.status(400).json({ error: "اسم الحساب (Handle) يجب أن يكون بأحرف إنجليزية صغيرة وأرقام (3 إلى 20 حرفاً)." });
  if (!displayName) return res.status(400).json({ error: "الاسم المعروض لا يمكن أن يكون فارغاً." });

  // Check if handle is taken by another user
  const existing = db.prepare("SELECT id FROM users WHERE username = ? AND id != ?").get(newUsername, req.user.id);
  if (existing) return res.status(409).json({ error: "اسم الحساب (Handle) هذا مستخدم من قبل شخص آخر." });

  const currentUser = db.prepare("SELECT avatar_url, banner_url FROM users WHERE id = ?").get(req.user.id);
  
  let avatarUrl = currentUser.avatar_url;
  let bannerUrl = currentUser.banner_url;

  if (req.files && req.files["avatar"] && req.files["avatar"][0]) {
    avatarUrl = "/avatars/" + req.files["avatar"][0].filename;
  }
  if (req.files && req.files["banner"] && req.files["banner"][0]) {
    bannerUrl = "/banners/" + req.files["banner"][0].filename;
  }

  db.prepare("UPDATE users SET username = ?, display_name = ?, avatar_url = ?, banner_url = ?, bio = ?, status = ? WHERE id = ?")
    .run(newUsername, displayName, avatarUrl, bannerUrl, bio, status, req.user.id);

  const updatedUser = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, bio, status FROM users WHERE id = ?").get(req.user.id);
  const safe = safeUser(updatedUser);
  io.emit("user-updated", safe);
  res.json({ token: tokenFor(safe), user: safe });
});

app.get("/api/friends", auth, (req, res) => {
  const rows = db.prepare(`SELECT u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.bio, u.status 
    FROM friendships f JOIN users u ON u.id=f.friend_id
    WHERE f.user_id=? ORDER BY u.display_name COLLATE NOCASE`).all(req.user.id);
  res.json({ friends: rows.map(safeUser) });
});

app.post("/api/friends", auth, (req, res) => {
  const handle = String(req.body.username || "").trim().toLowerCase();
  const friend = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, bio, status FROM users WHERE username=? COLLATE NOCASE").get(handle);
  if (!friend) return res.status(404).json({ error: "لم يتم العثور على حساب بهذا الـ Handle." });
  if (friend.id === req.user.id) return res.status(400).json({ error: "لا يمكنك إضافة نفسك كصديق." });
  try {
    const add = db.transaction(() => {
      db.prepare("INSERT OR IGNORE INTO friendships(user_id,friend_id) VALUES(?,?)").run(req.user.id, friend.id);
      db.prepare("INSERT OR IGNORE INTO friendships(user_id,friend_id) VALUES(?,?)").run(friend.id, req.user.id);
    });
    add();
    res.json({ friend: safeUser(friend) });
  } catch {
    res.status(500).json({ error: "تعذّر إضافة الصديق." });
  }
});

app.get("/api/messages/:friendId", auth, (req, res) => {
  const friendId = Number(req.params.friendId);
  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(req.user.id, friendId);
  if (!isFriend) return res.status(403).json({ error: "أضف هذا المستخدم أولاً للتحدث معه." });
  
  const rows = db.prepare(`
    SELECT m.id, m.sender_id AS senderId, m.receiver_id AS receiverId, m.body,
           m.image_path AS imagePath, m.edited, m.created_at AS createdAt,
           u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?)
    ORDER BY m.id ASC
  `).all(req.user.id, friendId, friendId, req.user.id);
  
  res.json({ messages: rows });
});

app.post("/api/messages/:friendId", auth, upload.single("image"), (req, res) => {
  const friendId = Number(req.params.friendId);
  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(req.user.id, friendId);
  if (!isFriend) return res.status(403).json({ error: "أضف هذا المستخدم أولاً للتحدث معه." });
  
  const body = String(req.body.body || "").trim().slice(0, 4000);
  if (!body && !req.file) return res.status(400).json({ error: "اكتب رسالة أو أرفق صورة." });
  
  const imagePath = req.file ? "/uploads/" + req.file.filename : null;
  const result = db.prepare("INSERT INTO messages(sender_id,receiver_id,body,image_path) VALUES(?,?,?,?)")
    .run(req.user.id, friendId, body || null, imagePath);
    
  const message = db.prepare(`
    SELECT m.id, m.sender_id AS senderId, m.receiver_id AS receiverId, m.body,
           m.image_path AS imagePath, m.edited, m.created_at AS createdAt,
           u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.id=?
  `).get(result.lastInsertRowid);
  
  io.to("user:" + friendId).emit("new-message", message);
  io.to("user:" + req.user.id).emit("new-message", message);
  res.json({ message });
});

app.put("/api/messages/:messageId", auth, (req, res) => {
  const messageId = Number(req.params.messageId);
  const newBody = String(req.body.body || "").trim().slice(0, 4000);
  if (!newBody) return res.status(400).json({ error: "محتوى الرسالة لا يمكن أن يكون فارغاً." });

  const msg = db.prepare("SELECT * FROM messages WHERE id = ?").get(messageId);
  if (!msg) return res.status(404).json({ error: "الرسالة غير موجودة." });
  if (msg.sender_id !== req.user.id) return res.status(403).json({ error: "لا يمكنك تعديل رسائل الآخرين." });

  db.prepare("UPDATE messages SET body = ?, edited = 1 WHERE id = ?").run(newBody, messageId);

  const updatedMsg = db.prepare(`
    SELECT m.id, m.sender_id AS senderId, m.receiver_id AS receiverId, m.body,
           m.image_path AS imagePath, m.edited, m.created_at AS createdAt,
           u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.id=?
  `).get(messageId);

  io.to("user:" + msg.receiver_id).emit("update-message", updatedMsg);
  io.to("user:" + msg.sender_id).emit("update-message", updatedMsg);
  res.json({ message: updatedMsg });
});

app.delete("/api/messages/:messageId", auth, (req, res) => {
  const messageId = Number(req.params.messageId);
  const msg = db.prepare("SELECT * FROM messages WHERE id = ?").get(messageId);
  if (!msg) return res.status(404).json({ error: "الرسالة غير موجودة." });
  if (msg.sender_id !== req.user.id) return res.status(403).json({ error: "لا يمكنك حذف رسائل الآخرين." });

  db.prepare("DELETE FROM messages WHERE id = ?").run(messageId);

  io.to("user:" + msg.receiver_id).emit("delete-message", { id: messageId });
  io.to("user:" + msg.sender_id).emit("delete-message", { id: messageId });
  res.json({ success: true, id: messageId });
});

const onlineUsers = new Set();

io.use((socket, next) => {
  try {
    socket.user = jwt.verify(socket.handshake.auth?.token, SECRET);
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", socket => {
  const userId = socket.user.id;
  socket.join("user:" + userId);
  
  onlineUsers.add(userId);
  io.emit("presence-update", Array.from(onlineUsers));

  socket.on("disconnect", () => {
    onlineUsers.delete(userId);
    io.emit("presence-update", Array.from(onlineUsers));
  });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "حدث خطأ في الطلب." });
});

server.listen(PORT, () => console.log(`Dismod Chat running on ${PORT}`));
