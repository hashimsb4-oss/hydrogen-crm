'use strict';
(() => {
// المحافظات العراقية + أسماء بديلة (مدن رئيسية/لهجات) لمطابقة ملفات الاستيراد
const GOVERNORATES = [
  { key: 'baghdad',      ar: 'بغداد',        en: 'baghdad',      alias: ['بغداد', 'baghdad', 'bagdad', 'الكرخ', 'الرصافة', 'كرخ', 'رصافة'] },
  { key: 'basra',        ar: 'البصرة',       en: 'basra',        alias: ['البصرة', 'بصرة', 'basra', 'basrah'] },
  { key: 'nineveh',      ar: 'نينوى',        en: 'nineveh',      alias: ['نينوى', 'نينوي', 'الموصل', 'موصل', 'nineveh', 'ninawa', 'mosul'] },
  { key: 'erbil',        ar: 'أربيل',        en: 'erbil',        alias: ['أربيل', 'اربيل', 'erbil', 'arbil', 'hawler', 'هولير'] },
  { key: 'sulaymaniyah', ar: 'السليمانية',   en: 'sulaymaniyah', alias: ['السليمانية', 'سليمانية', 'سليمانيه', 'sulaymaniyah', 'sulaimani', 'slemani', 'suleimaniyah'] },
  { key: 'duhok',        ar: 'دهوك',         en: 'duhok',        alias: ['دهوك', 'duhok', 'dohuk', 'dahuk'] },
  { key: 'halabja',      ar: 'حلبجة',        en: 'halabja',      alias: ['حلبجة', 'halabja'] },
  { key: 'kirkuk',       ar: 'كركوك',        en: 'kirkuk',       alias: ['كركوك', 'kirkuk'] },
  { key: 'diyala',       ar: 'ديالى',        en: 'diyala',       alias: ['ديالى', 'ديالي', 'بعقوبة', 'diyala', 'baqubah'] },
  { key: 'anbar',        ar: 'الأنبار',      en: 'anbar',        alias: ['الأنبار', 'انبار', 'الرمادي', 'رمادي', 'الفلوجة', 'anbar', 'ramadi', 'fallujah'] },
  { key: 'babil',        ar: 'بابل',         en: 'babil',        alias: ['بابل', 'الحلة', 'حلة', 'babil', 'babylon', 'hillah', 'hilla'] },
  { key: 'karbala',      ar: 'كربلاء',       en: 'karbala',      alias: ['كربلاء', 'كربلا', 'karbala', 'kerbala'] },
  { key: 'najaf',        ar: 'النجف',        en: 'najaf',        alias: ['النجف', 'نجف', 'najaf', 'الكوفة'] },
  { key: 'wasit',        ar: 'واسط',         en: 'wasit',        alias: ['واسط', 'الكوت', 'كوت', 'wasit', 'kut'] },
  { key: 'maysan',       ar: 'ميسان',        en: 'maysan',       alias: ['ميسان', 'العمارة', 'عمارة', 'maysan', 'amarah', 'missan'] },
  { key: 'dhi_qar',      ar: 'ذي قار',       en: 'dhi qar',      alias: ['ذي قار', 'ذيقار', 'الناصرية', 'ناصرية', 'dhi qar', 'thi qar', 'dhiqar', 'nasiriyah'] },
  { key: 'muthanna',     ar: 'المثنى',       en: 'muthanna',     alias: ['المثنى', 'مثنى', 'السماوة', 'سماوة', 'muthanna', 'samawah'] },
  { key: 'qadisiyyah',   ar: 'القادسية',     en: 'al qadisiyyah', alias: ['القادسية', 'قادسية', 'الديوانية', 'ديوانية', 'qadisiyyah', 'qadisiyah', 'diwaniyah'] },
  { key: 'salahuddin',   ar: 'صلاح الدين',   en: 'salah ad din', alias: ['صلاح الدين', 'تكريت', 'سامراء', 'salahuddin', 'salah ad din', 'saladin', 'tikrit'] },
];
const GOV_BY_KEY = Object.fromEntries(GOVERNORATES.map(g => [g.key, g]));

const DIGIT_MAP = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
const toLatinDigits = s => String(s ?? '').replace(/[٠-٩۰-۹]/g, d => DIGIT_MAP[d]);

function normAr(s) {
  return toLatinDigits(s).toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/(^|\s)ال/g, '$1')
    .replace(/محافظه|محافظة|governorate|province/g, '')
    .replace(/[^a-z0-9ء-ي]/g, '');
}
const GOV_LOOKUP = new Map();
for (const g of GOVERNORATES) for (const a of [g.key, g.ar, g.en, ...g.alias]) GOV_LOOKUP.set(normAr(a), g.key);

function matchGovernorate(v) {
  if (v == null || v === '') return null;
  if (GOV_BY_KEY[v]) return v;
  return GOV_LOOKUP.get(normAr(v)) || null;
}

function matchGender(v) {
  const s = normAr(v);
  if (!s) return null;
  if (['ذكر', 'm', 'male', 'man', 'رجل', 'ز', 'زلمه', 'زلمة', 'ولد'].map(normAr).includes(s)) return 'male';
  if (['انثى', 'انثي', 'f', 'female', 'woman', 'امراه', 'مراه', 'بنت', 'ا'].map(normAr).includes(s)) return 'female';
  return null;
}

// يحول أي صيغة لرقم موبايل عراقي إلى الصيغة الدولية 9647XXXXXXXXX
function normalizePhone(v) {
  let d = toLatinDigits(v).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('964')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  if (!/^7[0-9]{9}$/.test(d)) return null;
  return '964' + d;
}
const formatPhone = p => p ? `0${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : '';
const localPhone = p => p ? '0' + p.slice(3) : '';

globalThis.IQ = { GOVERNORATES, GOV_BY_KEY, matchGovernorate, matchGender, normalizePhone, formatPhone, localPhone, toLatinDigits, normAr };
})();
