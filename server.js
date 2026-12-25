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
const io = new Server(server, { pingInterval: 25000, pingTimeout: 60000 }); // تحمّل أكبر لضعف الإنترنت
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
// سر توقيع التوكنات: من المتغير JWT_SECRET إن وُجد، وإلا يُولَّد سر عشوائي ويُحفظ في data/.jwt_secret
// (بدل القيمة الافتراضية المعروفة التي تسمح لأي أحد بتزوير توكن لأي حساب).
const SECRET = process.env.JWT_SECRET || (() => {
  const f = path.join(DATA_DIR, ".jwt_secret");
  try { const v = fs.readFileSync(f, "utf8").trim(); if (v.length >= 32) return v; } catch {}
  const v = crypto.randomBytes(48).toString("hex");
  try { fs.writeFileSync(f, v, { mode: 0o600 }); } catch (e) { console.error("jwt secret not saved:", e.message); }
  return v;
})();
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const AVATAR_DIR = path.join(DATA_DIR, "avatars");
const BANNER_DIR = path.join(DATA_DIR, "banners");
const CARD_BANNER_DIR = path.join(DATA_DIR, "card_banners");
const GROUP_EMOJI_DIR = path.join(DATA_DIR, "group_emojis");
const GROUP_STICKER_DIR = path.join(DATA_DIR, "group_stickers");
const GROUP_AVATAR_DIR = path.join(DATA_DIR, "group_avatars");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_DIR, { recursive: true });
fs.mkdirSync(BANNER_DIR, { recursive: true });
fs.mkdirSync(CARD_BANNER_DIR, { recursive: true });
fs.mkdirSync(GROUP_EMOJI_DIR, { recursive: true });
fs.mkdirSync(GROUP_STICKER_DIR, { recursive: true });
fs.mkdirSync(GROUP_AVATAR_DIR, { recursive: true });

// ── حماية البيانات (انظر persistence.js) ──
// BACKUP_DIR يفضَّل أن يكون خارج مجلد الكود وخارج DATA_DIR (قرص آخر/مجلد دائم).
const persistence = require("./persistence");
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(DATA_DIR, "backups");
persistence.restoreIfMissing(DATA_DIR, BACKUP_DIR);
const db = new Database(path.join(DATA_DIR, "chat.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("synchronous = FULL");
console.log(`[persistence] مجلد البيانات: ${path.resolve(DATA_DIR)} | النسخ الاحتياطية: ${path.resolve(BACKUP_DIR)}`);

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
CREATE TABLE IF NOT EXISTS message_reactions (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 message_id INTEGER NOT NULL,
 user_id INTEGER NOT NULL,
 emoji TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(message_id, user_id, emoji),
 FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS reactions_message ON message_reactions(message_id);
CREATE TABLE IF NOT EXISTS chat_groups (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, owner_id INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS group_members (
 group_id INTEGER NOT NULL, user_id INTEGER NOT NULL, joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(group_id,user_id), FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS group_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, sender_id INTEGER NOT NULL,
 body TEXT NOT NULL DEFAULT '', reply_to_id INTEGER DEFAULT NULL, edited INTEGER DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS group_message_reactions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, message_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
 emoji TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(message_id,user_id,emoji),
 FOREIGN KEY(message_id) REFERENCES group_messages(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS group_reactions_message ON group_message_reactions(message_id);
CREATE TABLE IF NOT EXISTS group_message_attachments (
 id INTEGER PRIMARY KEY AUTOINCREMENT, message_id INTEGER NOT NULL,
 file_path TEXT NOT NULL, file_type TEXT NOT NULL DEFAULT 'image',
 FOREIGN KEY(message_id) REFERENCES group_messages(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS group_emojis (
 id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, name TEXT NOT NULL,
 file_path TEXT NOT NULL, uploaded_by INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS group_stickers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, name TEXT NOT NULL,
 file_path TEXT NOT NULL, uploaded_by INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS group_stickers_group ON group_stickers(group_id);
CREATE TABLE IF NOT EXISTS message_attachments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 message_id INTEGER NOT NULL,
 file_path TEXT NOT NULL,
 file_type TEXT NOT NULL DEFAULT 'image',
 FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS messages_pair ON messages(sender_id, receiver_id, id);
CREATE INDEX IF NOT EXISTS attachments_msg ON message_attachments(message_id);
`);

try { db.exec("ALTER TABLE users ADD COLUMN display_name TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN banner_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN card_banner_url TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE chat_groups ADD COLUMN avatar_url TEXT DEFAULT NULL;"); } catch (e) {}
// ===== كود الدخول للقروب (6 حروف/أرقام إنجليزية) + قائمة المطرودين =====
try { db.exec("ALTER TABLE chat_groups ADD COLUMN invite_code TEXT DEFAULT NULL;"); } catch (e) {}
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS chat_groups_invite_code ON chat_groups(invite_code);
CREATE TABLE IF NOT EXISTS group_bans (
 group_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
 PRIMARY KEY(group_id,user_id), FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);`);
function newInviteCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  do { code = Array.from({ length: 6 }, () => chars[require('crypto').randomInt(chars.length)]).join(''); }
  while (db.prepare('SELECT 1 FROM chat_groups WHERE invite_code=?').get(code));
  return code;
}
// توليد كود للقروبات القديمة التي ليس لها كود
for (const g of db.prepare('SELECT id FROM chat_groups WHERE invite_code IS NULL').all())
  db.prepare('UPDATE chat_groups SET invite_code=? WHERE id=?').run(newInviteCode(), g.id);
try { db.exec("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT '';"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN name_color TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN name_font TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN avatar_decoration TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN theme_color1 TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN theme_color2 TEXT DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN badges TEXT DEFAULT '';"); } catch (e) {}
// إطارات الصورة الشخصية (Avatar Decorations) — الصور في public/decorations/<id>.png
// الإطارات صارت محفوظة في جدول site_decorations (تُدار من لوحة المشرف Ctrl + .)
db.exec(`CREATE TABLE IF NOT EXISTS site_decorations (id INTEGER PRIMARY KEY AUTOINCREMENT, deco_key TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, file_path TEXT DEFAULT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
// مجموعات (فلاتر) الإطارات مثل Animals / Anime / Nature: تُدار من لوحة المشرف Ctrl + . ويُسنَد كل إطار لمجموعة واحدة كحد أقصى
db.exec(`CREATE TABLE IF NOT EXISTS deco_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
try { db.exec("ALTER TABLE site_decorations ADD COLUMN category_id INTEGER DEFAULT NULL;"); } catch (e) {}
// حجم الإطار نسبةً إلى الصورة (NULL = الحجم الافتراضي المحدد في style.css)
try { db.exec("ALTER TABLE site_decorations ADD COLUMN frame_scale REAL DEFAULT NULL;"); } catch (e) {}
// إطارات الإنجازات: لا تظهر في منتقي الإطارات ولا يمكن تعيينها إلا لمن استلمها بعد إتمام المهمة
try { db.exec("ALTER TABLE site_decorations ADD COLUMN achievement_only INTEGER NOT NULL DEFAULT 0;"); } catch (e) {}
db.exec(`CREATE TABLE IF NOT EXISTS site_meta (key TEXT PRIMARY KEY, value TEXT);`);
const DEFAULT_DECORATIONS = [["bloodthirsty", "عطش الدم"], ["rec_room_lightning", "برق ناري"], ["the_anomaly", "الشذوذ"], ["victory_crown", "تاج النصر"], ["witch_hat_plum", "قبعة الساحرة"], ["hailey", "فرو الشتاء"], ["snowfall", "تساقط الثلج"]];
// بذر لمرة واحدة فقط: حتى إذا حذفها المشرف لا تعود من جديد
if (!db.prepare("SELECT 1 FROM site_meta WHERE key='seeded_decorations'").get()) {
  db.transaction(() => {
    const ins = db.prepare("INSERT OR IGNORE INTO site_decorations(deco_key,name,url) VALUES(?,?,?)");
    DEFAULT_DECORATIONS.forEach(([k, n]) => ins.run(k, n, "/decorations/" + k + ".png"));
    db.prepare("INSERT INTO site_meta(key,value) VALUES('seeded_decorations','1')").run();
  })();
}
// إزالة إطارات الصورة المعطلة (أسماؤها عربية) من قواعد البيانات التي أُضيفت إليها
db.transaction(() => {
  const keys = "('anim_tiger','anim_snowtiger','anim_ocean')";
  db.exec(`UPDATE users SET avatar_decoration = NULL WHERE avatar_decoration IN ${keys}`);
  db.exec(`DELETE FROM site_decorations WHERE deco_key IN ${keys}`);
})();
// ===== مهلة الإرسال: رسالة واحدة كل 0.7 ثانية لكل مستخدم (خاص / مجموعات / GIF) =====
const SEND_COOLDOWN_MS = 700;
const lastSendAt = new Map(); // userId -> وقت آخر رسالة مقبولة
setInterval(() => { const t = Date.now() - 60000; for (const [k, v] of lastSendAt) if (v < t) lastSendAt.delete(k); }, 60000).unref();
function sendCooldown(req, res, next) {
  const now = Date.now(), last = lastSendAt.get(req.user.id) || 0;
  if (now - last < SEND_COOLDOWN_MS) {
    res.set("Retry-After", "1");
    return res.status(429).json({ error: "أنت ترسل بسرعة كبيرة، انتظر لحظة." });
  }
  lastSendAt.set(req.user.id, now);
  next();
}
// ===== المتجر والعملات =====
// إطارات المتجر: مقفلة (shop_only) ولا يستعملها إلا من اشتراها بالعملات. تُدار من القائمة المخفية Ctrl + M
try { db.exec("ALTER TABLE site_decorations ADD COLUMN shop_only INTEGER NOT NULL DEFAULT 0;"); } catch (e) {}
// إطارات الألعاب: مقفلة (game_only) ولا يستعملها إلا من ربحها
try { db.exec("ALTER TABLE site_decorations ADD COLUMN game_only INTEGER NOT NULL DEFAULT 0;"); } catch (e) {}
db.exec(`CREATE TABLE IF NOT EXISTS game_rewards (game TEXT PRIMARY KEY, deco_key TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS game_wins (user_id INTEGER NOT NULL, game TEXT NOT NULL, deco_key TEXT NOT NULL, won_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, game, deco_key));`);
try { db.exec("ALTER TABLE users ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;"); } catch (e) {}
try { db.exec("ALTER TABLE users ADD COLUMN coin_progress INTEGER NOT NULL DEFAULT 0;"); } catch (e) {}
db.exec(`
CREATE TABLE IF NOT EXISTS shop_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deco_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  url TEXT NOT NULL,
  file_path TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS shop_purchases (
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, item_id),
  FOREIGN KEY(item_id) REFERENCES shop_items(id) ON DELETE CASCADE
);
`);
const COIN_DEFAULTS = { msgsPerReward: 5, reward: 2 }; // كل 5 رسائل = عملتان (قابلة للتغيير من Ctrl + M)
function coinSettings() {
  const get = (k, d) => { const r = db.prepare("SELECT value FROM site_meta WHERE key = ?").get(k); const n = r ? parseInt(r.value, 10) : NaN; return Number.isInteger(n) && n >= 0 ? n : d; };
  const per = Math.max(1, get("coin_msgs_per_reward", COIN_DEFAULTS.msgsPerReward));
  return { msgsPerReward: per, reward: get("coin_reward", COIN_DEFAULTS.reward) };
}
function userCoinState(userId) {
  const row = db.prepare("SELECT coins, coin_progress FROM users WHERE id = ?").get(userId) || {};
  const s = coinSettings();
  return { coins: row.coins || 0, progress: Math.min(row.coin_progress || 0, s.msgsPerReward), msgsPerReward: s.msgsPerReward, reward: s.reward };
}
// تُستدعى بعد كل رسالة تُرسل (خاصة أو مجموعة): تزيد العداد، وعند بلوغ العدد المطلوب تُمنح العملات
function awardMessageCoins(userId) {
  const s = coinSettings();
  const row = db.prepare("SELECT coin_progress FROM users WHERE id = ?").get(userId);
  if (!row) return;
  let progress = (row.coin_progress || 0) + 1, earned = 0;
  if (progress >= s.msgsPerReward) { progress = 0; earned = s.reward; }
  db.prepare("UPDATE users SET coin_progress = ?, coins = coins + ? WHERE id = ?").run(progress, earned, userId);
  if (typeof io !== "undefined") io.to("user:" + userId).emit("coins-updated", { ...userCoinState(userId), earned });
}
const decorationExists = key => !!db.prepare("SELECT 1 FROM site_decorations WHERE deco_key = ?").get(key);
const decorationIsLocked = key => !!db.prepare("SELECT 1 FROM site_decorations WHERE deco_key = ? AND (achievement_only = 1 OR shop_only = 1 OR game_only = 1)").get(key);
// هل يحق للمستخدم استعمال هذا الإطار؟ الإطارات العادية للجميع، وإطارات الإنجازات لمن استلمها، وإطارات المتجر لمن اشتراها
function userMayUseDecoration(userId, key) {
  if (!decorationExists(key)) return false;
  if (!decorationIsLocked(key)) return true;
  if (key.startsWith("spin-")) return !!db.prepare("SELECT 1 FROM spin_wins WHERE user_id = ? AND set_id = ?").get(userId, key);
  if (db.prepare("SELECT 1 FROM game_wins WHERE user_id = ? AND deco_key = ?").get(userId, key)) return true;
  // المشرفون (والمالك) يستعملون كل إطارات المتجر مجاناً دون شراء
  if (db.prepare("SELECT 1 FROM site_decorations WHERE deco_key = ? AND shop_only = 1").get(key) && isSiteAdmin({ id: userId })) return true;
  if (db.prepare(`SELECT 1 FROM achievement_claims c JOIN achievements a ON a.id = c.achievement_id
    WHERE c.user_id = ? AND c.claim_date = '' AND a.reward_deco_key = ?`).get(userId, key)) return true;
  return !!db.prepare("SELECT 1 FROM shop_purchases p JOIN shop_items i ON i.id = p.item_id WHERE p.user_id = ? AND i.deco_key = ?").get(userId, key);
}
// خطوط الاسم المسموحة (المفاتيح فقط تُخزَّن؛ تعريف الخطوط في الواجهة)
const NAME_FONTS = new Set(["cairo", "amiri", "lalezar", "aref", "reem"]);
try { db.exec("ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0;"); } catch (e) {}
try { db.exec("ALTER TABLE messages ADD COLUMN reply_to_id INTEGER DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE group_messages ADD COLUMN reply_to_id INTEGER DEFAULT NULL;"); } catch (e) {}
try { db.exec("ALTER TABLE group_messages ADD COLUMN edited INTEGER DEFAULT 0;"); } catch (e) {}

// Migration for old messages with single image_path or video_path
try {
  const oldMsgs = db.prepare("SELECT id, image_path, video_path FROM messages WHERE image_path IS NOT NULL OR video_path IS NOT NULL").all();
  const insertAtt = db.prepare("INSERT INTO message_attachments(message_id, file_path, file_type) VALUES(?, ?, ?)");
  const migrateTx = db.transaction((rows) => {
    for (const r of rows) {
      if (r.image_path) {
        insertAtt.run(r.id, r.image_path, 'image');
      }
      if (r.video_path) {
        insertAtt.run(r.id, r.video_path, 'video');
      }
    }
  });
  if (oldMsgs.length > 0) migrateTx(oldMsgs);
} catch (e) {}

db.prepare("UPDATE users SET display_name = username WHERE display_name IS NULL OR display_name = '';").run();

app.use(express.json({ limit: "2mb" }));
// لا تُخزَّن ردود الـ API أبدًا في أي متصفح/وسيط (proxy/CDN) حتى لا تصل بيانات مستخدم لمستخدم آخر.
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store, private");
  res.vary("Authorization");
  next();
});
// ضغط ردود الـ API الكبيرة (قوائم الرسائل) حتى تصل أسرع
app.use("/api", (req, res, next) => {
  const send = res.json.bind(res);
  res.json = body => {
    const text = JSON.stringify(body);
    if (!text || text.length < 1400 || !/\bgzip\b/.test(req.headers["accept-encoding"] || "")) return send(body);
    require("zlib").gzip(text, { level: 4 }, (err, buf) => {
      if (err) return send(body);
      res.set({ "Content-Type": "application/json; charset=utf-8", "Content-Encoding": "gzip", "Vary": "Accept-Encoding" });
      res.end(buf);
    });
    return res;
  };
  next();
});
// أسماء الملفات المرفوعة فريدة، فيحفظها المتصفح ولا يسأل عنها مع كل تنقل
const uploadCache = { maxAge: "30d", immutable: true };
app.use("/uploads", express.static(UPLOAD_DIR, uploadCache));
app.use("/avatars", express.static(AVATAR_DIR, uploadCache));
app.use("/banners", express.static(BANNER_DIR, uploadCache));
app.use("/card_banners", express.static(CARD_BANNER_DIR, uploadCache));
app.use("/group-avatars", express.static(GROUP_AVATAR_DIR));
app.use("/group-stickers", express.static(GROUP_STICKER_DIR));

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
    if (!ext || ext.length > 10) {
      if (file.mimetype === "image/webp") ext = ".webp";
      else if (file.mimetype === "image/gif") ext = ".gif";
      else if (file.mimetype === "image/png") ext = ".png";
      else if (file.mimetype === "video/webm") ext = ".webm";
      else if (file.mimetype === "video/mp4") ext = ".mp4";
      else ext = ".jpg";
    }
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const isImage = /^image\/(png|jpeg|jpg|gif|webp)$/.test(file.mimetype) || ['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext);
    const isVideo = /^video\/(mp4|webm|ogg|quickTime|mov)$/i.test(file.mimetype) || ['.mp4', '.webm', '.ogg', '.mov', '.qt'].includes(ext);

    if (file.fieldname === "avatar" || file.fieldname === "banner" || file.fieldname === "cardBanner") {
      if (!isImage) {
        return cb(new Error("مسموح برفع الصور فقط للبروفايل والبانرات (PNG, JPG, GIF, WebP)."));
      }
    } else {
      if (!isImage && !isVideo) {
        return cb(new Error("مسموح برفع الصور وفيديوهات (PNG, JPG, GIF, WebP, MP4, WebM, Ogg, MOV) فقط."));
      }
    }
    cb(null, true);
  }
});

// التوكن يحمل "c" = وقت إنشاء الحساب. عند كل طلب نتأكد أن الحساب ما زال موجوداً وأنه نفس الحساب الذي صدر له التوكن،
// فلا يمكن لتوكن قديم أن يفتح حساب شخص آخر حتى لو أُعيد استخدام نفس رقم المستخدم (مثلاً بعد تصفير قاعدة البيانات).
function tokenFor(user) {
  const row = db.prepare("SELECT created_at FROM users WHERE id = ?").get(user.id);
  return jwt.sign({ id: user.id, username: user.username, c: row ? row.created_at : null }, SECRET, { expiresIn: "1d" });
}

function verifyToken(token) {
  const payload = jwt.verify(token, SECRET);
  const row = db.prepare("SELECT created_at FROM users WHERE id = ?").get(payload.id);
  if (!row || !payload.c || payload.c !== row.created_at) throw new Error("stale token");
  return payload;
}

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    req.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ error: "يرجى تسجيل الدخول مجدداً." });
  }
}

// كتالوج الشارات (المفاتيح فقط؛ الأيقونات والأسماء في الواجهة). الحد الأقصى 6 شارات لكل مستخدم.
const BADGE_KEYS = new Set(["gamer","artist","music","reader","coder","anime","night","star","fire","diamond","crown","cat","dog","lightning","shield","heart","movie","sport","travel","photo","food","coffee","rocket","clover","ghost","sparkle"]);
const MAX_BADGES = 6;
function parseBadges(raw) {
  const out = [];
  for (const k of String(raw || "").split(",")) {
    const key = k.trim();
    if (BADGE_KEYS.has(key) && !out.includes(key)) out.push(key);
    if (out.length >= MAX_BADGES) break;
  }
  return out;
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
    status: row.status || "",
    nameColor: row.name_color || null,
    nameFont: row.name_font || null,
    avatarDecoration: row.avatar_decoration || null,
    themeColor1: row.theme_color1 || null,
    themeColor2: row.theme_color2 || null,
    badges: parseBadges(row.badges),
    createdAt: row.created_at || null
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
    const user = { id: Number(result.lastInsertRowid), username, displayName, avatarUrl: null, bannerUrl: null, cardBannerUrl: null, bio: "", status: "", nameColor: null, nameFont: null, avatarDecoration: null };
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
  const row = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id);
  if (!row) return res.status(404).json({ error: "المستخدم غير موجود." });
  res.json({ user: safeUser(row), siteAdmin: isSiteAdmin(req.user), siteOwner: isSiteOwner(req.user), coinState: userCoinState(req.user.id) });
});

