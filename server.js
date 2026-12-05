'use strict';
/*  Hydrogen Pharmacy CRM — نظام إدارة عملاء صيدلية هيدروجين
    Node.js >= 22.13  (يستخدم قاعدة SQLite المدمجة في Node)        */
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const express = require('express');
const ExcelJS = require('exceljs');
const { DatabaseSync } = require('node:sqlite');
const IQ = require('./lib/iraq');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const SESSION_HOURS = Number(process.env.SESSION_HOURS) || 12;
const TZ = process.env.TZ_OFFSET || '+03:00'; // توقيت بغداد
fs.mkdirSync(DATA_DIR, { recursive: true });

// ───────────────────────────── قاعدة البيانات ─────────────────────────────
const db = new DatabaseSync(path.join(DATA_DIR, 'hydrogen-crm.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','staff')),
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  gender TEXT CHECK (gender IN ('male','female')),
  phone TEXT NOT NULL UNIQUE,
  governorate TEXT NOT NULL,
  source TEXT,
  tags TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_c_gov ON customers(governorate);
CREATE INDEX IF NOT EXISTS ix_c_created ON customers(created_at);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','notified','done','cancelled')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_r_customer ON requests(customer_id);
CREATE INDEX IF NOT EXISTS ix_r_status ON requests(status);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO settings VALUES ('pharmacy_name', 'صيدلية هيدروجين');
`);

const now = () => new Date().toISOString();
const q = (sql) => db.prepare(sql);
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
const setting = k => q('SELECT value FROM settings WHERE key=?').get(k)?.value;
const localDayToIso = (d, endOfDay) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return null;
  const t = new Date(`${d}T00:00:00${TZ}`);
  if (endOfDay) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
};
const todayLocal = () => new Date(Date.now() + offsetMs()).toISOString().slice(0, 10);
function offsetMs() { const m = TZ.match(/([+-])(\d\d):(\d\d)/); return m ? (m[1] === '-' ? -1 : 1) * (m[2] * 3600e3 + m[3] * 60e3) : 0; }

function log(user, action, details = '') {
  q('INSERT INTO activity (user_id,user_name,action,details,created_at) VALUES (?,?,?,?,?)')
    .run(user?.id ?? null, user ? `${user.full_name} (${user.username})` : null, action, details, now());
}

// ───────────────────────────── كلمات المرور والجلسات ─────────────────────────────
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [, saltHex, hashHex] = String(stored).split('$');
  if (!saltHex || !hashHex) return false;
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, 'hex'));
}
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const COOKIE = 'h2crm_session';

function createSession(res, userId, secure) {
  const token = crypto.randomBytes(32).toString('base64url');
  const exp = new Date(Date.now() + SESSION_HOURS * 3600e3);
  q('INSERT INTO sessions VALUES (?,?,?)').run(sha(token), userId, exp.toISOString());
  q('DELETE FROM sessions WHERE expires_at < ?').run(now());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure, expires: exp, path: '/' });
}
function readCookie(req, name) {
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

// حماية من تخمين كلمة المرور: 5 محاولات فاشلة = قفل 10 دقائق
const failed = new Map();
function loginBlocked(key) {
  const f = failed.get(key);
  return f && f.count >= 5 && Date.now() - f.last < 10 * 60e3;
}
function loginFailed(key) {
  const f = failed.get(key) || { count: 0, last: 0 };
  if (Date.now() - f.last > 10 * 60e3) f.count = 0;
  f.count++; f.last = Date.now(); failed.set(key, f);
}

const validUsername = u => /^[a-zA-Z0-9._-]{3,32}$/.test(u || '');
const validPassword = p => typeof p === 'string' && p.length >= 8 && p.length <= 128;
const userOut = u => u && ({ id: u.id, username: u.username, full_name: u.full_name, role: u.role, active: !!u.active, created_at: u.created_at, last_login_at: u.last_login_at });

// ───────────────────────────── التطبيق ─────────────────────────────
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
  });
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: '1h' }));

const api = express.Router();
api.use(express.json({ limit: '30mb' }));
// حماية CSRF: كل طلب تعديل لازم يحمل هذا الترويسة (المتصفح ما يرسلها من مواقع ثانية)
api.use((req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-H2') !== '1') return res.status(403).json({ error: 'طلب غير مسموح' });
  next();
});
// تحميل المستخدم من الجلسة
api.use((req, res, next) => {
  const t = readCookie(req, COOKIE);
  if (t) {
    const row = q(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`).get(sha(t), now());
    if (row) req.user = row;
  }
  next();
});
const auth = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'يرجى تسجيل الدخول' });
  if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'ليس لديك صلاحية لهذا الإجراء' });
  next();
};
const ADMIN = ['owner', 'admin'];
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ── الإعداد الأول: أول مستخدم = الأدمن الرئيسي ──
api.get('/setup-status', (req, res) => {
  res.json({ needsSetup: !q('SELECT 1 FROM users LIMIT 1').get(), pharmacy_name: setting('pharmacy_name') });
});
api.post('/setup', (req, res) => {
  const { username, full_name, password } = req.body || {};
  if (!validUsername(username)) return res.status(400).json({ error: 'اسم المستخدم: 3-32 حرف إنكليزي أو أرقام بدون مسافات' });
  if (!validPassword(password)) return res.status(400).json({ error: 'كلمة المرور لازم 8 أحرف على الأقل' });
  if (!String(full_name || '').trim()) return res.status(400).json({ error: 'اكتب الاسم الكامل' });
  const created = tx(() => {
    if (q('SELECT 1 FROM users LIMIT 1').get()) return null;
    const r = q('INSERT INTO users (username,full_name,password_hash,role,created_at) VALUES (?,?,?,?,?)')
      .run(username.trim(), full_name.trim(), hashPassword(password), 'owner', now());
    return Number(r.lastInsertRowid);
  });
  if (!created) return res.status(409).json({ error: 'تم إعداد النظام مسبقاً' });
  const u = q('SELECT * FROM users WHERE id=?').get(created);
  log(u, 'إعداد النظام', 'إنشاء حساب الأدمن الرئيسي');
  createSession(res, created, req.secure);
  res.json({ user: userOut(u) });
});

