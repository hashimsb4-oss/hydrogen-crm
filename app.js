'use strict';
/* Hydrogen CRM — الواجهة */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n || 0).toLocaleString('en-US');
const TZ = 'Asia/Baghdad';
const fmtDate = d => d ? new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d)) : '';
const fmtDT = d => d ? `<span class="ltr">${fmtDate(d)} ${new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d))}</span>` : '';
function ago(d) {
  const m = Math.floor((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'الآن'; if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.floor(m / 60); if (h < 24) return `قبل ${h} ساعة`;
  const dd = Math.floor(h / 24); if (dd === 1) return 'أمس'; if (dd < 30) return `قبل ${dd} يوم`;
  return fmtDate(d);
}
const ROLE = { owner: 'أدمن رئيسي', admin: 'أدمن', staff: 'موظف' };
const GENDER = { male: 'ذكر', female: 'أنثى' };
const RSTAT = { open: 'بانتظار التوفير', notified: 'تم التبليغ', done: 'تم الاستلام', cancelled: 'ملغي' };

const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ic = {
  home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  users: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  list: I('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
  bell: I('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
  upload: I('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  download: I('<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  shield: I('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  out: I('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
  phone: I('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>'),
  wa: I('<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  x: I('<path d="M6 6l12 12M18 6 6 18"/>'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  chev: I('<path d="m6 9 6 6 6-6"/>'),
  file: I('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>'),
  meta: I('<path d="M3 15c0-4 2-8 4.5-8 3.5 0 5.5 10 9 10 2 0 3.5-2 3.5-5s-1.5-5-3.5-5c-3.5 0-5.5 10-9 10C5 17 3 16 3 15z"/>'),
  key: I('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>'),
  check: I('<path d="m5 12 5 5 9-10"/>'),
};

const S = { user: null, pharmacy: 'صيدلية هيدروجين', meta: null, openCount: 0,
  f: { q: '', gov: [], gender: '', tag: '', source: '', created_by: '', from: '', to: '', open: '', sort: 'new' }, page: 1 };
const isAdmin = () => S.user && (S.user.role === 'owner' || S.user.role === 'admin');

// ───────── API ─────────
// بدون سيرفر: كل الطلبات تروح لـ LocalAPI (local-api.js) اللي يحفظ البيانات بالمتصفح
async function api(path, opts = {}) {
  const body = opts.body === undefined ? undefined : opts.raw ? opts.body : JSON.parse(JSON.stringify(opts.body));
  try { return await LocalAPI.request(opts.method || 'GET', path, body); }
  catch (err) {
    if (err.status === 401 && !opts.noAuthRedirect) { S.user = null; renderAuth(); }
    const e = new Error(err.data?.error || err.message || 'حدث خطأ'); e.status = err.status; e.data = err.data || {}; throw e;
  }
}
const download = path => api(path).catch(fail);
function toast(msg, type = '') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3500);
}
const fail = e => toast(e.message, 'err');

// ───────── Auth ─────────
async function boot() {
  try {
    const s = await api('/setup-status');
    S.pharmacy = s.pharmacy_name || S.pharmacy;
    if (s.needsSetup) return renderAuth(true);
    const me = await api('/me', { noAuthRedirect: true });
    S.user = me.user; S.pharmacy = me.pharmacy_name;
    startApp();
  } catch { renderAuth(); }
}
function renderAuth(setup = false) {
  $('#app').innerHTML = `<div class="auth"><form class="auth-card" id="authForm" autocomplete="on">
    <img class="logo" src="logo-full.png" alt="Hydrogen Pharmacy">
    <h1>${setup ? 'إعداد النظام لأول مرة' : 'تسجيل الدخول'}</h1>
    <p class="sub">${setup ? 'أنشئ حساب الأدمن الرئيسي — له صلاحية كاملة على النظام' : 'نظام إدارة عملاء ' + esc(S.pharmacy)}</p>
    <div id="authErr"></div>
    ${setup ? `<label class="f"><span>الاسم الكامل</span><input class="in" name="full_name" required></label>` : ''}
    <label class="f"><span>اسم المستخدم</span><input class="in ltr" name="username" autocomplete="username" required autofocus></label>
    <label class="f"><span>كلمة المرور</span><input class="in ltr" type="password" name="password" autocomplete="${setup ? 'new-password' : 'current-password'}" required></label>
    ${setup ? `<label class="f"><span>تأكيد كلمة المرور</span><input class="in ltr" type="password" name="password2" autocomplete="new-password" required></label>` : ''}
    <button class="btn pri block">${setup ? 'إنشاء الحساب والدخول' : 'دخول'}</button>
  </form></div>`;
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const btn = $('button', e.target); btn.disabled = true;
    try {
      if (setup && fd.password !== fd.password2) throw new Error('كلمتا المرور غير متطابقتين');
      const r = await api(setup ? '/setup' : '/login', { method: 'POST', body: fd, noAuthRedirect: true });
      S.user = r.user;
      if (setup) { const me = await api('/me'); S.pharmacy = me.pharmacy_name; }
      startApp();
    } catch (err) { $('#authErr').innerHTML = `<div class="err-box">${esc(err.message)}</div>`; btn.disabled = false; }
  };
}
async function logout() { await api('/logout', { method: 'POST' }).catch(() => { }); S.user = null; window.onhashchange = null; location.hash = ''; renderAuth(); }

// ───────── Shell ─────────
const ROUTES = {
  dashboard: { t: 'الرئيسية', ic: 'home', fn: viewDashboard },
  customers: { t: 'العملاء', ic: 'users', fn: viewCustomers },
  requests: { t: 'الطلبات والمتابعة', ic: 'bell', fn: viewRequests },
  import: { t: 'استيراد عملاء', ic: 'upload', fn: viewImport, admin: true },
  users: { t: 'المستخدمون', ic: 'shield', fn: viewUsers, admin: true },
  activity: { t: 'سجل النشاط', ic: 'clock', fn: viewActivity, admin: true },
  settings: { t: 'الإعدادات', ic: 'gear', fn: viewSettings },
};
async function startApp() {
  S.meta = await api('/meta');
  $('#app').innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand"><img src="logo-mark.png" alt=""><div><b>${esc(S.pharmacy)}</b><small>نظام إدارة العملاء</small></div></div>
      <nav class="nav" id="nav"></nav>
      <div class="me"><div class="avatar">${esc(S.user.full_name.trim()[0] || '?')}</div>
        <div><b>${esc(S.user.full_name)}</b><small>${ROLE[S.user.role]}</small></div>
        <button class="btn ghost icon" data-act="logout" title="تسجيل خروج">${ic.out}</button></div>
    </aside>
    <main class="main" id="main"></main></div>`;
  window.onhashchange = route;
  route();
}
function renderNav(cur) {
  const item = k => { const r = ROUTES[k]; return `<a href="#/${k}" class="${cur === k ? 'on' : ''}">${ic[r.ic]}<span class="l">${r.t}</span>${k === 'requests' && S.openCount ? `<span class="count">${S.openCount}</span>` : ''}</a>`; };
  $('#nav').innerHTML = ['dashboard', 'customers', 'requests'].map(item).join('') +
    (isAdmin() ? `<div class="sep">الإدارة</div>` + ['import', 'users', 'activity'].map(item).join('') : '') + item('settings');
}
async function refreshOpenCount() {
  try { const s = await api('/stats'); S.openCount = s.open_requests; renderNav(curRoute()); } catch { }
}
const curRoute = () => { const k = location.hash.replace(/^#\/?/, '').split('?')[0]; return ROUTES[k] && (!ROUTES[k].admin || isAdmin()) ? k : 'dashboard'; };
function route() {
  if (!$('#nav')) return;
  const k = curRoute(); renderNav(k);
  const r = ROUTES[k];
  $('#main').innerHTML = `<div class="top"><h2>${r.t}</h2><div class="sp"></div>
    <button class="btn pri" data-act="new-customer">${ic.plus} عميل جديد</button></div><div id="view"></div>`;
  r.fn($('#view'));
}

// ───────── Dashboard ─────────
async function viewDashboard(el) {
  el.innerHTML = `<div class="quick"><input class="in" id="qsearch" placeholder="ابحث عن عميل برقم الهاتف أو الاسم…"><button class="btn blue" id="qgo">${ic.search} بحث</button></div><div id="dash"></div>`;
  const go = () => { S.f = { ...S.f, q: $('#qsearch').value.trim() }; S.page = 1; location.hash = '#/customers'; };
  $('#qgo').onclick = go; $('#qsearch').onkeydown = e => { if (e.key === 'Enter') go(); };
  const s = await api('/stats');
  S.openCount = s.open_requests; renderNav('dashboard');
  const max = Math.max(1, ...s.by_governorate.map(g => g.n));
  const dmax = Math.max(1, ...s.daily.map(d => d.n));
  const g = s.male + s.female || 1;
  $('#dash').innerHTML = `
  <div class="stats">
    ${stat('إجمالي العملاء', s.total, 'users', 'var(--teal-l)', 'var(--teal)')}
    ${stat('أُضيفوا اليوم', s.today, 'plus', 'var(--blue-l)', 'var(--blue)', `منك: ${s.mine_today}`)}
    ${stat('هذا الشهر', s.month, 'clock', '#f1e8fd', '#7b3fc9', `آخر 7 أيام: ${nf(s.week)}`)}
    ${stat('طلبات بانتظار التوفير', s.open_requests, 'bell', 'var(--amber-l)', 'var(--amber)')}
  </div>
  <div class="dash">
    <div class="card"><div class="card-h"><h3>العملاء حسب المحافظة</h3><div class="sp"></div><span class="small muted">اضغط على المحافظة لعرض عملائها</span></div>
      <div class="card-b bars">${s.by_governorate.length ? s.by_governorate.map(x => `<div class="row" data-act="gov-filter" data-gov="${x.governorate}">
        <span class="lbl">${esc(x.ar)}</span><div class="track"><div class="fill" style="width:${(x.n / max * 100).toFixed(1)}%"></div></div><span class="n">${nf(x.n)}</span></div>`).join('') : empty('لا يوجد عملاء بعد')}</div></div>
    <div style="display:grid;gap:16px;align-content:start">
      <div class="card"><div class="card-h"><h3>الإضافات آخر 14 يوم</h3></div><div class="card-b">
        <div class="spark">${s.daily.map((d, i) => `<div class="${i === 13 ? 'today' : ''}" style="height:${Math.max(3, d.n / dmax * 100)}%" data-t="${d.day.slice(5)}: ${d.n}"></div>`).join('')}</div></div></div>
      <div class="card"><div class="card-h"><h3>الجنس</h3></div><div class="card-b">
        <div class="gender"><div class="m" style="width:${s.male / g * 100}%"></div><div class="fm" style="width:${s.female / g * 100}%"></div></div>
        <div class="small"><span class="g-m">● ذكور ${nf(s.male)} (${Math.round(s.male / g * 100)}%)</span> &nbsp; <span class="g-f">● إناث ${nf(s.female)} (${Math.round(s.female / g * 100)}%)</span></div></div></div>
      ${s.by_staff.length ? `<div class="card"><div class="card-h"><h3>إضافات الموظفين هذا الشهر</h3></div><div class="card-b">
        ${s.by_staff.map(x => `<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${esc(x.full_name)}</span><b>${nf(x.n)}</b></div>`).join('')}</div></div>` : ''}
    </div>
  </div>`;
}
const stat = (l, n, i, bg, c, sub = '') => `<div class="card stat"><div class="ic" style="background:${bg};color:${c}">${ic[i]}</div><div><b>${nf(n)}</b><small>${l}${sub ? ` · ${sub}` : ''}</small></div></div>`;
const empty = (t, i = 'users') => `<div class="empty">${ic[i]}${t}</div>`;

// ───────── Customers ─────────
function qs(extra = {}) {
  const f = { ...S.f, gov: S.f.gov.join(','), ...extra };
  return new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null)).toString();
}
function viewCustomers(el) {
  const m = S.meta;
  el.innerHTML = `<div class="card">
    <div class="filters">
      <input class="in search" id="f-q" placeholder="بحث بالاسم أو رقم الهاتف…" value="${esc(S.f.q)}">
      <div class="ms" id="ms-gov"></div>
      <select class="in" id="f-gender"><option value="">كل الأجناس</option><option value="male">ذكر</option><option value="female">أنثى</option><option value="unknown">غير محدد</option></select>
      <select class="in" id="f-tag"><option value="">كل التصنيفات</option>${m.tags.map(t => `<option>${esc(t)}</option>`).join('')}</select>
      <select class="in" id="f-source"><option value="">كل المصادر</option>${m.sources.map(t => `<option>${esc(t)}</option>`).join('')}</select>
      <select class="in" id="f-created_by"><option value="">أضافه: الكل</option>${m.users.map(u => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}</select>
      <span class="dgrp"><span class="small muted">من</span><input class="in" type="date" id="f-from" value="${S.f.from}"></span>
      <span class="dgrp"><span class="small muted">إلى</span><input class="in" type="date" id="f-to" value="${S.f.to}"></span>
      <span class="toggle ${S.f.open ? 'on' : ''}" id="f-open">${ic.bell.replace('<svg', '<svg width="16" height="16"')} لديه طلب مفتوح</span>
      <button class="btn ghost sm" id="f-clear">مسح الفلاتر</button>
    </div>
    <div class="resbar"><b id="count">…</b><span class="muted small" id="countlbl"></span><div class="sp"></div>
      <select class="in" id="f-sort" style="width:auto;padding:6px 10px;font-size:13px">
        <option value="new">الأحدث إضافة</option><option value="old">الأقدم</option><option value="name">الاسم</option><option value="activity">آخر نشاط</option></select>
      ${isAdmin() ? `<button class="btn sm" data-act="export" data-format="xlsx">${ic.download} إكسل</button>
      <button class="btn sm blue" data-act="export" data-format="meta">${ic.meta} تصدير لميتا (CSV)</button>` : ''}
    </div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>الاسم</th><th>رقم الهاتف</th><th>المحافظة</th><th class="hide-sm">الجنس</th><th class="hide-sm">التصنيفات</th><th>الطلبات</th><th class="hide-sm">أضافه</th><th class="hide-sm">التاريخ</th></tr></thead>
    <tbody id="rows"></tbody></table></div>
    <div class="pager" id="pager"></div></div>`;
  ['gender', 'tag', 'source', 'created_by', 'sort'].forEach(k => { const s = $('#f-' + k); s.value = S.f[k]; s.onchange = () => { S.f[k] = s.value; S.page = 1; loadCustomers(); }; });
  ['from', 'to'].forEach(k => $('#f-' + k).onchange = e => { S.f[k] = e.target.value; S.page = 1; loadCustomers(); });
  let deb; $('#f-q').oninput = e => { clearTimeout(deb); deb = setTimeout(() => { S.f.q = e.target.value.trim(); S.page = 1; loadCustomers(); }, 300); };
  $('#f-open').onclick = () => { S.f.open = S.f.open ? '' : '1'; $('#f-open').classList.toggle('on', !!S.f.open); S.page = 1; loadCustomers(); };
  $('#f-clear').onclick = () => { S.f = { q: '', gov: [], gender: '', tag: '', source: '', created_by: '', from: '', to: '', open: '', sort: 'new' }; S.page = 1; viewCustomers(el); };
  govMulti($('#ms-gov'), S.f.gov, v => { S.f.gov = v; S.page = 1; loadCustomers(); });
  loadCustomers();
}
function govMulti(host, selected, onChange) {
  let sel = [...selected];
  const label = () => !sel.length ? 'كل المحافظات' : sel.length <= 2 ? sel.map(k => S.meta.governorates.find(g => g.key === k).ar).join('، ') : `${sel.length} محافظات`;
  host.innerHTML = `<button class="btn ms-btn" type="button" style="padding:7px 10px;font-size:13.5px"><span>${label()}</span>${ic.chev}</button>`;
  const btn = $('button', host);
  btn.onclick = e => {
    e.stopPropagation();
    const ex = $('.ms-pop', host); if (ex) return ex.remove();
    const pop = document.createElement('div'); pop.className = 'ms-pop';
    pop.innerHTML = `<div class="ms-acts"><button class="btn sm" data-a="all" type="button">الكل</button><button class="btn sm" data-a="none" type="button">إلغاء التحديد</button></div>` +
      S.meta.governorates.map(g => `<label><input type="checkbox" value="${g.key}" ${sel.includes(g.key) ? 'checked' : ''}> ${esc(g.ar)}</label>`).join('');
    pop.onclick = ev => ev.stopPropagation();
    pop.onchange = () => { sel = $$('input:checked', pop).map(i => i.value); $('span', btn).textContent = label(); onChange(sel); };
    $$('[data-a]', pop).forEach(b => b.onclick = () => { $$('input', pop).forEach(i => i.checked = b.dataset.a === 'all'); pop.onchange(); });
    host.appendChild(pop);
    setTimeout(() => document.addEventListener('click', function h() { pop.remove(); document.removeEventListener('click', h); }), 0);
  };
}
async function loadCustomers() {
  const tb = $('#rows'); if (!tb) return;
  try {
    const r = await api('/customers?' + qs({ page: S.page, size: 25 }));
    $('#count').textContent = nf(r.total);
    const filtered = S.f.q || S.f.gov.length || S.f.gender || S.f.tag || S.f.source || S.f.created_by || S.f.from || S.f.to || S.f.open;
    $('#countlbl').textContent = filtered ? 'عميل مطابق للفلاتر' : 'عميل';
    tb.innerHTML = r.rows.length ? r.rows.map(c => `<tr data-act="open-customer" data-id="${c.id}">
      <td class="name">${esc(c.name)}</td>
      <td><span class="ltr">${esc(c.phone_display)}</span>${contact(c)}</td>
      <td>${esc(c.governorate_ar)}</td>
      <td class="hide-sm ${c.gender === 'male' ? 'g-m' : 'g-f'}">${GENDER[c.gender] || '<span class="muted">—</span>'}</td>
      <td class="hide-sm">${c.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</td>
      <td>${c.open_requests ? `<span class="badge b-open">${c.open_requests} مفتوح</span>` : c.requests_count ? `<span class="muted small">${c.requests_count}</span>` : ''}</td>
      <td class="hide-sm small muted">${esc(c.created_by_name || '')}</td>
      <td class="hide-sm small muted">${fmtDate(c.created_at)}</td></tr>`).join('')
      : `<tr class="nohover"><td colspan="8">${empty(filtered ? 'لا توجد نتائج مطابقة' : 'لم تتم إضافة عملاء بعد — اضغط «عميل جديد»')}</td></tr>`;
    const pages = Math.ceil(r.total / r.size);
    $('#pager').innerHTML = pages > 1 ? `<button class="btn sm" data-act="page" data-p="${S.page - 1}" ${S.page <= 1 ? 'disabled' : ''}>السابق</button>
      <span class="small muted">صفحة ${S.page} من ${pages}</span>
      <button class="btn sm" data-act="page" data-p="${S.page + 1}" ${S.page >= pages ? 'disabled' : ''}>التالي</button>` : '';
  } catch (e) { fail(e); }
}
const contact = c => `<span class="contact"><a href="tel:${c.phone_local}" title="اتصال" data-stop>${ic.phone}</a><a class="wa" href="https://wa.me/${c.phone}" target="_blank" rel="noopener" title="واتساب" data-stop>${ic.wa}</a></span>`;

function exportData(format) {
  const total = $('#count')?.textContent || '';
  const govTxt = S.f.gov.length ? S.f.gov.map(k => S.meta.governorates.find(g => g.key === k).ar).join('، ') : 'كل المحافظات';
  if (format === 'meta') {
    modal(`تصدير جمهور لميتا`, `
      <div class="note-box">سيتم تصدير <b>${total}</b> عميل (${esc(govTxt)}) حسب الفلاتر الحالية بصيغة <b>Meta Custom Audience</b>:
      الرقم بالصيغة الدولية <span class="ltr">9647XXXXXXXXX</span>، والأعمدة بأسماء ميتا الرسمية (phone, fn, ln, gen, st, country).</div>
      <label class="toggle on" id="m-names" style="margin-bottom:10px">${ic.check.replace('<svg', '<svg width="16" height="16"')} تضمين الأسماء (يرفع نسبة المطابقة)</label>
      <p class="small muted">⚠️ لا تفتح الملف بالإكسل وتحفظه قبل الرفع — الإكسل يخرّب الأرقام الطويلة. ارفعه مباشرة على Meta Ads Manager ← Audiences ← Custom Audience ← Customer list.</p>`,
      [{ t: 'تنزيل الملف', cls: 'blue', fn: close => { const n = $('#m-names').classList.contains('on'); download('/export?' + qs({ format: 'meta', names: n ? '1' : '0' })); close(); } }],
      box => { const t = $('#m-names', box); t.onclick = () => t.classList.toggle('on'); });
  } else download('/export?' + qs({ format: 'xlsx' }));
}

// ───────── Customer form ─────────
function customerForm(c = null) {
  const m = S.meta; const edit = !!c;
  let gender = c?.gender || '';
  modal(edit ? 'تعديل بيانات العميل' : 'إضافة عميل جديد', `
    <div id="cf-err"></div>
    <label class="f"><span>رقم الهاتف <i>*</i></span><input class="in ltr" id="cf-phone" inputmode="tel" placeholder="07XX XXX XXXX" value="${esc(c?.phone_local || '')}"><div id="cf-phone-h"></div></label>
    <label class="f"><span>اسم الزبون <i>*</i></span><input class="in" id="cf-name" value="${esc(c?.name || '')}"></label>
    <div class="grid2">
      <label class="f"><span>الجنس <i>*</i></span><div class="seg" id="cf-gender"><button type="button" data-g="male">ذكر</button><button type="button" data-g="female">أنثى</button></div></label>
      <label class="f"><span>المحافظة <i>*</i></span><select class="in" id="cf-gov"><option value="">اختر المحافظة…</option>${m.governorates.map(g => `<option value="${g.key}">${esc(g.ar)}</option>`).join('')}</select></label>
    </div>
    ${!edit ? `<label class="f"><span>ماذا طلب الزبون؟ <small class="muted">(اختياري — يُضاف لقائمة المتابعة)</small></span><input class="in" id="cf-req" placeholder="مثال: أوجمنتين 1غ"></label>` : ''}
    <details class="more" ${edit && (c.source || c.tags.length || c.notes) ? 'open' : ''}><summary>معلومات إضافية</summary>
      <div class="grid2">
        <label class="f"><span>مصدر العميل</span><select class="in" id="cf-source"><option value="">—</option>${m.sources.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
        <label class="f"><span>تصنيفات <small class="muted">(افصل بفاصلة)</small></span><input class="in" id="cf-tags" list="tags-dl" placeholder="مثال: مزمن، VIP" value="${esc(c?.tags.join('، ') || '')}">
          <datalist id="tags-dl">${m.tags.map(t => `<option>${esc(t)}</option>`).join('')}</datalist></label>
      </div>
      <label class="f"><span>ملاحظات</span><textarea class="in" id="cf-notes">${esc(c?.notes || '')}</textarea></label>
    </details>`,
    [{ t: edit ? 'حفظ التعديلات' : 'حفظ العميل', cls: 'pri', fn: async (close, btn) => {
      const body = { name: $('#cf-name').value, phone: $('#cf-phone').value, gender, governorate: $('#cf-gov').value,
        source: $('#cf-source').value, tags: $('#cf-tags').value, notes: $('#cf-notes').value };
      if (!edit) body.first_request = $('#cf-req').value;
      btn.disabled = true;
      try {
        const r = await api(edit ? `/customers/${c.id}` : '/customers', { method: edit ? 'PUT' : 'POST', body });
        toast(edit ? 'تم حفظ التعديلات' : 'تمت إضافة العميل ✓', 'ok');
        close(); S.meta = await api('/meta');
        if (curRoute() === 'customers') loadCustomers(); else if (curRoute() === 'dashboard') route();
        if (edit) openCustomer(c.id); else if (body.first_request) refreshOpenCount();
      } catch (e) { $('#cf-err').innerHTML = `<div class="err-box">${esc(e.message)}</div>`; btn.disabled = false; $('.modal').scrollTop = 0; }
    } }], box => {
      const segs = $$('#cf-gender button', box);
      const paint = () => segs.forEach(b => b.classList.toggle('on', b.dataset.g === gender)); paint();
      segs.forEach(b => b.onclick = () => { gender = b.dataset.g; paint(); });
      if (c) { $('#cf-gov', box).value = c.governorate; $('#cf-source', box).value = c.source || ''; }
      const ph = $('#cf-phone', box); let deb;
      ph.oninput = () => { clearTimeout(deb); deb = setTimeout(async () => {
        const v = ph.value.trim(); const h = $('#cf-phone-h', box);
        if (v.replace(/\D/g, '').length < 10) { h.innerHTML = ''; return; }
        const r = await api('/customers/lookup?phone=' + encodeURIComponent(v)).catch(() => null);
        if (!r) return;
        if (!r.valid) h.innerHTML = `<div class="hint err">الرقم غير صحيح — لازم يكون رقم موبايل عراقي (07XXXXXXXXX)</div>`;
        else if (r.existing && r.existing.id !== c?.id) h.innerHTML = `<div class="dup">⚠️ الرقم مسجل مسبقاً باسم <b>${esc(r.existing.name)}</b> (${esc(r.existing.governorate_ar)}) — <a href="#" data-act="open-customer" data-id="${r.existing.id}" data-close>فتح ملفه</a></div>`;
        else h.innerHTML = `<div class="hint ok">✓ رقم صحيح وغير مسجل</div>`;
      }, 350); };
      setTimeout(() => (edit ? $('#cf-name', box) : ph).focus(), 50);
    });
}

// ───────── Customer drawer ─────────
async function openCustomer(id) {
  closeAll();
  let d; try { d = await api('/customers/' + id); } catch (e) { return fail(e); }
  const c = d.customer;
  const ov = document.createElement('div'); ov.className = 'ov drawer'; ov.dataset.cid = c.id;
  ov.innerHTML = `<div class="panel">
    <div class="dh"><button class="btn ghost icon x" data-close>${ic.x}</button>
      <h3>${esc(c.name)}</h3><span class="ph">${esc(c.phone_display)}</span>
      <div class="acts">
        <a class="btn sm" href="tel:${c.phone_local}">${ic.phone} اتصال</a>
        <a class="btn sm" href="https://wa.me/${c.phone}" target="_blank" rel="noopener">${ic.wa} واتساب</a>
        <button class="btn sm" data-act="edit-customer">${ic.edit} تعديل</button>
        ${isAdmin() ? `<button class="btn sm danger" data-act="del-customer">${ic.trash} حذف</button>` : ''}
      </div></div>
    <div class="info">
      <div><small>الجنس</small>${GENDER[c.gender] || '—'}</div>
      <div><small>المحافظة</small>${esc(c.governorate_ar)}</div>
      <div><small>المصدر</small>${esc(c.source || '—')}</div>
      <div><small>أضافه</small>${esc(c.created_by_name || '—')} <span class="small muted">· <span class="ltr">${fmtDate(c.created_at)}</span></span></div>
      ${c.tags.length ? `<div class="full"><small>التصنيفات</small>${c.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
      ${c.notes ? `<div class="full"><small>ملاحظات</small>${esc(c.notes).replace(/\n/g, '<br>')}</div>` : ''}
    </div>
    <div class="sec"><h4>${ic.bell.replace('<svg', '<svg width="18" height="18"')} الطلبات <span class="muted small">(${d.requests.length})</span></h4>
      <form class="addreq" id="addreq"><input class="in" name="item" placeholder="أضف طلب جديد: اسم الدواء أو المنتج…"><button class="btn pri">${ic.plus} إضافة</button></form>
      ${d.requests.length ? d.requests.map(r => `<div class="req"><div class="top1"><b>${esc(r.item)}</b><span class="badge b-${r.status}">${RSTAT[r.status]}</span></div>
        <div class="small muted">${fmtDT(r.created_at)} · ${esc(r.created_by_name || '')}${r.status !== 'open' && r.updated_by_name ? ` · آخر تحديث: ${esc(r.updated_by_name)}` : ''}</div>
        ${r.notes ? `<div class="small">${esc(r.notes)}</div>` : ''}
        <div class="ra">${reqActions(r, c)}</div></div>`).join('') : `<div class="muted small">لا توجد طلبات مسجلة</div>`}
    </div></div>`;
  document.body.appendChild(ov);
  ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'edit-customer') { ov.remove(); customerForm(c); }
    if (a.dataset.act === 'del-customer') confirmBox(`حذف العميل «${c.name}» وكل طلباته؟ لا يمكن التراجع.`, async () => {
      await api('/customers/' + c.id, { method: 'DELETE' }); toast('تم حذف العميل', 'ok'); ov.remove(); refreshView();
    });
  });
  $('#addreq', ov).onsubmit = async e => {
    e.preventDefault(); const item = e.target.item.value.trim(); if (!item) return;
    try { await api(`/customers/${c.id}/requests`, { method: 'POST', body: { item } }); toast('تمت إضافة الطلب', 'ok'); openCustomer(c.id); refreshOpenCount(); refreshView(); } catch (err) { fail(err); }
  };
}
function reqActions(r, c) {
  const name = c?.name || r.customer_name;
  const msg = encodeURIComponent(`مرحباً ${name}، نود إبلاغك بتوفّر (${r.item}) في ${S.pharmacy}. بانتظارك 🌿`);
  const phone = c?.phone || r.phone;
  const b = (st, t) => `<button class="btn sm" data-act="req-status" data-id="${r.id}" data-st="${st}">${t}</button>`;
  let h = '';
  if (r.status === 'open' || r.status === 'notified') h += `<a class="btn sm" href="https://wa.me/${phone}?text=${msg}" target="_blank" rel="noopener">${ic.wa} بلّغه بواتساب</a>`;
  if (r.status === 'open') h += b('notified', 'تم التبليغ');
  if (r.status === 'open' || r.status === 'notified') h += b('done', '✓ تم الاستلام') + b('cancelled', 'إلغاء');
  if (r.status === 'done' || r.status === 'cancelled') h += b('open', 'إعادة فتح');
  if (isAdmin()) h += `<button class="btn sm ghost danger" data-act="req-del" data-id="${r.id}" title="حذف">${ic.trash}</button>`;
  return h;
}
async function setReqStatus(id, st) {
  try {
    await api('/requests/' + id, { method: 'PUT', body: { status: st } });
    toast('تم تحديث حالة الطلب', 'ok'); refreshOpenCount();
    const dr = $('.ov.drawer'); if (dr) openCustomer(dr.dataset.cid);
    refreshView();
  } catch (e) { fail(e); }
}
function refreshView() {
  const k = curRoute();
  if (k === 'customers') loadCustomers();
  else if (k === 'requests') loadRequests();
  else if (k === 'dashboard') viewDashboard($('#view'));
}

// ───────── Requests ─────────
let RQ = { status: 'open', q: '' };
function viewRequests(el) {
  el.innerHTML = `<div class="note-box">هنا كل الأدوية والمنتجات اللي طلبها الزبائن. لما يتوفّر الطلب، بلّغ الزبون بزر الواتساب ثم غيّر الحالة.</div>
  <div class="card"><div class="filters">
    <div class="seg" id="rq-tabs" style="flex:0 0 auto">${Object.entries(RSTAT).map(([k, v]) => `<button type="button" data-s="${k}" style="padding:7px 14px">${v}</button>`).join('')}</div>
    <input class="in search" id="rq-q" placeholder="بحث باسم الدواء أو الزبون أو الرقم…" value="${esc(RQ.q)}"></div>
    <div id="rq-top"></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>المطلوب</th><th>الزبون</th><th>الهاتف</th><th class="hide-sm">المحافظة</th><th>التاريخ</th><th></th></tr></thead><tbody id="rq-rows"></tbody></table></div></div>`;
  const paint = () => $$('#rq-tabs button').forEach(b => b.classList.toggle('on', b.dataset.s === RQ.status));
  $$('#rq-tabs button').forEach(b => b.onclick = () => { RQ.status = b.dataset.s; paint(); loadRequests(); });
  let deb; $('#rq-q').oninput = e => { clearTimeout(deb); deb = setTimeout(() => { RQ.q = e.target.value.trim(); loadRequests(); }, 300); };
  paint(); loadRequests();
}
async function loadRequests() {
  const tb = $('#rq-rows'); if (!tb) return;
  try {
    const r = await api(`/requests?status=${RQ.status}&q=${encodeURIComponent(RQ.q)}`);
    $('#rq-top').innerHTML = RQ.status === 'open' && r.top_items.length ? `<div class="resbar"><span class="small muted">الأكثر طلباً حالياً:</span>
      ${r.top_items.map(t => `<span class="chip">${esc(t.item)} × ${t.n}</span>`).join('')}</div>` : '';
    tb.innerHTML = r.rows.length ? r.rows.map(x => `<tr class="nohover">
      <td class="name">${esc(x.item)}${x.notes ? `<div class="small muted">${esc(x.notes)}</div>` : ''}</td>
      <td><a href="#" data-act="open-customer" data-id="${x.customer_id}">${esc(x.customer_name)}</a></td>
      <td><span class="ltr">${esc(x.phone_display)}</span></td>
      <td class="hide-sm">${esc(x.governorate_ar || '')}</td>
      <td class="small">${ago(x.created_at)}<div class="muted">${esc(x.created_by_name || '')}</div></td>
      <td><div class="acts" style="flex-wrap:wrap">${reqActions(x)}</div></td></tr>`).join('')
      : `<tr class="nohover"><td colspan="6">${empty('لا توجد طلبات بهذه الحالة', 'bell')}</td></tr>`;
  } catch (e) { fail(e); }
}

// ───────── Import ─────────
let IM = null;
const FIELDS = [['phone', 'رقم الهاتف', true], ['name', 'اسم الزبون', true], ['governorate', 'المحافظة', true], ['gender', 'الجنس'], ['notes', 'ملاحظات'], ['tags', 'تصنيفات']];
const GUESS = { phone: /هاتف|رقم|موبايل|تلفون|جوال|phone|mobile|tel|number/i, name: /اسم|الزبون|العميل|name/i, governorate: /محافظ|مدينة|المنطقة|السكن|gov|city|province|state|st$/i, gender: /جنس|gender|sex|^gen$/i, notes: /ملاحظ|note/i, tags: /تصنيف|وسم|tag/i };
function viewImport(el) {
  IM = null;
  el.innerHTML = `<div class="steps"><span class="on">1. رفع الملف</span><span>2. مطابقة الأعمدة</span><span>3. النتيجة</span></div>
  <div class="card"><div class="card-b">
    <div class="drop" id="drop">${ic.upload}<b>اسحب ملف الإكسل أو CSV هنا</b><span class="muted">أو اضغط لاختيار ملف — xlsx أو csv، لغاية 50,000 عميل</span>
      <input type="file" id="file" accept=".xlsx,.csv,.txt" hidden></div>
    <div style="display:flex;gap:10px;align-items:center;margin-top:14px;flex-wrap:wrap">
      <button class="btn sm" type="button" onclick="download('/import/template')">${ic.file} تنزيل نموذج جاهز</button>
      <span class="small muted">الأرقام تُقبل بأي صيغة (07.. أو 964.. أو +964..) وبالأرقام العربية. الأرقام المكررة تُكشف تلقائياً.</span></div>
  </div></div>`;
  const drop = $('#drop'), inp = $('#file');
  drop.onclick = () => inp.click();
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]); };
  inp.onchange = () => inp.files[0] && upload(inp.files[0]);
  async function upload(file) {
    drop.innerHTML = `${ic.upload}<b>جارٍ قراءة الملف…</b><span class="muted">${esc(file.name)}</span>`;
    try {
      const r = await api('/import/parse', { method: 'POST', body: file, raw: true });
      IM = { rows: r.rows, name: file.name, header: true, mapping: {} };
      const head = r.rows[0] || [];
      for (const [k] of FIELDS) { const i = head.findIndex(h => GUESS[k].test(String(h).trim())); if (i >= 0 && !Object.values(IM.mapping).includes(String(i))) IM.mapping[k] = String(i); }
      if (!Object.keys(IM.mapping).length) IM.header = !head.some(v => /^[\d+٠-٩\s-]{10,}$/.test(String(v)));
      importMap(el);
    } catch (e) { fail(e); viewImport(el); }
  }
}
function importMap(el) {
  const ncol = Math.max(...IM.rows.slice(0, 50).map(r => r.length));
  const head = IM.header ? IM.rows[0] : [];
  const colName = i => IM.header && String(head[i] || '').trim() ? `${head[i]}` : `عمود ${i + 1}`;
  const opts = sel => `<option value="">— لا يوجد —</option>` + Array.from({ length: ncol }, (_, i) => `<option value="${i}" ${sel === String(i) ? 'selected' : ''}>${esc(colName(i))}</option>`).join('');
  const dataRows = IM.rows.slice(IM.header ? 1 : 0);
  el.innerHTML = `<div class="steps"><span class="done">1. رفع الملف ✓</span><span class="on">2. مطابقة الأعمدة</span><span>3. النتيجة</span></div>
  <div class="card"><div class="card-h"><h3>${esc(IM.name)}</h3><span class="chip">${nf(dataRows.length)} صف</span><div class="sp"></div>
    <label class="toggle ${IM.header ? 'on' : ''}" id="im-h">الصف الأول عناوين أعمدة</label></div>
  <div class="card-b">
    <p class="small muted" style="margin-top:0">حدّد كل معلومة بأي عمود موجودة في ملفك:</p>
    <div class="map">${FIELDS.map(([k, t, req]) => `<label class="f"><span>${t} ${req ? '<i>*</i>' : ''}</span><select class="in" data-map="${k}">${opts(IM.mapping[k])}</select></label>`).join('')}</div>
    <div class="map" style="border-top:1px dashed var(--line);padding-top:12px">
      <label class="f"><span>محافظة افتراضية <small class="muted">(إذا العمود فارغ)</small></span><select class="in" id="im-gov"><option value="">—</option>${S.meta.governorates.map(g => `<option value="${g.key}">${esc(g.ar)}</option>`).join('')}</select></label>
      <label class="f"><span>جنس افتراضي <small class="muted">(إذا العمود فارغ)</small></span><select class="in" id="im-gender"><option value="">غير محدد</option><option value="male">ذكر</option><option value="female">أنثى</option></select></label>
      <label class="f"><span>تصنيف يُضاف للكل <small class="muted">(اختياري)</small></span><input class="in" id="im-tags" placeholder="مثال: حملة رمضان"></label>
      <label class="f"><span>الأرقام الموجودة مسبقاً</span><select class="in" id="im-dup"><option value="skip">تخطّيها (لا تغيير)</option><option value="update">حدّث بياناتها من الملف</option></select></label>
    </div>
    <h4 style="margin:6px 0 8px;font-size:14px">معاينة أول 5 صفوف</h4>
    <div class="tbl-wrap" style="border:1px solid var(--line);border-radius:10px"><table class="t preview"><thead><tr>${Array.from({ length: ncol }, (_, i) => `<th>${esc(colName(i))}</th>`).join('')}</tr></thead>
      <tbody>${dataRows.slice(0, 5).map(r => `<tr class="nohover">${Array.from({ length: ncol }, (_, i) => `<td dir="auto">${esc(r[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div style="display:flex;gap:8px;margin-top:16px"><button class="btn pri" id="im-go">${ic.upload} استيراد ${nf(dataRows.length)} صف</button><button class="btn" id="im-back">رجوع</button></div>
  </div></div>`;
  $$('[data-map]').forEach(s => s.onchange = () => { IM.mapping[s.dataset.map] = s.value; });
  $('#im-h').onclick = () => { IM.header = !IM.header; importMap(el); };
  $('#im-back').onclick = () => viewImport(el);
  $('#im-go').onclick = async e => {
    if (!IM.mapping.phone) return toast('حدد عمود رقم الهاتف', 'err');
    if (!IM.mapping.name) return toast('حدد عمود اسم الزبون', 'err');
    if (!IM.mapping.governorate && !$('#im-gov').value) return toast('حدد عمود المحافظة أو اختر محافظة افتراضية', 'err');
    e.target.disabled = true; e.target.textContent = 'جارٍ الاستيراد…';
    try {
      const r = await api('/import/commit', { method: 'POST', body: { rows: IM.rows, header: IM.header, mapping: IM.mapping,
        default_governorate: $('#im-gov').value, default_gender: $('#im-gender').value, tags: $('#im-tags').value, on_duplicate: $('#im-dup').value } });
      S.meta = await api('/meta'); importReport(el, r);
    } catch (err) { fail(err); e.target.disabled = false; }
  };
}
function importReport(el, r) {
  el.innerHTML = `<div class="steps"><span class="done">1. رفع الملف ✓</span><span class="done">2. مطابقة الأعمدة ✓</span><span class="on">3. النتيجة</span></div>
  <div class="report">
    <div style="background:var(--green-l);color:var(--green)"><b>${nf(r.added)}</b>عميل جديد أُضيف</div>
    <div style="background:var(--blue-l);color:var(--blue)"><b>${nf(r.updated)}</b>تم تحديثه</div>
    <div style="background:#eef1f3;color:#4a5866"><b>${nf(r.skipped)}</b>مكرر تم تخطيه</div>
    <div style="background:var(--red-l);color:var(--red)"><b>${nf(r.errors.length)}</b>صف فيه خطأ</div></div>
  ${r.errors.length ? `<div class="card"><div class="card-h"><h3>الصفوف التي لم تُستورد</h3><div class="sp"></div><button class="btn sm" id="im-errs">${ic.download} تنزيل الأخطاء CSV</button></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>الصف</th><th>السبب</th><th>البيانات</th></tr></thead><tbody>
    ${r.errors.slice(0, 100).map(x => `<tr class="nohover"><td>${x.line}</td><td style="color:var(--red)">${esc(x.reason)}</td><td class="small muted" dir="auto">${esc(x.row.join(' | '))}</td></tr>`).join('')}
    </tbody></table></div>${r.errors.length > 100 ? `<p class="small muted" style="padding:0 16px">يُعرض أول 100 — نزّل الملف للكل</p>` : ''}</div>` : ''}
  <div style="display:flex;gap:8px;margin-top:16px"><a class="btn pri" href="#/customers">عرض العملاء</a><button class="btn" id="im-again">استيراد ملف آخر</button></div>`;
  $('#im-again').onclick = () => viewImport(el);
  const eb = $('#im-errs');
  if (eb) eb.onclick = () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿' + ['الصف,السبب,البيانات', ...r.errors.map(x => [x.line, x.reason, ...x.row].map(q).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'import-errors.csv'; a.click();
  };
}

// ───────── Users ─────────
async function viewUsers(el) {
  const r = await api('/users');
  el.innerHTML = `<div class="note-box"><b>الصلاحيات:</b> الأدمن يقدر يضيف موظفين وأدمنية، يصدّر ويستورد ويحذف. <b>الموظف</b> يضيف ويعدّل العملاء والطلبات فقط — ما يقدر يصدّر البيانات أو يستوردها أو يحذف أو يشوف المستخدمين والسجل.</div>
  <div class="card"><div class="card-h"><h3>المستخدمون</h3><span class="chip">${r.rows.length}</span><div class="sp"></div><button class="btn pri sm" data-act="add-user">${ic.plus} مستخدم جديد</button></div>
  <div class="tbl-wrap"><table class="t"><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الصلاحية</th><th class="hide-sm">العملاء المضافون</th><th class="hide-sm">آخر دخول</th><th></th></tr></thead><tbody>
  ${r.rows.map(u => `<tr class="nohover"><td class="name">${esc(u.full_name)} ${u.id === S.user.id ? '<span class="small muted">(أنت)</span>' : ''}</td>
    <td><span class="ltr">${esc(u.username)}</span></td>
    <td><span class="badge b-${u.role}">${ROLE[u.role]}</span> ${!u.active ? '<span class="badge b-off">موقوف</span>' : ''}</td>
    <td class="hide-sm">${nf(u.customers_added)}</td>
    <td class="hide-sm small muted">${u.last_login_at ? ago(u.last_login_at) : 'لم يدخل بعد'}</td>
    <td><div class="acts">${u.role === 'owner' && S.user.role !== 'owner' ? '' : `
      <button class="btn sm" data-act="user-pass" data-id="${u.id}" data-name="${esc(u.full_name)}">${ic.key} كلمة مرور</button>
      ${u.role !== 'owner' && u.id !== S.user.id ? `
        <button class="btn sm" data-act="user-role" data-id="${u.id}" data-role="${u.role === 'admin' ? 'staff' : 'admin'}">${u.role === 'admin' ? 'تحويل لموظف' : 'ترقية لأدمن'}</button>
        <button class="btn sm" data-act="user-active" data-id="${u.id}" data-v="${u.active ? 0 : 1}">${u.active ? 'إيقاف' : 'تفعيل'}</button>
        <button class="btn sm ghost danger" data-act="user-del" data-id="${u.id}" data-name="${esc(u.full_name)}">${ic.trash}</button>` : ''}`}
    </div></td></tr>`).join('')}</tbody></table></div></div>`;
}
function userForm() {
  let role = 'staff';
  modal('إضافة مستخدم جديد', `<div id="uf-err"></div>
    <label class="f"><span>الاسم الكامل <i>*</i></span><input class="in" id="uf-name"></label>
    <div class="grid2"><label class="f"><span>اسم المستخدم <i>*</i></span><input class="in ltr" id="uf-user" placeholder="ali.h" autocomplete="off"><div class="hint">حروف إنكليزية وأرقام بدون مسافات</div></label>
    <label class="f"><span>كلمة المرور <i>*</i></span><input class="in ltr" id="uf-pass" autocomplete="new-password"><div class="hint">8 أحرف على الأقل</div></label></div>
    <label class="f"><span>نوع الحساب</span><div class="seg" id="uf-role"><button type="button" data-r="staff">موظف (محدود)</button><button type="button" data-r="admin">أدمن (صلاحيات كاملة)</button></div></label>`,
    [{ t: 'إضافة', cls: 'pri', fn: async (close, btn) => {
      btn.disabled = true;
      try { await api('/users', { method: 'POST', body: { full_name: $('#uf-name').value, username: $('#uf-user').value, password: $('#uf-pass').value, role } });
        toast('تمت إضافة المستخدم', 'ok'); close(); S.meta = await api('/meta'); route(); }
      catch (e) { $('#uf-err').innerHTML = `<div class="err-box">${esc(e.message)}</div>`; btn.disabled = false; }
    } }], box => {
      const segs = $$('#uf-role button', box); const paint = () => segs.forEach(b => b.classList.toggle('on', b.dataset.r === role)); paint();
      segs.forEach(b => b.onclick = () => { role = b.dataset.r; paint(); });
      $('#uf-pass', box).value = genPass();
    });
}
const genPass = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789'; const a = crypto.getRandomValues(new Uint8Array(10)); return [...a].map(x => c[x % c.length]).join(''); };

// ───────── Activity ─────────
let AC = { page: 1, user: '', action: '' };
async function viewActivity(el) {
  const r = await api(`/activity?page=${AC.page}&user=${AC.user}&action=${encodeURIComponent(AC.action)}`);
  const pages = Math.ceil(r.total / 50);
  el.innerHTML = `<div class="card"><div class="filters">
    <select class="in" id="ac-user"><option value="">كل المستخدمين</option>${S.meta.users.map(u => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}</select>
    <select class="in" id="ac-action"><option value="">كل العمليات</option>${r.actions.map(a => `<option>${esc(a)}</option>`).join('')}</select>
    <span class="small muted">${nf(r.total)} عملية</span></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr></thead><tbody>
    ${r.rows.map(a => `<tr class="nohover"><td class="small" style="white-space:nowrap">${fmtDT(a.created_at)}</td><td>${esc(a.user_name || '—')}</td>
      <td><span class="badge ${/حذف|تصدير|إيقاف/.test(a.action) ? 'b-open' : 'b-staff'}">${esc(a.action)}</span></td><td class="small">${esc(a.details)}</td></tr>`).join('') || `<tr class="nohover"><td colspan="4">${empty('لا يوجد نشاط', 'clock')}</td></tr>`}
    </tbody></table></div>
    ${pages > 1 ? `<div class="pager"><button class="btn sm" id="ac-prev" ${AC.page <= 1 ? 'disabled' : ''}>السابق</button><span class="small muted">صفحة ${AC.page} من ${pages}</span><button class="btn sm" id="ac-next" ${AC.page >= pages ? 'disabled' : ''}>التالي</button></div>` : ''}</div>`;
  $('#ac-user').value = AC.user; $('#ac-action').value = AC.action;
  $('#ac-user').onchange = e => { AC.user = e.target.value; AC.page = 1; viewActivity(el); };
  $('#ac-action').onchange = e => { AC.action = e.target.value; AC.page = 1; viewActivity(el); };
  if ($('#ac-prev')) { $('#ac-prev').onclick = () => { AC.page--; viewActivity(el); }; $('#ac-next').onclick = () => { AC.page++; viewActivity(el); }; }
}

// ───────── Settings ─────────
function viewSettings(el) {
  el.innerHTML = `<div style="display:grid;gap:16px;max-width:640px">
    <div class="card"><div class="card-h"><h3>حسابي</h3></div><div class="card-b">
      <p style="margin-top:0"><b>${esc(S.user.full_name)}</b> · <span class="ltr">${esc(S.user.username)}</span> · <span class="badge b-${S.user.role}">${ROLE[S.user.role]}</span></p>
      <form id="pw"><div id="pw-err"></div>
        <label class="f"><span>كلمة المرور الحالية</span><input class="in ltr" type="password" name="current" autocomplete="current-password" required></label>
        <div class="grid2"><label class="f"><span>كلمة المرور الجديدة</span><input class="in ltr" type="password" name="password" autocomplete="new-password" required></label>
        <label class="f"><span>تأكيدها</span><input class="in ltr" type="password" name="password2" autocomplete="new-password" required></label></div>
        <button class="btn pri">${ic.key} تغيير كلمة المرور</button></form></div></div>
    ${S.user.role === 'owner' ? `<div class="card"><div class="card-h"><h3>إعدادات النظام</h3><span class="badge b-owner">للأدمن الرئيسي</span></div><div class="card-b">
      <form id="st"><label class="f"><span>اسم الصيدلية</span><input class="in" name="pharmacy_name" value="${esc(S.pharmacy)}"></label><button class="btn">حفظ</button></form>
      <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
      <b>النسخ الاحتياطي</b><p class="small muted">البيانات محفوظة داخل هذا المتصفح على هذا الجهاز فقط. نزّل نسخة كاملة (العملاء، الطلبات، المستخدمين، السجل) بشكل دوري، وتكدر تستعيدها على أي جهاز ثاني.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" type="button" onclick="download('/backup')">${ic.download} تنزيل نسخة احتياطية</button>
      <button class="btn" type="button" id="restore-btn">${ic.upload} استعادة نسخة احتياطية</button><input type="file" id="restore-file" accept=".json" hidden></div></div></div>` : ''}</div>`;
  $('#pw').onsubmit = async e => {
    e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target));
    try { if (fd.password !== fd.password2) throw new Error('كلمتا المرور غير متطابقتين');
      await api('/me/password', { method: 'POST', body: fd }); toast('تم تغيير كلمة المرور', 'ok'); e.target.reset(); $('#pw-err').innerHTML = ''; }
    catch (err) { $('#pw-err').innerHTML = `<div class="err-box">${esc(err.message)}</div>`; }
  };
  const rb = $('#restore-btn'), rf = $('#restore-file');
  if (rb) { rb.onclick = () => rf.click();
    rf.onchange = () => rf.files[0] && confirmBox('استعادة النسخة الاحتياطية؟ راح تنمسح كل البيانات الحالية بهذا المتصفح وتنحط بدالها بيانات النسخة.', async () => {
      try { await api('/restore', { method: 'POST', body: rf.files[0], raw: true }); toast('تمت الاستعادة. سجّل دخول من جديد', 'ok'); S.user = null; boot(); } catch (err) { fail(err); } }); }
  const st = $('#st');
  if (st) st.onsubmit = async e => { e.preventDefault(); try { await api('/settings', { method: 'PUT', body: Object.fromEntries(new FormData(st)) }); S.pharmacy = st.pharmacy_name.value; toast('تم الحفظ', 'ok'); startApp(); } catch (err) { fail(err); } };
}

// ───────── Modal helpers ─────────
function modal(title, body, actions = [], onMount) {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="modal"><div class="modal-h"><h3>${title}</h3><button class="btn ghost icon" data-close>${ic.x}</button></div>
    <div class="modal-b">${body}</div><div class="modal-f">${actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-i="${i}">${a.t}</button>`).join('')}<button class="btn ghost" data-close>إلغاء</button></div></div>`;
  const close = () => ov.remove();
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  actions.forEach((a, i) => $(`[data-i="${i}"]`, ov).onclick = e => a.fn(close, e.currentTarget));
  ov.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && actions[0]) { e.preventDefault(); $('[data-i="0"]', ov).click(); } });
  document.body.appendChild(ov);
  onMount && onMount(ov);
  return close;
}
function confirmBox(msg, fn) {
  modal('تأكيد', `<p style="margin:0">${esc(msg)}</p>`, [{ t: 'نعم، تأكيد', cls: 'pri', fn: async (close, b) => { b.disabled = true; try { await fn(); close(); } catch (e) { fail(e); b.disabled = false; } } }]);
}
function closeAll() { $$('.ov').forEach(o => o.remove()); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const o = $$('.ov').pop(); o && o.remove(); } });