app.post("/api/profile", auth, upload.fields([
  { name: "avatar", maxCount: 1 },
  { name: "banner", maxCount: 1 },
  { name: "cardBanner", maxCount: 1 }
]), (req, res) => {
  const newUsername = String(req.body.username || "").trim().toLowerCase();
  const displayName = String(req.body.displayName || "").trim().slice(0, 30);
  const bio = String(req.body.bio !== undefined ? req.body.bio : "").trim().slice(0, 2000);
  const status = String(req.body.status !== undefined ? req.body.status : "").trim().slice(0, 100);
  
  if (!/^[a-z0-9_]{3,20}$/.test(newUsername))
    return res.status(400).json({ error: "اسم الحساب (Handle) يجب أن يكون بأحرف إنجليزية صغيرة وأرقام (3 إلى 20 حرفاً)." });
  if (!displayName) return res.status(400).json({ error: "الاسم المعروض لا يمكن أن يكون فارغاً." });

  const existing = db.prepare("SELECT id FROM users WHERE username = ? AND id != ?").get(newUsername, req.user.id);
  if (existing) return res.status(409).json({ error: "اسم الحساب (Handle) هذا مستخدم من قبل شخص آخر." });

  const currentUser = db.prepare("SELECT avatar_url, banner_url, card_banner_url, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id);

  // لون وخط الاسم: قيمة فارغة = الافتراضي، وإذا لم تُرسل الحقول تبقى القيم الحالية
  let nameColor = currentUser.name_color || null;
  let nameFont = currentUser.name_font || null;
  if (req.body.nameColor !== undefined) {
    const rawColor = String(req.body.nameColor).trim();
    nameColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toLowerCase() : null;
  }
  if (req.body.nameFont !== undefined) {
    const rawFont = String(req.body.nameFont).trim();
    nameFont = NAME_FONTS.has(rawFont) ? rawFont : null;
  }
  
  // إطار الصورة: قيمة فارغة = بدون إطار، وإذا لم يُرسل الحقل يبقى الإطار الحالي
  let avatarDecoration = currentUser.avatar_decoration || null;
  if (req.body.avatarDecoration !== undefined) {
    const rawDeco = String(req.body.avatarDecoration).trim();
    if (!rawDeco) avatarDecoration = null;
    else if (userMayUseDecoration(req.user.id, rawDeco)) avatarDecoration = rawDeco;
    else if (rawDeco !== avatarDecoration) return res.status(403).json({ error: "This frame is an achievement reward. Complete the task and claim it first." });
  }

  // ثيم البروفايل: لونان حرّان (#rrggbb). يجب إرسال اللونين معاً، وإلا يُلغى الثيم؛ وإذا لم تُرسل الحقول تبقى القيم الحالية
  let themeColor1 = currentUser.theme_color1 || null;
  let themeColor2 = currentUser.theme_color2 || null;
  if (req.body.themeColor1 !== undefined || req.body.themeColor2 !== undefined) {
    const hex = v => { const t = String(v === undefined ? "" : v).trim(); return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toLowerCase() : null; };
    const c1 = hex(req.body.themeColor1), c2 = hex(req.body.themeColor2);
    themeColor1 = c1 && c2 ? c1 : null;
    themeColor2 = c1 && c2 ? c2 : null;
  }

  // الشارات: قائمة مفاتيح مفصولة بفواصل؛ القيمة الفارغة تمسحها، وإذا لم يُرسل الحقل تبقى الحالية
  let badges = currentUser.badges || "";
  if (req.body.badges !== undefined) badges = parseBadges(req.body.badges).join(",");

  let avatarUrl = currentUser.avatar_url;
  let bannerUrl = currentUser.banner_url;
  let cardBannerUrl = currentUser.card_banner_url;

  if (req.files && req.files["avatar"] && req.files["avatar"][0]) {
    avatarUrl = "/avatars/" + req.files["avatar"][0].filename;
  }
  if (req.files && req.files["banner"] && req.files["banner"][0]) {
    bannerUrl = "/banners/" + req.files["banner"][0].filename;
  }
  if (req.files && req.files["cardBanner"] && req.files["cardBanner"][0]) {
    cardBannerUrl = "/card_banners/" + req.files["cardBanner"][0].filename;
  }

  db.prepare("UPDATE users SET username = ?, display_name = ?, avatar_url = ?, banner_url = ?, card_banner_url = ?, bio = ?, status = ?, name_color = ?, name_font = ?, avatar_decoration = ?, theme_color1 = ?, theme_color2 = ?, badges = ? WHERE id = ?")
    .run(newUsername, displayName, avatarUrl, bannerUrl, cardBannerUrl, bio, status, nameColor, nameFont, avatarDecoration, themeColor1, themeColor2, badges, req.user.id);

  const updatedUser = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id);
  const safe = safeUser(updatedUser);
  io.emit("user-updated", safe);
  res.json({ token: tokenFor(safe), user: safe });
});

// بروفايل كامل لمستخدم: بياناته + (إن كان صديقاً) تاريخ الصداقة والأصدقاء المشتركون بينكما فقط.
app.get("/api/users/:id/profile", auth, (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId)) return res.status(400).json({ error: "معرّف غير صالح." });
  const row = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(targetId);
  if (!row) return res.status(404).json({ error: "المستخدم غير موجود." });
  const isSelf = targetId === req.user.id;
  const link = isSelf ? null : db.prepare("SELECT created_at FROM friendships WHERE user_id = ? AND friend_id = ?").get(req.user.id, targetId);
  const out = { user: safeUser(row), isSelf, isFriend: Boolean(link), friendsSince: link ? link.created_at : null, mutualFriends: [] };
  if (link) {
    // يظهر فقط من هم أصدقاء للطرفين معاً — لا تُكشف قائمة أصدقاء الصديق كاملة
    out.mutualFriends = db.prepare(`
      SELECT u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.card_banner_url, u.bio, u.status, u.name_color, u.name_font, u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at
      FROM friendships a
      JOIN friendships b ON b.friend_id = a.friend_id AND b.user_id = ?
      JOIN users u ON u.id = a.friend_id
      WHERE a.user_id = ? AND a.friend_id NOT IN (?, ?)
      ORDER BY u.display_name COLLATE NOCASE LIMIT 200
    `).all(targetId, req.user.id, req.user.id, targetId).map(safeUser);
  }
  res.json(out);
});

// ---------- الحظر ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS user_blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blocker_id INTEGER NOT NULL,
    blocked_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(blocker_id, blocked_id)
  );
  CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON user_blocks(blocked_id);