api.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const key = `${req.ip}|${String(username || '').toLowerCase()}`;
  if (loginBlocked(key)) return res.status(429).json({ error: 'محاولات كثيرة. حاول بعد 10 دقائق' });
  const u = q('SELECT * FROM users WHERE username=?').get(String(username || '').trim());
  if (!u || !verifyPassword(String(password || ''), u.password_hash)) {
    loginFailed(key);
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
  }
  if (!u.active) return res.status(403).json({ error: 'هذا الحساب موقوف. راجع الإدارة' });
  failed.delete(key);
  q('UPDATE users SET last_login_at=? WHERE id=?').run(now(), u.id);
  createSession(res, u.id, req.secure);
  log(u, 'تسجيل دخول');
  res.json({ user: userOut(u) });
});
api.post('/logout', (req, res) => {
  const t = readCookie(req, COOKIE);
  if (t) q('DELETE FROM sessions WHERE token_hash=?').run(sha(t));
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});
api.get('/me', auth(), (req, res) => res.json({ user: userOut(req.user), pharmacy_name: setting('pharmacy_name') }));
api.post('/me/password', auth(), (req, res) => {
  const { current, password } = req.body || {};
  if (!verifyPassword(String(current || ''), req.user.password_hash)) return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  if (!validPassword(password)) return res.status(400).json({ error: 'كلمة المرور الجديدة لازم 8 أحرف على الأقل' });
  q('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), req.user.id);
  q('DELETE FROM sessions WHERE user_id=?').run(req.user.id);
  createSession(res, req.user.id, req.secure);
  log(req.user, 'تغيير كلمة المرور');
  res.json({ ok: true });
});

// ── بيانات مساعدة للواجهة ──
api.get('/meta', auth(), (req, res) => {
  const tags = new Set();
  for (const r of q(`SELECT tags FROM customers WHERE tags<>''`).all()) r.tags.split(',').filter(Boolean).forEach(t => tags.add(t));
  res.json({
    governorates: IQ.GOVERNORATES.map(g => ({ key: g.key, ar: g.ar })),
    users: q('SELECT id, full_name, username FROM users ORDER BY full_name').all(),
    tags: [...tags].sort((a, b) => a.localeCompare(b, 'ar')),
    sources: SOURCES,
  });
});
const SOURCES = ['زيارة الصيدلية', 'اتصال هاتفي', 'واتساب', 'فيسبوك / انستغرام', 'توصية من زبون', 'استيراد ملف', 'أخرى'];

// ── العملاء ──
function cleanTags(v) {
  const arr = Array.isArray(v) ? v : String(v || '').split(/[,،]/);
  const out = [...new Set(arr.map(t => String(t).trim().replace(/,/g, '')).filter(Boolean).map(t => t.slice(0, 40)))].slice(0, 15);
  return out.length ? `,${out.join(',')},` : '';
}
function buildFilter(p) {
  const where = [], params = [];
  const s = String(p.q || '').trim();
  if (s) {
    const digits = IQ.toLatinDigits(s).replace(/\D/g, '');
    if (digits.length >= 3 && digits.length >= s.replace(/\s/g, '').length - 1) {
      const d = digits.replace(/^00/, '').replace(/^964/, '').replace(/^0/, '');
      where.push('c.phone LIKE ?'); params.push(`%${d}%`);
    } else {
      where.push('(c.name LIKE ? OR c.notes LIKE ?)'); params.push(`%${s}%`, `%${s}%`);
    }
  }
  const govs = String(p.gov || '').split(',').filter(g => IQ.GOV_BY_KEY[g]);
  if (govs.length) { where.push(`c.governorate IN (${govs.map(() => '?').join(',')})`); params.push(...govs); }
  if (p.gender === 'male' || p.gender === 'female') { where.push('c.gender=?'); params.push(p.gender); }
  if (p.gender === 'unknown') where.push('c.gender IS NULL');
  if (p.tag) { where.push('c.tags LIKE ?'); params.push(`%,${String(p.tag).replace(/[%_]/g, '')},%`); }
  if (p.source) { where.push('c.source=?'); params.push(String(p.source)); }
  if (p.created_by) { where.push('c.created_by=?'); params.push(Number(p.created_by)); }
  const from = localDayToIso(p.from), to = localDayToIso(p.to, true);
  if (from) { where.push('c.created_at>=?'); params.push(from); }
  if (to) { where.push('c.created_at<?'); params.push(to); }
  if (p.open === '1') where.push(`EXISTS (SELECT 1 FROM requests r WHERE r.customer_id=c.id AND r.status='open')`);
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}
const SORTS = { new: 'c.created_at DESC', old: 'c.created_at ASC', name: 'c.name COLLATE NOCASE ASC', activity: 'c.last_activity_at DESC' };
const CUSTOMER_COLS = `c.*, u.full_name AS created_by_name,
  (SELECT COUNT(*) FROM requests r WHERE r.customer_id=c.id) AS requests_count,
  (SELECT COUNT(*) FROM requests r WHERE r.customer_id=c.id AND r.status='open') AS open_requests`;
function customerOut(c) {
  return {
    id: c.id, name: c.name, gender: c.gender, phone: c.phone, phone_local: IQ.localPhone(c.phone), phone_display: IQ.formatPhone(c.phone),
    governorate: c.governorate, governorate_ar: IQ.GOV_BY_KEY[c.governorate]?.ar || c.governorate,
    source: c.source, tags: c.tags.split(',').filter(Boolean), notes: c.notes,
    created_by_name: c.created_by_name, created_at: c.created_at, updated_at: c.updated_at, last_activity_at: c.last_activity_at,
    requests_count: c.requests_count, open_requests: c.open_requests,
  };
}

api.get('/customers', auth(), (req, res) => {
  const f = buildFilter(req.query);
  const size = Math.min(Math.max(Number(req.query.size) || 25, 10), 100);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const total = q(`SELECT COUNT(*) n FROM customers c ${f.sql}`).get(...f.params).n;
  const rows = q(`SELECT ${CUSTOMER_COLS} FROM customers c LEFT JOIN users u ON u.id=c.created_by ${f.sql}
    ORDER BY ${SORTS[req.query.sort] || SORTS.new} LIMIT ? OFFSET ?`).all(...f.params, size, (page - 1) * size);
  res.json({ total, page, size, rows: rows.map(customerOut) });
});

api.get('/customers/lookup', auth(), (req, res) => {
  const phone = IQ.normalizePhone(req.query.phone);
  if (!phone) return res.json({ valid: false });
  const c = q(`SELECT ${CUSTOMER_COLS} FROM customers c LEFT JOIN users u ON u.id=c.created_by WHERE c.phone=?`).get(phone);
  res.json({ valid: true, phone, existing: c ? customerOut(c) : null });
});

function validateCustomer(b, partial) {
  const out = {};
  if (!partial || b.name !== undefined) {
    out.name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!out.name) return { error: 'اسم الزبون مطلوب' };
  }
  if (!partial || b.gender !== undefined) {
    if (!['male', 'female'].includes(b.gender)) return { error: 'اختر جنس الزبون' };
    out.gender = b.gender;
  }
  if (!partial || b.phone !== undefined) {
    out.phone = IQ.normalizePhone(b.phone);
    if (!out.phone) return { error: 'رقم الهاتف غير صحيح. مثال: 07701234567' };
  }
  if (!partial || b.governorate !== undefined) {
    out.governorate = IQ.matchGovernorate(b.governorate);
    if (!out.governorate) return { error: 'اختر المحافظة' };
  }
  if (b.source !== undefined) out.source = SOURCES.includes(b.source) ? b.source : null;
  if (b.tags !== undefined) out.tags = cleanTags(b.tags);
  if (b.notes !== undefined) out.notes = String(b.notes || '').slice(0, 2000);
  return { data: out };
}
const getCustomer = id => q(`SELECT ${CUSTOMER_COLS} FROM customers c LEFT JOIN users u ON u.id=c.created_by WHERE c.id=?`).get(id);