// ───────── Global actions ─────────
document.addEventListener('click', async e => {
  if (e.target.closest('[data-stop]')) { e.stopPropagation(); return; }
  if (e.target.closest('[data-close]')) { const o = e.target.closest('.ov'); o && o.remove(); if (!e.target.closest('[data-act]')) return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const d = a.dataset;
  switch (d.act) {
    case 'logout': return logout();
    case 'new-customer': return customerForm();
    case 'open-customer': e.preventDefault(); return openCustomer(d.id);
    case 'page': S.page = Number(d.p); return loadCustomers();
    case 'export': return exportData(d.format);
    case 'gov-filter': S.f = { ...S.f, gov: [d.gov] }; S.page = 1; location.hash = '#/customers'; return;
    case 'req-status': {
      return setReqStatus(d.id, d.st);
    }
    case 'req-del': return confirmBox('حذف هذا الطلب؟', async () => { await api('/requests/' + d.id, { method: 'DELETE' }); toast('تم الحذف', 'ok'); refreshOpenCount(); const dr = $('.ov.drawer'); if (dr) openCustomer(dr.dataset.cid); refreshView(); });
    case 'add-user': return userForm();
    case 'user-pass': return modal(`كلمة مرور جديدة — ${esc(d.name)}`, `<label class="f"><span>كلمة المرور الجديدة</span><input class="in ltr" id="np" value="${genPass()}"></label><p class="small muted">انسخها وسلّمها للمستخدم. سيتم تسجيل خروجه من كل الأجهزة.</p>`,
      [{ t: 'حفظ', cls: 'pri', fn: async close => { try { await api('/users/' + d.id, { method: 'PUT', body: { password: $('#np').value } }); toast('تم تغيير كلمة المرور', 'ok'); close(); } catch (err) { fail(err); } } }]);
    case 'user-role': return confirmBox(d.role === 'admin' ? 'ترقية هذا المستخدم إلى أدمن؟ سيقدر يصدّر البيانات ويضيف مستخدمين.' : 'تحويل هذا الأدمن إلى موظف محدود الصلاحيات؟',
      async () => { await api('/users/' + d.id, { method: 'PUT', body: { role: d.role } }); toast('تم التحديث', 'ok'); route(); });
    case 'user-active': try { await api('/users/' + d.id, { method: 'PUT', body: { active: d.v === '1' } }); toast('تم التحديث', 'ok'); route(); } catch (err) { fail(err); } return;
    case 'user-del': return confirmBox(`حذف المستخدم «${d.name}»؟ العملاء اللي أضافهم يبقون محفوظين.`, async () => { await api('/users/' + d.id, { method: 'DELETE' }); toast('تم الحذف', 'ok'); S.meta = await api('/meta'); route(); });
  }
});

boot();