`);

app.get("/api/friends", auth, (req, res) => {
  const friends = db.prepare(`
    SELECT u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.card_banner_url, u.bio, u.status, u.name_color, u.name_font, u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at
    FROM friendships f JOIN users u ON u.id=f.friend_id
    WHERE f.user_id=? ORDER BY u.display_name COLLATE NOCASE
  `).all(req.user.id).map(safeUser);
  // رقم آخر رسالة مع كل صديق لترتيب المحادثات
  const lastDm = db.prepare("SELECT MAX(id) AS id FROM messages WHERE (sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?)");
  for (const f of friends) f.lastMessageId = lastDm.get(req.user.id, f.id, f.id, req.user.id).id || 0;

  const incomingRequests = db.prepare(`
    SELECT r.id AS requestId, u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.card_banner_url, u.bio, u.status, u.name_color, u.name_font, u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at
    FROM friend_requests r JOIN users u ON u.id = r.sender_id
    WHERE r.receiver_id = ? AND r.status = 'pending'
    ORDER BY r.id DESC
  `).all(req.user.id).map(row => ({
    requestId: row.requestId,
    user: safeUser(row)
  }));

  const outgoingRequests = db.prepare(`
    SELECT r.id AS requestId, u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.card_banner_url, u.bio, u.status, u.name_color, u.name_font, u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at
    FROM friend_requests r JOIN users u ON u.id = r.receiver_id
    WHERE r.sender_id = ? AND r.status = 'pending'
    ORDER BY r.id DESC
  `).all(req.user.id).map(row => ({
    requestId: row.requestId,
    user: safeUser(row)
  }));

  const blocked = db.prepare(`
    SELECT u.id, u.username, u.display_name, u.avatar_url, u.banner_url, u.card_banner_url, u.bio, u.status, u.name_color, u.name_font, u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at
    FROM user_blocks b JOIN users u ON u.id = b.blocked_id
    WHERE b.blocker_id = ? ORDER BY b.id DESC
  `).all(req.user.id).map(safeUser);

  res.json({ friends, incomingRequests, outgoingRequests, blocked });
});

// حظر مستخدم: يُزال من الأصدقاء وتُحذف الطلبات بينكما، ولا يستطيع أي طرف إرسال طلب صداقة للآخر
app.post("/api/blocks/:userId", auth, (req, res) => {
  const targetId = Number(req.params.userId);
  if (!Number.isInteger(targetId) || targetId <= 0) return res.status(400).json({ error: "معرّف غير صالح." });
  if (targetId === req.user.id) return res.status(400).json({ error: "لا يمكنك حظر نفسك." });
  if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(targetId)) return res.status(404).json({ error: "المستخدم غير موجود." });
  const tx = db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO user_blocks(blocker_id, blocked_id) VALUES(?, ?)").run(req.user.id, targetId);
    db.prepare("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)").run(req.user.id, targetId, targetId, req.user.id);
    db.prepare("DELETE FROM friend_requests WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)").run(req.user.id, targetId, targetId, req.user.id);
  });
  tx();
  io.to("user:" + targetId).emit("friend-update");
  io.to("user:" + req.user.id).emit("friend-update");
  res.json({ success: true });
});

app.delete("/api/blocks/:userId", auth, (req, res) => {
  const targetId = Number(req.params.userId);
  if (!Number.isInteger(targetId) || targetId <= 0) return res.status(400).json({ error: "معرّف غير صالح." });
  db.prepare("DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").run(req.user.id, targetId);
  io.to("user:" + req.user.id).emit("friend-update");
  res.json({ success: true });
});

app.delete("/api/friends/:friendId", auth, (req, res) => {
  const friendId = Number(req.params.friendId);
  db.prepare("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)").run(req.user.id, friendId, friendId, req.user.id);
  io.to("user:" + friendId).emit("friend-update");
  io.to("user:" + req.user.id).emit("friend-update");
  res.json({ success: true });
});

app.post("/api/friend-requests", auth, (req, res) => {
  const handle = String(req.body.username || "").trim().toLowerCase();
  const target = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(handle);
  if (!target) return res.status(404).json({ error: "لم يتم العثور على حساب بهذا الـ Handle." });
  if (target.id === req.user.id) return res.status(400).json({ error: "لا يمكنك إرسال طلب صداقة لنفسك." });
  if (db.prepare("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(req.user.id, target.id)) return res.status(403).json({ error: "لقد حظرت هذا المستخدم. ألغِ الحظر أولاً لإرسال طلب صداقة." });
  if (db.prepare("SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(target.id, req.user.id)) return res.status(403).json({ error: "تعذّر إرسال طلب الصداقة لهذا المستخدم." });

  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?").get(req.user.id, target.id);
  if (isFriend) return res.status(400).json({ error: "هذا المستخدم صديق لك بالفعل." });

  const existing = db.prepare("SELECT * FROM friend_requests WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)").get(req.user.id, target.id, target.id, req.user.id);
  if (existing) {
    if (existing.status === 'pending') {
      if (existing.sender_id === req.user.id) {
        return res.status(400).json({ error: "لقد أرسلت طلب صداقة مسبقاً لهذا المستخدم." });
      } else {
        const acceptTx = db.transaction(() => {
          db.prepare("DELETE FROM friend_requests WHERE id = ?").run(existing.id);
          db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?, ?)").run(req.user.id, target.id);
          db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?, ?)").run(target.id, req.user.id);
        });
        acceptTx();
        io.to("user:" + target.id).emit("friend-update");
        io.to("user:" + req.user.id).emit("friend-update");
        return res.json({ success: true, autoAccepted: true });
      }
    }
  }

  try {
    db.prepare("INSERT INTO friend_requests(sender_id, receiver_id, status) VALUES(?, ?, 'pending')").run(req.user.id, target.id);
    io.to("user:" + target.id).emit("friend-update");
    io.to("user:" + req.user.id).emit("friend-update");
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "تعذّر إرسال طلب الصداقة." });
  }
});

app.post("/api/friend-requests/:requestId/accept", auth, (req, res) => {
  const requestId = Number(req.params.requestId);
  const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id = ? AND receiver_id = ? AND status = 'pending'").get(requestId, req.user.id);
  if (!reqRow) return res.status(404).json({ error: "طلب الصداقة غير موجود." });

  const acceptTx = db.transaction(() => {
    db.prepare("DELETE FROM friend_requests WHERE id = ?").run(requestId);
    db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?, ?)").run(reqRow.sender_id, reqRow.receiver_id);
    db.prepare("INSERT OR IGNORE INTO friendships(user_id, friend_id) VALUES(?, ?)").run(reqRow.receiver_id, reqRow.sender_id);
  });
  acceptTx();

  io.to("user:" + reqRow.sender_id).emit("friend-update");
  io.to("user:" + reqRow.receiver_id).emit("friend-update");
  res.json({ success: true });
});

app.post("/api/friend-requests/:requestId/reject", auth, (req, res) => {
  const requestId = Number(req.params.requestId);
  const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id = ? AND (receiver_id = ? OR sender_id = ?)").get(requestId, req.user.id, req.user.id);
  if (!reqRow) return res.status(404).json({ error: "طلب الصداقة غير موجود." });

  db.prepare("DELETE FROM friend_requests WHERE id = ?").run(requestId);

  io.to("user:" + reqRow.sender_id).emit("friend-update");
  io.to("user:" + reqRow.receiver_id).emit("friend-update");
  res.json({ success: true });
});

// ---------- ملصقات وإيموجيات الموقع (إدارة سرية للمشرف فقط) ----------
// لا علاقة لها بإيموجيات المجموعات (group_emojis) ولا تعدّلها.
const SITE_STICKER_DIR = path.join(DATA_DIR, "site_stickers");
const SITE_EMOJI_DIR = path.join(DATA_DIR, "site_emojis");
fs.mkdirSync(SITE_STICKER_DIR, { recursive: true });
fs.mkdirSync(SITE_EMOJI_DIR, { recursive: true });
const SITE_DECORATION_DIR = path.join(DATA_DIR, "site_decorations");
const ACHIEVEMENT_FRAME_DIR = path.join(DATA_DIR, "achievement_frames");
const SHOP_FRAME_DIR = path.join(DATA_DIR, "shop_frames");
fs.mkdirSync(SHOP_FRAME_DIR, { recursive: true });
fs.mkdirSync(SITE_DECORATION_DIR, { recursive: true });
fs.mkdirSync(ACHIEVEMENT_FRAME_DIR, { recursive: true });
db.exec(`
CREATE TABLE IF NOT EXISTS site_stickers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, file_path TEXT DEFAULT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS site_emojis (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL DEFAULT '', char TEXT DEFAULT NULL, file_path TEXT DEFAULT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS site_meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  reward_deco_key TEXT NOT NULL,
  reward_name TEXT NOT NULL DEFAULT '',
  reward_url TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'manual',
  target_count INTEGER NOT NULL DEFAULT 0,
  daily INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS achievement_claims (
  achievement_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  claim_date TEXT NOT NULL DEFAULT '',
  claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (achievement_id, user_id, claim_date),
  FOREIGN KEY(achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
);
`);
// ترقيات نظام الإنجازات
try { db.exec("ALTER TABLE achievements ADD COLUMN type TEXT NOT NULL DEFAULT 'manual'"); } catch (e) {}
try { db.exec("ALTER TABLE achievements ADD COLUMN target_count INTEGER NOT NULL DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE achievements ADD COLUMN daily INTEGER NOT NULL DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE achievements ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0"); } catch (e) {}
// جائزة عملات للمهمة (0 = بدون عملات). يمكن أن تكون المهمة بجائزة عملات فقط أو إطار فقط أو الاثنين معاً
try { db.exec("ALTER TABLE achievements ADD COLUMN reward_coins INTEGER NOT NULL DEFAULT 0"); } catch (e) {}
try {
  const claimCols = db.prepare("PRAGMA table_info(achievement_claims)").all();
  const hasClaimDate = claimCols.some(c => c.name === "claim_date");
  if (!hasClaimDate) {
    db.exec(`
      BEGIN;
      CREATE TABLE IF NOT EXISTS achievement_claims_new (
        achievement_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        claim_date TEXT NOT NULL DEFAULT '',
        claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (achievement_id, user_id, claim_date),
        FOREIGN KEY(achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
      );
      INSERT OR IGNORE INTO achievement_claims_new(achievement_id,user_id,claim_date,claimed_at)
        SELECT achievement_id, user_id, '', COALESCE(claimed_at, CURRENT_TIMESTAMP) FROM achievement_claims;
      DROP TABLE achievement_claims;
      ALTER TABLE achievement_claims_new RENAME TO achievement_claims;
      COMMIT;
    `);
  }
} catch (e) { console.error("achievement claims migration:", e.message); }

// حذف كل المهام القديمة مرة واحدة (بناءً على طلب الإدارة)
if (!db.prepare("SELECT 1 FROM site_meta WHERE key='achievements_cleared_v1'").get()) {
  try {
    db.transaction(() => {
      const rows = db.prepare("SELECT id, reward_deco_key, reward_url FROM achievements").all();
      for (const row of rows) {
        const deco = db.prepare("SELECT * FROM site_decorations WHERE deco_key = ?").get(row.reward_deco_key);
        if (deco) {
          db.prepare("UPDATE users SET avatar_decoration = NULL WHERE avatar_decoration = ?").run(row.reward_deco_key);
          db.prepare("DELETE FROM site_decorations WHERE deco_key = ?").run(row.reward_deco_key);
          if (deco.file_path) {
            try { fs.unlinkSync(path.join(ACHIEVEMENT_FRAME_DIR, path.basename(row.reward_url || deco.url || ""))); } catch (e) {}
          }
        }
      }
      db.prepare("DELETE FROM achievement_claims").run();
      db.prepare("DELETE FROM achievements").run();
      db.prepare("INSERT INTO site_meta(key,value) VALUES('achievements_cleared_v1','1')").run();
    })();
  } catch (e) { console.error("achievements clear:", e.message); }
}

const DEFAULT_SITE_STICKERS = ["https://emoji.discadia.com/emojis/a97e0101-f2e8-4b21-8c37-7e5bad91db0d.gif", "https://emoji.discadia.com/emojis/1f6f918c-73a6-48fd-b3b1-d92da3d30db9.gif", "https://emoji.discadia.com/emojis/8d4c1ff9-9e05-4484-bda6-cf03288c6e6e.gif", "https://emoji.discadia.com/emojis/cf4ae82b-e53e-405c-afee-6c53d7554435.gif", "https://emoji.discadia.com/emojis/5acb308f-76bd-4bde-8c21-405bb9b05eee.PNG", "https://emoji.discadia.com/emojis/8db7e18a-6c95-4b78-8fbe-8f2e85fb8c37.png", "https://emoji.discadia.com/emojis/ba6ecce5-508a-4b28-9997-300f1c52f11e.png", "https://emoji.discadia.com/emojis/67e92378-5570-4ea0-b808-a7ea8334e7c1.png", "https://emoji.discadia.com/emojis/f70beda5-d893-4c51-a8fe-5849632cf91e.gif", "https://emoji.discadia.com/emojis/4a39c760-b8ea-42ad-b460-366e5e71215c.PNG", "https://emoji.discadia.com/emojis/d21d2ceb-f8b4-4cc6-b7ef-9c4390e28711.PNG"];
const DEFAULT_SITE_EMOJIS = ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯", "😦", "😧", "😮", "😲", "😴", "🤤", "😪", "😵‍💫", "🤐", "🥴", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓", "💗", "💖", "✨", "🌟", "💫", "🔥", "⭐", "💥", "🎉", "🎊", "🎈", "🎁", "🏆", "👑", "🐱", "🐶"];
if (!db.prepare("SELECT 1 FROM site_meta WHERE key='seeded'").get()) {
  db.transaction(() => {
    const st = db.prepare("INSERT INTO site_stickers(name,url) VALUES(?,?)");
    DEFAULT_SITE_STICKERS.forEach((u, i) => st.run("ملصق " + (i + 1), u));
    const em = db.prepare("INSERT INTO site_emojis(name,char) VALUES(?,?)");
    DEFAULT_SITE_EMOJIS.forEach(c => em.run(c, c));
    db.prepare("INSERT INTO site_meta(key,value) VALUES('seeded','1')").run();
  })();
}
app.use("/site-stickers", express.static(SITE_STICKER_DIR));
app.use("/site-emojis", express.static(SITE_EMOJI_DIR));
app.use("/site-decorations", express.static(SITE_DECORATION_DIR));
// ترقية: وسم إطارات الإنجازات الموجودة كمقفلة، وإزالتها ممن وضعها دون استلام
try {
  db.transaction(() => {
    db.prepare("UPDATE site_decorations SET achievement_only = 1 WHERE deco_key IN (SELECT reward_deco_key FROM achievements)").run();
    db.prepare(`UPDATE users SET avatar_decoration = NULL
      WHERE avatar_decoration IN (SELECT deco_key FROM site_decorations WHERE achievement_only = 1)
        AND NOT EXISTS (SELECT 1 FROM achievement_claims c JOIN achievements a ON a.id = c.achievement_id
                        WHERE c.user_id = users.id AND c.claim_date = '' AND a.reward_deco_key = users.avatar_decoration)`).run();
  })();
} catch (e) { console.error("achievement frames lock migration:", e.message); }

app.use("/achievement-frames", express.static(ACHIEVEMENT_FRAME_DIR));
app.use("/shop-frames", express.static(SHOP_FRAME_DIR));

// المالك: الحسابات المذكورة في SITE_ADMINS (أسماء مفصولة بفواصل)، وإن لم تُحدَّد فالحساب الأول المسجّل في الموقع.
// المالك وحده يستطيع إضافة/إزالة مشرفين آخرين من القائمة المخفية (Ctrl + .)؛ والمشرفون المضافون يستخدمون القائمة فقط.
db.exec(`CREATE TABLE IF NOT EXISTS site_admins (
  user_id INTEGER PRIMARY KEY,
  added_by INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);`);
function isSiteOwner(user) {
  const row = db.prepare("SELECT id, username FROM users WHERE id = ?").get(user && user.id);
  if (!row) return false;
  const list = String(process.env.SITE_ADMINS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (list.length) return list.includes(String(row.username).toLowerCase());
  return row.id === db.prepare("SELECT MIN(id) AS id FROM users").get().id;
}
function isSiteAdmin(user) {
  if (!user) return false;
  if (isSiteOwner(user)) return true;
  return !!db.prepare("SELECT 1 FROM site_admins WHERE user_id = ?").get(user.id);
}
function adminOnly(req, res, next) {
  if (!isSiteAdmin(req.user)) return res.status(403).json({ error: "غير مصرّح." });
  next();
}
function ownerOnly(req, res, next) {
  if (!isSiteOwner(req.user)) return res.status(403).json({ error: "هذه الصلاحية للمالك فقط." });
  next();
}
const SITE_EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp" };
function siteUploader(dir, maxMb, maxFiles) { // maxFiles غير محدد = بدون حد أقصى لعدد الملفات
  const up = multer({
    storage: multer.diskStorage({ destination: (_r, _f, cb) => cb(null, dir), filename: (_r, f, cb) => cb(null, crypto.randomUUID() + (SITE_EXT[f.mimetype] || ".png")) }),
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (_r, f, cb) => cb(null, !!SITE_EXT[f.mimetype])
  });
  return (req, res, next) => (maxFiles ? up.array("files", maxFiles) : up.array("files"))(req, res, err => {
    if (!err) return next();
    let msg = "تعذّر رفع الملفات.";
    if (err.code === "LIMIT_FILE_SIZE") msg = "حجم الملف أكبر من " + maxMb + "MB.";
    else if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") msg = "الحد الأقصى " + maxFiles + " ملفاً في كل مرة.";
    res.status(400).json({ error: msg });
  });
}
function siteAssets(userId) {
  const allDecos = db.prepare("SELECT id, deco_key AS key, name, url, category_id AS categoryId, frame_scale AS scale, (achievement_only OR shop_only OR game_only) AS locked FROM site_decorations ORDER BY id").all().map(d => ({ ...d, locked: !!d.locked }));
  // الإطارات القابلة للاختيار: العادية + إطارات الإنجازات التي استلمها هذا المستخدم فقط
  const pickable = allDecos.filter(d => !d.locked || (userId && userMayUseDecoration(userId, d.key)));
  // إطارات الإنجازات تُرسل منفصلة لغرض العرض فقط (على صور من استلموها) ولا تدخل قائمة الاختيار
  const achievementFrames = allDecos.filter(d => d.locked).map(d => ({ key: d.key, name: d.name, url: d.url, scale: d.scale }));
  return {
    stickers: db.prepare("SELECT id, name, url FROM site_stickers ORDER BY id").all(),
    emojis: db.prepare("SELECT id, name, char, file_path FROM site_emojis ORDER BY id").all()
      .map(e => ({ id: e.id, name: e.name, char: e.char, url: e.file_path ? "/site-emojis/" + path.basename(e.file_path) : null })),
    decorations: pickable,
    achievementFrames,
    decorationCategories: db.prepare("SELECT id, name FROM deco_categories ORDER BY id").all()
  };
}
function siteAssetsChanged(res) { io.emit("site-assets-updated"); res.json({ ok: true, ...siteAssets(res.req && res.req.user && res.req.user.id) }); }
function discardFiles(files) { for (const f of files || []) { try { fs.unlinkSync(f.path); } catch (e) {} } }
function siteName(raw, fallback) { return String(raw || fallback || "").trim().slice(0, 32) || "عنصر"; }
const toList = v => (Array.isArray(v) ? v : v === undefined ? [] : [v]);


// ---------- إدارة المشرفين (للمالك فقط) ----------
function adminListPayload() {
  const owners = db.prepare("SELECT id, username, display_name, avatar_url FROM users").all().filter(u => isSiteOwner({ id: u.id }));
  const added = db.prepare(`SELECT u.id, u.username, u.display_name, u.avatar_url FROM site_admins a JOIN users u ON u.id = a.user_id ORDER BY a.created_at, a.user_id`).all();
  const shape = (u, isOwner) => ({ id: u.id, username: u.username, displayName: u.display_name || u.username, avatarUrl: u.avatar_url || null, isOwner });
  const ownerIds = new Set(owners.map(o => o.id));
  return { admins: [...owners.map(o => shape(o, true)), ...added.filter(a => !ownerIds.has(a.id)).map(a => shape(a, false))] };
}
app.get("/api/admin/admins", auth, ownerOnly, (_req, res) => res.json(adminListPayload()));
app.post("/api/admin/admins", auth, ownerOnly, (req, res) => {
  const handle = String(req.body.username || "").trim().replace(/^@/, "").toLowerCase();
  if (!handle) return res.status(400).json({ error: "اكتب اسم المستخدم (Handle)." });
  const target = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(handle);
  if (!target) return res.status(404).json({ error: "لم يتم العثور على حساب بهذا الاسم." });
  if (isSiteOwner({ id: target.id })) return res.status(400).json({ error: "هذا الحساب هو المالك بالفعل." });
  if (db.prepare("SELECT 1 FROM site_admins WHERE user_id = ?").get(target.id)) return res.status(400).json({ error: "هذا الحساب مشرف بالفعل." });
  db.prepare("INSERT INTO site_admins(user_id, added_by) VALUES(?, ?)").run(target.id, req.user.id);
  io.to("user:" + target.id).emit("admin-status-changed");
  res.json({ ok: true, ...adminListPayload() });
});
app.delete("/api/admin/admins/:userId", auth, ownerOnly, (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId)) return res.status(400).json({ error: "معرّف غير صالح." });
  if (isSiteOwner({ id: userId })) return res.status(400).json({ error: "لا يمكن إزالة المالك." });
  const r = db.prepare("DELETE FROM site_admins WHERE user_id = ?").run(userId);
  if (!r.changes) return res.status(404).json({ error: "هذا الحساب ليس في قائمة المشرفين." });
  io.to("user:" + userId).emit("admin-status-changed");
  res.json({ ok: true, ...adminListPayload() });
});

app.get("/api/site-assets", auth, (req, res) => res.json(siteAssets(req.user.id)));

app.post("/api/admin/stickers", auth, adminOnly, siteUploader(SITE_STICKER_DIR, 5), (req, res) => {
  const files = req.files || [], names = toList(req.body.names), url = String(req.body.url || "").trim();
  if (!files.length && !url) return res.status(400).json({ error: "اختر ملصقاً للرفع أو ألصق رابط صورة." });
  if (url && !/^https?:\/\/\S+\.(gif|png|jpe?g|webp)(\?\S*)?$/i.test(url)) { discardFiles(files); return res.status(400).json({ error: "الرابط يجب أن يكون رابط صورة مباشر (http/https)." }); }
  try {
    db.transaction(() => {
      const ins = db.prepare("INSERT INTO site_stickers(name,url,file_path) VALUES(?,?,?)");
      files.forEach((f, i) => ins.run(siteName(names[i], path.parse(f.originalname).name), "/site-stickers/" + f.filename, f.filename));
      if (url) ins.run(siteName(names[files.length], "ملصق"), url, null);
    })();
  } catch (e) { discardFiles(files); console.error("site sticker add:", e); return res.status(500).json({ error: "تعذّر حفظ الملصقات." }); }
  siteAssetsChanged(res);
});

app.post("/api/admin/emojis", auth, adminOnly, siteUploader(SITE_EMOJI_DIR, 2), (req, res) => {
  const files = req.files || [], names = toList(req.body.names);
  const chars = [];
  const text = String(req.body.chars || "");
  if (text.trim()) {
    const seg = typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(x => x.segment) : [...text];
    const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u;
    for (const c of seg) if (c.trim() && c.length <= 24 && EMOJI_RE.test(c) && !chars.includes(c)) chars.push(c);
  }
  if (!files.length && !chars.length) { discardFiles(files); return res.status(400).json({ error: "اختر صور إيموجي للرفع أو الصق إيموجيات نصية." }); }
  try {
    db.transaction(() => {
      const exists = db.prepare("SELECT 1 FROM site_emojis WHERE char = ?");
      const ins = db.prepare("INSERT INTO site_emojis(name,char,file_path) VALUES(?,?,?)");
      files.forEach((f, i) => ins.run(siteName(names[i], path.parse(f.originalname).name).replace(/[:<>\s]/g, "_"), null, f.filename));
      chars.forEach(c => { if (!exists.get(c)) ins.run(c, c, null); });
    })();
  } catch (e) { discardFiles(files); console.error("site emoji add:", e); return res.status(500).json({ error: "تعذّر حفظ الإيموجيات." }); }
  siteAssetsChanged(res);
});

// رفع إطارات الصور (PNG المتحرك / GIF / WebP، حتى 8MB للملف الواحد، وبلا حد لعدد الملفات)
app.post("/api/admin/decorations", auth, adminOnly, siteUploader(SITE_DECORATION_DIR, 8), (req, res) => {
  const files = req.files || [], names = toList(req.body.names);
  if (!files.length) return res.status(400).json({ error: "Choose frame images to upload (PNG / GIF / WebP)." });
  try {
    db.transaction(() => {
      const ins = db.prepare("INSERT INTO site_decorations(deco_key,name,url,file_path) VALUES(?,?,?,?)");
      files.forEach((f, i) => {
        const key = "c" + crypto.randomBytes(6).toString("hex"); // معرّف فريد يُخزَّن عند المستخدمين
        ins.run(key, siteName(names[i], path.parse(f.originalname).name), "/site-decorations/" + f.filename, f.filename);
      });
    })();
  } catch (e) { discardFiles(files); console.error("site decoration add:", e); return res.status(500).json({ error: "Couldn’t save the frames." }); }
  siteAssetsChanged(res);
});

// ----- مجموعات الإطارات: إنشاء / حذف / إسناد إطار لمجموعة -----
app.post("/api/admin/deco-categories", auth, adminOnly, (req, res) => {
  const name = String((req.body && req.body.name) || "").trim().replace(/\s+/g, " ").slice(0, 32);
  if (!name) return res.status(400).json({ error: "اكتب اسم المجموعة." });
  const decoId = req.body && req.body.decorationId != null ? Number(req.body.decorationId) : null; // إنشاء وإسناد في خطوة واحدة (من قائمة كليك يمين)
  if (decoId !== null && !db.prepare("SELECT 1 FROM site_decorations WHERE id = ?").get(decoId)) return res.status(404).json({ error: "Frame not found." });
  if (db.prepare("SELECT 1 FROM deco_categories WHERE name = ?").get(name)) return res.status(400).json({ error: "توجد مجموعة بهذا الاسم مسبقاً." });
  db.transaction(() => {
    const id = Number(db.prepare("INSERT INTO deco_categories(name) VALUES(?)").run(name).lastInsertRowid);
    if (decoId !== null) db.prepare("UPDATE site_decorations SET category_id = ? WHERE id = ?").run(id, decoId);
  })();
  siteAssetsChanged(res);
});
app.delete("/api/admin/deco-categories/:id", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT 1 FROM deco_categories WHERE id = ?").get(id)) return res.status(404).json({ error: "المجموعة غير موجودة." });
  db.transaction(() => { // الإطارات لا تُحذف، تصبح بدون مجموعة
    db.prepare("UPDATE site_decorations SET category_id = NULL WHERE category_id = ?").run(id);
    db.prepare("DELETE FROM deco_categories WHERE id = ?").run(id);
  })();
  siteAssetsChanged(res);
});
app.put("/api/admin/decorations/:id/category", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id), raw = req.body && req.body.categoryId;
  const catId = raw === null || raw === undefined || raw === "" ? null : Number(raw);
  if (!db.prepare("SELECT 1 FROM site_decorations WHERE id = ?").get(id)) return res.status(404).json({ error: "Frame not found." });
  if (catId !== null && !(Number.isInteger(catId) && db.prepare("SELECT 1 FROM deco_categories WHERE id = ?").get(catId))) return res.status(404).json({ error: "المجموعة غير موجودة." });
  db.prepare("UPDATE site_decorations SET category_id = ? WHERE id = ?").run(catId, id);
  siteAssetsChanged(res);
});

// حجم الإطار: من 0.8 إلى 1.6، و null يعيده للحجم الافتراضي
app.put("/api/admin/decorations/:id/scale", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id), raw = req.body && req.body.scale;
  if (raw !== null && !(typeof raw === "number" && raw >= 0.8 && raw <= 1.6)) return res.status(400).json({ error: "حجم الإطار يجب أن يكون بين 80% و 160%." });
  if (!db.prepare("SELECT 1 FROM site_decorations WHERE id = ?").get(id)) return res.status(404).json({ error: "Frame not found." });
  db.prepare("UPDATE site_decorations SET frame_scale = ? WHERE id = ?").run(raw, id);
  siteAssetsChanged(res);
});

const SITE_TABLES = { stickers: "site_stickers", emojis: "site_emojis", decorations: "site_decorations" };
const SITE_DIRS = { site_stickers: SITE_STICKER_DIR, site_emojis: SITE_EMOJI_DIR, site_decorations: SITE_DECORATION_DIR };
app.patch("/api/admin/:kind(stickers|emojis|decorations)/:id", auth, adminOnly, (req, res) => {
  const table = SITE_TABLES[req.params.kind], id = Number(req.params.id);
  const row = db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).json({ error: "العنصر غير موجود." });
  let name = siteName(req.body.name, "");
  if (table === "site_emojis") name = name.replace(/[:<>\s]/g, "_"); // الاسم يدخل داخل رمز الإيموجي في الرسالة
  db.prepare(`UPDATE ${table} SET name = ? WHERE id = ?`).run(name, id);
  siteAssetsChanged(res);
});
app.delete("/api/admin/:kind(stickers|emojis|decorations)/:id", auth, adminOnly, (req, res) => {
  const table = SITE_TABLES[req.params.kind], id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
  if (!row) return res.status(404).json({ error: "العنصر غير موجود." });
  db.transaction(() => {
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    if (table === "site_emojis") {
      const value = row.file_path ? "/site-emojis/" + path.basename(row.file_path) : row.char;
      db.prepare("DELETE FROM message_reactions WHERE emoji = ?").run(value);
      db.prepare("DELETE FROM group_message_reactions WHERE emoji = ?").run(value);
    }
    // عند حذف إطار: إزالته من كل المستخدمين الذين يستعملونه
    if (table === "site_decorations") db.prepare("UPDATE users SET avatar_decoration = NULL WHERE avatar_decoration = ?").run(row.deco_key);
  })();
  // الملفات المرفوعة فقط تُحذف من القرص؛ الإطارات الافتراضية (public/decorations) لا تُمسّ
  if (row.file_path) { try { fs.unlinkSync(path.join(SITE_DIRS[table], path.basename(row.file_path))); } catch (e) { if (e.code !== "ENOENT") console.error("site asset cleanup:", e); } }
  siteAssetsChanged(res);
});

// حذف كل إيموجيات وملصقات الموقع دفعة واحدة (لا يمسّ إيموجيات/ملصقات المجموعات ولا الإطارات).
// علامة التهيئة الأولى 'seeded' تبقى، فلا تُعاد الإيموجيات والملصقات الافتراضية بعد إعادة التشغيل.
app.delete("/api/admin/clear-emojis-stickers", auth, adminOnly, (_req, res) => {
  const files = [];
  try {
    db.transaction(() => {
      for (const r of db.prepare("SELECT file_path FROM site_stickers WHERE file_path IS NOT NULL").all()) files.push(path.join(SITE_STICKER_DIR, path.basename(r.file_path)));
      for (const r of db.prepare("SELECT file_path FROM site_emojis WHERE file_path IS NOT NULL").all()) files.push(path.join(SITE_EMOJI_DIR, path.basename(r.file_path)));
      db.prepare("DELETE FROM site_stickers").run();
      db.prepare("DELETE FROM site_emojis").run();
    })();
  } catch (e) { console.error("site clear all:", e); return res.status(500).json({ error: "تعذّر حذف الإيموجيات والملصقات." }); }
  for (const f of files) { try { fs.unlinkSync(f); } catch (e) { if (e.code !== "ENOENT") console.error("site asset cleanup:", e); } }
  siteAssetsChanged(res);
});

// ---------- الإنجازات (إدارة يدوية: إضافة / حذف / استلام مع شرط عدد رسائل) ----------
function userMessagesSentCount(userId) {
  const dm = db.prepare("SELECT COUNT(*) AS n FROM messages WHERE sender_id = ?").get(userId).n || 0;
  const gm = db.prepare("SELECT COUNT(*) AS n FROM group_messages WHERE sender_id = ?").get(userId).n || 0;
  return dm + gm;
}
function achievementsForUser(userId) {
  const sentCount = userMessagesSentCount(userId);
  const rows = db.prepare(`
    SELECT a.id, a.title, a.description, a.reward_deco_key AS rewardDecoKey, a.reward_name AS rewardName, a.reward_url AS rewardUrl,
           a.target_count AS targetCount, a.reward_coins AS rewardCoins, a.created_at AS createdAt,
           CASE WHEN c.user_id IS NOT NULL THEN 1 ELSE 0 END AS claimed,
           c.claimed_at AS claimedAt
    FROM achievements a
    LEFT JOIN achievement_claims c ON c.achievement_id = a.id AND c.user_id = ? AND c.claim_date = ''
    ORDER BY a.id DESC
  `).all(userId);
  return rows.map(r => {
    const target = Math.max(0, Number(r.targetCount || 0));
    const progress = target > 0 ? Math.min(sentCount, target) : (r.claimed ? 1 : 0);
    const completed = target > 0 ? sentCount >= target : true;
    const claimed = !!r.claimed;
    return {
      id: r.id,
      title: r.title,
      description: r.description || "",
      rewardDecoKey: r.rewardDecoKey,
      rewardName: r.rewardName || "",
      rewardUrl: r.rewardUrl || "",
      rewardCoins: Math.max(0, Number(r.rewardCoins || 0)),
      type: target > 0 ? "message_count" : "manual",
      daily: false,
      progress,
      targetCount: target,
      completed,
      claimed,
      claimable: !claimed && completed,
      claimedAt: r.claimedAt || null
    };
  });
}
function emitAchievementsChanged() { io.emit("achievements-updated"); }
function onMessageSent(userId) { // تقدّم الإنجازات + عملات الرسائل
  emitAchievementsProgress(userId);
  try { awardMessageCoins(userId); } catch (e) { console.error("coins:", e.message); }
}
function emitAchievementsProgress(userId) {
  if (io && userId) io.to("user:" + userId).emit("achievements-updated");
}

app.get("/api/achievements", auth, (req, res) => {
  res.json({ achievements: achievementsForUser(req.user.id), messagesSent: userMessagesSentCount(req.user.id) });
});

app.post("/api/admin/achievements", auth, adminOnly, siteUploader(ACHIEVEMENT_FRAME_DIR, 8, 1), (req, res) => {
  const title = String(req.body.title || "").trim().slice(0, 80);
  const description = String(req.body.description || "").trim().slice(0, 500);
  const rewardName = String(req.body.rewardName || title || "Reward frame").trim().slice(0, 32);
  const targetCount = Math.max(0, parseInt(req.body.targetCount, 10) || 0);
  const file = (req.files || [])[0];
  const rewardCoins = intField(req.body.rewardCoins === undefined || req.body.rewardCoins === "" ? 0 : req.body.rewardCoins, 0, 1000000);
  if (!title) { discardFiles(req.files); return res.status(400).json({ error: "اكتب عنوان المهمة." }); }
  if (rewardCoins === null) { discardFiles(req.files); return res.status(400).json({ error: "Invalid number of coins (0 to 1,000,000)." }); }
  if (!file && rewardCoins <= 0) return res.status(400).json({ error: "Set a task reward: coins, a frame image, or both." });
  try {
    db.transaction(() => {
      let key = "", rewardUrl = "", fileName = null;
      if (file) { // مكافأة إطار (اختيارية إن وُجدت عملات)
        key = "ach_" + crypto.randomBytes(6).toString("hex");
        rewardUrl = "/achievement-frames/" + file.filename;
        fileName = file.filename;
        db.prepare("INSERT INTO site_decorations(deco_key,name,url,file_path,achievement_only) VALUES(?,?,?,?,1)").run(key, rewardName || title, rewardUrl, fileName);
      }
      db.prepare("INSERT INTO achievements(title,description,reward_deco_key,reward_name,reward_url,type,target_count,daily,sort_order,reward_coins) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(title, description, key, file ? (rewardName || title) : "", rewardUrl, targetCount > 0 ? "message_count" : "manual", targetCount, 0, 0, rewardCoins);
    })();
  } catch (e) {
    discardFiles(req.files);
    console.error("achievement add:", e);
    return res.status(500).json({ error: "تعذّر إنشاء الإنجاز." });
  }
  emitAchievementsChanged();
  io.emit("site-assets-updated");
  res.json({ ok: true, achievements: achievementsForUser(req.user.id) });
});

app.delete("/api/admin/achievements/:id", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare("SELECT * FROM achievements WHERE id = ?").get(id);
  if (!row) return res.status(404).json({ error: "الإنجاز غير موجود." });
  try {
    db.transaction(() => {
      db.prepare("DELETE FROM achievements WHERE id = ?").run(id);
      const deco = db.prepare("SELECT * FROM site_decorations WHERE deco_key = ?").get(row.reward_deco_key);
      if (deco) {
        db.prepare("UPDATE users SET avatar_decoration = NULL WHERE avatar_decoration = ?").run(row.reward_deco_key);
        db.prepare("DELETE FROM site_decorations WHERE deco_key = ?").run(row.reward_deco_key);
        if (deco.file_path) {
          try { fs.unlinkSync(path.join(ACHIEVEMENT_FRAME_DIR, path.basename(row.reward_url || deco.url || ""))); } catch (e) {}
        }
      }
    })();
  } catch (e) { console.error("achievement delete:", e); return res.status(500).json({ error: "تعذّر حذف الإنجاز." }); }
  emitAchievementsChanged();
  io.emit("site-assets-updated");
  res.json({ ok: true, achievements: achievementsForUser(req.user.id) });
});

app.post("/api/achievements/:id/claim", auth, (req, res) => {
  const id = Number(req.params.id);
  const ach = db.prepare("SELECT * FROM achievements WHERE id = ?").get(id);
  if (!ach) return res.status(404).json({ error: "الإنجاز غير موجود." });
  const already = db.prepare("SELECT 1 FROM achievement_claims WHERE achievement_id = ? AND user_id = ? AND claim_date = ''").get(id, req.user.id);
  if (already) return res.status(400).json({ error: "لقد حصلت على هذه المكافأة مسبقاً." });
  const rewardCoins = Math.max(0, Number(ach.reward_coins || 0));
  const hasFrame = !!ach.reward_deco_key;
  if (hasFrame && !decorationExists(ach.reward_deco_key) && rewardCoins <= 0) return res.status(400).json({ error: "مكافأة هذا الإنجاز غير متاحة حالياً." });
  const target = Math.max(0, Number(ach.target_count || 0));
  if (target > 0) {
    const sent = userMessagesSentCount(req.user.id);
    if (sent < target) return res.status(400).json({ error: `لم تصل للعدد المطلوب بعد (${Math.min(sent, target)}/${target}).` });
  }
  try {
    db.transaction(() => {
      db.prepare("INSERT INTO achievement_claims(achievement_id,user_id,claim_date) VALUES(?,?,?)").run(id, req.user.id, "");
      if (hasFrame && decorationExists(ach.reward_deco_key)) db.prepare("UPDATE users SET avatar_decoration = ? WHERE id = ?").run(ach.reward_deco_key, req.user.id);
      if (rewardCoins > 0) db.prepare("UPDATE users SET coins = coins + ? WHERE id = ?").run(rewardCoins, req.user.id);
    })();
  } catch (e) { console.error("achievement claim:", e); return res.status(500).json({ error: "تعذّر استلام المكافأة." }); }
  const updatedUser = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id);
  const safe = safeUser(updatedUser);
  io.emit("user-updated", safe);
  io.to("user:" + req.user.id).emit("achievements-updated");
  if (rewardCoins > 0) io.to("user:" + req.user.id).emit("coins-updated", { ...userCoinState(req.user.id), earned: 0 });
  res.json({ ok: true, achievements: achievementsForUser(req.user.id), messagesSent: userMessagesSentCount(req.user.id), user: safe, coinsAwarded: rewardCoins });
});

// ---------- المتجر (إطارات تُشترى بالعملات) ----------
function shopItemsFor(userId) {
  const rows = db.prepare(`
    SELECT i.id, i.deco_key AS decoKey, i.name, i.price, i.url,
           (SELECT frame_scale FROM site_decorations d WHERE d.deco_key = i.deco_key) AS scale,
           CASE WHEN p.user_id IS NOT NULL THEN 1 ELSE 0 END AS owned
    FROM shop_items i LEFT JOIN shop_purchases p ON p.item_id = i.id AND p.user_id = ?
    ORDER BY i.id DESC`).all(userId);
  const admin = isSiteAdmin({ id: userId });
  return rows.map(r => ({ ...r, owned: admin || !!r.owned, free: admin && !r.owned }));
}
function shopPayload(userId) {
  const me = db.prepare("SELECT avatar_decoration FROM users WHERE id = ?").get(userId) || {};
  return { items: shopItemsFor(userId), equipped: me.avatar_decoration || null, ...userCoinState(userId) };
}
function emitShopChanged() { io.emit("shop-updated"); io.emit("site-assets-updated"); }
function intField(v, min, max) { const n = parseInt(v, 10); return Number.isInteger(n) && n >= min && n <= max ? n : null; }

// ----- ثيمات الموقع: ثلاثة مجانية والبقية تُشترى بالعملات (غيّر الأسعار من هنا) -----
const FREE_THEMES = ["discord", "light", "midnight"];
const THEME_PRICES = { graphite: 3500, amethyst: 3500, rose: 3500, emerald: 3500, ember: 3500, amoled: 3500,
  ocean: 3500, crimson: 3500, gold: 3500, lavender: 3500, mint: 3500, sunset: 3500, sakura: 3500, cyber: 3500, coffee: 3500, slate: 3500, aurora: 3500, winter: 3500, anime: 3500,
  cyberneon: 3500, deepocean: 3500, solarflare: 3500, amethystvoid: 3500, frozenaurora: 3500, steampunk: 3500, sakuradusk: 3500, sandstorm: 3500, netrunner: 3500 };
db.exec("CREATE TABLE IF NOT EXISTS theme_purchases (user_id INTEGER NOT NULL, theme TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0, purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, theme))");
// ثيمات أُزيلت: نعيد العملات لمن اشتراها (مرة واحدة لأن السجل يُحذف)
db.transaction(() => {
  for (const p of db.prepare("SELECT user_id, theme, price FROM theme_purchases WHERE theme IN ('arcade','midcrimson')").all()) {
    db.prepare("UPDATE users SET coins = coins + ? WHERE id = ?").run(p.price, p.user_id);
    db.prepare("DELETE FROM theme_purchases WHERE user_id = ? AND theme = ?").run(p.user_id, p.theme);
  }
})();
function themePayload(userId) {
  const owned = isSiteAdmin({ id: userId }) ? Object.keys(THEME_PRICES)
    : db.prepare("SELECT theme FROM theme_purchases WHERE user_id = ?").all(userId).map(r => r.theme);
  return { free: FREE_THEMES, prices: THEME_PRICES, owned, ...userCoinState(userId) };
}
// ----- ترجمة الرسائل -----
// يستخدم Google Cloud Translation إذا ضُبط GOOGLE_TRANSLATE_API_KEY، وإلا الواجهة المجانية غير الرسمية.
const TRANSLATE_LANGS = new Set(["ar","en","ku","ckb","fa","tr","ur","hi","fr","de","es","pt","it","ru","zh-CN","ja","ko","id"]);
const translationCache = new Map(), translationHits = new Map();
// احتياطي مجاني بدون مفتاح: MyMemory (ضع بريدك في MYMEMORY_EMAIL لرفع الحد اليومي)
async function myMemorySegment(text, target) {
  // الحد 500 بايت لكل طلب، فنقسم النص الطويل عند حدود الكلمات
  const chunks = [""];
  for (const word of text.split(/(\s+)/)) {
    for (const piece of word.match(/[\s\S]{1,120}/gu) || []) {
      if (Buffer.byteLength(chunks[chunks.length - 1] + piece) > 480) chunks.push("");
      chunks[chunks.length - 1] += piece;
    }
  }
  let out = "", source;
  for (const chunk of chunks) {
    const [, lead, core, tail] = chunk.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!core) { out += chunk; continue; }
    const params = new URLSearchParams({ q: core, langpair: "Autodetect|" + target });
    if (process.env.MYMEMORY_EMAIL) params.set("de", process.env.MYMEMORY_EMAIL);
    const r = await fetch("https://api.mymemory.translated.net/get?" + params, { signal: AbortSignal.timeout(8000) });
    const data = await r.json();
    const translated = data.responseData?.translatedText || "";
    if (/PLEASE SELECT TWO DISTINCT LANGUAGES/i.test(translated)) { out += chunk; source = target; continue; }
    // رسالة انتهاء الحصة قد تأتي مكان الترجمة، فلا نعرضها للمستخدم
    if (!r.ok || Number(data.responseStatus) !== 200 || !translated || /MYMEMORY WARNING/i.test(translated)) throw new Error("mymemory " + (data.responseStatus || r.status));
    out += lead + translated + tail;
  }
  return { text: out, source };
}
async function translateSegment(text, target) {
  try { return await googleSegment(text, target); }
  catch (e) {
    console.error("[translate] google failed, using MyMemory:", e.message);
    return myMemorySegment(text, target);
  }
}
async function googleSegment(text, target) {
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  const url = key ? "https://translation.googleapis.com/language/translate/v2?key=" + encodeURIComponent(key)
    : "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=" + target;
  const body = key ? new URLSearchParams({ q: text, target, format: "text" }) : new URLSearchParams({ q: text });
  const r = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("translate " + r.status);
  const data = await r.json();
  if (key) { const t = data.data.translations[0]; return { text: t.translatedText, source: t.detectedSourceLanguage }; }
  return { text: data[0].map(x => x[0]).join(""), source: data[2] };
}
// نترجم النص فقط: رموز الإيموجي والملصقات والروابط تبقى كما هي
async function translateBody(body, target) {
  const parts = body.replace(/<s:[^>\s]+>/g, "").split(/(<:[^:\n]+:[^>\s]+>|https?:\/\/\S+)/g);
  const todo = parts.map((p, i) => i).filter(i => i % 2 === 0 && /\p{L}/u.test(parts[i]));
  if (!todo.length || todo.length > 10) return { same: true };
  let changed = false;
  for (const i of todo) {
    const [, lead, core, tail] = parts[i].match(/^(\s*)([\s\S]*?)(\s*)$/);
    const out = await translateSegment(core, target);
    if (out.source !== target && out.text.trim() !== core) changed = true;
    parts[i] = lead + out.text + tail;
  }
  return changed ? { text: parts.join("").trim() } : { same: true };
}
app.post("/api/translate", auth, async (req, res) => {
  const { messageId, group, target } = req.body || {};
  if (!TRANSLATE_LANGS.has(target)) return res.status(400).json({ error: "لغة غير مدعومة." });
  const id = Number(messageId);
  const row = group
    ? db.prepare("SELECT m.body FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id WHERE m.id=? AND gm.user_id=?").get(id, req.user.id)
    : db.prepare("SELECT body FROM messages WHERE id=? AND (sender_id=? OR receiver_id=?)").get(id, req.user.id, req.user.id);
  if (!row) return res.status(404).json({ error: "الرسالة غير موجودة." });
  const body = String(row.body || "").slice(0, 4000), cacheKey = target + "\n" + body;
  if (translationCache.has(cacheKey)) return res.json(translationCache.get(cacheKey));
  const now = Date.now(), recent = (translationHits.get(req.user.id) || []).filter(t => now - t < 60000);
  if (recent.length >= 60) return res.status(429).json({ error: "طلبات ترجمة كثيرة، انتظر دقيقة." });
  translationHits.set(req.user.id, [...recent, now]);
  try {
    const result = await translateBody(body, target);
    if (translationCache.size >= 2000) translationCache.delete(translationCache.keys().next().value);
    translationCache.set(cacheKey, result);
    res.json(result);
  } catch (e) {
    console.error("[translate]", e.message);
    res.status(502).json({ error: "خدمة الترجمة غير متاحة حالياً." });
  }
});

// ----- الألعاب: كل لعبة تمنح إطاراً مميزاً عند الفوز (يغيّره المشرف من Ctrl + M) -----
const GAME_FRAME_DIR = path.join(DATA_DIR, "game_frames");
fs.mkdirSync(GAME_FRAME_DIR, { recursive: true });
app.use("/game-frames", express.static(GAME_FRAME_DIR));
// minSeconds: أقل وقت معقول للفوز (حماية بسيطة من إرسال الفوز مباشرة)
const GAMES = {
  memory: { name: "Memory", minSeconds: 6, colors: ["#7c3aed", "#67e8f9"], top: "gem", side: "star" },
  snake:  { name: "Snake", minSeconds: 8, colors: ["#15803d", "#bef264"], top: "flower", side: "leaf" },
  xo:     { name: "XO", minSeconds: 2, colors: ["#2563eb", "#f9a8d4"], top: "heart", side: "wing" },
  g2048:  { name: "2048", minSeconds: 20, colors: ["#b45309", "#fde68a"], top: "crown", side: "leaf" },
  mole:   { name: "Whack-a-mole", minSeconds: 25, colors: ["#b91c1c", "#fdba74"], top: "crown", side: "flame" },
  simon:  { name: "Simon", minSeconds: 8, colors: ["#c026d3", "#5eead4"], top: "star", side: "gem" },
  mines:  { name: "Minesweeper", minSeconds: 4, colors: ["#334155", "#7dd3fc"], top: "gem", side: "wing" },
  flappy: { name: "Flappy", minSeconds: 12, colors: ["#0284c7", "#f0f9ff"], top: "star", side: "wing" },
  math:   { name: "Math", minSeconds: 10, colors: ["#be185d", "#fbcfe8"], top: "flower", side: "flower" }
};
// الأشكال مرسومة حول (0,0) ورأسها للأعلى (خارج الحلقة)
function frameShape(kind) {
  const star = r => Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, d = i % 2 ? r * .45 : r; return `${(d * Math.sin(a)).toFixed(1)},${(-d * Math.cos(a)).toFixed(1)}`; }).join(" ");
  switch (kind) {
    case "gem": return `<path d="M0-10 8-2 0 10-8-2Z"/><path d="M0-10 3-2 0 10-3-2Z" fill="#fff" opacity=".55" stroke="none"/>`;
    case "star": return `<polygon points="${star(9)}"/>`;
    case "heart": return `<path d="M0 8C-14-2-7-12 0-5 7-12 14-2 0 8Z"/>`;
    case "crown": return `<path d="M-13 5-15-9-6-2 0-12 6-2 15-9 13 5Z"/><circle cy="0" r="2.500" fill="#fff" stroke="none"/>`;
    case "leaf": return `<path d="M-2 4Q-16 1-17-9-6-9-2 4ZM2 4Q16 1 17-9 6-9 2 4Z"/>`;
    case "flame": return `<path d="M-10 5Q-14-4-6-12-6-3-1-4-2-11 4-15 3-6 9-5L11-10Q16 1 9 5Z"/>`;
    case "wing": return `<path d="M-1 3Q-8-12-21-10-17-6-20-4-14-3-16 1-9 0-10 4ZM1 3Q8-12 21-10 17-6 20-4 14-3 16 1 9 0 10 4Z"/>`;
    default: return [0, 72, 144, 216, 288].map(a => `<ellipse cy="-5" rx="3.800" ry="5" transform="rotate(${a})"/>`).join("") + `<circle r="2.800" fill="#fde047"/>`;
  }
}
function gameFrameSvg({ colors: [a, b], top, side }) {
  const at = (deg, kind, scale) => {
    const r = deg * Math.PI / 180;
    return `<g transform="translate(${(64 + 51 * Math.sin(r)).toFixed(1)} ${(64 - 51 * Math.cos(r)).toFixed(1)}) rotate(${deg}) scale(${scale})" fill="url(#g)" stroke="${a}" stroke-width="1.300" stroke-linejoin="round">${frameShape(kind)}</g>`;
  };
  const dots = [30, 60, 150, 210, 300, 330].map(d => { const r = d * Math.PI / 180; return `<circle cx="${(64 + 59 * Math.sin(r)).toFixed(1)}" cy="${(64 - 59 * Math.cos(r)).toFixed(1)}" r="1.500" fill="${b}"/>`; }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
<circle cx="64" cy="64" r="53" fill="none" stroke="${b}" stroke-width="11" opacity=".18"/><circle cx="64" cy="64" r="51.500" fill="none" stroke="url(#g)" stroke-width="6.500"/><circle cx="64" cy="64" r="49" fill="none" stroke="#fff" stroke-width=".800" opacity=".6"/>${dots}${at(90, side, 1.05)}${at(270, side, 1.05)}${at(135, side, .85)}${at(225, side, .85)}${at(180, "gem", 1.1)}${at(0, top, 1.1)}</svg>`;
}
for (const [id, g] of Object.entries(GAMES)) {
  const key = "game-" + id, url = "/game-frames/" + key + ".svg";
  fs.writeFileSync(path.join(GAME_FRAME_DIR, key + ".svg"), gameFrameSvg(g));
  if (!decorationExists(key)) db.prepare("INSERT INTO site_decorations(deco_key,name,url,game_only) VALUES(?,?,?,1)").run(key, g.name + " champion", url);
}
function gameReward(id) {
  const chosen = db.prepare("SELECT deco_key FROM game_rewards WHERE game = ?").get(id)?.deco_key;
  const key = chosen && decorationExists(chosen) ? chosen : "game-" + id;
  return db.prepare("SELECT deco_key AS key, name, url, frame_scale AS scale FROM site_decorations WHERE deco_key = ?").get(key) || null;
}
function gamesPayload(userId) {
  return { games: Object.keys(GAMES).map(id => {
    const reward = gameReward(id);
    const won = !!reward && !!db.prepare("SELECT 1 FROM game_wins WHERE user_id = ? AND game = ? AND deco_key = ?").get(userId, id, reward.key);
    return { id, reward, won };
  }) };
}
const gameStarts = new Map();
app.get("/api/games", auth, (req, res) => res.json(gamesPayload(req.user.id)));
app.post("/api/games/:id/start", auth, (req, res) => {
  if (!Object.hasOwn(GAMES, req.params.id)) return res.status(404).json({ error: "Unknown game." });
  gameStarts.set(req.user.id + ":" + req.params.id, Date.now());
  res.json({ ok: true });
});
app.post("/api/games/:id/win", auth, (req, res) => {
  const id = req.params.id, slot = req.user.id + ":" + id;
  if (!Object.hasOwn(GAMES, id)) return res.status(404).json({ error: "Unknown game." });
  const started = gameStarts.get(slot);
  if (!started || Date.now() - started < GAMES[id].minSeconds * 1000) return res.status(400).json({ error: "This win couldn’t be verified. Play the game again." });
  gameStarts.delete(slot);
  const reward = gameReward(id);
  if (!reward) return res.status(400).json({ error: "No reward frame for this game." });
  const fresh = db.prepare("INSERT OR IGNORE INTO game_wins(user_id,game,deco_key) VALUES(?,?,?)").run(req.user.id, id, reward.key).changes > 0;
  if (fresh) { // عند أول فوز فقط يُلبس الإطار تلقائياً
    db.prepare("UPDATE users SET avatar_decoration = ? WHERE id = ?").run(reward.key, req.user.id);
    io.emit("user-updated", safeUser(db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id)));
    io.to("user:" + req.user.id).emit("site-assets-updated");
  }
  res.json({ ok: true, fresh, reward, ...gamesPayload(req.user.id) });
});
// المشرف: اختيار إطار موجود مقفل أو رفع صورة إطار جديدة لأي لعبة
function adminGamesPayload(userId) {
  return { ...gamesPayload(userId), frames: db.prepare("SELECT deco_key AS key, name FROM site_decorations WHERE achievement_only = 1 OR shop_only = 1 OR game_only = 1 ORDER BY id").all() };
}
app.get("/api/admin/games", auth, adminOnly, (req, res) => res.json(adminGamesPayload(req.user.id)));
app.post("/api/admin/games/:id/frame", auth, adminOnly, siteUploader(GAME_FRAME_DIR, 8, 1), (req, res) => {
  const id = req.params.id, file = (req.files || [])[0];
  if (!Object.hasOwn(GAMES, id)) { discardFiles(req.files); return res.status(404).json({ error: "Unknown game." }); }
  let key = String(req.body?.decoKey || "");
  if (file) {
    key = "game-" + id + "-" + crypto.randomUUID().slice(0, 8);
    db.prepare("INSERT INTO site_decorations(deco_key,name,url,game_only) VALUES(?,?,?,1)").run(key, siteName(path.parse(file.originalname).name, GAMES[id].name), "/game-frames/" + file.filename);
  } else if (!decorationIsLocked(key)) return res.status(400).json({ error: "Choose a frame or upload an image." });
  db.prepare("INSERT INTO game_rewards(game,deco_key) VALUES(?,?) ON CONFLICT(game) DO UPDATE SET deco_key = excluded.deco_key").run(id, key);
  io.emit("site-assets-updated");
  res.json({ ok: true, ...adminGamesPayload(req.user.id) });
});

// ----- إطارات البروفايل -----
const PROFILE_FRAMES = ["", "royal", "sakura", "neon", "hearts", "galaxy", "fox", "octopus", "phoenix", "wisteria", "ice", "angel", "rose", "cat", "mushroom", "moon", "tiger", "snowtiger", "ocean", "bunny"];
try { db.exec("ALTER TABLE users ADD COLUMN profile_frame TEXT DEFAULT NULL;"); } catch (e) {}
// كل الإطارات دفعة واحدة، حتى يظهر الإطار فوراً عند فتح البروفايل
app.get("/api/profile-frames", auth, (req, res) => {
  const rows = db.prepare("SELECT id, profile_frame AS frame FROM users WHERE profile_frame IS NOT NULL").all();
  res.json({ frames: Object.fromEntries(rows.map(r => [r.id, r.frame])) });
});
app.get("/api/profile-frame/:userId", auth, (req, res) => {
  res.json({ frame: db.prepare("SELECT profile_frame AS frame FROM users WHERE id = ?").get(Number(req.params.userId))?.frame || "" });
});
app.post("/api/profile-frame", auth, (req, res) => {
  const frame = String(req.body?.frame ?? "");
  if (!PROFILE_FRAMES.includes(frame)) return res.status(400).json({ error: "إطار غير معروف." });
  if (frame.startsWith("spin-") && !userMayUseDecoration(req.user.id, frame)) return res.status(403).json({ error: "This frame can only be won from Spin." });
  db.prepare("UPDATE users SET profile_frame = ? WHERE id = ?").run(frame || null, req.user.id);
  io.emit("profile-frame", { userId: req.user.id, frame });
  res.json({ ok: true, frame });
});

app.get("/api/themes", auth, (req, res) => res.json(themePayload(req.user.id)));
app.post("/api/themes/:theme/buy", auth, (req, res) => {
  const theme = req.params.theme;
  if (!Object.prototype.hasOwnProperty.call(THEME_PRICES, theme)) return res.status(404).json({ error: "This theme is not for sale." });
  if (themePayload(req.user.id).owned.includes(theme)) return res.status(400).json({ error: "You already own this theme." });
  const price = THEME_PRICES[theme];
  let paid = false;
  db.transaction(() => {
    paid = db.prepare("UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?").run(price, req.user.id, price).changes > 0;
    if (paid) db.prepare("INSERT INTO theme_purchases(user_id,theme,price) VALUES(?,?,?)").run(req.user.id, theme, price);
  })();
  if (!paid) return res.status(400).json({ error: "You don’t have enough coins." });
  io.to("user:" + req.user.id).emit("coins-updated", { ...userCoinState(req.user.id), earned: 0 });
  io.to("user:" + req.user.id).emit("themes-updated");
  res.json({ ok: true, ...themePayload(req.user.id) });
});

app.get("/api/shop", auth, (req, res) => res.json(shopPayload(req.user.id)));

app.post("/api/shop/:id/buy", auth, (req, res) => {
  const id = Number(req.params.id);
  const item = db.prepare("SELECT * FROM shop_items WHERE id = ?").get(id);
  if (!item) return res.status(404).json({ error: "This item is no longer available in the shop." });
  if (isSiteAdmin(req.user)) return res.json({ ok: true, ...shopPayload(req.user.id) }); // المشرفون: الإطارات مجانية، لا خصم ولا تسجيل شراء
  let err = null;
  db.transaction(() => {
    if (db.prepare("SELECT 1 FROM shop_purchases WHERE user_id = ? AND item_id = ?").get(req.user.id, id)) { err = [400, "You already own this frame."]; return; }
    // الخصم مشروط برصيد كافٍ داخل نفس الاستعلام فلا يمكن أن يصبح الرصيد سالباً
    const r = db.prepare("UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?").run(item.price, req.user.id, item.price);
    if (!r.changes) { err = [400, "You don’t have enough coins."]; return; }
    db.prepare("INSERT INTO shop_purchases(user_id,item_id,price) VALUES(?,?,?)").run(req.user.id, id, item.price);
  })();
  if (err) return res.status(err[0]).json({ error: err[1] });
  io.to("user:" + req.user.id).emit("coins-updated", { ...userCoinState(req.user.id), earned: 0 });
  io.to("user:" + req.user.id).emit("site-assets-updated"); // الإطار المشترى يظهر في منتقي الإطارات
  res.json({ ok: true, ...shopPayload(req.user.id) });
});

// تجهيز إطار مشترى كإطار للصورة الشخصية (أو إزالته بإرسال equip:false)
app.post("/api/shop/:id/equip", auth, (req, res) => {
  const id = Number(req.params.id);
  const item = db.prepare("SELECT * FROM shop_items WHERE id = ?").get(id);
  if (!item) return res.status(404).json({ error: "هذا العنصر لم يعد متوفراً." });
  if (!userMayUseDecoration(req.user.id, item.deco_key)) return res.status(403).json({ error: "Buy this frame first." });
  const equip = !(req.body && req.body.equip === false);
  const cur = db.prepare("SELECT avatar_decoration FROM users WHERE id = ?").get(req.user.id);
  const next = equip ? item.deco_key : (cur && cur.avatar_decoration === item.deco_key ? null : (cur && cur.avatar_decoration) || null);
  db.prepare("UPDATE users SET avatar_decoration = ? WHERE id = ?").run(next, req.user.id);
  const safe = safeUser(db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(req.user.id));
  io.emit("user-updated", safe);
  res.json({ ok: true, user: safe, ...shopPayload(req.user.id) });
});

// ----- إدارة المتجر (المشرفون فقط — القائمة المخفية Ctrl + M) -----
app.get("/api/admin/shop", auth, adminOnly, (req, res) => res.json({ ...shopPayload(req.user.id), settings: coinSettings() }));

app.post("/api/admin/shop", auth, adminOnly, siteUploader(SHOP_FRAME_DIR, 8, 1), (req, res) => {
  const file = (req.files || [])[0];
  const name = siteName(req.body.name, file ? path.parse(file.originalname).name : "frame");
  const price = intField(req.body.price, 0, 1000000);
  if (!file) return res.status(400).json({ error: "Upload a frame image (PNG / GIF / WebP)." });
  if (price === null) { discardFiles(req.files); return res.status(400).json({ error: "اكتب سعراً صحيحاً (رقم من 0 إلى 1,000,000)." }); }
  try {
    const key = "shop_" + crypto.randomBytes(6).toString("hex");
    const url = "/shop-frames/" + file.filename;
    db.transaction(() => {
      db.prepare("INSERT INTO site_decorations(deco_key,name,url,file_path,shop_only) VALUES(?,?,?,?,1)").run(key, name, url, file.filename);
      db.prepare("INSERT INTO shop_items(deco_key,name,price,url,file_path) VALUES(?,?,?,?,?)").run(key, name, price, url, file.filename);
    })();
  } catch (e) { discardFiles(req.files); console.error("shop add:", e); return res.status(500).json({ error: "Couldn’t add the frame to the shop." }); }
  emitShopChanged();
  res.json({ ok: true, ...shopPayload(req.user.id), settings: coinSettings() });
});

app.patch("/api/admin/shop/:id(\\d+)", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const item = db.prepare("SELECT * FROM shop_items WHERE id = ?").get(id);
  if (!item) return res.status(404).json({ error: "العنصر غير موجود." });
  let name = item.name, price = item.price;
  if (req.body.name !== undefined) name = siteName(req.body.name, item.name);
  if (req.body.price !== undefined) { price = intField(req.body.price, 0, 1000000); if (price === null) return res.status(400).json({ error: "سعر غير صالح." }); }
  const scale = req.body.scale;
  if (scale !== undefined && scale !== null && !(typeof scale === "number" && scale >= 0.8 && scale <= 1.6)) return res.status(400).json({ error: "حجم الإطار يجب أن يكون بين 80% و 160%." });
  db.transaction(() => {
    if (scale !== undefined) db.prepare("UPDATE site_decorations SET frame_scale = ? WHERE deco_key = ?").run(scale, item.deco_key);
    db.prepare("UPDATE shop_items SET name = ?, price = ? WHERE id = ?").run(name, price, id);
    db.prepare("UPDATE site_decorations SET name = ? WHERE deco_key = ?").run(name, item.deco_key);
  })();
  emitShopChanged();
  res.json({ ok: true, ...shopPayload(req.user.id), settings: coinSettings() });
});