api.post('/customers', auth(), (req, res) => {
  const v = validateCustomer(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  const d = v.data;
  const dup = q('SELECT id, name FROM customers WHERE phone=?').get(d.phone);
  if (dup) return res.status(409).json({ error: `الرقم موجود مسبقاً باسم: ${dup.name}`, existing_id: dup.id });
  const t = now();
  const id = tx(() => {
    const r = q(`INSERT INTO customers (name,gender,phone,governorate,source,tags,notes,created_by,created_at,updated_at,last_activity_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(d.name, d.gender, d.phone, d.governorate, d.source ?? null, d.tags ?? '', d.notes ?? '', req.user.id, t, t, t);
    const cid = Number(r.lastInsertRowid);
    const item = String(req.body.first_request || '').trim();
    if (item) q('INSERT INTO requests (customer_id,item,created_by,created_at,updated_by,updated_at) VALUES (?,?,?,?,?,?)').run(cid, item.slice(0, 300), req.user.id, t, req.user.id, t);
    return cid;
  });
  log(req.user, 'إضافة عميل', `${d.name} — ${IQ.localPhone(d.phone)}`);
  res.json({ customer: customerOut(getCustomer(id)) });
});

api.get('/customers/:id', auth(), (req, res) => {
  const c = getCustomer(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'العميل غير موجود' });
  const requests = q(`SELECT r.*, u1.full_name created_by_name, u2.full_name updated_by_name FROM requests r
    LEFT JOIN users u1 ON u1.id=r.created_by LEFT JOIN users u2 ON u2.id=r.updated_by
    WHERE r.customer_id=? ORDER BY r.created_at DESC`).all(c.id);
  res.json({ customer: customerOut(c), requests });
});

api.put('/customers/:id', auth(), (req, res) => {
  const c = q('SELECT * FROM customers WHERE id=?').get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'العميل غير موجود' });
  const v = validateCustomer(req.body || {}, true);
  if (v.error) return res.status(400).json({ error: v.error });
  const d = v.data;
  if (d.phone && d.phone !== c.phone) {
    const dup = q('SELECT name FROM customers WHERE phone=? AND id<>?').get(d.phone, c.id);
    if (dup) return res.status(409).json({ error: `الرقم موجود مسبقاً باسم: ${dup.name}` });
  }
  const keys = Object.keys(d);
  if (keys.length) {
    q(`UPDATE customers SET ${keys.map(k => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...keys.map(k => d[k]), now(), c.id);
    log(req.user, 'تعديل عميل', `${d.name || c.name} — ${IQ.localPhone(d.phone || c.phone)}`);
  }
  res.json({ customer: customerOut(getCustomer(c.id)) });
});

api.delete('/customers/:id', auth(...ADMIN), (req, res) => {
  const c = q('SELECT * FROM customers WHERE id=?').get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'العميل غير موجود' });
  q('DELETE FROM customers WHERE id=?').run(c.id);
  log(req.user, 'حذف عميل', `${c.name} — ${IQ.localPhone(c.phone)}`);
  res.json({ ok: true });
});

// ── طلبات العملاء (الأدوية/المنتجات المطلوبة) ──
const REQ_STATUS = { open: 'بانتظار التوفير', notified: 'تم التبليغ', done: 'تم الاستلام', cancelled: 'ملغي' };
api.post('/customers/:id/requests', auth(), (req, res) => {
  const c = q('SELECT id,name FROM customers WHERE id=?').get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'العميل غير موجود' });
  const item = String(req.body?.item || '').trim().slice(0, 300);
  if (!item) return res.status(400).json({ error: 'اكتب اسم الدواء أو المنتج المطلوب' });
  const t = now();
  tx(() => {
    q('INSERT INTO requests (customer_id,item,notes,created_by,created_at,updated_by,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(c.id, item, String(req.body?.notes || '').slice(0, 1000), req.user.id, t, req.user.id, t);
    q('UPDATE customers SET last_activity_at=? WHERE id=?').run(t, c.id);
  });
  log(req.user, 'إضافة طلب', `${c.name}: ${item}`);
  res.json({ ok: true });
});
api.put('/requests/:id', auth(), (req, res) => {
  const r = q('SELECT r.*, c.name cname FROM requests r JOIN customers c ON c.id=r.customer_id WHERE r.id=?').get(Number(req.params.id));
  if (!r) return res.status(404).json({ error: 'الطلب غير موجود' });
  const status = req.body?.status;
  if (!REQ_STATUS[status]) return res.status(400).json({ error: 'حالة غير صحيحة' });
  const t = now();
  tx(() => {
    q('UPDATE requests SET status=?, updated_by=?, updated_at=? WHERE id=?').run(status, req.user.id, t, r.id);
    q('UPDATE customers SET last_activity_at=? WHERE id=?').run(t, r.customer_id);
  });
  log(req.user, 'تحديث طلب', `${r.cname}: ${r.item} ← ${REQ_STATUS[status]}`);
  res.json({ ok: true });
});
api.delete('/requests/:id', auth(...ADMIN), (req, res) => {
  const r = q('SELECT r.*, c.name cname FROM requests r JOIN customers c ON c.id=r.customer_id WHERE r.id=?').get(Number(req.params.id));
  if (!r) return res.status(404).json({ error: 'الطلب غير موجود' });
  q('DELETE FROM requests WHERE id=?').run(r.id);
  log(req.user, 'حذف طلب', `${r.cname}: ${r.item}`);
  res.json({ ok: true });
});
api.get('/requests', auth(), (req, res) => {
  const status = REQ_STATUS[req.query.status] ? req.query.status : 'open';
  const s = String(req.query.q || '').trim();
  const params = [status];
  let extra = '';
  if (s) { extra = 'AND (r.item LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)'; params.push(`%${s}%`, `%${s}%`, `%${IQ.toLatinDigits(s).replace(/\D/g, '').replace(/^0/, '') || '~'}%`); }
  const rows = q(`SELECT r.*, c.name customer_name, c.phone, c.governorate, u.full_name created_by_name
    FROM requests r JOIN customers c ON c.id=r.customer_id LEFT JOIN users u ON u.id=r.created_by
    WHERE r.status=? ${extra} ORDER BY r.created_at ${status === 'open' ? 'ASC' : 'DESC'} LIMIT 500`).all(...params);
  const items = q(`SELECT item, COUNT(*) n FROM requests WHERE status='open' GROUP BY item COLLATE NOCASE ORDER BY n DESC LIMIT 10`).all();
  res.json({
    rows: rows.map(r => ({ ...r, phone_local: IQ.localPhone(r.phone), phone_display: IQ.formatPhone(r.phone), governorate_ar: IQ.GOV_BY_KEY[r.governorate]?.ar })),
    top_items: items,
  });
});

// ── الإحصائيات ──
api.get('/stats', auth(), (req, res) => {
  const today = localDayToIso(todayLocal());
  const d = new Date(today); const week = new Date(d - 6 * 864e5).toISOString();
  const month = localDayToIso(todayLocal().slice(0, 8) + '01');
  const n = (sql, ...p) => q(sql).get(...p).n;
  const byGov = q('SELECT governorate, COUNT(*) n FROM customers GROUP BY governorate ORDER BY n DESC').all()
    .map(r => ({ ...r, ar: IQ.GOV_BY_KEY[r.governorate]?.ar || r.governorate }));
  const daily = [];
  for (let i = 13; i >= 0; i--) {
    const start = new Date(new Date(today).getTime() - i * 864e5), end = new Date(start.getTime() + 864e5);
    daily.push({ day: new Date(start.getTime() + offsetMs()).toISOString().slice(0, 10), n: n('SELECT COUNT(*) n FROM customers WHERE created_at>=? AND created_at<?', start.toISOString(), end.toISOString()) });
  }
  res.json({
    total: n('SELECT COUNT(*) n FROM customers'),
    today: n('SELECT COUNT(*) n FROM customers WHERE created_at>=?', today),
    week: n('SELECT COUNT(*) n FROM customers WHERE created_at>=?', week),
    month: n('SELECT COUNT(*) n FROM customers WHERE created_at>=?', month),
    open_requests: n(`SELECT COUNT(*) n FROM requests WHERE status='open'`),
    male: n(`SELECT COUNT(*) n FROM customers WHERE gender='male'`),
    female: n(`SELECT COUNT(*) n FROM customers WHERE gender='female'`),
    by_governorate: byGov,
    daily,
    by_staff: q(`SELECT u.full_name, COUNT(*) n FROM customers c JOIN users u ON u.id=c.created_by WHERE c.created_at>=? GROUP BY u.id ORDER BY n DESC LIMIT 8`).all(month),
    mine_today: n('SELECT COUNT(*) n FROM customers WHERE created_by=? AND created_at>=?', req.user.id, today),
  });
});

// ── التصدير (للأدمن فقط) ──
function splitName(name) {
  const parts = String(name).trim().split(/\s+/);
  return { fn: parts[0] || '', ln: parts.length > 1 ? parts[parts.length - 1] : '' };
}
const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const fileStamp = () => todayLocal();

api.get('/export', auth(...ADMIN), wrap(async (req, res) => {
  const f = buildFilter(req.query);
  const rows = q(`SELECT ${CUSTOMER_COLS} FROM customers c LEFT JOIN users u ON u.id=c.created_by ${f.sql} ORDER BY c.created_at DESC`).all(...f.params);
  const format = req.query.format;
  const govLabel = String(req.query.gov || '').split(',').filter(g => IQ.GOV_BY_KEY[g]).map(g => IQ.GOV_BY_KEY[g].ar).join('، ') || 'كل المحافظات';
  log(req.user, 'تصدير بيانات', `${format === 'meta' ? 'ملف ميتا' : 'ملف إكسل'} — ${rows.length} عميل — ${govLabel}`);

  if (format === 'meta') {
    // صيغة Meta Custom Audience: معرّفات بأسماء أعمدة ميتا الرسمية، الرقم دولي بدون + ولا أصفار
    const withNames = req.query.names !== '0';
    const head = withNames ? ['phone', 'fn', 'ln', 'gen', 'st', 'country'] : ['phone', 'gen', 'st', 'country'];
    const lines = [head.join(',')];
    for (const c of rows) {
      const { fn, ln } = splitName(c.name);
      const gen = c.gender === 'male' ? 'm' : c.gender === 'female' ? 'f' : '';
      const st = IQ.GOV_BY_KEY[c.governorate]?.en.replace(/\s+/g, '') || '';
      const vals = withNames ? [c.phone, fn, ln, gen, st, 'iq'] : [c.phone, gen, st, 'iq'];
      lines.push(vals.map(csvCell).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="meta-audience-${fileStamp()}.csv"`);
    return res.send(lines.join('\n') + '\n');
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hydrogen CRM';
  const ws = wb.addWorksheet('العملاء', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'الاسم', key: 'name', width: 28 }, { header: 'الجنس', key: 'gender', width: 9 },
    { header: 'رقم الهاتف', key: 'phone', width: 16 }, { header: 'المحافظة', key: 'gov', width: 14 },
    { header: 'المصدر', key: 'source', width: 18 }, { header: 'التصنيفات', key: 'tags', width: 22 },
    { header: 'الطلبات', key: 'reqs', width: 9 }, { header: 'ملاحظات', key: 'notes', width: 30 },
    { header: 'أضافه', key: 'by', width: 18 }, { header: 'تاريخ الإضافة', key: 'date', width: 14 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B9C93' } };
  for (const c of rows) ws.addRow({
    name: c.name, gender: c.gender === 'male' ? 'ذكر' : c.gender === 'female' ? 'أنثى' : '', phone: IQ.localPhone(c.phone),
    gov: IQ.GOV_BY_KEY[c.governorate]?.ar, source: c.source || '', tags: c.tags.split(',').filter(Boolean).join('، '),
    reqs: c.requests_count, notes: c.notes, by: c.created_by_name || '', date: new Date(new Date(c.created_at).getTime() + offsetMs()).toISOString().slice(0, 10),
  });
  ws.getColumn('phone').numFmt = '@';
  ws.autoFilter = { from: 'A1', to: 'J1' };
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="customers-${fileStamp()}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}));

// ── الاستيراد (للأدمن فقط) ──
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
api.post('/import/parse', auth(...ADMIN), express.raw({ type: () => true, limit: '25mb' }), wrap(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'الملف فارغ' });
  let rows;
  if (buf[0] === 0x50 && buf[1] === 0x4b) { // xlsx
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buf); } catch { return res.status(400).json({ error: 'تعذر قراءة ملف الإكسل' }); }
    const ws = wb.worksheets.find(w => w.actualRowCount > 0);
    if (!ws) return res.status(400).json({ error: 'الملف لا يحتوي بيانات' });
    rows = [];
    const cols = ws.actualColumnCount || ws.columnCount;
    ws.eachRow({ includeEmpty: false }, r => {
      const arr = [];
      for (let i = 1; i <= cols; i++) {
        const cell = r.getCell(i);
        let v = cell.value;
        if (v && typeof v === 'object') v = v.result ?? v.text ?? (v.richText ? v.richText.map(t => t.text).join('') : cell.text);
        if (typeof v === 'number') v = Number.isInteger(v) ? v.toFixed(0) : String(v);
        arr.push(v == null ? '' : String(v));
      }
      rows.push(arr);
    });
  } else if (buf[0] === 0xd0 && buf[1] === 0xcf) {
    return res.status(400).json({ error: 'صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو CSV' });
  } else {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch { text = new TextDecoder('windows-1256').decode(buf); } // ملفات إكسل العربية القديمة
    rows = parseCsv(text);
  }
  rows = rows.filter(r => r.some(v => String(v).trim()));
  if (rows.length > 50001) return res.status(400).json({ error: 'الحد الأقصى 50,000 صف بالملف الواحد' });
  res.json({ rows });
}));

api.post('/import/commit', auth(...ADMIN), (req, res) => {
  const { rows, mapping = {}, header = true, on_duplicate = 'skip', default_governorate, default_gender, tags, source } = req.body || {};
  if (!Array.isArray(rows) || !rows.length) return res.status(400).json({ error: 'لا توجد بيانات' });
  if (mapping.phone == null || mapping.phone === '') return res.status(400).json({ error: 'حدد عمود رقم الهاتف' });
  const defGov = IQ.matchGovernorate(default_governorate);
  const defGender = ['male', 'female'].includes(default_gender) ? default_gender : null;
  const extraTags = cleanTags(tags).split(',').filter(Boolean);
  const src = SOURCES.includes(source) ? source : 'استيراد ملف';
  const col = (r, k) => (mapping[k] === '' || mapping[k] == null) ? '' : String(r[Number(mapping[k])] ?? '').trim();
  const report = { added: 0, updated: 0, skipped: 0, errors: [] };
  const seen = new Set();
  const t = now();
  const start = header ? 1 : 0;
  const findStmt = q('SELECT * FROM customers WHERE phone=?');
  const ins = q(`INSERT INTO customers (name,gender,phone,governorate,source,tags,notes,created_by,created_at,updated_at,last_activity_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const upd = q('UPDATE customers SET name=?, gender=?, governorate=?, tags=?, notes=?, updated_at=? WHERE id=?');
  tx(() => {
    for (let i = start; i < rows.length; i++) {
      const r = rows[i]; const line = i + 1;
      if (!Array.isArray(r)) continue;
      const rawPhone = col(r, 'phone');
      const phone = IQ.normalizePhone(rawPhone);
      if (!phone) { report.errors.push({ line, reason: rawPhone ? 'رقم غير صحيح' : 'بدون رقم', row: r }); continue; }
      if (seen.has(phone)) { report.skipped++; continue; }
      seen.add(phone);
      const name = col(r, 'name').replace(/\s+/g, ' ').slice(0, 120);
      const govRaw = col(r, 'governorate');
      const gov = IQ.matchGovernorate(govRaw) || defGov;
      const gender = IQ.matchGender(col(r, 'gender')) || defGender;
      const rowTags = cleanTags([...col(r, 'tags').split(/[,،]/), ...extraTags]);
      const notes = col(r, 'notes').slice(0, 2000);
      const ex = findStmt.get(phone);
      if (ex) {
        if (on_duplicate !== 'update') { report.skipped++; continue; }
        const merged = cleanTags([...ex.tags.split(','), ...rowTags.split(',')]);
        upd.run(name || ex.name, gender || ex.gender, IQ.matchGovernorate(govRaw) || ex.governorate, merged,
          notes ? (ex.notes ? ex.notes + '\n' + notes : notes) : ex.notes, t, ex.id);
        report.updated++; continue;
      }
      if (!name) { report.errors.push({ line, reason: 'بدون اسم', row: r }); continue; }
      if (!gov) { report.errors.push({ line, reason: govRaw ? `محافظة غير معروفة: ${govRaw}` : 'بدون محافظة', row: r }); continue; }
      ins.run(name, gender, phone, gov, src, rowTags, notes, req.user.id, t, t, t);
      report.added++;
    }
  });
  log(req.user, 'استيراد ملف', `أُضيف ${report.added} — حُدّث ${report.updated} — تُخطّي ${report.skipped} — أخطاء ${report.errors.length}`);
  res.json(report);
});

api.get('/import/template', auth(...ADMIN), wrap(async (req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('العملاء', { views: [{ rightToLeft: true }] });
  ws.columns = [{ header: 'الاسم', width: 26 }, { header: 'الجنس', width: 10 }, { header: 'رقم الهاتف', width: 16, style: { numFmt: '@' } }, { header: 'المحافظة', width: 14 }, { header: 'ملاحظات', width: 30 }];
  ws.getRow(1).font = { bold: true };
  ws.addRow(['علي حسين كاظم', 'ذكر', '07701234567', 'بغداد', '']);
  ws.addRow(['زينب محمد', 'أنثى', '07812345678', 'البصرة', 'زبونة دائمة']);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="import-template.xlsx"');
  await wb.xlsx.write(res); res.end();
}));

// ── المستخدمون ──
// الأدمن الرئيسي: كل شيء. الأدمن: يضيف موظفين وأدمنية، ما يقدر يعدّل الأدمن الرئيسي. الموظف: إدارة العملاء فقط بدون تصدير/استيراد/حذف.
api.get('/users', auth(...ADMIN), (req, res) => {
  const rows = q(`SELECT u.*, (SELECT COUNT(*) FROM customers c WHERE c.created_by=u.id) customers_added FROM users u ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, full_name`).all();
  res.json({ rows: rows.map(u => ({ ...userOut(u), customers_added: u.customers_added })) });
});
api.post('/users', auth(...ADMIN), (req, res) => {
  const { username, full_name, password, role } = req.body || {};
  if (!validUsername(username)) return res.status(400).json({ error: 'اسم المستخدم: 3-32 حرف إنكليزي أو أرقام بدون مسافات' });
  if (!String(full_name || '').trim()) return res.status(400).json({ error: 'اكتب الاسم الكامل' });
  if (!validPassword(password)) return res.status(400).json({ error: 'كلمة المرور لازم 8 أحرف على الأقل' });
  if (!['admin', 'staff'].includes(role)) return res.status(400).json({ error: 'اختر نوع الحساب' });
  if (q('SELECT 1 FROM users WHERE username=?').get(username.trim())) return res.status(409).json({ error: 'اسم المستخدم مستخدم مسبقاً' });
  q('INSERT INTO users (username,full_name,password_hash,role,created_by,created_at) VALUES (?,?,?,?,?,?)')
    .run(username.trim(), full_name.trim(), hashPassword(password), role, req.user.id, now());
  log(req.user, 'إضافة مستخدم', `${full_name.trim()} (${username.trim()}) — ${role === 'admin' ? 'أدمن' : 'موظف'}`);
  res.json({ ok: true });
});
api.put('/users/:id', auth(...ADMIN), (req, res) => {
  const u = q('SELECT * FROM users WHERE id=?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (u.role === 'owner' && req.user.role !== 'owner') return res.status(403).json({ error: 'لا يمكن تعديل الأدمن الرئيسي' });
  const b = req.body || {}; const changes = [];
  if (b.full_name !== undefined) {
    if (!String(b.full_name).trim()) return res.status(400).json({ error: 'اكتب الاسم الكامل' });
    q('UPDATE users SET full_name=? WHERE id=?').run(String(b.full_name).trim(), u.id); changes.push('الاسم');
  }
  if (b.role !== undefined && u.role !== 'owner') {
    if (!['admin', 'staff'].includes(b.role)) return res.status(400).json({ error: 'نوع حساب غير صحيح' });
    q('UPDATE users SET role=? WHERE id=?').run(b.role, u.id); changes.push(b.role === 'admin' ? 'ترقية لأدمن' : 'تحويل لموظف');
  }
  if (b.active !== undefined && u.role !== 'owner') {
    if (u.id === req.user.id) return res.status(400).json({ error: 'لا يمكنك إيقاف حسابك' });
    q('UPDATE users SET active=? WHERE id=?').run(b.active ? 1 : 0, u.id);
    if (!b.active) q('DELETE FROM sessions WHERE user_id=?').run(u.id);
    changes.push(b.active ? 'تفعيل' : 'إيقاف');
  }
  if (b.password !== undefined) {
    if (!validPassword(b.password)) return res.status(400).json({ error: 'كلمة المرور لازم 8 أحرف على الأقل' });
    q('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), u.id);
    q('DELETE FROM sessions WHERE user_id=?').run(u.id);
    changes.push('تغيير كلمة المرور');
  }
  log(req.user, 'تعديل مستخدم', `${u.full_name} (${u.username}): ${changes.join('، ')}`);
  res.json({ ok: true });
});
api.delete('/users/:id', auth(...ADMIN), (req, res) => {
  const u = q('SELECT * FROM users WHERE id=?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (u.role === 'owner') return res.status(403).json({ error: 'لا يمكن حذف الأدمن الرئيسي' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'لا يمكنك حذف حسابك' });
  q('DELETE FROM users WHERE id=?').run(u.id);
  log(req.user, 'حذف مستخدم', `${u.full_name} (${u.username})`);
  res.json({ ok: true });
});

// ── سجل النشاط ──
api.get('/activity', auth(...ADMIN), (req, res) => {
  const where = [], params = [];
  if (req.query.user) { where.push('user_id=?'); params.push(Number(req.query.user)); }
  if (req.query.action) { where.push('action=?'); params.push(String(req.query.action)); }
  const page = Math.max(Number(req.query.page) || 1, 1);
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = q(`SELECT COUNT(*) n FROM activity ${w}`).get(...params).n;
  const rows = q(`SELECT * FROM activity ${w} ORDER BY id DESC LIMIT 50 OFFSET ?`).all(...params, (page - 1) * 50);
  const actions = q('SELECT DISTINCT action FROM activity ORDER BY action').all().map(r => r.action);
  res.json({ total, page, rows, actions });
});

// ── الإعدادات والنسخ الاحتياطي (الأدمن الرئيسي) ──
api.put('/settings', auth('owner'), (req, res) => {
  const name = String(req.body?.pharmacy_name || '').trim().slice(0, 80);
  if (name) q(`INSERT INTO settings VALUES ('pharmacy_name', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(name);
  log(req.user, 'تعديل الإعدادات');
  res.json({ ok: true });
});
api.get('/backup', auth('owner'), (req, res) => {
  const tmp = path.join(os.tmpdir(), `h2crm-backup-${Date.now()}.db`);
  db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
  log(req.user, 'نسخة احتياطية', 'تنزيل قاعدة البيانات');
  res.download(tmp, `hydrogen-crm-backup-${fileStamp()}.db`, () => fs.unlink(tmp, () => {}));
});

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'غير موجود' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'الملف كبير جداً' });
  console.error(err);
  res.status(500).json({ error: 'حدث خطأ في الخادم' });
});

app.listen(PORT, () => {
  console.log(`\n  ✅ Hydrogen CRM يعمل الآن:  http://localhost:${PORT}\n  📁 البيانات محفوظة في: ${DATA_DIR}\n`);
});
