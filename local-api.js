'use strict';
/*  Hydrogen CRM — نسخة بدون سيرفر (تشتغل على GitHub Pages)
    كل البيانات تنحفظ داخل المتصفح (localStorage) على نفس الجهاز.
    هذا الملف يقوم بدور السيرفر القديم: نفس المسارات ونفس القواعد والصلاحيات.  */
(() => {
  const IQ = globalThis.IQ;
  const DB_KEY = 'h2crm-db-v1';
  const SESSION_KEY = 'h2crm-session';
  const SESSION_HOURS = 12;
  const TZ_MS = 3 * 3600e3; // توقيت بغداد +03:00
  const SOURCES = ['زيارة الصيدلية', 'اتصال هاتفي', 'واتساب', 'فيسبوك / انستغرام', 'توصية من زبون', 'استيراد ملف', 'أخرى'];
  const REQ_STATUS = { open: 'بانتظار التوفير', notified: 'تم التبليغ', done: 'تم الاستلام', cancelled: 'ملغي' };
  const ADMIN = ['owner', 'admin'];

  // ───────── التخزين ─────────
  const emptyDb = () => ({ v: 1, seq: { users: 0, customers: 0, requests: 0, activity: 0 }, users: [], customers: [], requests: [], activity: [],
    settings: { pharmacy_name: 'صيدلية هيدروجين' }, seeded: false });
  let db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(DB_KEY)) || emptyDb(); } catch { db = emptyDb(); }
    if (!db.seeded) seedCustomers();
  }
  function save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch { throw httpErr(507, 'مساحة التخزين بالمتصفح امتلأت. نزّل نسخة احتياطية وراجع الإدارة'); }
  }
  const nextId = t => ++db.seq[t];
  const now = () => new Date().toISOString();
  const todayLocal = () => new Date(Date.now() + TZ_MS).toISOString().slice(0, 10);
  const localDayToIso = (d, endOfDay) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return null;
    const t = new Date(`${d}T00:00:00+03:00`);
    if (endOfDay) t.setUTCDate(t.getUTCDate() + 1);
    return t.toISOString();
  };
  const userById = id => db.users.find(u => u.id === id);
  const custById = id => db.customers.find(c => c.id === id);
  const lc = s => String(s ?? '').toLowerCase();

  function httpErr(status, error, extra = {}) { const e = new Error(error); e.status = status; e.data = { error, ...extra }; return e; }
  function log(user, action, details = '') {
    db.activity.push({ id: nextId('activity'), user_id: user?.id ?? null, user_name: user ? `${user.full_name} (${user.username})` : null, action, details, created_at: now() });
    if (db.activity.length > 5000) db.activity.splice(0, db.activity.length - 5000);
  }

  // ───────── كلمات المرور (PBKDF2) ─────────
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  async function pbkdf2(pw, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, key, 256));
  }
  async function hashPassword(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `pbkdf2$${hex(salt)}$${await pbkdf2(pw, salt)}`; }
  async function verifyPassword(pw, stored) {
    const [, s, h] = String(stored).split('$');
    if (!s || !h) return false;
    return (await pbkdf2(pw, unhex(s))) === h;
  }

  // ───────── الجلسة ─────────
  function currentUser() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY));
      if (!s || s.exp < Date.now()) return null;
      const u = userById(s.uid);
      return u && u.active && u.pw_ver === s.pw ? u : null;
    } catch { return null; }
  }
  const createSession = u => localStorage.setItem(SESSION_KEY, JSON.stringify({ uid: u.id, pw: u.pw_ver, exp: Date.now() + SESSION_HOURS * 3600e3 }));
  const failed = new Map();
  const loginBlocked = k => { const f = failed.get(k); return f && f.count >= 5 && Date.now() - f.last < 10 * 60e3; };
  const loginFailed = k => { const f = failed.get(k) || { count: 0, last: 0 }; if (Date.now() - f.last > 10 * 60e3) f.count = 0; f.count++; f.last = Date.now(); failed.set(k, f); };

  const validUsername = u => /^[a-zA-Z0-9._-]{3,32}$/.test(u || '');
  const validPassword = p => typeof p === 'string' && p.length >= 8 && p.length <= 128;
  const userOut = u => u && ({ id: u.id, username: u.username, full_name: u.full_name, role: u.role, active: !!u.active, created_at: u.created_at, last_login_at: u.last_login_at });

  // ───────── العملاء ─────────
  function cleanTags(v) {
    const arr = Array.isArray(v) ? v : String(v || '').split(/[,،]/);
    const out = [...new Set(arr.map(t => String(t).trim().replace(/,/g, '')).filter(Boolean).map(t => t.slice(0, 40)))].slice(0, 15);
    return out.length ? `,${out.join(',')},` : '';
  }
  function filterCustomers(p) {
    const s = String(p.q || '').trim();
    let test = [];
    if (s) {
      const digits = IQ.toLatinDigits(s).replace(/\D/g, '');
      if (digits.length >= 3 && digits.length >= s.replace(/\s/g, '').length - 1) {
        const d = digits.replace(/^00/, '').replace(/^964/, '').replace(/^0/, '');
        test.push(c => c.phone.includes(d));
      } else { const ls = lc(s); test.push(c => lc(c.name).includes(ls) || lc(c.notes).includes(ls)); }
    }
    const govs = String(p.gov || '').split(',').filter(g => IQ.GOV_BY_KEY[g]);
    if (govs.length) test.push(c => govs.includes(c.governorate));
    if (p.gender === 'male' || p.gender === 'female') test.push(c => c.gender === p.gender);
    if (p.gender === 'unknown') test.push(c => !c.gender);
    if (p.tag) { const t = `,${p.tag},`; test.push(c => c.tags.includes(t)); }
    if (p.source) test.push(c => c.source === p.source);
    if (p.created_by) { const id = Number(p.created_by); test.push(c => c.created_by === id); }
    const from = localDayToIso(p.from), to = localDayToIso(p.to, true);
    if (from) test.push(c => c.created_at >= from);
    if (to) test.push(c => c.created_at < to);
    if (p.open === '1') { const open = new Set(db.requests.filter(r => r.status === 'open').map(r => r.customer_id)); test.push(c => open.has(c.id)); }
    return db.customers.filter(c => test.every(f => f(c)));
  }
  const SORTS = {
    new: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
    old: (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id,
    name: (a, b) => a.name.localeCompare(b.name, 'ar'),
    activity: (a, b) => b.last_activity_at.localeCompare(a.last_activity_at),
  };
  function customerOut(c) {
    const reqs = db.requests.filter(r => r.customer_id === c.id);
    return {
      id: c.id, name: c.name, gender: c.gender, phone: c.phone, phone_local: IQ.localPhone(c.phone), phone_display: IQ.formatPhone(c.phone),
      governorate: c.governorate, governorate_ar: IQ.GOV_BY_KEY[c.governorate]?.ar || c.governorate,
      source: c.source, tags: c.tags.split(',').filter(Boolean), notes: c.notes,
      created_by_name: userById(c.created_by)?.full_name || null, created_at: c.created_at, updated_at: c.updated_at, last_activity_at: c.last_activity_at,
      requests_count: reqs.length, open_requests: reqs.filter(r => r.status === 'open').length,
    };
  }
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
  const reqOut = r => ({ ...r, created_by_name: userById(r.created_by)?.full_name || null, updated_by_name: userById(r.updated_by)?.full_name || null });

  // ───────── الاستيراد (يُستخدم للملفات وللعملاء التجريبيين) ─────────
  function importRows({ rows, mapping = {}, header = true, on_duplicate = 'skip', default_governorate, default_gender, tags, source }, user) {
    if (!Array.isArray(rows) || !rows.length) throw httpErr(400, 'لا توجد بيانات');
    if (mapping.phone == null || mapping.phone === '') throw httpErr(400, 'حدد عمود رقم الهاتف');
    const defGov = IQ.matchGovernorate(default_governorate);
    const defGender = ['male', 'female'].includes(default_gender) ? default_gender : null;
    const extraTags = cleanTags(tags).split(',').filter(Boolean);
    const src = SOURCES.includes(source) ? source : 'استيراد ملف';
    const col = (r, k) => (mapping[k] === '' || mapping[k] == null) ? '' : String(r[Number(mapping[k])] ?? '').trim();
    const report = { added: 0, updated: 0, skipped: 0, errors: [] };
    const seen = new Set();
    const byPhone = new Map(db.customers.map(c => [c.phone, c]));
    const t = now();
    for (let i = header ? 1 : 0; i < rows.length; i++) {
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
      const ex = byPhone.get(phone);
      if (ex) {
        if (on_duplicate !== 'update') { report.skipped++; continue; }
        Object.assign(ex, { name: name || ex.name, gender: gender || ex.gender, governorate: IQ.matchGovernorate(govRaw) || ex.governorate,
          tags: cleanTags([...ex.tags.split(','), ...rowTags.split(',')]), notes: notes ? (ex.notes ? ex.notes + '\n' + notes : notes) : ex.notes, updated_at: t });
        report.updated++; continue;
      }
      if (!name) { report.errors.push({ line, reason: 'بدون اسم', row: r }); continue; }
      if (!gov) { report.errors.push({ line, reason: govRaw ? `محافظة غير معروفة: ${govRaw}` : 'بدون محافظة', row: r }); continue; }
      const c = { id: nextId('customers'), name, gender, phone, governorate: gov, source: src, tags: rowTags, notes, created_by: user?.id ?? null, created_at: t, updated_at: t, last_activity_at: t };
      db.customers.push(c); byPhone.set(phone, c);
      report.added++;
    }
    return report;
  }
  function seedCustomers() {
    db.seeded = true;
    const seed = globalThis.H2_SEED;
    if (Array.isArray(seed) && seed.length && !db.customers.length) {
      const rep = importRows({ rows: seed, header: false, mapping: { name: '0', gender: '1', phone: '2', governorate: '3', notes: '4', tags: '5' } }, null);
      log(null, 'استيراد ملف', `عملاء تجريبيين — أُضيف ${rep.added} — أخطاء ${rep.errors.length}`);
    }
    save();
  }

  // ───────── ملفات (تصدير/استيراد) ─────────
  let xlsxLoading;
  function loadXLSX() {
    if (globalThis.XLSX) return Promise.resolve(globalThis.XLSX);
    return xlsxLoading ||= new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = () => ok(globalThis.XLSX); s.onerror = () => { xlsxLoading = null; no(httpErr(503, 'تعذر تحميل أداة الإكسل. تأكد من الإنترنت')); };
      document.head.appendChild(s);
    });
  }
  function saveFile(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function saveXlsx(name, sheetName, aoa, widths) {
    const X = await loadXLSX();
    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = widths.map(w => ({ wch: w }));
    const wb = X.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    X.utils.book_append_sheet(wb, ws, sheetName);
    saveFile(name, new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
  function splitName(name) { const p = String(name).trim().split(/\s+/); return { fn: p[0] || '', ln: p.length > 1 ? p[p.length - 1] : '' }; }
  const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0];
    const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; }
      else if (ch === '"') inQ = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // ───────── المسارات ─────────
  const routes = [];
  const on = (method, pattern, roles, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:id/g, '(\\d+)') + '$'), roles, fn });
  const AUTH = [], PUBLIC = null;

  on('GET', '/setup-status', PUBLIC, () => ({ needsSetup: !db.users.length, pharmacy_name: db.settings.pharmacy_name }));
  on('POST', '/setup', PUBLIC, async ({ body: { username, full_name, password } = {} }) => {
    if (!validUsername(username)) throw httpErr(400, 'اسم المستخدم: 3-32 حرف إنكليزي أو أرقام بدون مسافات');
    if (!validPassword(password)) throw httpErr(400, 'كلمة المرور لازم 8 أحرف على الأقل');
    if (!String(full_name || '').trim()) throw httpErr(400, 'اكتب الاسم الكامل');
    if (db.users.length) throw httpErr(409, 'تم إعداد النظام مسبقاً');
    const u = { id: nextId('users'), username: username.trim(), full_name: full_name.trim(), password_hash: await hashPassword(password), pw_ver: 1,
      role: 'owner', active: 1, created_by: null, created_at: now(), last_login_at: null };
    db.users.push(u);
    log(u, 'إعداد النظام', 'إنشاء حساب الأدمن الرئيسي');
    createSession(u);
    return { user: userOut(u) };
  });
  on('POST', '/login', PUBLIC, async ({ body: { username, password } = {} }) => {
    const key = lc(username).trim();
    if (loginBlocked(key)) throw httpErr(429, 'محاولات كثيرة. حاول بعد 10 دقائق');
    const u = db.users.find(x => lc(x.username) === key);
    if (!u || !(await verifyPassword(String(password || ''), u.password_hash))) { loginFailed(key); throw httpErr(401, 'اسم المستخدم أو كلمة المرور غير صحيحة'); }
    if (!u.active) throw httpErr(403, 'هذا الحساب موقوف. راجع الإدارة');
    failed.delete(key);
    u.last_login_at = now();
    createSession(u);
    log(u, 'تسجيل دخول');
    return { user: userOut(u) };
  });
  on('POST', '/logout', PUBLIC, () => { localStorage.removeItem(SESSION_KEY); return { ok: true }; });
  on('GET', '/me', AUTH, ({ user }) => ({ user: userOut(user), pharmacy_name: db.settings.pharmacy_name }));
  on('POST', '/me/password', AUTH, async ({ user, body: { current, password } = {} }) => {
    if (!(await verifyPassword(String(current || ''), user.password_hash))) throw httpErr(400, 'كلمة المرور الحالية غير صحيحة');
    if (!validPassword(password)) throw httpErr(400, 'كلمة المرور الجديدة لازم 8 أحرف على الأقل');
    user.password_hash = await hashPassword(password); user.pw_ver++;
    createSession(user);
    log(user, 'تغيير كلمة المرور');
    return { ok: true };
  });

  on('GET', '/meta', AUTH, () => {
    const tags = new Set();
    for (const c of db.customers) c.tags.split(',').filter(Boolean).forEach(t => tags.add(t));
    return {
      governorates: IQ.GOVERNORATES.map(g => ({ key: g.key, ar: g.ar })),
      users: db.users.map(u => ({ id: u.id, full_name: u.full_name, username: u.username })).sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar')),
      tags: [...tags].sort((a, b) => a.localeCompare(b, 'ar')),
      sources: SOURCES,
    };
  });

  on('GET', '/customers', AUTH, ({ query }) => {
    const all = filterCustomers(query).sort(SORTS[query.sort] || SORTS.new);
    const size = Math.min(Math.max(Number(query.size) || 25, 10), 100);
    const page = Math.max(Number(query.page) || 1, 1);
    return { total: all.length, page, size, rows: all.slice((page - 1) * size, page * size).map(customerOut) };
  });
  on('GET', '/customers/lookup', AUTH, ({ query }) => {
    const phone = IQ.normalizePhone(query.phone);
    if (!phone) return { valid: false };
    const c = db.customers.find(x => x.phone === phone);
    return { valid: true, phone, existing: c ? customerOut(c) : null };
  });
  on('POST', '/customers', AUTH, ({ user, body = {} }) => {
    const v = validateCustomer(body);
    if (v.error) throw httpErr(400, v.error);
    const d = v.data;
    const dup = db.customers.find(c => c.phone === d.phone);
    if (dup) throw httpErr(409, `الرقم موجود مسبقاً باسم: ${dup.name}`, { existing_id: dup.id });
    const t = now();
    const c = { id: nextId('customers'), name: d.name, gender: d.gender, phone: d.phone, governorate: d.governorate, source: d.source ?? null,
      tags: d.tags ?? '', notes: d.notes ?? '', created_by: user.id, created_at: t, updated_at: t, last_activity_at: t };
    db.customers.push(c);
    const item = String(body.first_request || '').trim();
    if (item) db.requests.push({ id: nextId('requests'), customer_id: c.id, item: item.slice(0, 300), notes: '', status: 'open', created_by: user.id, created_at: t, updated_by: user.id, updated_at: t });
    log(user, 'إضافة عميل', `${d.name} — ${IQ.localPhone(d.phone)}`);
    return { customer: customerOut(c) };
  });
  on('GET', '/customers/:id', AUTH, ({ params: [id] }) => {
    const c = custById(id);
    if (!c) throw httpErr(404, 'العميل غير موجود');
    const requests = db.requests.filter(r => r.customer_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(reqOut);
    return { customer: customerOut(c), requests };
  });
  on('PUT', '/customers/:id', AUTH, ({ user, params: [id], body = {} }) => {
    const c = custById(id);
    if (!c) throw httpErr(404, 'العميل غير موجود');
    const v = validateCustomer(body, true);
    if (v.error) throw httpErr(400, v.error);
    const d = v.data;
    if (d.phone && d.phone !== c.phone) {
      const dup = db.customers.find(x => x.phone === d.phone && x.id !== c.id);
      if (dup) throw httpErr(409, `الرقم موجود مسبقاً باسم: ${dup.name}`);
    }
    if (Object.keys(d).length) { Object.assign(c, d, { updated_at: now() }); log(user, 'تعديل عميل', `${c.name} — ${IQ.localPhone(c.phone)}`); }
    return { customer: customerOut(c) };
  });
  on('DELETE', '/customers/:id', ADMIN, ({ user, params: [id] }) => {
    const c = custById(id);
    if (!c) throw httpErr(404, 'العميل غير موجود');
    db.customers = db.customers.filter(x => x.id !== c.id);
    db.requests = db.requests.filter(r => r.customer_id !== c.id);
    log(user, 'حذف عميل', `${c.name} — ${IQ.localPhone(c.phone)}`);
    return { ok: true };
  });

  on('POST', '/customers/:id/requests', AUTH, ({ user, params: [id], body = {} }) => {
    const c = custById(id);
    if (!c) throw httpErr(404, 'العميل غير موجود');
    const item = String(body.item || '').trim().slice(0, 300);
    if (!item) throw httpErr(400, 'اكتب اسم الدواء أو المنتج المطلوب');
    const t = now();
    db.requests.push({ id: nextId('requests'), customer_id: c.id, item, notes: String(body.notes || '').slice(0, 1000), status: 'open', created_by: user.id, created_at: t, updated_by: user.id, updated_at: t });
    c.last_activity_at = t;
    log(user, 'إضافة طلب', `${c.name}: ${item}`);
    return { ok: true };
  });
  on('PUT', '/requests/:id', AUTH, ({ user, params: [id], body = {} }) => {
    const r = db.requests.find(x => x.id === id);
    if (!r) throw httpErr(404, 'الطلب غير موجود');
    if (!REQ_STATUS[body.status]) throw httpErr(400, 'حالة غير صحيحة');
    const t = now(); const c = custById(r.customer_id);
    Object.assign(r, { status: body.status, updated_by: user.id, updated_at: t });
    if (c) c.last_activity_at = t;
    log(user, 'تحديث طلب', `${c?.name}: ${r.item} ← ${REQ_STATUS[body.status]}`);
    return { ok: true };
  });
  on('DELETE', '/requests/:id', ADMIN, ({ user, params: [id] }) => {
    const r = db.requests.find(x => x.id === id);
    if (!r) throw httpErr(404, 'الطلب غير موجود');
    db.requests = db.requests.filter(x => x.id !== r.id);
    log(user, 'حذف طلب', `${custById(r.customer_id)?.name}: ${r.item}`);
    return { ok: true };
  });
  on('GET', '/requests', AUTH, ({ query }) => {
    const status = REQ_STATUS[query.status] ? query.status : 'open';
    const s = lc(String(query.q || '').trim());
    const sd = IQ.toLatinDigits(s).replace(/\D/g, '').replace(/^0/, '');
    let rows = db.requests.filter(r => r.status === status).map(r => ({ r, c: custById(r.customer_id) })).filter(x => x.c);
    if (s) rows = rows.filter(({ r, c }) => lc(r.item).includes(s) || lc(c.name).includes(s) || (sd && c.phone.includes(sd)));
    rows.sort((a, b) => status === 'open' ? a.r.created_at.localeCompare(b.r.created_at) : b.r.created_at.localeCompare(a.r.created_at));
    const counts = new Map();
    for (const r of db.requests) if (r.status === 'open') { const k = lc(r.item); const e = counts.get(k) || { item: r.item, n: 0 }; e.n++; counts.set(k, e); }
    return {
      rows: rows.slice(0, 500).map(({ r, c }) => ({ ...r, customer_name: c.name, phone: c.phone, governorate: c.governorate, created_by_name: userById(r.created_by)?.full_name || null,
        phone_local: IQ.localPhone(c.phone), phone_display: IQ.formatPhone(c.phone), governorate_ar: IQ.GOV_BY_KEY[c.governorate]?.ar })),
      top_items: [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 10),
    };
  });

  on('GET', '/stats', AUTH, ({ user }) => {
    const today = localDayToIso(todayLocal());
    const week = new Date(new Date(today) - 6 * 864e5).toISOString();
    const month = localDayToIso(todayLocal().slice(0, 8) + '01');
    const C = db.customers, since = t => C.filter(c => c.created_at >= t);
    const gov = new Map(); for (const c of C) gov.set(c.governorate, (gov.get(c.governorate) || 0) + 1);
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const start = new Date(new Date(today).getTime() - i * 864e5), end = new Date(start.getTime() + 864e5);
      const a = start.toISOString(), b = end.toISOString();
      daily.push({ day: new Date(start.getTime() + TZ_MS).toISOString().slice(0, 10), n: C.filter(c => c.created_at >= a && c.created_at < b).length });
    }
    const staff = new Map(); for (const c of since(month)) { const u = userById(c.created_by); if (u) staff.set(u.id, { full_name: u.full_name, n: (staff.get(u.id)?.n || 0) + 1 }); }
    return {
      total: C.length, today: since(today).length, week: since(week).length, month: since(month).length,
      open_requests: db.requests.filter(r => r.status === 'open').length,
      male: C.filter(c => c.gender === 'male').length, female: C.filter(c => c.gender === 'female').length,
      by_governorate: [...gov].map(([g, n]) => ({ governorate: g, n, ar: IQ.GOV_BY_KEY[g]?.ar || g })).sort((a, b) => b.n - a.n),
      daily,
      by_staff: [...staff.values()].sort((a, b) => b.n - a.n).slice(0, 8),
      mine_today: since(today).filter(c => c.created_by === user.id).length,
    };
  });

  on('GET', '/export', ADMIN, async ({ user, query }) => {
    const rows = filterCustomers(query).sort(SORTS.new);
    const govLabel = String(query.gov || '').split(',').filter(g => IQ.GOV_BY_KEY[g]).map(g => IQ.GOV_BY_KEY[g].ar).join('، ') || 'كل المحافظات';
    if (query.format === 'meta') {
      const withNames = query.names !== '0';
      const lines = [(withNames ? ['phone', 'fn', 'ln', 'gen', 'st', 'country'] : ['phone', 'gen', 'st', 'country']).join(',')];
      for (const c of rows) {
        const { fn, ln } = splitName(c.name);
        const gen = c.gender === 'male' ? 'm' : c.gender === 'female' ? 'f' : '';
        const st = IQ.GOV_BY_KEY[c.governorate]?.en.replace(/\s+/g, '') || '';
        lines.push((withNames ? [c.phone, fn, ln, gen, st, 'iq'] : [c.phone, gen, st, 'iq']).map(csvCell).join(','));
      }
      saveFile(`meta-audience-${todayLocal()}.csv`, new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' }));
    } else {
      const aoa = [['الاسم', 'الجنس', 'رقم الهاتف', 'المحافظة', 'المصدر', 'التصنيفات', 'الطلبات', 'ملاحظات', 'أضافه', 'تاريخ الإضافة']];
      for (const c of rows) {
        const o = customerOut(c);
        aoa.push([c.name, c.gender === 'male' ? 'ذكر' : c.gender === 'female' ? 'أنثى' : '', o.phone_local, o.governorate_ar, c.source || '', o.tags.join('، '),
          o.requests_count, c.notes, o.created_by_name || '', new Date(new Date(c.created_at).getTime() + TZ_MS).toISOString().slice(0, 10)]);
      }
      await saveXlsx(`customers-${todayLocal()}.xlsx`, 'العملاء', aoa, [28, 9, 16, 14, 18, 22, 9, 30, 18, 14]);
    }
    log(user, 'تصدير بيانات', `${query.format === 'meta' ? 'ملف ميتا' : 'ملف إكسل'} — ${rows.length} عميل — ${govLabel}`);
    return { ok: true };
  });

  on('POST', '/import/parse', ADMIN, async ({ body: file }) => {
    if (!file || !file.size) throw httpErr(400, 'الملف فارغ');
    if (file.size > 25 * 1024 * 1024) throw httpErr(413, 'الملف كبير جداً');
    const buf = new Uint8Array(await file.arrayBuffer());
    let rows;
    if (buf[0] === 0x50 && buf[1] === 0x4b) {
      const X = await loadXLSX();
      let wb; try { wb = X.read(buf, { type: 'array' }); } catch { throw httpErr(400, 'تعذر قراءة ملف الإكسل'); }
      const ws = wb.SheetNames.map(n => wb.Sheets[n]).find(s => s['!ref']);
      if (!ws) throw httpErr(400, 'الملف لا يحتوي بيانات');
      rows = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }).map(r => r.map(v => String(v ?? '')));
    } else if (buf[0] === 0xd0 && buf[1] === 0xcf) {
      throw httpErr(400, 'صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو CSV');
    } else {
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1256').decode(buf); }
      rows = parseCsv(text);
    }
    rows = rows.filter(r => r.some(v => String(v).trim()));
    if (rows.length > 50001) throw httpErr(400, 'الحد الأقصى 50,000 صف بالملف الواحد');
    return { rows };
  });
  on('POST', '/import/commit', ADMIN, ({ user, body = {} }) => {
    const report = importRows(body, user);
    log(user, 'استيراد ملف', `أُضيف ${report.added} — حُدّث ${report.updated} — تُخطّي ${report.skipped} — أخطاء ${report.errors.length}`);
    return report;
  });
  on('GET', '/import/template', ADMIN, async () => {
    await saveXlsx('import-template.xlsx', 'العملاء', [['الاسم', 'الجنس', 'رقم الهاتف', 'المحافظة', 'ملاحظات'],
      ['علي حسين كاظم', 'ذكر', '07701234567', 'بغداد', ''], ['زينب محمد', 'أنثى', '07812345678', 'البصرة', 'زبونة دائمة']], [26, 10, 16, 14, 30]);
    return { ok: true };
  });

  on('GET', '/users', ADMIN, () => {
    const order = { owner: 0, admin: 1, staff: 2 };
    return { rows: [...db.users].sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name, 'ar'))
      .map(u => ({ ...userOut(u), customers_added: db.customers.filter(c => c.created_by === u.id).length })) };
  });
  on('POST', '/users', ADMIN, async ({ user, body: { username, full_name, password, role } = {} }) => {
    if (!validUsername(username)) throw httpErr(400, 'اسم المستخدم: 3-32 حرف إنكليزي أو أرقام بدون مسافات');
    if (!String(full_name || '').trim()) throw httpErr(400, 'اكتب الاسم الكامل');
    if (!validPassword(password)) throw httpErr(400, 'كلمة المرور لازم 8 أحرف على الأقل');
    if (!['admin', 'staff'].includes(role)) throw httpErr(400, 'اختر نوع الحساب');
    if (db.users.some(u => lc(u.username) === lc(username.trim()))) throw httpErr(409, 'اسم المستخدم مستخدم مسبقاً');
    db.users.push({ id: nextId('users'), username: username.trim(), full_name: full_name.trim(), password_hash: await hashPassword(password), pw_ver: 1,
      role, active: 1, created_by: user.id, created_at: now(), last_login_at: null });
    log(user, 'إضافة مستخدم', `${full_name.trim()} (${username.trim()}) — ${role === 'admin' ? 'أدمن' : 'موظف'}`);
    return { ok: true };
  });
  on('PUT', '/users/:id', ADMIN, async ({ user, params: [id], body: b = {} }) => {
    const u = userById(id);
    if (!u) throw httpErr(404, 'المستخدم غير موجود');
    if (u.role === 'owner' && user.role !== 'owner') throw httpErr(403, 'لا يمكن تعديل الأدمن الرئيسي');
    const changes = [];
    if (b.full_name !== undefined) {
      if (!String(b.full_name).trim()) throw httpErr(400, 'اكتب الاسم الكامل');
      u.full_name = String(b.full_name).trim(); changes.push('الاسم');
    }
    if (b.role !== undefined && u.role !== 'owner') {
      if (!['admin', 'staff'].includes(b.role)) throw httpErr(400, 'نوع حساب غير صحيح');
      u.role = b.role; changes.push(b.role === 'admin' ? 'ترقية لأدمن' : 'تحويل لموظف');
    }
    if (b.active !== undefined && u.role !== 'owner') {
      if (u.id === user.id) throw httpErr(400, 'لا يمكنك إيقاف حسابك');
      u.active = b.active ? 1 : 0; changes.push(b.active ? 'تفعيل' : 'إيقاف');
    }
    if (b.password !== undefined) {
      if (!validPassword(b.password)) throw httpErr(400, 'كلمة المرور لازم 8 أحرف على الأقل');
      u.password_hash = await hashPassword(b.password); u.pw_ver++;
      if (u.id === user.id) createSession(u);
      changes.push('تغيير كلمة المرور');
    }
    log(user, 'تعديل مستخدم', `${u.full_name} (${u.username}): ${changes.join('، ')}`);
    return { ok: true };
  });
  on('DELETE', '/users/:id', ADMIN, ({ user, params: [id] }) => {
    const u = userById(id);
    if (!u) throw httpErr(404, 'المستخدم غير موجود');
    if (u.role === 'owner') throw httpErr(403, 'لا يمكن حذف الأدمن الرئيسي');
    if (u.id === user.id) throw httpErr(400, 'لا يمكنك حذف حسابك');
    db.users = db.users.filter(x => x.id !== u.id);
    for (const c of db.customers) if (c.created_by === u.id) c.created_by = null;
    for (const r of db.requests) { if (r.created_by === u.id) r.created_by = null; if (r.updated_by === u.id) r.updated_by = null; }
    for (const a of db.activity) if (a.user_id === u.id) a.user_id = null;
    log(user, 'حذف مستخدم', `${u.full_name} (${u.username})`);
    return { ok: true };
  });

  on('GET', '/activity', ADMIN, ({ query }) => {
    let rows = [...db.activity].reverse();
    if (query.user) { const id = Number(query.user); rows = rows.filter(a => a.user_id === id); }
    if (query.action) rows = rows.filter(a => a.action === query.action);
    const page = Math.max(Number(query.page) || 1, 1);
    return { total: rows.length, page, rows: rows.slice((page - 1) * 50, page * 50), actions: [...new Set(db.activity.map(a => a.action))].sort((a, b) => a.localeCompare(b, 'ar')) };
  });

  on('PUT', '/settings', ['owner'], ({ user, body = {} }) => {
    const name = String(body.pharmacy_name || '').trim().slice(0, 80);
    if (name) db.settings.pharmacy_name = name;
    log(user, 'تعديل الإعدادات');
    return { ok: true };
  });
  on('GET', '/backup', ['owner'], ({ user }) => {
    log(user, 'نسخة احتياطية', 'تنزيل قاعدة البيانات');
    save();
    saveFile(`hydrogen-crm-backup-${todayLocal()}.json`, new Blob([JSON.stringify(db)], { type: 'application/json' }));
    return { ok: true };
  });
  on('POST', '/restore', ['owner'], async ({ user, body: file }) => {
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw httpErr(400, 'ملف النسخة الاحتياطية غير صالح'); }
    if (!data || !Array.isArray(data.users) || !Array.isArray(data.customers) || !data.seq) throw httpErr(400, 'ملف النسخة الاحتياطية غير صالح');
    if (!data.users.some(u => u.role === 'owner')) throw httpErr(400, 'النسخة لا تحتوي أدمن رئيسي');
    db = { ...emptyDb(), ...data, seeded: true };
    log(user, 'استعادة نسخة احتياطية', `${db.customers.length} عميل`);
    localStorage.removeItem(SESSION_KEY);
    return { ok: true };
  });

  // ───────── نقطة الدخول (بديل fetch) ─────────
  async function request(method, path, body) {
    if (!db) load();
    const [p, qstr = ''] = path.split('?');
    const query = Object.fromEntries(new URLSearchParams(qstr));
    const route = routes.find(r => r.method === method && r.re.test(p));
    if (!route) throw httpErr(404, 'غير موجود');
    const params = p.match(route.re).slice(1).map(Number);
    const snapshot = localStorage.getItem(DB_KEY);
    try {
      let user = null;
      if (route.roles) {
        user = currentUser();
        if (!user) throw httpErr(401, 'يرجى تسجيل الدخول');
        if (route.roles.length && !route.roles.includes(user.role)) throw httpErr(403, 'ليس لديك صلاحية لهذا الإجراء');
      }
      const out = await route.fn({ user, query, params, body });
      if (method !== 'GET' || /^\/(export|backup|import\/template)$/.test(p)) save();
      return out;
    } catch (e) {
      if (method !== 'GET') { try { db = snapshot ? JSON.parse(snapshot) : emptyDb(); } catch { } } // تراجع عن أي تعديل ناقص
      if (e.status) throw e;
      console.error(e);
      throw httpErr(500, 'حدث خطأ');
    }
  }
  // تحديث البيانات إذا تغيرت من تبويب ثاني
  addEventListener('storage', e => { if (e.key === DB_KEY) db = null; });

  globalThis.LocalAPI = { request };
})();