app.delete("/api/admin/shop/:id(\\d+)", auth, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const item = db.prepare("SELECT * FROM shop_items WHERE id = ?").get(id);
  if (!item) return res.status(404).json({ error: "العنصر غير موجود." });
  let affected = [];
  try {
    db.transaction(() => {
      affected = db.prepare("SELECT id FROM users WHERE avatar_decoration = ?").all(item.deco_key).map(u => u.id);
      db.prepare("UPDATE users SET avatar_decoration = NULL WHERE avatar_decoration = ?").run(item.deco_key);
      db.prepare("DELETE FROM shop_purchases WHERE item_id = ?").run(id);
      db.prepare("DELETE FROM shop_items WHERE id = ?").run(id);
      db.prepare("DELETE FROM site_decorations WHERE deco_key = ?").run(item.deco_key);
    })();
  } catch (e) { console.error("shop delete:", e); return res.status(500).json({ error: "Couldn’t delete the item." }); }
  if (item.file_path) { try { fs.unlinkSync(path.join(SHOP_FRAME_DIR, path.basename(item.file_path))); } catch (e) { if (e.code !== "ENOENT") console.error("shop cleanup:", e); } }
  for (const uid of affected) {
    const row = db.prepare("SELECT id, username, display_name, avatar_url, banner_url, card_banner_url, bio, status, name_color, name_font, avatar_decoration, theme_color1, theme_color2, badges, created_at FROM users WHERE id = ?").get(uid);
    if (row) io.emit("user-updated", safeUser(row));
  }
  emitShopChanged();
  res.json({ ok: true, ...shopPayload(req.user.id), settings: coinSettings() });
});

