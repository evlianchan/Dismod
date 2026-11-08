const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 350 * 1024 * 1024 // 350MB for socket payload if needed
});

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "dismod_super_secret_key_2026";

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// رفع الحد الأقصى لحجم الملفات والفيديوهات إلى 300 ميجابايت
const upload = multer({
  storage: storage,
  limits: { fileSize: 300 * 1024 * 1024 }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));
app.use("/uploads", express.static(uploadsDir));

const dbFile = path.join(__dirname, "database.sqlite");
const db = new sqlite3.Database(dbFile);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    display_name TEXT,
    status TEXT,
    bio TEXT,
    avatar_url TEXT,
    banner_url TEXT,
    card_banner_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS friendships (
    user_id INTEGER,
    friend_id INTEGER,
    PRIMARY KEY(user_id, friend_id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS friend_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER,
    receiver_id INTEGER,
    status TEXT DEFAULT 'pending'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER,
    receiver_id INTEGER,
    body TEXT,
    reply_to_id INTEGER,
    edited INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS message_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER,
    file_path TEXT,
    file_type TEXT
  )`);
});

function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ error: "غير مرخص." });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "انتهت صلاحية الجلسة." });
    req.user = user;
    next();
  });
}

// Authentication endpoints
app.post("/api/register", async (req, res) => {
  const { username, password, displayName } = req.body;
  if (!username || !password || !displayName) {
    return res.status(400).json({ error: "جميع الحقول مطلوبة." });
  }

  const cleanUsername = username.trim().toLowerCase();
  const cleanDisplay = displayName.trim();

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    db.run(
      "INSERT INTO users(username, password, display_name) VALUES(?,?,?)",
      [cleanUsername, hashedPassword, cleanDisplay],
      function (err) {
        if (err) {
          return res.status(400).json({ error: "اسم المستخدم مستخدم مسبقاً." });
        }
        const userId = this.lastID;
        const token = jwt.sign({ userId, username: cleanUsername }, JWT_SECRET);
        res.json({ token });
      }
    );
  } catch (e) {
    res.status(500).json({ error: "خطأ في الخادم." });
  }
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبة." });
  }

  const cleanUsername = username.trim().toLowerCase();
  db.get("SELECT * FROM users WHERE username = ?", [cleanUsername], async (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(400).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." });
    }

    const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET);
    res.json({ token });
  });
});

app.get("/api/me", authenticateToken, (req, res) => {
  db.get("SELECT id, username, display_name as displayName, status, bio, avatar_url as avatarUrl, banner_url as bannerUrl, card_banner_url as cardBannerUrl FROM users WHERE id = ?", [req.user.userId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: "المستخدم غير موجود." });
    res.json({ user });
  });
});

// Profile update
app.post("/api/profile", authenticateToken, upload.fields([{ name: "avatar", maxCount: 1 }, { name: "banner", maxCount: 1 }, { name: "cardBanner", maxCount: 1 }]), (req, res) => {
  const { username, displayName, status, bio } = req.body;
  const cleanUsername = username ? username.trim().toLowerCase() : "";
  const cleanDisplay = displayName ? displayName.trim() : "";

  if (!cleanUsername || !cleanDisplay) {
    return res.status(400).json({ error: "اسم المستخدم والاسم المعروض مطلوبان." });
  }

  db.get("SELECT * FROM users WHERE username = ? AND id != ?", [cleanUsername, req.user.userId], (err, existing) => {
    if (existing) {
      return res.status(400).json({ error: "اسم المستخدم مستخدم من قبل شخص آخر." });
    }

    db.get("SELECT avatar_url, banner_url, card_banner_url FROM users WHERE id = ?", [req.user.userId], (err, current) => {
      let avatarUrl = current ? current.avatar_url : null;
      let bannerUrl = current ? current.banner_url : null;
      let cardBannerUrl = current ? current.card_banner_url : null;

      if (req.files) {
        if (req.files["avatar"] && req.files["avatar"][0]) {
          avatarUrl = "/uploads/" + req.files["avatar"][0].filename;
        }
        if (req.files["banner"] && req.files["banner"][0]) {
          bannerUrl = "/uploads/" + req.files["banner"][0].filename;
        }
        if (req.files["cardBanner"] && req.files["cardBanner"][0]) {
          cardBannerUrl = "/uploads/" + req.files["cardBanner"][0].filename;
        }
      }

      db.run(
        "UPDATE users SET username=?, display_name=?, status=?, bio=?, avatar_url=?, banner_url=?, card_banner_url=? WHERE id=?",
        [cleanUsername, cleanDisplay, status || "", bio || "", avatarUrl, bannerUrl, cardBannerUrl, req.user.userId],
        (err) => {
          if (err) return res.status(500).json({ error: "فشل تحديث البروفايل." });

          db.get("SELECT id, username, display_name as displayName, status, bio, avatar_url as avatarUrl, banner_url as bannerUrl, card_banner_url as cardBannerUrl FROM users WHERE id = ?", [req.user.userId], (err, updatedUser) => {
            const newToken = jwt.sign({ userId: updatedUser.id, username: updatedUser.username }, JWT_SECRET);
            
            // Broadcast user update
            io.emit("user-updated", updatedUser);

            res.json({ user: updatedUser, token: newToken });
          });
        }
      );
    });
  });
});

// Friends & Requests
app.get("/api/friends", authenticateToken, (req, res) => {
  const myId = req.user.userId;

  db.all(`
    SELECT u.id, u.username, u.display_name as displayName, u.status, u.bio, u.avatar_url as avatarUrl, u.banner_url as bannerUrl, u.card_banner_url as cardBannerUrl
    FROM friendships f
    JOIN users u ON u.id = f.friend_id
    WHERE f.user_id = ?
  `, [myId], (err, friends) => {
    db.all(`
      SELECT r.id as requestId, u.id, u.username, u.display_name as displayName, u.status, u.bio, u.avatar_url as avatarUrl, u.banner_url as bannerUrl, u.card_banner_url as cardBannerUrl
      FROM friend_requests r
      JOIN users u ON u.id = r.sender_id
      WHERE r.receiver_id = ? AND r.status = 'pending'
    `, [myId], (err, incoming) => {
      db.all(`
        SELECT r.id as requestId, u.id, u.username, u.display_name as displayName, u.status, u.bio, u.avatar_url as avatarUrl, u.banner_url as bannerUrl, u.card_banner_url as cardBannerUrl
        FROM friend_requests r
        JOIN users u ON u.id = r.receiver_id
        WHERE r.sender_id = ? AND r.status = 'pending'
      `, [myId], (err, outgoing) => {
        res.json({
          friends: friends || [],
          incomingRequests: (incoming || []).map(u => ({ requestId: u.requestId, user: u })),
          outgoingRequests: (outgoing || []).map(u => ({ requestId: u.requestId, user: u }))
        });
      });
    });
  });
});

app.post("/api/friend-requests", authenticateToken, (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: "اسم المستخدم مطلوب." });

  const targetUsername = username.trim().replace(/^@/, "").toLowerCase();
  if (targetUsername === req.user.username) {
    return res.status(400).json({ error: "لا يمكنك إضافة نفسك." });
  }

  db.get("SELECT id FROM users WHERE username = ?", [targetUsername], (err, target) => {
    if (err || !target) return res.status(404).json({ error: "المستخدم غير موجود." });

    db.get("SELECT * FROM friendships WHERE user_id = ? AND friend_id = ?", [req.user.userId, target.id], (err, existing) => {
      if (existing) return res.status(400).json({ error: "أنت صديق لهذا المستخدم بالفعل." });

      db.get("SELECT * FROM friend_requests WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status = 'pending'",
        [req.user.userId, target.id, target.id, req.user.userId], (err, pending) => {
          if (pending) return res.status(400).json({ error: "يوجد طلب صداقة معلق بالفعل." });

          db.run("INSERT INTO friend_requests(sender_id, receiver_id) VALUES(?,?)", [req.user.userId, target.id], () => {
            io.emit("friend-update");
            res.json({ success: true });
          });
        });
    });
  });
});

app.post("/api/friend-requests/:id/:action", authenticateToken, (req, res) => {
  const reqId = req.params.id;
  const action = req.params.action;

  db.get("SELECT * FROM friend_requests WHERE id = ? AND receiver_id = ?", [reqId, req.user.userId], (err, reqObj) => {
    if (err || !reqObj) return res.status(404).json({ error: "الطلب غير موجود." });

    if (action === "accept") {
      db.serialize(() => {
        db.run("UPDATE friend_requests SET status = 'accepted' WHERE id = ?", [reqId]);
        db.run("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?,?)", [reqObj.sender_id, reqObj.receiver_id]);
        db.run("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?,?)", [reqObj.receiver_id, reqObj.sender_id], () => {
          io.emit("friend-update");
          res.json({ success: true });
        });
      });
    } else {
      db.run("DELETE FROM friend_requests WHERE id = ?", [reqId], () => {
        io.emit("friend-update");
        res.json({ success: true });
      });
    }
  });
});

app.delete("/api/friends/:id", authenticateToken, (req, res) => {
  const friendId = req.params.id;
  const myId = req.user.userId;

  db.serialize(() => {
    db.run("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)", [myId, friendId, friendId, myId], () => {
      io.emit("friend-update");
      res.json({ success: true });
    });
  });
});

// Messages
app.get("/api/messages/:friendId", authenticateToken, (req, res) => {
  const myId = req.user.userId;
  const friendId = req.params.friendId;

  db.all(`
    m_query AS (
      SELECT m.*, 
             u.display_name as senderDisplayName, u.username as senderUsername, u.avatar_url as senderAvatar,
             rm.body as replyBody, ru.display_name as replySenderName
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      LEFT JOIN messages rm ON rm.id = m.reply_to_id
      LEFT JOIN users ru ON ru.id = rm.sender_id
      WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
    )
    SELECT * FROM m_query ORDER BY createdAt ASC
  `, [myId, friendId, friendId, myId], async (err, messages) => {
    if (err) {
      // Fallback query if CTE syntax varies
      db.all(`
        SELECT m.*, 
               u.display_name as senderDisplayName, u.username as senderUsername, u.avatar_url as senderAvatar,
               rm.body as replyBody, ru.display_name as replySenderName
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages rm ON rm.id = m.reply_to_id
        LEFT JOIN users ru ON ru.id = rm.sender_id
        WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
        ORDER BY m.created_at ASC
      `, [myId, friendId, friendId, myId], async (err2, msgs) => {
        if (err2) return res.json({ messages: [] });
        await attachFilesToMessages(msgs, res);
      });
      return;
    }
    await attachFilesToMessages(messages, res);
  });
});

function attachFilesToMessages(messages, res) {
  if (!messages || messages.length === 0) {
    return res.json({ messages: [] });
  }

  let count = 0;
  messages.forEach((m, idx) => {
    db.all("SELECT file_path as filePath, file_type as fileType FROM message_attachments WHERE message_id = ?", [m.id], (err, atts) => {
      messages[idx].attachments = atts || [];
      messages[idx].senderId = m.sender_id;
      messages[idx].receiverId = m.receiver_id;
      messages[idx].createdAt = m.created_at;
      messages[idx].replyToId = m.reply_to_id;
      count++;
      if (count === messages.length) {
        res.json({ messages });
      }
    });
  });
}

// تعديل الحد الأقصى للمرفقات إلى 10 صور أو فيديوهات بحجم يصل إلى 300 ميجابايت
const cpUpload = upload.array("images", 10);

app.post("/api/messages/:friendId", authenticateToken, cpUpload, async (req, res) => {
  try {
    const myId = req.user.userId;
    const friendId = req.params.friendId;
    const body = req.body.body || "";
    const replyToId = req.body.replyToId || null;

    let attachments = [];
    if (req.files && req.files.length > 0) {
      req.files.forEach(f => {
        const ext = path.extname(f.originalname).toLowerCase();
        const isVideo = [".mp4", ".webm", ".ogg", ".mov", ".mkv", ".avi"].includes(ext);
        attachments.push({
          filePath: "/uploads/" + f.filename,
          fileType: isVideo ? "video" : "image"
        });
      });
    }

    if (req.body.stickerUrls) {
      try {
        const stickerUrls = JSON.parse(req.body.stickerUrls);
        if (Array.isArray(stickerUrls)) {
          stickerUrls.forEach(url => {
            if (url) {
              attachments.push({
                filePath: url,
                fileType: "image"
              });
            }
          });
        }
      } catch (e) {}
    }

    if (!body && attachments.length === 0) {
      return res.status(400).json({ error: "اكتب رسالة أو أرفق ملفات." });
    }

    db.run(
      "INSERT INTO messages(sender_id, receiver_id, body, reply_to_id) VALUES(?,?,?,?)",
      [myId, friendId, body || null, replyToId],
      function (err) {
        if (err) return res.status(500).json({ error: "فشل إرسال الرسالة." });
        const msgId = this.lastID;

        if (attachments.length > 0) {
          let attCount = 0;
          attachments.forEach(att => {
            db.run("INSERT INTO message_attachments(message_id, file_path, file_type) VALUES(?,?,?)", [msgId, att.filePath, att.fileType], () => {
              attCount++;
              if (attCount === attachments.length) {
                fetchAndEmitMessage(msgId, myId, friendId);
              }
            });
          });
        } else {
          fetchAndEmitMessage(msgId, myId, friendId);
        }

        res.json({ success: true });
      }
    );
  } catch (err) {
    res.status(500).json({ error: "حدث خطأ أثناء معالجة الملفات (تأكد أن حجم الملف أقل من 300 ميجابايت)." });
  }
});

function fetchAndEmitMessage(msgId, senderId, receiverId) {
  db.get(`
    SELECT m.*, 
           u.display_name as senderDisplayName, u.username as senderUsername, u.avatar_url as senderAvatar,
           rm.body as replyBody, ru.display_name as replySenderName
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.sender_id
    WHERE m.id = ?
  `, [msgId], (err, m) => {
    if (err || !m) return;
    db.all("SELECT file_path as filePath, file_type as fileType FROM message_attachments WHERE message_id = ?", [msgId], (err, atts) => {
      const fullMsg = {
        ...m,
        senderId: m.sender_id,
        receiverId: m.receiver_id,
        createdAt: m.created_at,
        replyToId: m.reply_to_id,
        attachments: atts || []
      };
      io.emit("new-message", fullMsg);
    });
  });
}

app.put("/api/messages/:id", authenticateToken, (req, res) => {
  const msgId = req.params.id;
  const { body } = req.body;
  if (!body) return res.status(400).json({ error: "محتوى الرسالة مطلوب." });

  db.get("SELECT * FROM messages WHERE id = ? AND sender_id = ?", [msgId, req.user.userId], (err, msg) => {
    if (err || !msg) return res.status(404).json({ error: "الرسالة غير موجودة أو ليس لديك صلاحية تعديلها." });

    db.run("UPDATE messages SET body = ?, edited = 1 WHERE id = ?", [body, msgId], () => {
      db.get(`
        SELECT m.*, 
               u.display_name as senderDisplayName, u.username as senderUsername, u.avatar_url as senderAvatar
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE m.id = ?
      `, [msgId], (err, updated) => {
        if (updated) {
          const fullMsg = {
            ...updated,
            senderId: updated.sender_id,
            receiverId: updated.receiver_id,
            createdAt: updated.created_at
          };
          io.emit("update-message", fullMsg);
        }
        res.json({ success: true });
      });
    });
  });
});

app.delete("/api/messages/:id", authenticateToken, (req, res) => {
  const msgId = req.params.id;
  db.get("SELECT * FROM messages WHERE id = ? AND sender_id = ?", [msgId, req.user.userId], (err, msg) => {
    if (err || !msg) return res.status(404).json({ error: "الرسالة غير موجودة أو ليس لديك صلاحية حذفها." });

    db.run("DELETE FROM messages WHERE id = ?", [msgId], () => {
      io.emit("delete-message", { id: msgId });
      res.json({ success: true });
    });
  });
});

// Active online socket tracking
let onlineUsers = new Map();

io.on("connection", (socket) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    socket.disconnect();
    return;
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      socket.disconnect();
      return;
    }
    const userId = decoded.userId;
    onlineUsers.set(socket.id, userId);
    broadcastPresence();

    socket.on("disconnect", () => {
      onlineUsers.delete(socket.id);
      broadcastPresence();
    });
  });
});

function broadcastPresence() {
  const activeIds = Array.from(new Set(onlineUsers.values()));
  io.emit("presence-update", activeIds);
}

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
