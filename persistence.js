// حماية البيانات: نسخ احتياطي تلقائي لقاعدة البيانات + استرجاع تلقائي إن اختفت.
// لا يغيّر أي جدول ولا أي بيانات؛ يعمل فقط حول ملف chat.sqlite.
const fs = require("fs");
const path = require("path");

const DB_FILE = "chat.sqlite";
const PREFIX = "chat-";
const SUFFIX = ".sqlite";

function listBackups(dir) {
  try {
    return fs.readdirSync(dir)
      .filter(f => f.startsWith(PREFIX) && f.endsWith(SUFFIX))
      .sort(); // الاسم يحتوي التاريخ فالأحدث في النهاية
  } catch { return []; }
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

// تُستدعى قبل فتح قاعدة البيانات: إذا لم توجد القاعدة (أو كانت فارغة الحجم) وتوجد نسخة احتياطية، تُسترجع أحدث نسخة.
function restoreIfMissing(dataDir, backupDir) {
  const dbPath = path.join(dataDir, DB_FILE);
  let missing = true;
  try { missing = fs.statSync(dbPath).size === 0; } catch {}
  if (!missing) return false;
  const list = listBackups(backupDir);
  if (!list.length) return false;
  const latest = path.join(backupDir, list[list.length - 1]);
  try {
    for (const ext of ["-wal", "-shm"]) { try { fs.unlinkSync(dbPath + ext); } catch {} }
    fs.copyFileSync(latest, dbPath);
    console.log(`[persistence] قاعدة البيانات مفقودة — تم استرجاع آخر نسخة احتياطية: ${latest}`);
    return true;
  } catch (e) {
    console.error("[persistence] فشل الاسترجاع:", e.message);
    return false;
  }
}

function startBackups(db, backupDir, opts = {}) {
  const intervalMin = Math.max(1, Number(opts.intervalMin) || 60);
  const keep = Math.max(2, Number(opts.keep) || 48);
  fs.mkdirSync(backupDir, { recursive: true });
  let running = false;

  async function backupNow(reason) {
    if (running) return;
    running = true;
    const tmp = path.join(backupDir, `.tmp-${stamp()}`);
    const final = path.join(backupDir, `${PREFIX}${stamp()}${SUFFIX}`);
    try {
      await db.backup(tmp);         // نسخة متسقة حتى أثناء عمل الموقع
      fs.renameSync(tmp, final);    // لا تظهر نسخة ناقصة أبداً
      const old = listBackups(backupDir).slice(0, -keep);
      for (const f of old) { try { fs.unlinkSync(path.join(backupDir, f)); } catch {} }
      console.log(`[persistence] نسخة احتياطية (${reason}): ${path.basename(final)}`);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      console.error("[persistence] فشل النسخ الاحتياطي:", e.message);
    } finally { running = false; }
  }

  backupNow("startup");
  const timer = setInterval(() => backupNow("scheduled"), intervalMin * 60 * 1000);
  timer.unref();
  return { backupNow, stop: () => clearInterval(timer) };
}

// إغلاق نظيف: يدمج ملف WAL في القاعدة قبل الخروج حتى لا يضيع شيء.
function installShutdown(db, backups, server) {
  let done = false;
  async function shutdown(sig) {
    if (done) return; done = true;
    console.log(`[persistence] ${sig}: إغلاق وحفظ البيانات...`);
    try { server.close(); } catch {}
    try { await backups.backupNow("shutdown"); } catch {}
    try { db.pragma("wal_checkpoint(TRUNCATE)"); db.close(); } catch (e) { console.error(e.message); }
    process.exit(0);
  }
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

module.exports = { restoreIfMissing, startBackups, installShutdown, listBackups };