// ربح العملات من الرسائل: كل [msgsPerReward] رسالة = [reward] عملة
app.put("/api/admin/coin-settings", auth, adminOnly, (req, res) => {
  const per = intField(req.body && req.body.msgsPerReward, 1, 100000);
  const reward = intField(req.body && req.body.reward, 0, 100000);
  if (per === null) return res.status(400).json({ error: "عدد الرسائل يجب أن يكون رقماً من 1 إلى 100,000." });
  if (reward === null) return res.status(400).json({ error: "The number of coins must be from 0 to 100,000." });
  db.transaction(() => {
    const up = db.prepare("INSERT INTO site_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
    up.run("coin_msgs_per_reward", String(per));
    up.run("coin_reward", String(reward));
  })();
  io.emit("shop-updated");
  for (const [uid] of [...io.sockets.adapter.rooms].filter(([k]) => k.startsWith("user:")).map(([k]) => [Number(k.slice(5))])) {
    if (uid) io.to("user:" + uid).emit("coins-updated", { ...userCoinState(uid), earned: 0 });
  }
  res.json({ ok: true, ...shopPayload(req.user.id), settings: coinSettings() });
});

// إعطاء عملات لحساب معيّن بالاسم (Ctrl + M)
app.post("/api/admin/give-coins", auth, adminOnly, (req, res) => {
  const username = String((req.body && req.body.username) || "").trim().replace(/^@/, "");
  const amount = intField(req.body && req.body.amount, 1, 1000000);
  if (!username) return res.status(400).json({ error: "اكتب اسم الحساب." });
  if (amount === null) return res.status(400).json({ error: "The number of coins must be from 1 to 1,000,000." });
  const target = db.prepare("SELECT id, username, display_name FROM users WHERE lower(username) = lower(?)").get(username);
  if (!target) return res.status(404).json({ error: "لا يوجد حساب بهذا الاسم." });
  db.prepare("UPDATE users SET coins = coins + ? WHERE id = ?").run(amount, target.id);
  const state = userCoinState(target.id);
  io.to("user:" + target.id).emit("coins-updated", { ...state, earned: 0 });
  res.json({ ok: true, username: target.username, displayName: target.display_name, given: amount, coins: state.coins });
});

// ---------- المجموعات ----------
const groupEmojiUpload = multer({
 storage: multer.diskStorage({ destination: (_r,_f,cb)=>cb(null,GROUP_EMOJI_DIR), filename: (_r,f,cb)=>cb(null,crypto.randomUUID()+path.extname(f.originalname||'.png').toLowerCase()) }),
 limits: { fileSize: 2 * 1024 * 1024 },
 fileFilter: (_r,f,cb)=>cb(null,/^image\/(png|jpeg|gif|webp)$/.test(f.mimetype))
});
const groupAvatarUpload = multer({
 storage: multer.diskStorage({ destination: (_r,_f,cb)=>cb(null,GROUP_AVATAR_DIR), filename: (_r,f,cb)=>cb(null,crypto.randomUUID()+({'image/png':'.png','image/jpeg':'.jpg','image/gif':'.gif','image/webp':'.webp'}[f.mimetype]||'.png')) }),
 limits: { fileSize: 5 * 1024 * 1024 },
 fileFilter: (_r,f,cb)=>cb(null,/^image\/(png|jpeg|gif|webp)$/.test(f.mimetype))
});
function removeGroupAvatarFile(avatarUrl) {
 if(!avatarUrl||!String(avatarUrl).startsWith('/group-avatars/'))return;
 try{fs.unlinkSync(path.join(GROUP_AVATAR_DIR,path.basename(avatarUrl)));}catch(e){if(e.code!=='ENOENT')console.error('group avatar cleanup:',e);}
}
// Group emojis travel inside message text as <:name:/api/groups/GID/emojis/EID>.
// A user may only send tokens of emojis that belong to groups they are a member of.
const GROUP_EMOJI_TOKEN_RE=/\/api\/groups\/(\d+)\/emojis\/(\d+)>/g;
const STICKER_TOKEN_RE=/<s:([^>\s]{1,500})>/g;
const STICKER_TOKEN_MAX=20;
// ملصقات داخل نص الرسالة تُرسل كـ <s:URL> (يمكن خلطها مع النص والإيموجي وإرسال عدة ملصقات معاً).
function checkStickerTokens(body,userId){
 let n=0;
 for(const m of String(body||'').matchAll(STICKER_TOKEN_RE)){
  if(++n>STICKER_TOKEN_MAX)return 'الحد الأقصى '+STICKER_TOKEN_MAX+' ملصقاً في الرسالة الواحدة.';
  const url=m[1];
  if(url.startsWith('/group-stickers/')){
   const row=db.prepare('SELECT group_id FROM group_stickers WHERE file_path=?').get(url);
   if(!row)return 'أحد الملصقات المستخدمة لم يعد موجوداً.';
   if(!isGroupMember(row.group_id,userId))return 'لا يمكنك استخدام ملصق من مجموعة لست عضواً فيها.';
  }else if(!db.prepare('SELECT 1 FROM site_stickers WHERE url=?').get(url))return 'أحد الملصقات المستخدمة لم يعد موجوداً.';
 }
 return null;
}
function checkGroupEmojiTokens(body,userId){
 { const stErr=checkStickerTokens(body,userId); if(stErr)return stErr; }
 // ملصق مجموعة يُرسل كرابط كامل في نص الرسالة: يجب أن يكون المرسل عضواً في المجموعة المالكة للملصق.
 const st=String(body||'').trim().match(/^\/group-stickers\/([\w.-]+)$/);
 if(st){
  const row=db.prepare('SELECT group_id FROM group_stickers WHERE file_path=?').get('/group-stickers/'+st[1]);
  if(!row)return 'هذا الملصق لم يعد موجوداً.';
  if(!isGroupMember(row.group_id,userId))return 'لا يمكنك استخدام ملصق من مجموعة لست عضواً فيها.';
 }
 for(const m of String(body||'').matchAll(GROUP_EMOJI_TOKEN_RE)){
  const gid=Number(m[1]),eid=Number(m[2]);
  if(!db.prepare('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?').get(gid,userId))return 'لا يمكنك استخدام إيموجي من مجموعة لست عضواً فيها.';
  if(!db.prepare('SELECT 1 FROM group_emojis WHERE id=? AND group_id=?').get(eid,gid))return 'أحد الإيموجيات المستخدمة لم يعد موجوداً.';
 }
 return null;
}
// Members always see their group's emojis. Others see one only if it appears (message or reaction) in a private chat or group they belong to.
function canViewGroupEmoji(groupId,emojiId,userId){
 if(db.prepare('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?').get(groupId,userId))return true;
 const needle='/api/groups/'+groupId+'/emojis/'+emojiId+'>';
 const url='/api/groups/'+groupId+'/emojis/'+emojiId;
 return !!(db.prepare('SELECT 1 FROM messages WHERE (sender_id=? OR receiver_id=?) AND instr(body,?)>0 LIMIT 1').get(userId,userId,needle)
  || db.prepare('SELECT 1 FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id WHERE gm.user_id=? AND instr(m.body,?)>0 LIMIT 1').get(userId,needle)
  || db.prepare('SELECT 1 FROM message_reactions r JOIN messages m ON m.id=r.message_id WHERE r.emoji=? AND (m.sender_id=? OR m.receiver_id=?) LIMIT 1').get(url,userId,userId)
  || db.prepare('SELECT 1 FROM group_message_reactions r JOIN group_messages m ON m.id=r.message_id JOIN group_members gm ON gm.group_id=m.group_id WHERE r.emoji=? AND gm.user_id=? LIMIT 1').get(url,userId));
}
function isGroupMember(groupId,userId) { return !!db.prepare('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?').get(groupId,userId); }
function groupPayload(groupId) {
 const g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(groupId); if(!g) return null;
 const members=db.prepare('SELECT u.id,u.username,u.display_name,u.avatar_url,u.banner_url,u.card_banner_url,u.bio,u.status,u.name_color,u.name_font,u.avatar_decoration, u.theme_color1, u.theme_color2, u.badges, u.created_at FROM group_members gm JOIN users u ON u.id=gm.user_id WHERE gm.group_id=? ORDER BY gm.joined_at').all(groupId).map(u=>({isBot:u.id===botId(),id:u.id,username:u.username,displayName:u.display_name,avatarUrl:u.avatar_url,bannerUrl:u.banner_url||null,cardBannerUrl:u.card_banner_url||null,bio:u.bio||'',status:u.status||'',nameColor:u.name_color||null,nameFont:u.name_font||null,avatarDecoration:u.avatar_decoration||null,themeColor1:u.theme_color1||null,themeColor2:u.theme_color2||null,badges:parseBadges(u.badges),createdAt:u.created_at||null}));
 const emojis=db.prepare("SELECT id,name,('/api/groups/' || group_id || '/emojis/' || id) AS url FROM group_emojis WHERE group_id=? ORDER BY id").all(groupId);
 const stickers=db.prepare("SELECT id,name,file_path AS url FROM group_stickers WHERE group_id=? ORDER BY id").all(groupId);
 return {id:g.id,name:g.name,ownerId:g.owner_id,avatarUrl:g.avatar_url||null,inviteCode:g.invite_code,members,emojis,stickers};
}
app.get('/api/groups',auth,(req,res)=>{
 const ids=db.prepare('SELECT group_id FROM group_members WHERE user_id=? ORDER BY joined_at DESC').all(req.user.id);
 const lastMsg=db.prepare('SELECT MAX(id) AS id FROM group_messages WHERE group_id=?');
 res.json({groups:ids.map(x=>({...groupPayload(x.group_id),lastMessageId:lastMsg.get(x.group_id).id||0}))});
});
app.post('/api/groups',auth,(req,res)=>{
 const name=String(req.body.name||'').trim().slice(0,40); if(name.length<2) return res.status(400).json({error:'اسم المجموعة يجب أن يكون حرفين على الأقل.'});
 const tx=db.transaction(()=>{const r=db.prepare('INSERT INTO chat_groups(name,owner_id,invite_code) VALUES(?,?,?)').run(name,req.user.id,newInviteCode());db.prepare('INSERT INTO group_members(group_id,user_id) VALUES(?,?)').run(r.lastInsertRowid,req.user.id);return Number(r.lastInsertRowid);});
 const id=tx(), group=groupPayload(id); io.to('user:'+req.user.id).socketsJoin('group:'+id); socketGroupEmit(id,'group-updated',group); res.json({group});
});
// Owner-only group administration: rename, remove members, or delete the group.
app.patch('/api/groups/:id',auth,(req,res)=>{
 const id=Number(req.params.id),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 if(!g)return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه تغيير اسمها.'});
 const name=String(req.body.name||'').trim().slice(0,40);
 if(name.length<2)return res.status(400).json({error:'اسم المجموعة يجب أن يكون حرفين على الأقل.'});
 db.prepare('UPDATE chat_groups SET name=? WHERE id=?').run(name,id);
 const group=groupPayload(id);socketGroupEmit(id,'group-updated',group);res.json({group});
});
// Owner-only group picture: upload/replace (POST) or remove (DELETE).
app.post('/api/groups/:id/avatar',auth,(req,res)=>{
 groupAvatarUpload.single('avatar')(req,res,err=>{
  const cleanup=()=>{if(req.file){try{fs.unlinkSync(req.file.path);}catch(e){}}};
  if(err){cleanup();return res.status(400).json({error:err.code==='LIMIT_FILE_SIZE'?'حجم الصورة كبير. الحد الأقصى 5 ميجابايت.':'تعذر رفع الصورة.'});}
  const id=Number(req.params.id),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
  if(!g){cleanup();return res.status(404).json({error:'المجموعة غير موجودة.'});}
  if(Number(g.owner_id)!==Number(req.user.id)){cleanup();return res.status(403).json({error:'صاحب المجموعة فقط يمكنه تغيير صورتها.'});}
  if(!req.file)return res.status(400).json({error:'اختر صورة بصيغة PNG أو JPG أو GIF أو WebP.'});
  db.prepare('UPDATE chat_groups SET avatar_url=? WHERE id=?').run('/group-avatars/'+req.file.filename,id);
  removeGroupAvatarFile(g.avatar_url);
  const group=groupPayload(id);socketGroupEmit(id,'group-updated',group);res.json({group});
 });
});
app.delete('/api/groups/:id/avatar',auth,(req,res)=>{
 const id=Number(req.params.id),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 if(!g)return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه إزالة صورتها.'});
 db.prepare('UPDATE chat_groups SET avatar_url=NULL WHERE id=?').run(id);
 removeGroupAvatarFile(g.avatar_url);
 const group=groupPayload(id);socketGroupEmit(id,'group-updated',group);res.json({group});
});
app.delete('/api/groups/:id/members/:userId',auth,(req,res)=>{
 const id=Number(req.params.id),userId=Number(req.params.userId),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 if(!g)return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه طرد الأعضاء.'});
 if(userId===Number(g.owner_id))return res.status(400).json({error:'لا يمكن لصاحب المجموعة طرد نفسه. يمكنك حذف المجموعة بدلاً من ذلك.'});
 if(!isGroupMember(id,userId))return res.status(404).json({error:'هذا المستخدم ليس عضواً في المجموعة.'});
 db.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').run(id,userId);
 db.prepare('INSERT OR IGNORE INTO group_bans(group_id,user_id) VALUES(?,?)').run(id,userId);
 for(const sock of io.sockets.sockets.values())if(sock.user?.id===userId)sock.leave('group:'+id);
 io.to('user:'+userId).emit('group-removed',{groupId:id,reason:'تمت إزالتك من المجموعة.'});
 const group=groupPayload(id);socketGroupEmit(id,'group-updated',group);res.json({group});
});
app.post('/api/groups/:id/leave',auth,(req,res)=>{
 const id=Number(req.params.id),uid=Number(req.user.id),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 if(!g||!isGroupMember(id,uid))return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)===uid)return res.status(400).json({error:'صاحب المجموعة لا يمكنه مغادرتها. يمكنك حذف المجموعة بدلاً من ذلك.'});
 db.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').run(id,uid);
 for(const sock of io.sockets.sockets.values())if(sock.user?.id===uid)sock.leave('group:'+id);
 io.to('user:'+uid).emit('group-removed',{groupId:id});
 const group=groupPayload(id);socketGroupEmit(id,'group-updated',group);
 res.json({success:true,groupId:id});
});
app.delete('/api/groups/:id',auth,(req,res)=>{
 const id=Number(req.params.id),g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 if(!g)return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه حذفها.'});
 const emojiFiles=db.prepare('SELECT file_path FROM group_emojis WHERE group_id=?').all(id);
 const stickerFiles=db.prepare('SELECT file_path FROM group_stickers WHERE group_id=?').all(id);
 const attachmentFiles=db.prepare('SELECT a.file_path FROM group_message_attachments a JOIN group_messages m ON m.id=a.message_id WHERE m.group_id=?').all(id);
 io.to('group:'+id).emit('group-removed',{groupId:id,reason:'تم حذف المجموعة من قبل صاحبها.'});
 const tx=db.transaction(()=>{for(const t of ['message_reactions','group_message_reactions'])db.prepare(`DELETE FROM ${t} WHERE emoji LIKE ?`).run('/api/groups/'+id+'/emojis/%');db.prepare('DELETE FROM chat_groups WHERE id=?').run(id);});tx();
 removeGroupAvatarFile(g.avatar_url);
 for(const f of [...emojiFiles,...stickerFiles,...attachmentFiles]){try{fs.unlinkSync(path.join(f.file_path.startsWith('/group-emojis/')?GROUP_EMOJI_DIR:f.file_path.startsWith('/group-stickers/')?GROUP_STICKER_DIR:UPLOAD_DIR,path.basename(f.file_path)));}catch(e){if(e.code!=='ENOENT')console.error('group file cleanup:',e);}}
 for(const sock of io.sockets.sockets.values())sock.leave('group:'+id);
 res.json({success:true,groupId:id});
});

// الدخول لقروب عن طريق الكود أو الاسم (10 محاولات في الدقيقة لمنع التخمين)
const joinAttempts=new Map();
app.post('/api/groups/join',auth,(req,res)=>{
 const uid=Number(req.user.id), now=Date.now();
 const recent=(joinAttempts.get(uid)||[]).filter(t=>now-t<60000);
 if(recent.length>=10) return res.status(429).json({error:'محاولات كثيرة، انتظر دقيقة ثم حاول مرة أخرى.'});
 recent.push(now); joinAttempts.set(uid,recent);
 const query=String(req.body.query||'').trim().slice(0,40);
 if(query.length<2) return res.status(400).json({error:'اكتب اسم القروب أو الكود.'});
 let g=db.prepare('SELECT id FROM chat_groups WHERE invite_code=?').get(query.toUpperCase());
 if(!g){
  const found=db.prepare('SELECT id FROM chat_groups WHERE name=? COLLATE NOCASE LIMIT 2').all(query);
  if(found.length>1) return res.status(409).json({error:'يوجد أكثر من قروب بهذا الاسم، استخدم كود القروب.'});
  g=found[0];
 }
 if(!g) return res.status(404).json({error:'لا يوجد قروب بهذا الاسم أو الكود.'});
 const id=g.id;
 if(db.prepare('SELECT 1 FROM group_bans WHERE group_id=? AND user_id=?').get(id,uid)) return res.status(403).json({error:'تم طردك من هذا القروب، ولا يمكنك العودة إلا إذا أضافك صاحبه.'});
 const added=db.prepare('INSERT OR IGNORE INTO group_members(group_id,user_id) VALUES(?,?)').run(id,uid).changes;
 const group=groupPayload(id); io.to('user:'+uid).socketsJoin('group:'+id);
 if(added) socketGroupEmit(id,'group-updated',group);
 res.json({group});
});
app.post('/api/groups/:id/members',auth,(req,res)=>{
 const id=Number(req.params.id), handle=String(req.body.username||'').trim().replace(/^@/,'').toLowerCase();
 const g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id); if(!g||!isGroupMember(id,req.user.id)) return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(g.owner_id!==req.user.id) return res.status(403).json({error:'إضافة الأعضاء متاحة لصاحب المجموعة فقط.'});
 const user=db.prepare('SELECT id FROM users WHERE username=? COLLATE NOCASE').get(handle); if(!user) return res.status(404).json({error:'لم يتم العثور على المستخدم.'});
 if(isGroupMember(id,user.id)) return res.status(400).json({error:'هذا المستخدم عضو بالفعل.'});
 const isOwnerFriend=db.prepare('SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?').get(req.user.id,user.id);
 if(!isOwnerFriend) return res.status(403).json({error:'يمكنك إضافة أصدقائك فقط إلى المجموعة. أرسل له طلب صداقة أولاً.'});
 db.prepare('DELETE FROM group_bans WHERE group_id=? AND user_id=?').run(id,user.id);
 db.prepare('INSERT INTO group_members(group_id,user_id) VALUES(?,?)').run(id,user.id); const group=groupPayload(id); io.to('user:'+user.id).socketsJoin('group:'+id); socketGroupEmit(id,'group-updated',group); res.json({group});
});
function groupMessageWithDetails(messageId) {
 const m=db.prepare(`SELECT gm.id,gm.group_id AS groupId,gm.sender_id AS senderId,gm.body,gm.reply_to_id AS replyToId,gm.edited,gm.created_at AS createdAt,u.username,u.display_name AS displayName,u.avatar_url AS avatarUrl,u.name_color AS nameColor,u.name_font AS nameFont,u.avatar_decoration AS avatarDecoration,
 rm.body AS replyBody,rm.sender_id AS replySenderId,ru.display_name AS replySenderName,ru.username AS replySenderUsername
 FROM group_messages gm JOIN users u ON u.id=gm.sender_id
 LEFT JOIN group_messages rm ON rm.id=gm.reply_to_id LEFT JOIN users ru ON ru.id=rm.sender_id WHERE gm.id=?`).get(messageId);
 if(!m)return null;
 m.attachments=db.prepare('SELECT file_path AS filePath,file_type AS fileType FROM group_message_attachments WHERE message_id=? ORDER BY id').all(messageId);
 m.reactions=db.prepare(`SELECT emoji,user_id AS userId FROM group_message_reactions WHERE message_id=? ORDER BY id`).all(messageId).reduce((out,r)=>{let x=out.find(v=>v.emoji===r.emoji);if(!x){x={emoji:r.emoji,count:0,userIds:[]};out.push(x);}x.count++;x.userIds.push(r.userId);return out;},[]);
 return m;
}
app.get('/api/groups/:id/messages',auth,(req,res)=>{
 const id=Number(req.params.id); if(!isGroupMember(id,req.user.id)) return res.status(403).json({error:'ليس لديك صلاحية الوصول لهذه المجموعة.'});
 const ids=db.prepare('SELECT id FROM group_messages WHERE group_id=? ORDER BY id DESC LIMIT ?').all(id,pageSize(req)).reverse();
 res.json({messages:ids.map(x=>groupMessageWithDetails(x.id)),more:ids.length===pageSize(req)});
});
app.post('/api/groups/:id/messages',auth,sendCooldown,upload.array('images',10),(req,res)=>{
 const id=Number(req.params.id); if(!isGroupMember(id,req.user.id)) return res.status(403).json({error:'ليس لديك صلاحية الإرسال لهذه المجموعة.'});
 const body=String(req.body.body||'').trim().slice(0,4000), files=req.files||[];
 const replyToId=req.body.replyToId?Number(req.body.replyToId):null;
 if(!body&&!files.length)return res.status(400).json({error:'اكتب رسالة أو أرفق صوراً أو فيديوهات.'});
 { const emojiError=checkGroupEmojiTokens(body,req.user.id); if(emojiError){for(const f of files){try{fs.unlinkSync(f.path);}catch(e){}} return res.status(403).json({error:emojiError});} }
 if(replyToId&&!db.prepare('SELECT 1 FROM group_messages WHERE id=? AND group_id=?').get(replyToId,id))return res.status(400).json({error:'رسالة الرد غير موجودة في هذه المجموعة.'});
 const tx=db.transaction(()=>{
  const r=db.prepare('INSERT INTO group_messages(group_id,sender_id,body,reply_to_id) VALUES(?,?,?,?)').run(id,req.user.id,body,replyToId);
  const messageId=Number(r.lastInsertRowid),ins=db.prepare('INSERT INTO group_message_attachments(message_id,file_path,file_type) VALUES(?,?,?)');
  for(const f of files)ins.run(messageId,'/uploads/'+f.filename,/^video\//i.test(f.mimetype)?'video':'image');
  return messageId;
 });
 const msg=groupMessageWithDetails(tx()); io.to('group:'+id).emit('group-message',msg); onMessageSent(req.user.id); res.json({message:msg});
});
app.put('/api/groups/:id/messages/:messageId',auth,(req,res)=>{
 const groupId=Number(req.params.id),messageId=Number(req.params.messageId);
 if(!isGroupMember(groupId,req.user.id))return res.status(403).json({error:'ليس لديك صلاحية الوصول لهذه المجموعة.'});
 const msg=db.prepare('SELECT * FROM group_messages WHERE id=? AND group_id=?').get(messageId,groupId);
 if(!msg)return res.status(404).json({error:'الرسالة غير موجودة.'});
 if(Number(msg.sender_id)!==Number(req.user.id))return res.status(403).json({error:'لا يمكنك تعديل رسائل الآخرين.'});
 const body=String(req.body.body||'').trim().slice(0,4000);
 { const emojiError=checkGroupEmojiTokens(body,req.user.id); if(emojiError)return res.status(403).json({error:emojiError}); }
  if(!body&&!db.prepare('SELECT 1 FROM group_message_attachments WHERE message_id=?').get(messageId))return res.status(400).json({error:'لا يمكن ترك الرسالة فارغة.'});
 db.prepare('UPDATE group_messages SET body=?,edited=1 WHERE id=?').run(body,messageId);
 const updated=groupMessageWithDetails(messageId);io.to('group:'+groupId).emit('group-message-updated',updated);res.json({message:updated});
});
app.delete('/api/groups/:id/messages/:messageId',auth,(req,res)=>{
 const groupId=Number(req.params.id),messageId=Number(req.params.messageId);
 if(!isGroupMember(groupId,req.user.id))return res.status(403).json({error:'ليس لديك صلاحية الوصول لهذه المجموعة.'});
 const msg=db.prepare('SELECT * FROM group_messages WHERE id=? AND group_id=?').get(messageId,groupId);
 if(!msg)return res.status(404).json({error:'الرسالة غير موجودة.'});
 if(Number(msg.sender_id)!==Number(req.user.id))return res.status(403).json({error:'لا يمكنك حذف رسائل الآخرين.'});
 const files=db.prepare('SELECT file_path FROM group_message_attachments WHERE message_id=?').all(messageId);
 db.prepare('DELETE FROM group_message_attachments WHERE message_id=?').run(messageId);
 db.prepare('DELETE FROM group_messages WHERE id=?').run(messageId);
 for(const f of files){try{fs.unlinkSync(path.join(UPLOAD_DIR,path.basename(f.file_path)));}catch(e){}}
 io.to('group:'+groupId).emit('group-message-deleted',{id:messageId,groupId});res.json({success:true,id:messageId});
});
// أمر /clear: يحذف آخر الرسائل في القروب (لأي عضو أو لعضو محدد). لصاحب القروب ومشرفي الموقع فقط.
// ----- بوت التنظيف: حساب لا يمكن تسجيل الدخول به، يضيفه صاحب القروب -----
function botId(){
 const id=Number(db.prepare("SELECT value FROM site_meta WHERE key='clear_bot_id'").get()?.value||0);
 return id&&db.prepare('SELECT 1 FROM users WHERE id=?').get(id)?id:0;
}
// يُنشأ عند أول إضافة (بعد وجود مستخدمين، فلا يصبح البوت مالك الموقع)
function ensureBot(){
 if(botId())return botId();
 let name='clearbot';
 for(let n=1;db.prepare('SELECT 1 FROM users WHERE username=?').get(name);n++)name='clearbot'+n;
 const id=Number(db.prepare("INSERT INTO users(username,display_name,password_hash,bio) VALUES(?,?,'!',?)").run(name,'🤖 ClearBot','بوت تنظيف الرسائل: /clear 20 أو /clear 20 @username').lastInsertRowid);
 db.prepare("INSERT OR REPLACE INTO site_meta(key,value) VALUES('clear_bot_id',?)").run(String(id));
 return id;
}
function botSay(groupId,body){
 const r=db.prepare('INSERT INTO group_messages(group_id,sender_id,body) VALUES(?,?,?)').run(groupId,botId(),body);
 io.to('group:'+groupId).emit('group-message',groupMessageWithDetails(Number(r.lastInsertRowid)));
}
function setBot(req,res,add){
 const groupId=Number(req.params.id);
 const g=db.prepare('SELECT owner_id FROM chat_groups WHERE id=?').get(groupId);
 if(!g||!isGroupMember(groupId,req.user.id))return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(g.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب القروب فقط يمكنه إضافة البوت أو إزالته.'});
 const id=add?ensureBot():botId();
 if(add&&!isGroupMember(groupId,id)){
  db.prepare('INSERT INTO group_members(group_id,user_id) VALUES(?,?)').run(groupId,id);
  botSay(groupId,'👋 تمت إضافتي! استخدم /clear أو /clear 20 أو /clear 20 @username');
 }else if(!add)db.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').run(groupId,id);
 const group=groupPayload(groupId);socketGroupEmit(groupId,'group-updated',group);res.json({group});
}
app.post('/api/groups/:id/bot',auth,(req,res)=>setBot(req,res,true));
app.delete('/api/groups/:id/bot',auth,(req,res)=>setBot(req,res,false));

app.post('/api/groups/:id/clear',auth,(req,res)=>{
 const groupId=Number(req.params.id);
 const g=db.prepare('SELECT owner_id FROM chat_groups WHERE id=?').get(groupId);
 if(!g||!isGroupMember(groupId,req.user.id))return res.status(403).json({error:'ليس لديك صلاحية الوصول لهذه المجموعة.'});
 if(Number(g.owner_id)!==Number(req.user.id)&&!isSiteAdmin(req.user))return res.status(403).json({error:'أمر /clear لصاحب القروب والمشرفين فقط.'});
 if(!botId()||!isGroupMember(groupId,botId()))return res.status(400).json({error:'أضف ClearBot إلى القروب أولاً من إعدادات المجموعة.'});
 const count=Number(req.body?.count??100);
 if(!Number.isInteger(count)||count<1||count>100)return res.status(400).json({error:'العدد يجب أن يكون من 1 إلى 100.'});
 const username=String(req.body?.username||'').trim().toLowerCase();
 let userId=null;
 if(username){userId=db.prepare('SELECT id FROM users WHERE lower(username)=?').get(username)?.id;if(!userId)return res.status(404).json({error:'لا يوجد مستخدم باسم @'+username});}
 const ids=db.prepare('SELECT id FROM group_messages WHERE group_id=?'+(userId?' AND sender_id=?':'')+' ORDER BY id DESC LIMIT ?').all(...(userId?[groupId,userId,count]:[groupId,count])).map(r=>r.id);
 const files=[];
 db.transaction(()=>{for(const id of ids){
  files.push(...db.prepare('SELECT file_path FROM group_message_attachments WHERE message_id=?').all(id));
  db.prepare('DELETE FROM group_message_attachments WHERE message_id=?').run(id);
  db.prepare('DELETE FROM group_messages WHERE id=?').run(id);
 }})();
 for(const f of files){try{fs.unlinkSync(path.join(UPLOAD_DIR,path.basename(f.file_path)));}catch(e){}}
 io.to('group:'+groupId).emit('group-messages-cleared',{ids,groupId});
 botSay(groupId,'🧹 تم حذف '+ids.length+' رسالة.');
 res.json({success:true,deleted:ids.length});
});

// الرياكشن المسموح: إيموجيات الموقع، وإيموجيات أي قروب أنت عضو فيه (في أي قروب أو دردشة خاصة).
// القيمة المخزنة: الحرف نفسه للإيموجي النصي، أو رابط الصورة (فلا تتأثر بتغيير الاسم).
function isReactionEmoji(value, userId) {
  let hit = value.match(/^\/site-emojis\/([\w.-]+)$/);
  if (hit) return db.prepare("SELECT file_path FROM site_emojis WHERE file_path IS NOT NULL").all().some(e => path.basename(e.file_path) === hit[1]);
  hit = value.match(/^\/api\/groups\/(\d+)\/emojis\/(\d+)$/);
  if (hit) return isGroupMember(Number(hit[1]), userId) && !!db.prepare("SELECT 1 FROM group_emojis WHERE id = ? AND group_id = ?").get(Number(hit[2]), Number(hit[1]));
  return !!db.prepare("SELECT 1 FROM site_emojis WHERE char = ?").get(value);
}

app.post('/api/groups/:id/messages/:messageId/reactions',auth,(req,res)=>{
 const groupId=Number(req.params.id),messageId=Number(req.params.messageId),emoji=String(req.body.emoji||'').trim();
 if(!emoji||emoji.length>200)return res.status(400).json({error:'إيموجي غير صالح.'});
 if(!isGroupMember(groupId,req.user.id))return res.status(403).json({error:'ليس لديك صلاحية الوصول لهذه المجموعة.'});
 const msg=db.prepare('SELECT id FROM group_messages WHERE id=? AND group_id=?').get(messageId,groupId);
 if(!msg)return res.status(404).json({error:'الرسالة غير موجودة.'});
 const existing=db.prepare('SELECT id FROM group_message_reactions WHERE message_id=? AND user_id=? AND emoji=?').get(messageId,req.user.id,emoji);
 if(existing)db.prepare('DELETE FROM group_message_reactions WHERE id=?').run(existing.id);
 else if(!db.prepare('SELECT 1 FROM group_message_reactions WHERE message_id=? AND emoji=?').get(messageId,emoji)&&!isReactionEmoji(emoji,req.user.id))return res.status(400).json({error:'هذا الإيموجي غير متاح هنا.'});
 else db.prepare('INSERT INTO group_message_reactions(message_id,user_id,emoji) VALUES(?,?,?)').run(messageId,req.user.id,emoji);
 const updated=groupMessageWithDetails(messageId);io.to('group:'+groupId).emit('group-message-updated',updated);res.json({message:updated});
});

app.delete('/api/groups/:id/emojis/:emojiId',auth,(req,res)=>{
 const groupId=Number(req.params.id),emojiId=Number(req.params.emojiId);
 const group=db.prepare('SELECT owner_id FROM chat_groups WHERE id=?').get(groupId);
 if(!group||!isGroupMember(groupId,req.user.id))return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(group.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه إزالة الإيموجيات.'});
 const emoji=db.prepare('SELECT file_path FROM group_emojis WHERE id=? AND group_id=?').get(emojiId,groupId);
 if(!emoji)return res.status(404).json({error:'الإيموجي غير موجود.'});
 db.prepare('DELETE FROM group_emojis WHERE id=? AND group_id=?').run(emojiId,groupId);
 db.prepare('DELETE FROM group_message_reactions WHERE emoji=?').run('/api/groups/'+groupId+'/emojis/'+emojiId);
 db.prepare('DELETE FROM message_reactions WHERE emoji=?').run('/api/groups/'+groupId+'/emojis/'+emojiId);
 const filename=path.basename(emoji.file_path);try{fs.unlinkSync(path.join(GROUP_EMOJI_DIR,filename));}catch(err){if(err.code!=='ENOENT')console.error('group emoji cleanup:',err);}
 const updated=groupPayload(groupId);socketGroupEmit(groupId,'group-updated',updated);res.json({group:updated});
});
app.get('/api/groups/:id/emojis/:emojiId',auth,(req,res)=>{
 const groupId=Number(req.params.id), emojiId=Number(req.params.emojiId);
 if(!canViewGroupEmoji(groupId,emojiId,req.user.id)) return res.status(403).json({error:'هذا الإيموجي خاص بأعضاء المجموعة.'});
 const emoji=db.prepare('SELECT file_path FROM group_emojis WHERE id=? AND group_id=?').get(emojiId,groupId);
 if(!emoji) return res.status(404).end();
 const filename=path.basename(emoji.file_path); res.sendFile(path.join(GROUP_EMOJI_DIR,filename));
});
// بدون حد أقصى لعدد الإيموجيات في الرفعة الواحدة (الحد فقط لحجم كل ملف: 2MB)
function groupEmojiBatchUpload(req,res,next){
 groupEmojiUpload.array('emoji')(req,res,err=>{
  if(!err)return next();
  let msg='تعذر رفع الإيموجيات.';
  if(err.code==='LIMIT_FILE_SIZE')msg='حجم أحد الإيموجيات أكبر من 2 ميجابايت.';
  res.status(400).json({error:msg});
 });
}
app.post('/api/groups/:id/emojis',auth,groupEmojiBatchUpload,(req,res)=>{
 const id=Number(req.params.id), g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 const files=req.files||[];
 const discard=()=>files.forEach(f=>{try{fs.unlinkSync(f.path);}catch(e){}});
 if(!g||!isGroupMember(id,req.user.id)){discard();return res.status(404).json({error:'المجموعة غير موجودة.'});}
 if(g.owner_id!==req.user.id){discard();return res.status(403).json({error:'صاحب المجموعة فقط يمكنه رفع الإيموجيات.'});}
 if(!files.length)return res.status(400).json({error:'اختر صورة إيموجي بصيغة PNG أو JPG أو GIF أو WebP.'});
 // الأسماء تصل كحقول نصية موازية للملفات (names) لتجنب مشاكل ترميز أسماء الملفات العربية.
 const rawNames=req.body.names!==undefined?req.body.names:req.body.name;
 const names=Array.isArray(rawNames)?rawNames:(rawNames===undefined?[]:[rawNames]);
 const insert=db.prepare('INSERT INTO group_emojis(group_id,name,file_path,uploaded_by) VALUES(?,?,?,?)');
 const added=[];
 try{
  db.transaction(()=>{
   files.forEach((f,i)=>{
    const name=String(names[i]||path.parse(f.originalname).name).trim().slice(0,32)||'emoji';
    const r=insert.run(id,name,'/group-emojis/'+f.filename,req.user.id);
    const eid=Number(r.lastInsertRowid);
    added.push({id:eid,name,url:'/api/groups/'+id+'/emojis/'+eid});
   });
  })();
 }catch(e){discard();console.error('group emoji upload:',e);return res.status(500).json({error:'تعذر حفظ الإيموجيات.'});}
 const group=groupPayload(id); socketGroupEmit(id,'group-updated',group);
 res.json({emoji:added[0],emojis:added,group});
});
// ---------- ملصقات المجموعات (لصاحب المجموعة فقط) ----------
// تظهر في نفس قائمة الملصقات العامة وتُرسل كرابط /group-stickers/<uuid>.<ext> داخل نص الرسالة.
// بدون حد أقصى لعدد الملصقات (لا في الرفعة الواحدة ولا للمجموعة)؛ الحد فقط لحجم كل ملف: 5MB
const groupStickerUpload = multer({
 storage: multer.diskStorage({ destination: (_r,_f,cb)=>cb(null,GROUP_STICKER_DIR), filename: (_r,f,cb)=>cb(null,crypto.randomUUID()+({'image/png':'.png','image/jpeg':'.jpg','image/gif':'.gif','image/webp':'.webp'}[f.mimetype]||'.png')) }),
 limits: { fileSize: 5 * 1024 * 1024 },
 fileFilter: (_r,f,cb)=>cb(null,/^image\/(png|jpeg|gif|webp)$/.test(f.mimetype))
});
function groupStickerBatchUpload(req,res,next){
 groupStickerUpload.array('sticker')(req,res,err=>{
  if(!err)return next();
  let msg='تعذر رفع الملصقات.';
  if(err.code==='LIMIT_FILE_SIZE')msg='حجم أحد الملصقات أكبر من 5 ميجابايت.';
  res.status(400).json({error:msg});
 });
}
app.post('/api/groups/:id/stickers',auth,groupStickerBatchUpload,(req,res)=>{
 const id=Number(req.params.id), g=db.prepare('SELECT * FROM chat_groups WHERE id=?').get(id);
 const files=req.files||[];
 const discard=()=>files.forEach(f=>{try{fs.unlinkSync(f.path);}catch(e){}});
 if(!g||!isGroupMember(id,req.user.id)){discard();return res.status(404).json({error:'المجموعة غير موجودة.'});}
 if(Number(g.owner_id)!==Number(req.user.id)){discard();return res.status(403).json({error:'صاحب المجموعة فقط يمكنه رفع الملصقات.'});}
 if(!files.length)return res.status(400).json({error:'اختر صورة ملصق بصيغة PNG أو JPG أو GIF أو WebP.'});
  const rawNames=req.body.names!==undefined?req.body.names:req.body.name;
 const names=Array.isArray(rawNames)?rawNames:(rawNames===undefined?[]:[rawNames]);
 const insert=db.prepare('INSERT INTO group_stickers(group_id,name,file_path,uploaded_by) VALUES(?,?,?,?)');
 const added=[];
 try{
  db.transaction(()=>{
   files.forEach((f,i)=>{
    const name=String(names[i]||path.parse(f.originalname).name).trim().slice(0,32)||'ملصق';
    const url='/group-stickers/'+f.filename;
    const r=insert.run(id,name,url,req.user.id);
    added.push({id:Number(r.lastInsertRowid),name,url});
   });
  })();
 }catch(e){discard();console.error('group sticker upload:',e);return res.status(500).json({error:'تعذر حفظ الملصقات.'});}
 const group=groupPayload(id); socketGroupEmit(id,'group-updated',group);
 res.json({stickers:added,group});
});
app.delete('/api/groups/:id/stickers/:stickerId',auth,(req,res)=>{
 const groupId=Number(req.params.id),stickerId=Number(req.params.stickerId);
 const group=db.prepare('SELECT owner_id FROM chat_groups WHERE id=?').get(groupId);
 if(!group||!isGroupMember(groupId,req.user.id))return res.status(404).json({error:'المجموعة غير موجودة.'});
 if(Number(group.owner_id)!==Number(req.user.id))return res.status(403).json({error:'صاحب المجموعة فقط يمكنه إزالة الملصقات.'});
 const st=db.prepare('SELECT file_path FROM group_stickers WHERE id=? AND group_id=?').get(stickerId,groupId);
 if(!st)return res.status(404).json({error:'الملصق غير موجود.'});
 db.prepare('DELETE FROM group_stickers WHERE id=? AND group_id=?').run(stickerId,groupId);
 try{fs.unlinkSync(path.join(GROUP_STICKER_DIR,path.basename(st.file_path)));}catch(err){if(err.code!=='ENOENT')console.error('group sticker cleanup:',err);}
 const updated=groupPayload(groupId);socketGroupEmit(groupId,'group-updated',updated);res.json({group:updated});
});
function socketGroupEmit(id,event,data){ io.to('group:'+id).emit(event,data); }

function enrichMessages(rows) {
  if (!rows || rows.length === 0) return [];
  const msgIds = rows.map(r => r.id);
  const placeholders = msgIds.map(() => '?').join(',');
  const atts = db.prepare(`SELECT id, message_id AS messageId, file_path AS filePath, file_type AS fileType FROM message_attachments WHERE message_id IN (${placeholders})`).all(msgIds);
  
  const attMap = {};
  for (const a of atts) {
    if (!attMap[a.messageId]) attMap[a.messageId] = [];
    attMap[a.messageId].push({ id: a.id, filePath: a.filePath, fileType: a.fileType });
  }

  // Load reactions for these messages and group them by emoji.
  // Each group matches the shape expected by the client: { emoji, count, userIds }.
  const reactionRows = db.prepare(
    `SELECT message_id AS messageId, user_id AS userId, emoji
     FROM message_reactions
     WHERE message_id IN (${placeholders})
     ORDER BY id ASC`
  ).all(msgIds);

  const reactionMap = {};
  for (const reaction of reactionRows) {
    if (!reactionMap[reaction.messageId]) reactionMap[reaction.messageId] = {};
    const groups = reactionMap[reaction.messageId];
    if (!groups[reaction.emoji]) {
      groups[reaction.emoji] = { emoji: reaction.emoji, count: 0, userIds: [] };
    }
    groups[reaction.emoji].count += 1;
    groups[reaction.emoji].userIds.push(reaction.userId);
  }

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
    senderNameColor: m.senderNameColor || null,
    senderNameFont: m.senderNameFont || null,
    senderDecoration: m.senderDecoration || null,
    senderThemeColor1: m.senderTheme1 || null,
    senderThemeColor2: m.senderTheme2 || null,
    replyBody: m.replyBody,
    replySenderName: m.replySenderName,
    replySenderId: m.replySenderId,
    attachments: attMap[m.id] || [],
    reactions: Object.values(reactionMap[m.id] || {})
  }));
}

// عدد الرسائل المطلوب: 60 افتراضياً، ويزيد عند "تحميل رسائل أقدم"
function pageSize(req) { return Math.min(2000, Math.max(1, parseInt(req.query.limit, 10) || 60)); }
function getMessageWithDetails(msgId) {
  const m = db.prepare(`
    SELECT m.id, m.sender_id AS senderId, m.receiver_id AS receiverId, m.body,
           m.reply_to_id AS replyToId, m.edited, m.created_at AS createdAt,
           u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername,
           u.name_color AS senderNameColor, u.name_font AS senderNameFont, u.avatar_decoration AS senderDecoration, u.theme_color1 AS senderTheme1, u.theme_color2 AS senderTheme2,
           rm.body AS replyBody, rm.sender_id AS replySenderId, ru.display_name AS replySenderName
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.sender_id
    WHERE m.id = ?
  `).get(msgId);
  if (!m) return null;
  const enriched = enrichMessages([m]);
  return enriched[0];
}

app.get("/api/messages/:friendId", auth, (req, res) => {
  const friendId = Number(req.params.friendId);
  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(req.user.id, friendId);
  if (!isFriend) return res.status(403).json({ error: "أضف هذا المستخدم أولاً للتحدث معه." });
  
  const rows = db.prepare(`
    SELECT m.id, m.sender_id AS senderId, m.receiver_id AS receiverId, m.body,
           m.reply_to_id AS replyToId, m.edited, m.created_at AS createdAt,
           u.avatar_url AS senderAvatar, u.display_name AS senderDisplayName, u.username AS senderUsername,
           u.name_color AS senderNameColor, u.name_font AS senderNameFont, u.avatar_decoration AS senderDecoration, u.theme_color1 AS senderTheme1, u.theme_color2 AS senderTheme2,
           rm.body AS replyBody, rm.sender_id AS replySenderId, ru.display_name AS replySenderName
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    LEFT JOIN messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.sender_id
    WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?)
    ORDER BY m.id DESC LIMIT ?
  `).all(req.user.id, friendId, friendId, req.user.id, pageSize(req)).reverse();
  
  res.json({ messages: enrichMessages(rows), more: rows.length === pageSize(req) });
});

app.post("/api/messages/:friendId", auth, sendCooldown, upload.array("images", 10), (req, res) => {
  const friendId = Number(req.params.friendId);
  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(req.user.id, friendId);
  if (!isFriend) return res.status(403).json({ error: "أضف هذا المستخدم أولاً للتحدث معه." });
  
  const body = String(req.body.body || "").trim().slice(0, 4000);
  const replyToId = req.body.replyToId ? Number(req.body.replyToId) : null;
  const files = req.files || [];
  
  if (!body && files.length === 0) return res.status(400).json({ error: "اكتب رسالة أو أرفق صوراً أو فيديوهات." });
  const emojiError = checkGroupEmojiTokens(body, req.user.id);
  if (emojiError) {
    for (const f of files) { try { fs.unlinkSync(f.path); } catch (e) {} }
    return res.status(403).json({ error: emojiError });
  }
  
  const insertMsgTx = db.transaction(() => {
    const resMsg = db.prepare("INSERT INTO messages(sender_id,receiver_id,body,reply_to_id) VALUES(?,?,?,?)")
      .run(req.user.id, friendId, body || null, replyToId);
    const msgId = Number(resMsg.lastInsertRowid);

    const insertAtt = db.prepare("INSERT INTO message_attachments(message_id, file_path, file_type) VALUES(?,?,?)");
    for (const f of files) {
      const isVideo = /^video\//i.test(f.mimetype);
      insertAtt.run(msgId, "/uploads/" + f.filename, isVideo ? "video" : "image");
    }
    return msgId;
  });

  const messageId = insertMsgTx();
  const message = getMessageWithDetails(messageId);
  
  io.to("user:" + friendId).emit("new-message", message);
  io.to("user:" + req.user.id).emit("new-message", message);
  onMessageSent(req.user.id);
  res.json({ message });
});

app.put("/api/messages/:messageId", auth, (req, res) => {
  const messageId = Number(req.params.messageId);
  const newBody = String(req.body.body || "").trim().slice(0, 4000);
  if (!newBody) return res.status(400).json({ error: "محتوى الرسالة لا يمكن أن يكون فارغاً." });

  const msg = db.prepare("SELECT * FROM messages WHERE id = ?").get(messageId);
  if (!msg) return res.status(404).json({ error: "الرسالة غير موجودة." });
  if (msg.sender_id !== req.user.id) return res.status(403).json({ error: "لا يمكنك تعديل رسائل الآخرين." });
  const editEmojiError = checkGroupEmojiTokens(newBody, req.user.id);
  if (editEmojiError) return res.status(403).json({ error: editEmojiError });

  db.prepare("UPDATE messages SET body = ?, edited = 1 WHERE id = ?").run(newBody, messageId);

  const updatedMsg = getMessageWithDetails(messageId);

  io.to("user:" + msg.receiver_id).emit("update-message", updatedMsg);
  io.to("user:" + msg.sender_id).emit("update-message", updatedMsg);
  res.json({ message: updatedMsg });
});

app.post("/api/messages/:messageId/reactions", auth, (req, res) => {
  const messageId = Number(req.params.messageId);
  const emoji = String(req.body.emoji || "").trim();
  if (!emoji || emoji.length > 200) return res.status(400).json({ error: "إيموجي غير صالح." });
  const msg = db.prepare("SELECT * FROM messages WHERE id = ?").get(messageId);
  if (!msg) return res.status(404).json({ error: "الرسالة غير موجودة." });
  if (![msg.sender_id, msg.receiver_id].includes(req.user.id)) return res.status(403).json({ error: "غير مصرح لك بالتفاعل مع هذه الرسالة." });

  const existing = db.prepare("SELECT id FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?").get(messageId, req.user.id, emoji);
  if (existing) db.prepare("DELETE FROM message_reactions WHERE id=?").run(existing.id);
  else if (!db.prepare("SELECT 1 FROM message_reactions WHERE message_id=? AND emoji=?").get(messageId, emoji) && !isReactionEmoji(emoji, req.user.id)) return res.status(400).json({ error: "هذا الإيموجي غير متاح هنا." });
  else db.prepare("INSERT INTO message_reactions(message_id,user_id,emoji) VALUES(?,?,?)").run(messageId, req.user.id, emoji);

  const updated = getMessageWithDetails(messageId);
  io.to("user:" + msg.receiver_id).emit("update-message", updated);
  io.to("user:" + msg.sender_id).emit("update-message", updated);
  res.json({ message: updated });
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

// ---------- المكالمات الصوتية (خاص فقط) ----------
// السيرفر يمرّر الإشارات فقط (WebRTC)، والصوت يذهب مباشرة بين الطرفين.
// للشبكات الصعبة (بيانات الجوال/CGNAT) أضف خادم TURN: TURN_URLS=turn:host:3478,turns:host:5349  TURN_USERNAME=...  TURN_CREDENTIAL=...
let iceCache = { at: 0, list: null };
app.get("/api/call-config", auth, async (req, res) => {
  const iceServers = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  // 1) خادم TURN يدوي
  const turn = String(process.env.TURN_URLS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (turn.length) iceServers.push({ urls: turn, username: process.env.TURN_USERNAME || "", credential: process.env.TURN_CREDENTIAL || "" });
  // 2) خوادم TURN الجاهزة (تُجلب وتُخزَّن لمدة ساعة)
  if (!iceCache.list || Date.now() - iceCache.at > 3600e3) {
    let extra = [];
    try {
      if (process.env.CF_TURN_KEY_ID && process.env.CF_TURN_API_TOKEN) { // Cloudflare TURN
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${process.env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
          method: "POST", headers: { Authorization: `Bearer ${process.env.CF_TURN_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl: 86400 })
        });
        if (r.ok) { const j = await r.json(); const l = j.iceServers; if (l) extra = extra.concat(Array.isArray(l) ? l : [l]); }
        else console.error("cloudflare turn:", r.status);
      }
      if (process.env.METERED_TURN_USERNAME && process.env.METERED_TURN_PASSWORD) { // Metered TURN ببيانات اعتماد ثابتة (بدون API Key)
        const u = process.env.METERED_TURN_USERNAME, c = process.env.METERED_TURN_PASSWORD, h = process.env.METERED_TURN_HOST || "global.relay.metered.ca";
        extra = extra.concat([
          { urls: `stun:stun.relay.metered.ca:80` },
          { urls: `turn:${h}:80`, username: u, credential: c },
          { urls: `turn:${h}:80?transport=tcp`, username: u, credential: c },
          { urls: `turn:${h}:443`, username: u, credential: c },
          { urls: `turns:${h}:443?transport=tcp`, username: u, credential: c }
        ]);
      }
      if (process.env.METERED_DOMAIN && process.env.METERED_API_KEY) { // Metered TURN
        const r = await fetch(`https://${process.env.METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${process.env.METERED_API_KEY}`);
        if (r.ok) { const l = await r.json(); if (Array.isArray(l)) extra = extra.concat(l); }
        else console.error("metered turn:", r.status);
      }
    } catch (e) { console.error("turn config:", e.message); }
    if (extra.length) iceCache = { at: Date.now(), list: extra }; else if (!iceCache.list) iceCache = { at: Date.now() - 3000e3, list: [] }; // أعد المحاولة بعد 10 دقائق
  }
  (iceCache.list || []).forEach(x => iceServers.push(x));
  res.json({ iceServers });
});

const calls = new Map(); // userId -> call (طرفا المكالمة يشيران لنفس الكائن)
let callSeq = 0;
const CALL_RING_MS = 45000;
const CALL_GRACE_MS = 60000; // مهلة انتظار عودة المستخدم بعد انقطاع الإنترنت قبل إنهاء المكالمة
// رسائل نظام تظهر في الدردشة عند انضمام/مغادرة المكالمة (تُميَّز ببادئة غير مرئية)
const CALL_NOTE_MARK = "\u2063\u2063";
function callUserName(id) {
  try { const u = db.prepare("SELECT display_name, username FROM users WHERE id = ?").get(id); return (u && (u.display_name || u.username)) || "مستخدم"; } catch { return "مستخدم"; }
}
function postCallNote(senderId, receiverId, text) {
  try {
    const r = db.prepare("INSERT INTO messages(sender_id,receiver_id,body) VALUES(?,?,?)").run(senderId, receiverId, CALL_NOTE_MARK + text);
    const message = getMessageWithDetails(Number(r.lastInsertRowid));
    if (!message) return;
    io.to("user:" + senderId).emit("new-message", message);
    io.to("user:" + receiverId).emit("new-message", message);
  } catch (e) { console.error("call note failed:", e && e.message); }
}
function fmtCallDur(ms) {
  const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const pad = n => String(n).padStart(2, "0");
  return h ? h + ":" + pad(m) + ":" + pad(sec) : pad(m) + ":" + pad(sec);
}

function endCall(call, reason, byId) {
  if (!call || call.ended) return;
  call.ended = true;
  clearTimeout(call.timer);
  if (call.dropTimers) Object.values(call.dropTimers).forEach(clearTimeout);
  calls.delete(call.caller); calls.delete(call.callee);
  if (call.state === "active" && byId && (byId === call.caller || byId === call.callee)) {
    const other = byId === call.caller ? call.callee : call.caller;
    const dur = call.startedAt ? " · Call duration " + fmtCallDur(Date.now() - call.startedAt) : "";
    const who = callUserName(byId);
    postCallNote(byId, other, reason === "disconnected" ? "📴 Lost connection: " + who + " and left the call" + dur : "📴 " + who + " left the call" + dur);
  }
  const payload = { id: call.id, reason, by: byId || null };
  io.to("user:" + call.caller).emit("call-ended", payload);
  io.to("user:" + call.callee).emit("call-ended", payload);
}
function callAllowed(a, b) {
  if (db.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").get(a, b, b, a)) return false;
  return !!db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(a, b);
}

const onlineUsers = new Set();

io.use((socket, next) => {
  try {
    socket.user = verifyToken(socket.handshake.auth?.token);
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", socket => {
  const userId = socket.user.id;
  socket.join("user:" + userId);
  db.prepare('SELECT group_id FROM group_members WHERE user_id=?').all(userId).forEach(g=>socket.join('group:'+g.group_id));
  
  onlineUsers.add(userId);
  io.emit("presence-update", Array.from(onlineUsers));

  // عودة مستخدم كان في مكالمة جارية بعد انقطاع الإنترنت: نعيد ربطه بالمكالمة
  {
    const c = calls.get(userId);
    if (c && !c.ended && c.state === "active") {
      const isCaller = userId === c.caller;
      if ((isCaller ? c.callerSid : c.calleeSid) === null) {
        if (isCaller) c.callerSid = socket.id; else c.calleeSid = socket.id;
        if (c.dropTimers) { clearTimeout(c.dropTimers[userId]); delete c.dropTimers[userId]; }
        socket.emit("call-resume", { id: c.id });
        const otherSid = isCaller ? c.calleeSid : c.callerSid;
        if (otherSid) io.to(otherSid).emit("call-peer-status", { id: c.id, status: "reconnected" });
      }
    }
  }

  socket.on('join-group', groupId => { const id=Number(groupId); if(Number.isInteger(id)&&isGroupMember(id,userId)) socket.join('group:'+id); });
  // ----- المكالمات الصوتية: للمحادثات الخاصة بين الأصدقاء فقط، وليست للمجموعات -----
  socket.on("call-invite", (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    const to = Number(payload && payload.to);
    if (!Number.isInteger(to) || to === userId || !callAllowed(userId, to)) return reply({ error: "not-allowed" });
    if (calls.has(userId)) return reply({ error: "self-busy" });
    if (calls.has(to)) return reply({ error: "busy" });
    if (!io.sockets.adapter.rooms.has("user:" + to)) return reply({ error: "offline" });
    const call = { id: "c" + (++callSeq) + "_" + crypto.randomBytes(4).toString("hex"), caller: userId, callee: to, callerSid: socket.id, calleeSid: null, state: "ringing", ended: false };
    call.timer = setTimeout(() => endCall(call, "missed"), CALL_RING_MS);
    calls.set(userId, call); calls.set(to, call);
    const row = db.prepare("SELECT id, username, display_name, avatar_url, avatar_decoration, name_color, name_font FROM users WHERE id = ?").get(userId);
    io.to("user:" + to).emit("call-incoming", { id: call.id, from: safeUser(row) });
    reply({ ok: true, id: call.id });
  });

  socket.on("call-accept", payload => {
    const call = calls.get(userId);
    if (!call || call.id !== (payload && payload.id) || call.callee !== userId || call.state !== "ringing") return;
    call.state = "active"; call.calleeSid = socket.id; call.startedAt = Date.now();
    clearTimeout(call.timer);
    postCallNote(userId, call.caller, "📞 " + callUserName(userId) + " joined the call");
    socket.to("user:" + userId).emit("call-taken", { id: call.id }); // تغلق نافذة الرنين في بقية تبويبات المستلم
    io.to(call.callerSid).emit("call-accepted", { id: call.id });
  });

  socket.on("call-end", payload => {
    const call = calls.get(userId);
    if (!call || call.id !== (payload && payload.id)) return;
    const reason = call.state === "ringing" ? (userId === call.caller ? "cancelled" : "declined") : "hangup";
    endCall(call, reason, userId);
  });

  socket.on("call-signal", payload => {
    const call = calls.get(userId);
    if (!call || call.state !== "active" || call.id !== (payload && payload.id)) return;
    const data = payload.data;
    if (!data || typeof data !== "object" || !["offer", "answer", "ice", "mute", "screen"].includes(data.type)) return;
    if (JSON.stringify(data).length > 100000) return;
    const mySid = userId === call.caller ? call.callerSid : call.calleeSid;
    if (socket.id !== mySid) return;
    const otherSid = userId === call.caller ? call.calleeSid : call.callerSid;
    if (otherSid) io.to(otherSid).emit("call-signal", { id: call.id, data });
  });

  // مؤشر "يكتب..." : يُرسل فقط للأصدقاء
  socket.on("typing", payload => {
    const to = Number(payload && payload.to);
    if (!Number.isInteger(to) || to === userId) return;
    const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(userId, to);
    if (!isFriend) return;
    io.to("user:" + to).emit("typing", { from: userId, typing: !!(payload && payload.typing) });
  });

  socket.on("disconnect", () => {
    const myCall = calls.get(userId);
    if (myCall && (myCall.callerSid === socket.id || myCall.calleeSid === socket.id)) {
      if (myCall.state === "active" && !myCall.ended) {
        // لا ننهي المكالمة فوراً: ننتظر عودة المستخدم (إعادة اتصال socket.io) خلال مهلة السماح
        const isCaller = userId === myCall.caller;
        if (isCaller) myCall.callerSid = null; else myCall.calleeSid = null;
        myCall.dropTimers = myCall.dropTimers || {};
        clearTimeout(myCall.dropTimers[userId]);
        myCall.dropTimers[userId] = setTimeout(() => endCall(myCall, "disconnected", userId), CALL_GRACE_MS);
        const otherSid = isCaller ? myCall.calleeSid : myCall.callerSid;
        if (otherSid) io.to(otherSid).emit("call-peer-status", { id: myCall.id, status: "reconnecting" });
      } else endCall(myCall, "disconnected", userId);
    }
    onlineUsers.delete(userId);
    io.emit("presence-update", Array.from(onlineUsers));
  });
});


// ---------- GIF search: Giphy + Klipy (نفس المواقع التي يستخدمها Discord بعد إيقاف Tenor) ----------
// المفاتيح تبقى في السيرفر ولا تصل للمتصفح. يكفي مفتاح واحد على الأقل، ومع الاثنين تُدمج النتائج.
const GIPHY_API_KEY = process.env.GIPHY_API_KEY || "";
const KLIPY_API_KEY = process.env.KLIPY_API_KEY || "";
const GIF_RATING = process.env.GIF_RATING || "pg-13";
const GIF_PER_SOURCE = 12;
const gifCache = new Map();
const GIF_CACHE_TTL = 5 * 60 * 1000;

function isHttpsUrl(u) {
  try { return new URL(u).protocol === "https:"; } catch { return false; }
}

async function fetchGiphy(q, page) {
  const url = new URL(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}`);
  url.searchParams.set("api_key", GIPHY_API_KEY);
  url.searchParams.set("limit", String(GIF_PER_SOURCE));
  url.searchParams.set("offset", String((page - 1) * GIF_PER_SOURCE));
  url.searchParams.set("rating", GIF_RATING);
  if (q) url.searchParams.set("q", q);

  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("Giphy HTTP " + r.status);
  const json = await r.json();

  const results = (json.data || []).map(g => {
    const im = g.images || {};
    const preview = im.fixed_width || im.fixed_height || im.original;
    const full = im.downsized || im.original || preview;
    return {
      id: "giphy:" + g.id,
      source: "giphy",
      title: g.title || "",
      preview: preview && preview.url,
      url: full && full.url,
      width: Number(preview && preview.width) || 200,
      height: Number(preview && preview.height) || 200
    };
  }).filter(g => isHttpsUrl(g.preview) && isHttpsUrl(g.url));

  const p = json.pagination || {};
  const hasNext = (p.offset || 0) + (p.count || results.length) < (p.total_count || 0);
  return { results, hasNext };
}

async function fetchKlipy(q, page) {
  const url = new URL(`https://api.klipy.com/api/v1/${encodeURIComponent(KLIPY_API_KEY)}/gifs/${q ? "search" : "trending"}`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(GIF_PER_SOURCE));
  url.searchParams.set("format_filter", "gif");
  if (q) url.searchParams.set("q", q);

  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("Klipy HTTP " + r.status);
  const json = await r.json();
  if (json.result === false) throw new Error("Klipy result=false");
  const page_ = (json.data && json.data.data) || [];

  const pick = (file, order) => {
    for (const size of order) {
      const m = file && file[size] && file[size].gif;
      if (m && isHttpsUrl(m.url)) return m;
    }
    return null;
  };

  const results = page_
    .filter(g => g && g.type !== "ad" && g.file)
    .map(g => {
      const prev = pick(g.file, ["sm", "md", "xs", "hd"]);
      const full = pick(g.file, ["md", "hd", "sm", "xs"]);
      return {
        id: "klipy:" + g.slug,
        source: "klipy",
        title: g.title || "",
        preview: prev && prev.url,
        url: full && full.url,
        width: Number(prev && prev.width) || 200,
        height: Number(prev && prev.height) || 200
      };
    })
    .filter(g => g.preview && g.url);

  return { results, hasNext: !!(json.data && json.data.has_next) };
}


// ---------- مصدر مجاني بدون أي مفتاح: nekos.best (GIFs أنمي وردود فعل) ----------
const NEKOS_BASE = "https://nekos.best/api/v2";
const NEKOS_HEADERS = { "User-Agent": "dismod-chat/3.0 (gif-picker)", "Accept": "application/json" };
const NEKOS_DEFAULT_CATS = ["hug","pat","wink","cuddle","kiss","slap","smile","wave","dance","cry","laugh","blush","bite","poke","happy","highfive","facepalm","pout","shrug","smug","thumbsup","yawn","nod","stare","tickle","baka","bored","angry","punch","sleep","think","handhold","salute","shoot","kick","feed"];
let nekosCats = NEKOS_DEFAULT_CATS.slice();
let nekosCatsLoaded = false;

// كلمات شائعة (عربي/إنجليزي) -> فئات
const NEKOS_ALIASES = {
  funny: ["laugh","smug","facepalm","baka","happy"], "مضحك": ["laugh","smug","facepalm","baka","happy"], laugh: ["laugh"],
  love: ["hug","kiss","cuddle","blush","handhold"], "حب": ["hug","kiss","cuddle","blush","handhold"],
  sad: ["cry","pout","bored"], "حزين": ["cry","pout","bored"],
  angry: ["angry","slap","punch","kick"], "غاضب": ["angry","slap","punch","kick"],
  dance: ["dance"], "رقص": ["dance"],
  anime: null, reaction: null
};

async function loadNekosCats() {
  if (nekosCatsLoaded) return;
  nekosCatsLoaded = true;
  try {
    const r = await fetch(NEKOS_BASE + "/endpoints", { headers: NEKOS_HEADERS, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return;
    const json = await r.json();
    const list = Object.entries(json || {}).filter(([, v]) => v && v.format === "gif").map(([k]) => k);
    if (list.length) nekosCats = list;
  } catch { /* نبقى على القائمة الافتراضية */ }
}

const pickRandom = (arr, n) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
};

function mapNekos(list) {
  return (list || []).map(g => {
    const d = g.dimensions || {};
    return {
      id: "nekos:" + g.url,
      source: "nekos.best",
      title: g.anime_name || "",
      preview: g.url,
      url: g.url,
      width: Number(d.width) || 320,
      height: Number(d.height) || 240
    };
  }).filter(g => isHttpsUrl(g.url));
}

async function nekosGet(path, params) {
  const url = new URL(NEKOS_BASE + path);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const r = await fetch(url, { headers: NEKOS_HEADERS, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("nekos.best HTTP " + r.status);
  const json = await r.json();
  return mapNekos(json.results);
}

async function fetchNekos(q) {
  await loadNekosCats();
  const key = q.toLowerCase();
  let cats = null;

  if (!q) cats = pickRandom(nekosCats, 4);                                   // رائج: خليط عشوائي
  else if (Object.prototype.hasOwnProperty.call(NEKOS_ALIASES, key)) cats = NEKOS_ALIASES[key] ? pickRandom(NEKOS_ALIASES[key], 3) : pickRandom(nekosCats, 4);
  else if (nekosCats.includes(key)) cats = [key];

  let results;
  if (cats) {
    const per = cats.length === 1 ? 20 : Math.ceil(GIF_PER_SOURCE / cats.length) + 1;
    const lists = await Promise.allSettled(cats.map(c => nekosGet("/" + encodeURIComponent(c), { amount: per })));
    results = interleave(lists.filter(l => l.status === "fulfilled").map(l => l.value));
    if (!results.length) throw new Error("nekos.best returned nothing");
    return { results, hasNext: true };                                        // عشوائي: تمرير لا نهائي
  }
  results = await nekosGet("/search", { query: q, type: 2, amount: 20 });
  return { results, hasNext: false };
}

// دمج متبادل: واحدة من كل مصدر بالتناوب
function interleave(lists) {
  const out = [];
  const max = Math.max(0, ...lists.map(l => l.length));
  for (let i = 0; i < max; i++) lists.forEach(l => { if (l[i]) out.push(l[i]); });
  return out;
}

// Download selected GIFs server-side and store them as real message attachments.
const GIF_ALLOWED_HOSTS = ["giphy.com", "klipy.com", "nekos.best"];
// GIF محفوظ في المفضلة من الدردشات: نسخة مستقلة في data/favorite_gifs (لا تتأثر بحذف الرسالة الأصلية)
const FAV_GIF_DIR = path.join(DATA_DIR, "favorite_gifs");
fs.mkdirSync(FAV_GIF_DIR, { recursive: true });
app.use("/favorite-gifs", express.static(FAV_GIF_DIR));
const FAV_GIF_LOCAL_RE = /^\/favorite-gifs\/[a-f0-9]{40}\.gif$/;
async function storeRemoteGif(rawUrl) {
  if (typeof rawUrl === "string" && FAV_GIF_LOCAL_RE.test(rawUrl)) { // GIF مفضّل محلي: ننسخه كمرفق جديد
    const src = path.join(FAV_GIF_DIR, path.basename(rawUrl));
    if (!fs.existsSync(src)) throw new Error("ملف GIF المفضل لم يعد موجوداً.");
    const filename = crypto.randomUUID() + ".gif";
    fs.copyFileSync(src, path.join(UPLOAD_DIR, filename));
    return "/uploads/" + filename;
  }
  let parsed;
  try { parsed = new URL(String(rawUrl || "")); } catch { throw new Error("رابط GIF غير صالح."); }
  if (parsed.protocol !== "https:" || !GIF_ALLOWED_HOSTS.some(h => parsed.hostname === h || parsed.hostname.endsWith("." + h))) {
    throw new Error("مصدر GIF غير مسموح.");
  }
  const response = await fetch(parsed, { redirect: "error", signal: AbortSignal.timeout(12000), headers: { "User-Agent": "DismodChat/1.0", "Accept": "image/gif" } });
  if (!response.ok) throw new Error("تعذر تنزيل صورة GIF من المصدر.");
  const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "image/gif") throw new Error("الملف المحدد ليس GIF متحركاً بصيغة صحيحة.");
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > 20 * 1024 * 1024) throw new Error("حجم GIF أكبر من الحد المسموح (20MB).");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 20 * 1024 * 1024 || bytes.toString("ascii", 0, 3) !== "GIF") throw new Error("ملف GIF غير صالح أو حجمه كبير.");
  const filename = crypto.randomUUID() + ".gif";
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), bytes, { flag: "wx" });
  return "/uploads/" + filename;
}

function validDmReply(replyToId, a, b) {
  if (!replyToId) return null;
  const id = Number(replyToId);
  if (!Number.isInteger(id)) return null;
  const ok = db.prepare("SELECT 1 FROM messages WHERE id=? AND ((sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?))").get(id, a, b, b, a);
  return ok ? id : null;
}
function validGroupReply(replyToId, groupId) {
  if (!replyToId) return null;
  const id = Number(replyToId);
  if (!Number.isInteger(id)) return null;
  return db.prepare("SELECT 1 FROM group_messages WHERE id=? AND group_id=?").get(id, groupId) ? id : null;
}
app.post("/api/gifs/send-group/:id", auth, sendCooldown, async (req, res) => {
  const groupId = Number(req.params.id);
  if (!isGroupMember(groupId, req.user.id)) return res.status(403).json({ error: "ليس لديك صلاحية الإرسال لهذه المجموعة." });
  let filePath;
  try {
    filePath = await storeRemoteGif(req.body.url);
    const tx = db.transaction(() => {
      const result = db.prepare("INSERT INTO group_messages(group_id,sender_id,body,reply_to_id) VALUES(?,?,?,?)").run(groupId, req.user.id, "", validGroupReply(req.body.replyToId, groupId));
      const messageId = Number(result.lastInsertRowid);
      db.prepare("INSERT INTO group_message_attachments(message_id,file_path,file_type) VALUES(?,?,?)").run(messageId, filePath, "image");
      return messageId;
    });
    const message = groupMessageWithDetails(tx());
    io.to("group:" + groupId).emit("group-message", message);
    onMessageSent(req.user.id);
    res.json({ message });
  } catch (error) {
    if (filePath) try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(filePath))); } catch {}
    res.status(400).json({ error: error.message || "تعذر إرسال GIF." });
  }
});

app.post("/api/gifs/send-dm/:friendId", auth, sendCooldown, async (req, res) => {
  const friendId = Number(req.params.friendId);
  const isFriend = db.prepare("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=?").get(req.user.id, friendId);
  if (!isFriend) return res.status(403).json({ error: "أضف هذا المستخدم أولاً للتحدث معه." });
  let filePath;
  try {
    filePath = await storeRemoteGif(req.body.url);
    const tx = db.transaction(() => {
      const result = db.prepare("INSERT INTO messages(sender_id,receiver_id,body,reply_to_id) VALUES(?,?,?,?)").run(req.user.id, friendId, "", validDmReply(req.body.replyToId, req.user.id, friendId));
      const messageId = Number(result.lastInsertRowid);
      db.prepare("INSERT INTO message_attachments(message_id,file_path,file_type) VALUES(?,?,?)").run(messageId, filePath, "image");
      return messageId;
    });
    const message = getMessageWithDetails(tx());
    io.to("user:" + friendId).emit("new-message", message);
    io.to("user:" + req.user.id).emit("new-message", message);
    onMessageSent(req.user.id);
    res.json({ message });
  } catch (error) {
    if (filePath) try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(filePath))); } catch {}
    res.status(400).json({ error: error.message || "تعذر إرسال GIF." });
  }
});

// ===== المفضلة لكل مستخدم (GIFs / إيموجي / ملصقات) =====
db.exec(`CREATE TABLE IF NOT EXISTS user_favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  item_key TEXT NOT NULL,
  data TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, kind, item_key)
);`);
db.exec("CREATE INDEX IF NOT EXISTS idx_user_favorites_user ON user_favorites(user_id, kind, id);");
const FAV_KINDS = new Set(["gifs", "emojis", "stickers"]);
const FAV_MAX_PER_KIND = 300;
const favIsHttpUrl = v => typeof v === "string" && v.length <= 1500 && (/^https?:\/\//i.test(v) || /^\/favorite-gifs\/[a-f0-9]{40}\.gif$/.test(v));

// الأحدث أولاً. الـ GIF يُرجَع ككائن كامل، أما الإيموجي والملصقات فمفاتيح فقط (يُطابقها المتصفح مع عناصر القوائم الموجودة)
app.get("/api/favorites", auth, (req, res) => {
  const out = { gifs: [], emojis: [], stickers: [] };
  db.prepare("SELECT kind, item_key, data FROM user_favorites WHERE user_id = ? ORDER BY id DESC").all(req.user.id).forEach(r => {
    if (r.kind === "gifs") { try { out.gifs.push(JSON.parse(r.data)); } catch (e) { /* بيانات تالفة: تُتجاهل */ } }
    else if (out[r.kind]) out[r.kind].push(r.item_key);
  });
  res.json(out);
});

app.put("/api/favorites/:kind", auth, (req, res) => {
  const kind = req.params.kind;
  if (!FAV_KINDS.has(kind)) return res.status(400).json({ error: "نوع المفضلة غير صالح." });
  let key, data = null;
  if (kind === "gifs") {
    const d = (req.body && req.body.data) || {};
    if (!favIsHttpUrl(d.url) || !favIsHttpUrl(d.preview)) return res.status(400).json({ error: "بيانات الصورة المتحركة غير صالحة." });
    key = d.url;
    data = JSON.stringify({ url: d.url, preview: d.preview, width: Math.max(0, Number(d.width) || 0), height: Math.max(0, Number(d.height) || 0), title: String(d.title || "").slice(0, 200) });
  } else {
    key = req.body && req.body.key;
    if (typeof key !== "string" || !key.trim() || key.length > 500) return res.status(400).json({ error: "عنصر غير صالح." });
  }
  const exists = db.prepare("SELECT 1 FROM user_favorites WHERE user_id = ? AND kind = ? AND item_key = ?").get(req.user.id, kind, key);
  if (!exists) {
    const count = db.prepare("SELECT COUNT(*) AS n FROM user_favorites WHERE user_id = ? AND kind = ?").get(req.user.id, kind).n;
    if (count >= FAV_MAX_PER_KIND) return res.status(400).json({ error: `وصلت للحد الأقصى من المفضلة (${FAV_MAX_PER_KIND}). احذف بعض العناصر أولاً.` });
    db.prepare("INSERT INTO user_favorites(user_id, kind, item_key, data) VALUES(?,?,?,?)").run(req.user.id, kind, key, data);
  }
  res.json({ ok: true });
});

// تبديل GIF موجود في رسالة (خاصة أو مجموعة) في المفضلة: يُضاف إن لم يكن موجوداً، ويُزال إن كان موجوداً
app.post("/api/favorites/gifs/toggle-attachment", auth, (req, res) => {
  const filePath = String((req.body && req.body.filePath) || "");
  if (!/^\/uploads\/[\w.-]+\.gif$/i.test(filePath)) return res.status(400).json({ error: "هذا ليس GIF صالحاً." });
  const allowed =
    db.prepare(`SELECT 1 FROM message_attachments a JOIN messages m ON m.id = a.message_id
                WHERE a.file_path = ? AND (m.sender_id = ? OR m.receiver_id = ?) LIMIT 1`).get(filePath, req.user.id, req.user.id) ||
    db.prepare(`SELECT 1 FROM group_message_attachments a JOIN group_messages m ON m.id = a.message_id
                WHERE a.file_path = ? AND EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = m.group_id AND gm.user_id = ?) LIMIT 1`).get(filePath, req.user.id);
  if (!allowed) return res.status(403).json({ error: "لا يمكنك الوصول لهذا الملف." });
  const src = path.join(UPLOAD_DIR, path.basename(filePath));
  let bytes;
  try { bytes = fs.readFileSync(src); } catch { return res.status(404).json({ error: "الملف غير موجود." }); }
  if (bytes.toString("ascii", 0, 3) !== "GIF") return res.status(400).json({ error: "هذا ليس GIF صالحاً." });
  const hash = crypto.createHash("sha1").update(bytes).digest("hex"); // نفس الـ GIF = نفس المفتاح فلا يتكرر
  const url = "/favorite-gifs/" + hash + ".gif";
  const existing = db.prepare("SELECT 1 FROM user_favorites WHERE user_id = ? AND kind = 'gifs' AND item_key = ?").get(req.user.id, url);
  if (existing) {
    db.prepare("DELETE FROM user_favorites WHERE user_id = ? AND kind = 'gifs' AND item_key = ?").run(req.user.id, url);
    return res.json({ ok: true, favorited: false });
  }
  const count = db.prepare("SELECT COUNT(*) AS n FROM user_favorites WHERE user_id = ? AND kind = 'gifs'").get(req.user.id).n;
  if (count >= FAV_MAX_PER_KIND) return res.status(400).json({ error: `وصلت للحد الأقصى من المفضلة (${FAV_MAX_PER_KIND}). احذف بعض العناصر أولاً.` });
  const dest = path.join(FAV_GIF_DIR, hash + ".gif");
  if (!fs.existsSync(dest)) fs.writeFileSync(dest, bytes);
  const data = JSON.stringify({ url, preview: url, width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8), title: "" }); // أبعاد GIF من رأس الملف
  db.prepare("INSERT INTO user_favorites(user_id, kind, item_key, data) VALUES(?,?,?,?)").run(req.user.id, "gifs", url, data);
  res.json({ ok: true, favorited: true });
});

app.delete("/api/favorites/:kind", auth, (req, res) => {
  const kind = req.params.kind, key = String(req.query.key || "");
  if (!FAV_KINDS.has(kind) || !key) return res.status(400).json({ error: "طلب غير صالح." });
  db.prepare("DELETE FROM user_favorites WHERE user_id = ? AND kind = ? AND item_key = ?").run(req.user.id, kind, key);
  res.json({ ok: true });
});

app.get("/api/gifs", auth, async (req, res) => {
  const providers = [];
  if (GIPHY_API_KEY) providers.push(["Giphy", fetchGiphy]);
  if (KLIPY_API_KEY) providers.push(["Klipy", fetchKlipy]);

  providers.push(["nekos.best", fetchNekos]);   // مجاني وبدون مفتاح، يعمل دائماً

  const q = String(req.query.q || "").trim().slice(0, 80);
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 50);
  const cacheKey = `${q}|${page}`;

  const hit = gifCache.get(cacheKey);
  if (hit && Date.now() - hit.at < GIF_CACHE_TTL) return res.json(hit.data);

  const settled = await Promise.allSettled(providers.map(([, fn]) => fn(q, page)));
  const ok = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") ok.push(s.value);
    else console.error(`${providers[i][0]} GIF fetch failed:`, s.reason && s.reason.message);
  });

  if (ok.length === 0) {
    return res.status(502).json({ error: "تعذر جلب الصور المتحركة حالياً." });
  }

  const seen = new Set();
  const merged = interleave(ok.map(o => o.results)).filter(g => !seen.has(g.id) && seen.add(g.id));
  const data = {
    configured: true,
    results: merged,
    next: ok.some(o => o.hasNext) ? page + 1 : null,
    sources: providers.map(([name]) => name)
  };

  if (gifCache.size > 300) gifCache.clear();
  gifCache.set(cacheKey, { at: Date.now(), data });
  res.json(data);
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "حدث خطأ في الطلب." });
});

// فهارس تسرّع فتح الدردشات
db.exec(`CREATE INDEX IF NOT EXISTS group_messages_group ON group_messages(group_id, id);
CREATE INDEX IF NOT EXISTS group_messages_sender ON group_messages(sender_id);
CREATE INDEX IF NOT EXISTS group_attachments_msg ON group_message_attachments(message_id);
CREATE INDEX IF NOT EXISTS messages_receiver ON messages(receiver_id, sender_id, id);
CREATE INDEX IF NOT EXISTS group_members_user ON group_members(user_id);`);

// ----- Spin يومي (gacha): لفة واحدة كل يوم بتوقيت بغداد -----
const spinArt = require("./public/spin-art.js");
const SPIN_DIR = path.join(DATA_DIR, "spin_frames");
fs.mkdirSync(SPIN_DIR, { recursive: true });
app.use("/spin-frames", express.static(SPIN_DIR));
db.exec(`CREATE TABLE IF NOT EXISTS spin_log (user_id INTEGER NOT NULL, day TEXT NOT NULL, prize TEXT NOT NULL, PRIMARY KEY(user_id, day));
CREATE TABLE IF NOT EXISTS spin_wins (user_id INTEGER NOT NULL, set_id TEXT NOT NULL, PRIMARY KEY(user_id, set_id));`);
for (const s of spinArt.SETS) {
  fs.writeFileSync(path.join(SPIN_DIR, s.id + ".svg"), spinArt.avatar(s));
  if (!decorationExists(s.id)) db.prepare("INSERT INTO site_decorations(deco_key,name,url,game_only) VALUES(?,?,?,1)").run(s.id, s.name, "/spin-frames/" + s.id + ".svg");
  db.prepare("UPDATE site_decorations SET name = ? WHERE deco_key = ?").run(s.name, s.id);
  PROFILE_FRAMES.push(s.id);
}
const spinDay = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const spinState = id => ({
  used: !!db.prepare("SELECT 1 FROM spin_log WHERE user_id = ? AND day = ?").get(id, spinDay()),
  owned: db.prepare("SELECT set_id FROM spin_wins WHERE user_id = ?").all(id).map(r => r.set_id),
  coins: userCoinState(id).coins,
  history: db.prepare("SELECT prize FROM spin_log WHERE user_id = ? ORDER BY day DESC").all(id).map(r => JSON.parse(r.prize))
});
app.get("/api/spin", auth, (req, res) => res.json(spinState(req.user.id)));
const doSpin = db.transaction(id => {
  const state = spinState(id);
  if (state.used) return null;
  const left = spinArt.SETS.filter(s => !state.owned.includes(s.id));
  // 20% طقم لا يملكه (حسب ندرة الدرجة)، وإلا عملات من 500 إلى 3000
  let prize = { coins: crypto.randomInt(500, 3001) };
  if (left.length && crypto.randomInt(100) < 20) {
    const tiers = [...new Set(left.map(s => s.tier))];
    let roll = crypto.randomInt(tiers.reduce((n, t) => n + spinArt.RARITY[t].weight, 0));
    const tier = tiers.find(t => (roll -= spinArt.RARITY[t].weight) < 0);
    const pool = left.filter(s => s.tier === tier);
    prize = { set: pool[crypto.randomInt(pool.length)].id };
  }
  db.prepare("INSERT INTO spin_log(user_id,day,prize) VALUES(?,?,?)").run(id, spinDay(), JSON.stringify(prize));
  if (prize.set) db.prepare("INSERT INTO spin_wins(user_id,set_id) VALUES(?,?)").run(id, prize.set);
  else db.prepare("UPDATE users SET coins = coins + ? WHERE id = ?").run(prize.coins, id);
  return prize;
});
app.post("/api/spin", auth, (req, res) => {
  const prize = doSpin(req.user.id);
  if (!prize) return res.status(429).json({ error: "You already used today’s spin. Come back tomorrow." });
  io.to("user:" + req.user.id).emit("coins-updated", { ...userCoinState(req.user.id), earned: prize.coins || 0 });
  if (prize.set) io.to("user:" + req.user.id).emit("site-assets-updated");
  res.json({ prize, ...spinState(req.user.id) });
});
app.post("/api/spin/equip", auth, (req, res) => {
  const id = String(req.body?.id ?? "");
  if (!spinArt.SETS.some(s => s.id === id) || !userMayUseDecoration(req.user.id, id)) return res.status(403).json({ error: "You don’t own this set." });
  db.prepare("UPDATE users SET avatar_decoration = ?, profile_frame = ? WHERE id = ?").run(id, id, req.user.id);
  io.emit("user-updated", safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id)));
  io.emit("profile-frame", { userId: req.user.id, frame: id });
  res.json({ ok: true });
});

server.listen(PORT, () => console.log(`KRYON Chat running on ${PORT}`));
const backups = persistence.startBackups(db, BACKUP_DIR, {
  intervalMin: process.env.BACKUP_INTERVAL_MIN, keep: process.env.BACKUP_KEEP
});
persistence.installShutdown(db, backups, server);
