// Vercel serverless function. Stores entries in Upstash Redis (Vercel Marketplace) behind a family PIN.
const crypto = require('crypto');

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PIN = process.env.FAMILY_PIN;
const SUPP_KEYS = ['omega', 'milga', 'calmag', 'd3', 'vit'];
const SITE_KEYS = ['ab_r', 'ab_l', 'th_r', 'th_l', 'ar_r', 'ar_l'];
const SLOTS = ['fast','bf_before','bf_after','ln_before','ln_after','dn_before','dn_after','sn','bed','other'];

/* usage meter: counts Redis commands and requests so the monthly free-plan limits can be watched */
const QUOTA = { cmdLimit: 500000, invLimit: 100000 };   /* Upstash free: 500K commands / month. Vercel Hobby: lowest published figure for invocations. */
let cmdTotal = 0, reqTotal = 0, cmdFlushed = 0, reqFlushed = 0; const quotaSent = new Set();
async function redis(args) {
  cmdTotal++;
  const r = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(args)
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

function same(x, y) {
  const a = Buffer.from(String(x)), b = Buffer.from(String(y));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function hashPin(pin, saltHex) {
  return crypto.scryptSync(String(pin), Buffer.from(saltHex, 'hex'), 32).toString('hex');
}
let authCache = { at: 0, val: null };
async function loadAuth(force) {
  if (!force && Date.now() - authCache.at < 30000) return authCache.val;
  try {
    const raw = await redis(['GET', 'ysg:auth']);
    authCache = { at: Date.now(), val: raw ? JSON.parse(raw) : null };
  } catch (e) { /* keep the last known value */ }
  return authCache.val;
}
// 'edit' = full access, 'view' = read only, null = rejected. Open (edit) until a PIN is set.
function normPin(x) {
  return String(x || '').replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 0x6F0)).trim();
}
function roleFor(given, auth) {
  let raw = String(given || '');
  try { raw = decodeURIComponent(raw); } catch (e) {}
  const cands = Array.from(new Set([raw, normPin(raw)]));
  const hasAuth = !!(auth && auth.editHash && auth.salt);
  for (const g of cands) {
    if (PIN && (same(g, PIN) || same(normPin(g), normPin(PIN)))) return 'edit';
    if (hasAuth) {
      const h = hashPin(g, auth.salt);
      if (same(h, auth.editHash)) return 'edit';
      if (auth.viewHash && same(h, auth.viewHash)) return 'view';
    }
  }
  return (PIN || hasAuth) ? null : 'edit';
}

const numOrNull = (v, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
};

function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const id = String(e.id || '');
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(id)) return null;
  const ts = new Date(e.ts);
  if (isNaN(ts)) return null;
  if (!SLOTS.includes(e.slot)) return null;
  const glucose = numOrNull(e.glucose, 600);
  const apidra = numOrNull(e.apidra, 50);
  const tresiba = numOrNull(e.tresiba, 100);
  if (glucose === undefined || apidra === undefined || tresiba === undefined) return null;
  const supp = Array.isArray(e.supp) ? e.supp.filter(x => typeof x === 'string' && /^[a-z0-9]{1,12}$/.test(x)).slice(0, 5) : [];
  let ketT = null, ketV = null;
  if (e.ketT === 'b') {
    const n = Number(e.ketV);
    if (!Number.isFinite(n) || n < 0 || n > 15) return null;
    ketT = 'b'; ketV = String(n);
  } else if (e.ketT === 'u') {
    if (!['neg', 'small', 'mod', 'large'].includes(e.ketV)) return null;
    ketT = 'u'; ketV = e.ketV;
  } else if (e.ketT) return null;
  if (glucose === null && apidra === null && tresiba === null && supp.length === 0 && !ketT && !(Array.isArray(e.meal) && e.meal.length)) return null;
  const carbs = numOrNull(e.carbs, 1000);
  if (carbs === undefined) return null;
  let meal = [];
  if (Array.isArray(e.meal)) {
    for (const m of e.meal.slice(0, 30)) {
      if (!m || typeof m !== 'object') return null;
      const q = numOrNull(m.q, 50), c = numOrNull(m.c, 500);
      if (q === undefined || c === undefined) return null;
      const mo = { n: String(m.n || '').slice(0, 60), q: q === null ? 1 : q, c: c === null ? 0 : c }; if (m.u) mo.u = String(m.u).slice(0, 20); if (m.d) mo.d = String(m.d).slice(0, 40); if (m.x === 1 || m.x === 2) mo.x = m.x; meal.push(mo);
    }
  }
  const needle = e.needle === 'new' || e.needle === 'reuse' ? e.needle : null;
  const needleT = tresiba > 0 && (e.needleT === 'new' || e.needleT === 'reuse') ? e.needleT : null;
  const site = SITE_KEYS.includes(e.site) ? e.site : null;
  const tresibaTime = tresiba > 0 && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(e.tresibaTime || '')) ? e.tresibaTime : null;
  return { id, ts: ts.toISOString(), slot: e.slot, glucose, apidra, tresiba, carbs, ...(e.cx === true ? { cx: true } : {}), ...(e.sn === true ? { sn: true } : {}), meal, note: String(e.note || '').slice(0, 300), needle, needleT, site, supp, tresibaTime, corr: e.corr === true && apidra > 0, ketT, ketV };
}

const SETTING_RANGES = { low: [40, 120], high: [120, 400], fastLow: [40, 120], fastHigh: [100, 300], plan: [0.5, 100], icr: [1, 150], icrBf: [1, 150], icrLn: [1, 150], icrDn: [1, 150], isf: [5, 400], target: [70, 200], maxd: [0.5, 50], a1cVal: [3, 20], ketHigh: [180, 500], ketHours: [1, 8], wt: [20, 250], ht: [100, 230], bps: [60, 230], bpd: [30, 150], stripN: [1, 500], needleN: [1, 1000], needleUsed: [0, 1000], stockA: [0, 50], stockT: [0, 50], primeU: [0, 10], stockDays: [1, 60], fixBf: [0.5, 100], fixLn: [0.5, 100], fixDn: [0.5, 100] };
function cleanSettings(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  for (const k of Object.keys(SETTING_RANGES)) {
    const v = s[k];
    if (v === null || v === undefined || v === '') {
      if (k === 'low' || k === 'high') return null;
      out[k] = null; continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n < SETTING_RANGES[k][0] || n > SETTING_RANGES[k][1]) return null;
    out[k] = n;
  }
  if (out.low >= out.high) return null;
  const dOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(new Date(String(v)));
  if (out.bps != null && out.bpd != null && out.bps <= out.bpd) return null;
  out.bodyDate = dOk(s.bodyDate) ? String(s.bodyDate) : null;
  const T = (v, n) => String(v == null ? '' : v).slice(0, n);
  const N = (v, mx) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= mx ? x : null; };
  out.myFoods = Array.isArray(s.myFoods) ? s.myFoods.slice(-60).map(m => {
    const o = { n: T(m && m.n, 40), c: Number(m && m.c) };
    if (m && m.u) { o.u = T(m.u, 20); o.w = N(m.w, 5000) || 0; o.d = T(m.d, 40); o.s = Number(m.s) === 1 ? 1 : 0.5; o.a = Array.isArray(m.a) ? m.a.slice(0, 3).map(x => ({ u: T(x && x.u, 20), r: N(x && x.r, 100) })).filter(x => x.u && x.r > 0) : []; }
    return o;
  }).filter(m => m.n && Number.isFinite(m.c) && m.c >= 0 && m.c <= (m.u ? 500 : 100)) : [];
  out.foodOv = {};
  if (s.foodOv && typeof s.foodOv === 'object') {
    for (const k of Object.keys(s.foodOv).slice(0, 200)) {
      const v = s.foodOv[k]; if (!v || !k) continue;
      const c = N(v.c, 500); if (c === null || !v.u) continue;
      out.foodOv[T(k, 60)] = { u: T(v.u, 20), c, w: N(v.w, 5000) || 0, d: T(v.d, 40), s: Number(v.s) === 1 ? 1 : 0.5,
        a: (Array.isArray(v.a) ? v.a : []).slice(0, 5).map(a => ({ u: T(a && a.u, 20), r: N(a && a.r, 1000) })).filter(a => a.u && a.r > 0) };
    }
  }
  out.mealBF = s.mealBF === true;
  out.bpLog = Array.isArray(s.bpLog) ? s.bpLog.slice(-60).map(r => ({ t: String(r && r.t || '').slice(0, 30), s: Math.round(Number(r && r.s)), d: Math.round(Number(r && r.d)) })).filter(r => !isNaN(new Date(r.t)) && r.s >= 60 && r.s <= 260 && r.d >= 30 && r.d <= 160 && r.s > r.d) : [];
  out.mealNo = Array.isArray(s.mealNo) ? s.mealNo.slice(-100).map(k => T(k, 200)).filter(Boolean) : [];
  out.meals = Array.isArray(s.meals) ? s.meals.slice(-30).map(m => ({
    n: T(m && m.n, 40), g: ['bf', 'ln', 'dn', 'sn'].includes(m && m.g) ? m.g : undefined,
    items: (Array.isArray(m && m.items) ? m.items : []).slice(0, 20).map(x => { const o = { n: T(x && x.n, 60), q: N(x && x.q, 500), c: N(x && x.c, 500) }; if (x && x.u) o.u = T(x.u, 20); if (x && x.d) o.d = T(x.d, 40); if (x && (x.x === 1 || x.x === 2)) o.x = x.x; return o; }).filter(x => x.n && x.q !== null && x.c !== null)
  })).filter(m => m.n && m.items.length) : [];
  out.cgm = s.cgm === true;
  out.careSeen = Array.isArray(s.careSeen) ? s.careSeen.slice(-40).map(k => T(k, 120)).filter(Boolean) : [];
  out.careDis = {}; if (s.careDis && typeof s.careDis === 'object') Object.keys(s.careDis).slice(-150).forEach(k => { if (dOk(s.careDis[k])) out.careDis[T(k, 120)] = String(s.careDis[k]); });
  out.sensorStart = dOk(s.sensorStart) ? String(s.sensorStart) : null;
  out.tresAm = s.tresAm === true;
  out.carbMode = s.carbMode === true;
  out.supps = Array.isArray(s.supps) ? s.supps.slice(0, 8).map(x => ({ k: /^[a-z0-9]{1,12}$/.test(String(x && x.k)) ? String(x.k) : null, n: T(x && x.n, 24), g: x && (x.g === 'bf' || x.g === 'ln') ? x.g : '', pc: x && x.pc != null && N(x.pc, 1000) != null ? Math.round(N(x.pc, 1000)) : null, base: x && x.base != null && N(x.base, 5000) != null ? Math.round(N(x.base, 5000)) : null, at: x && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(x.at || '')) ? String(x.at) : null, u: x && N(x.u, 500) > 0 ? Math.round(N(x.u, 500)) : null, un: x && (x.un === 'علبة' || x.un === 'شريط') ? x.un : null })).filter(x => x.k && x.n) : null;
  if (out.supps && !out.supps.length) out.supps = null;
  out.suppOmega = s.suppOmega === true; out.suppVit = s.suppVit === true;
  out.omegaAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.omegaAt || '')) ? String(s.omegaAt) : null;
  out.vitAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.vitAt || '')) ? String(s.vitAt) : null;
  out.birth = dOk(s.birth) ? String(s.birth) : null;
  out.medGot = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s.medGot || '')) ? String(s.medGot) : null;
  out.penAStart = dOk(s.penAStart) ? String(s.penAStart) : null;
  out.penTStart = dOk(s.penTStart) ? String(s.penTStart) : null;
  const dtOk = v => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v || '')) && !isNaN(new Date(String(v)));
  out.stockAtA = dtOk(s.stockAtA) ? String(s.stockAtA) : null;
  out.stockAtT = dtOk(s.stockAtT) ? String(s.stockAtT) : null;
  out.visitLast = dtOk(s.visitLast) ? String(s.visitLast) : null;
  out.visitNext = dtOk(s.visitNext) ? String(s.visitNext) : null;
  out.visitNote = s.visitNote ? String(s.visitNote).trim().slice(0, 300) || null : null;
  out.ketExp = dOk(s.ketExp) ? String(s.ketExp) : null;
  out.stripStart = (dOk(s.stripStart) || dtOk(s.stripStart)) ? String(s.stripStart) : null;
  out.needleStart = (dOk(s.needleStart) || dtOk(s.needleStart)) ? String(s.needleStart) : null;
  if (s.checks !== undefined && s.checks !== null) {
    if (!Array.isArray(s.checks) || s.checks.length > 12) return null;
    out.checks = [];
    for (const c of s.checks) {
      const n = String((c && c.n) || '').trim().slice(0, 40), m = Number(c && c.m);
      if (!n || !Number.isInteger(m) || m < 1 || m > 60) return null;
      out.checks.push({ n, d: dOk(c.d) ? String(c.d) : null, m });
    }
  }
  const ad = String(s.a1cDate || '');
  out.a1cDate = /^\d{4}-\d{2}-\d{2}$/.test(ad) && !isNaN(new Date(ad)) ? ad : null;
  out.scale = [];
  if (s.scale !== undefined && s.scale !== null) {
    if (!Array.isArray(s.scale) || s.scale.length > 10) return null;
    for (const r of s.scale) {
      const a = Number(r && r.a), b = Number(r && r.b), u = Number(r && r.u);
      if (![a, b, u].every(Number.isFinite) || a < 40 || b > 600 || a > b || u < 0 || u > 20) return null;
      out.scale.push({ a, b, u });
    }
  }
  return out;
}


const FOOD_PROMPT = 'This is a photo of a meal for a teenager with type 1 diabetes in Egypt. Identify each distinct food item visible. For each item give: name (short Egyptian-Arabic name), portion (short Arabic description of ONE unit, e.g. "رغيف بلدي صغير" or "معلقة كبيرة أرز"), qty (number of units visible, in steps of 0.5), carbs (estimated grams of carbohydrate in ONE unit, a number). Be realistic. If the image has no food return an empty items list and explain in note (Arabic). Reply with JSON only: {"items":[{"name":"","portion":"","qty":1,"carbs":0}],"note":""}. These are rough estimates that a person will review. Never give insulin dose advice.';

// ---- FreeStyle Libre (LibreLinkUp) - on-demand latest reading. Unofficial API; credentials only via env vars. ----
let _cgmCache = null;
function cgmReady() { return !!(process.env.LIBRE_EMAIL && process.env.LIBRE_PASSWORD); }
function cgmErr(code, extra) { const e = new Error(code); e.code = code; e.extra = extra; return e; }
async function libreCall(base, path, headers, body) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    let j = null; try { j = await r.json(); } catch (e) {}
    return { http: r.status, j };
  } catch (e) { throw cgmErr('cgm_net'); } finally { clearTimeout(t); }
}
function parseLibreTs(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i.exec(String(s || '').trim());
  if (!m) return null;
  let h = +m[4]; const ap = (m[7] || '').toUpperCase();
  if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0;
  return Date.UTC(+m[3], +m[1] - 1, +m[2], h, +m[5], +m[6]);
}
async function libreReading() {
  if (!cgmReady()) throw cgmErr('cgm_not_configured');
  if (_cgmCache && Date.now() - _cgmCache.at < 45000) return _cgmCache.v;
  const crypto = require('crypto');
  const H = { product: 'llu.android', version: process.env.LIBRE_VERSION || '4.16.0', 'content-type': 'application/json', 'cache-control': 'no-cache', accept: 'application/json' };
  let base = 'https://api.libreview.io';
  const body = { email: process.env.LIBRE_EMAIL, password: process.env.LIBRE_PASSWORD };
  let r = await libreCall(base, '/llu/auth/login', H, body);
  if (r.j && r.j.data && r.j.data.redirect && r.j.data.region) {
    base = 'https://api-' + String(r.j.data.region).replace(/[^a-z0-9-]/gi, '') + '.libreview.io';
    r = await libreCall(base, '/llu/auth/login', H, body);
  }
  const lj = r.j || {};
  if (lj.status === 920 || (lj.data && lj.data.minimumVersion)) throw cgmErr('cgm_version');
  if (lj.status !== 0 || !lj.data || !lj.data.authTicket || !lj.data.authTicket.token) throw cgmErr('cgm_login');
  const token = lj.data.authTicket.token;
  const uid = (lj.data.user && lj.data.user.id) || '';
  const H2 = Object.assign({}, H, { authorization: 'Bearer ' + token });
  if (uid) H2['account-id'] = crypto.createHash('sha256').update(String(uid)).digest('hex');
  const c = await libreCall(base, '/llu/connections', H2);
  const cj = c.j || {};
  if (cj.status === 920) throw cgmErr('cgm_version');
  const list = Array.isArray(cj.data) ? cj.data : [];
  if (!list.length) throw cgmErr('cgm_noconn');
  const pid = process.env.LIBRE_PATIENT_ID;
  const conn = (pid && list.find(x => x.patientId === pid)) || list[0];
  const gm = conn && conn.glucoseMeasurement;
  const mg = gm && Number(gm.ValueInMgPerDl);
  if (!gm || !(mg > 0)) throw cgmErr('cgm_noreading');
  const tsMs = parseLibreTs(gm.FactoryTimestamp) || parseLibreTs(gm.Timestamp);
  if (!tsMs) throw cgmErr('cgm_noreading');
  const v = { ok: true, mg: Math.round(mg), ts: new Date(tsMs).toISOString(), ageMin: Math.max(0, Math.round((Date.now() - tsMs) / 60000)), trend: gm.TrendArrow == null ? null : Number(gm.TrendArrow) };
  _cgmCache = { at: Date.now(), v };
  return v;
}

/* ---- general-information assistant (free Groq plan). Gets ONLY the typed question: no readings, doses or names are ever sent. ---- */
const ASK_SYS = 'أنت مساعد يشرح معلومات عامة عن مرض السكر من النوع الأول للأهل والمراهقين، بالعربية المبسطة وبإيجاز (حتى 5 جمل). ' +
  'ممنوع تمامًا: ذكر أي جرعة إنسولين أو عدد وحدات، أو اقتراح تغيير جرعة أو علاج أو نظام، أو تشخيص حالة، أو حساب أي شيء. ' +
  'لو السؤال عن جرعات أو علاج أو حالة شخصية، قل: «ده سؤال للدكتور المتابع». ' +
  'لو ذُكر هبوط شديد أو إغماء أو تشنجات أو قيء مع ارتفاع أو كيتونات أو ضيق تنفس، قل فقط: «ده يحتاج دكتور أو طوارئ الآن». ' +
  'لو السؤال خارج السكر، قل: «أنا مخصص لأسئلة السكر العامة فقط». لو لا تعرف الإجابة بيقين، قل: «مش متأكد، اسأل الدكتور». لا تؤلف أرقامًا ولا مصادر.';
const ASK_DOSE_RE = /(جرع|وحد[ةات]|units?\b|ازاي اخد|اخد كام|كام وحد|اغير|أغير|زود[ ي]?|قلل|نظام الانسولين|نسبة الكارب|correction|ICR)/i;
const ASK_EMERG_RE = /(اغماء|إغماء|غيبوب|تشنج|كيتون|قيء|استفراغ|ضيق نفس|مش بيفوق|لا يفيق|فقد الوعي|DKA)/i;
let askMem = { day: '', n: 0 };
async function askBot(q) {
  const key = process.env.GROQ_API_KEY;
  if (!key) { const e = new Error('no_ai_key'); e.code = 'no_ai_key'; throw e; }
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (q.length < 3) { const e = new Error('bad'); e.code = 'bad'; throw e; }
  if (ASK_EMERG_RE.test(q)) return { a: 'ده يحتاج دكتور أو طوارئ الآن.', src: 'rule' };
  if (ASK_DOSE_RE.test(q)) return { a: 'ده سؤال للدكتور المتابع، مش هينفع أجاوب عن الجرعات أو تغيير العلاج.', src: 'rule' };
  const day = new Date().toISOString().slice(0, 10), cap = Math.max(1, Number(process.env.ASK_DAILY) || 40);
  let used = 0;
  try { used = Number(await redis(['INCR', 'ysg:askday:' + day])) || 0; if (used === 1) await redis(['EXPIRE', 'ysg:askday:' + day, '172800']); }
  catch (e) { if (askMem.day !== day) askMem = { day, n: 0 }; used = ++askMem.n; }
  if (used > cap) { const e = new Error('limit'); e.code = 'limit'; throw e; }
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const call = (extra) => fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ model, temperature: 0.2, max_tokens: 900,
      messages: [{ role: 'system', content: ASK_SYS }, { role: 'user', content: q }] }, extra))
  });
  /* gpt-oss models think first: keep that short and hidden. If the model does not accept these options, retry plainly. */
  let r = await call(/gpt-oss/.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : {});
  if (r.status === 400) r = await call({});
  if (!r.ok && r.status !== 429) { let t = ''; try { t = (await r.text()).slice(0, 300); } catch (e) {} console.log('groq_error', r.status, t); }
  if (r.status === 429) { const e = new Error('limit'); e.code = 'limit'; throw e; }
  if (!r.ok) { const e = new Error('ai_failed'); e.code = 'ai_failed'; throw e; }
  const j = await r.json();
  let a = String(((j.choices || [])[0] || {}).message?.content || '').trim().slice(0, 900);
  if (!a) { const e = new Error('ai_failed'); e.code = 'ai_failed'; throw e; }
  /* last safety net: an answer that mentions units/doses with a number is replaced */
  if (/\d+\s*(وحد[ةات]|units?)|(جرع[ةه]\s*(قدرها|تبلغ|=)?\s*\d)/i.test(a)) a = 'ده سؤال للدكتور المتابع.';
  return { a, src: 'ai' };
}

async function analyzeFood(b64) {
  const key = process.env.ANTHROPIC_API_KEY || await redis(['GET', 'ysg:aikey']);
  if (!key) { const e = new Error('no_ai_key'); e.code = 'no_ai_key'; throw e; }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 900, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
      { type: 'text', text: FOOD_PROMPT } ] }] })
  });
  if (!r.ok) { const e = new Error('ai_failed'); e.code = 'ai_failed'; throw e; }
  const j = await r.json();
  const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const m = txt.match(/\{[\s\S]*\}/);
  let o; try { o = JSON.parse(m[0]); } catch (e) { const er = new Error('ai_failed'); er.code = 'ai_failed'; throw er; }
  const items = [];
  for (const x of (Array.isArray(o.items) ? o.items : []).slice(0, 10)) {
    const qty = Number(x.qty), carbs = Number(x.carbs);
    if (!x || !String(x.name || '').trim() || !Number.isFinite(qty) || !Number.isFinite(carbs)) continue;
    items.push({ name: String(x.name).slice(0, 60), portion: String(x.portion || '').slice(0, 60), qty: Math.min(20, Math.max(0.5, Math.round(qty * 2) / 2)), carbs: Math.min(200, Math.max(0, Math.round(carbs))) });
  }
  return { items, note: String(o.note || '').slice(0, 200) };
}


/* ---------- Web Push (no dependencies): VAPID + payload-less push; the service worker then reads the text from /api/data?inbox= ---------- */
const TZ = 'Africa/Cairo';
const b64u = b => Buffer.from(b).toString('base64url');
const subId = ep => crypto.createHash('sha256').update(String(ep)).digest('hex').slice(0, 32);
const PUSH_HOST_OK = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|mozilla\.com|notify\.windows\.com)\//i;
async function getVapid() {
  const raw = await redis(['GET', 'ysg:vapid']);
  if (raw) { try { const v = JSON.parse(raw); if (v && v.pub && v.d) return v; } catch (e) {} }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pj = publicKey.export({ format: 'jwk' }), sj = privateKey.export({ format: 'jwk' });
  const v = { pub: b64u(Buffer.concat([Buffer.from([4]), Buffer.from(pj.x, 'base64url'), Buffer.from(pj.y, 'base64url')])), x: pj.x, y: pj.y, d: sj.d };
  await redis(['SET', 'ysg:vapid', JSON.stringify(v), 'NX']);
  const again = await redis(['GET', 'ysg:vapid']);
  try { return JSON.parse(again); } catch (e) { return v; }
}
function vapidAuth(v, endpoint, host) {
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://' + host }));
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: v.x, y: v.y, d: v.d }, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(header + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + header + '.' + body + '.' + b64u(sig) + ', k=' + v.pub;
}
async function pushTo(sub, msg, v, host) {
  const id = subId(sub.endpoint);
  await redis(['RPUSH', 'ysg:inbox:' + id, JSON.stringify(Object.assign({ at: Date.now() }, msg))]);
  await redis(['EXPIRE', 'ysg:inbox:' + id, '86400']);
  let status = 0;
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', headers: { Authorization: vapidAuth(v, sub.endpoint, host), TTL: '7200', Urgency: 'high', 'Content-Length': '0' } });
    status = r.status;
  } catch (e) { status = 0; }
  try { await redis(['LPUSH', 'ysg:pushlog', new Date().toISOString().slice(0, 16) + ' ' + (msg.tag || msg.t) + ' ' + id.slice(0, 4) + ' ' + status]); await redis(['LTRIM', 'ysg:pushlog', '0', '59']); } catch (x) {}
  if (status === 404 || status === 410) { await redis(['HDEL', 'ysg:subs', id]); await redis(['DEL', 'ysg:inbox:' + id]); }
  return status;
}
function cairo(ms) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const o = {}; p.forEach(x => { o[x.type] = x.value; });
  return { key: o.year + '-' + o.month + '-' + o.day, h: +o.hour, m: +o.minute, stamp: o.year + '-' + o.month + '-' + o.day + 'T' + o.hour + ':' + o.minute };
}
const sday = ms => cairo(ms - 4 * 3600e3).key;
/* Fasting reading is due 8 h after the last dinner meal (a before-dinner entry = meal time; an after-dinner entry = 2 h after the meal). Never before the sugar day starts at 04:00; without a logged dinner it stays at 06:00. */
function fastDueAt(list, now) {
  const c = cairo(now), off = Date.parse(c.stamp + ':00Z') - (now - now % 60000);
  const start = Date.parse(sday(now) + 'T04:00:00Z') - off;
  let din = 0;
  (list || []).forEach(e => { if (e.slot === 'dn_before' || e.slot === 'dn_after') { const t = Date.parse(e.ts) - (e.slot === 'dn_after' ? 2 * 3600e3 : 0); if (t <= now && now - t < 20 * 3600e3 && t > din) din = t; } });
  return din ? { at: Math.max(din + 8 * 3600e3, start), dinner: true } : { at: start + 2 * 3600e3, dinner: false };
}
function t12(hhmm) {
  const [h, m] = hhmm.split(':').map(Number); const ap = h >= 12 ? 'م' : 'ص'; const hh = h % 12 === 0 ? 12 : h % 12;
  return hh + ':' + String(m).padStart(2, '0') + ' ' + ap;
}
async function recentEntries(now) {
  let flat = await redis(['HGETALL', 'ysg:recent']);
  if (!flat || !flat.length) {
    const seeded = await redis(['SET', 'ysg:recent:seeded', '1', 'NX']);
    if (seeded === 'OK') {
      const all = await redis(['HGETALL', 'ysg:entries']); const args = ['HSET', 'ysg:recent'];
      for (let i = 1; i < (all || []).length; i += 2) { try { const e = JSON.parse(all[i]); if (now - Date.parse(e.ts) < 72 * 3600e3) args.push(all[i - 1], all[i]); } catch (x) {} }
      if (args.length > 2) await redis(args);
      flat = await redis(['HGETALL', 'ysg:recent']);
    }
  }
  const list = [], stale = [];
  for (let i = 1; i < (flat || []).length; i += 2) {
    try { const e = JSON.parse(flat[i]); if (now - Date.parse(e.ts) > 72 * 3600e3) stale.push(flat[i - 1]); else list.push(e); } catch (x) {}
  }
  if (stale.length) await redis(['HDEL', 'ysg:recent'].concat(stale));
  return list;
}
async function notifyOthers(msgs, srcEp, host, editOnly) {
  const flat = await redis(['HGETALL', 'ysg:subs']); const subs = [];
  const skip = srcEp ? subId(srcEp) : null;
  for (let i = 0; i < (flat || []).length; i += 2) { try { const sb = JSON.parse(flat[i + 1]); if (sb && (sb.role === 'edit' || (sb.role === 'view' && !editOnly)) && flat[i] !== skip) subs.push(sb); } catch (e) {} }
  if (!subs.length) return;
  const v = await getVapid();
  for (const m of msgs) await Promise.allSettled(subs.map(sb => pushTo(sb, m, v, host)));
}
async function entryAlerts(e, existed, srcEp, host) {
  if (existed || Date.now() - Date.parse(e.ts) > 3 * 3600e3 || Date.parse(e.ts) - Date.now() > 3600e3) return;
  let st = {}; try { st = JSON.parse(await redis(['GET', 'ysg:settings']) || '{}') || {}; } catch (x) {}
  const c = cairo(Date.parse(e.ts)), tm = t12(String(c.h).padStart(2, '0') + ':' + String(c.m).padStart(2, '0')), msgs = [];
  const fm = n => (Number.isInteger(n) ? String(n) : String(n).replace(/\.0+$/, ''));
  const SLN = { fast: 'صائم', bf_before: 'قبل الفطار', bf_after: 'بعد الفطار', ln_before: 'قبل الغداء', ln_after: 'بعد الغداء', dn_before: 'قبل العشاء', dn_after: 'بعد العشاء', bed: 'قبل النوم', other: 'عشوائي' };
  const slotTxt = SLN[e.slot] ? ' · ' + SLN[e.slot] : '';
  const doseTxt = e.apidra > 0 ? ' · ' + (e.corr ? 'جرعة تصحيحية' : 'أبيدرا') + ' ' + fm(e.apidra) + ' وحدة' : '';
  const FASTR = e.slot === 'fast';
  if (e.glucose != null && e.glucose < (FASTR ? (st.fastLow || 75) : (st.low || 90))) msgs.push({ t: (e.glucose < 70 ? 'عاجل · ' : '') + 'سكر منخفض ' + e.glucose, b: [SLN[e.slot], tm].filter(Boolean).join(' · ') + doseTxt + '\nاتبع خطة الطبيب وأعد القياس بعد 15 دقيقة', tag: 'g-low' });
  if (e.glucose != null && e.glucose > (FASTR ? (st.fastHigh || 150) : Math.min(st.high || 200, 200))) {
    msgs.push({ t: 'سكر مرتفع ' + e.glucose, b: [SLN[e.slot], tm].filter(Boolean).join(' · ') + doseTxt + '\n' + (e.glucose > 300 ? 'راجع خطة الطبيب وافحص الكيتون' : 'راجع خطة الطبيب'), tag: 'g-high' });
  }
  if (msgs.length) await notifyOthers(msgs, null, host);
}
const zlib = require('zlib');
const BK_DAYS = 30;
async function backupNow(now) {
  const c = cairo(now); if (c.h < 4) return null;
  const key = 'ysg:bk:' + c.key;
  if (Number(await redis(['EXISTS', key]))) return null;
  const flat = await redis(['HGETALL', 'ysg:entries']); let entries = [];
  for (let i = 1; i < (flat || []).length; i += 2) { try { entries.push(JSON.parse(flat[i])); } catch (x) {} }
  entries.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const st = await redis(['GET', 'ysg:settings']);
  let blob, n = entries.length;
  for (;;) {
    blob = zlib.gzipSync(Buffer.from(JSON.stringify({ at: now, settings: st ? JSON.parse(st) : null, entries }))).toString('base64');
    if (blob.length < 900000 || entries.length < 50) break;
    entries = entries.slice(Math.ceil(entries.length * 0.1));
  }
  const ttl = String(BK_DAYS * 86400);
  await redis(['SET', key, blob, 'EX', ttl]);
  await redis(['SET', 'ysg:bkn:' + c.key, String(entries.length), 'EX', ttl]);
  return { key, n: entries.length };
}
/* Sensor users: the cron logs these readings by itself from the latest Libre value (once each, never over an existing/manual one):
   fasting 06:00, random 04:00, bedtime 00:00 (Cairo; each within 30 min), and the "after meal" reading exactly 2 h after a before-meal
   reading, only when a meal was logged. A marker key per reading stops duplicates and stops a deleted entry from coming back. */
async function autoCgm(host, now) {
  let st = {}; try { st = JSON.parse(await redis(['GET', 'ysg:settings']) || '{}') || {}; } catch (e) {}
  if (!(st.cgm && cgmReady())) return [];
  const c = cairo(now), mins = c.h * 60 + c.m, sd = sday(now), recent = await recentEntries(now);
  const gl = recent.filter(e => e.glucose != null);
  const todayHas = sl => gl.some(e => e.slot === sl && sday(Date.parse(e.ts)) === sd);
  const nearAny = gl.some(e => Math.abs(Date.parse(e.ts) - now) < 15 * 60e3);
  const jobs = [];
  const fd = fastDueAt(recent, now);
  if (now >= fd.at && now < fd.at + 30 * 60e3 && !todayHas('fast') && !nearAny) jobs.push({ id: 'ac_fast_' + sd, slot: 'fast' });
  if (mins >= 240 && mins < 270 && !nearAny) jobs.push({ id: 'ac_rnd_' + c.key, slot: 'other' });
  if (mins >= 0 && mins < 30 && !todayHas('bed') && !nearAny && !gl.some(x => x.slot === 'dn_after' && Math.abs(now - Date.parse(x.ts)) < 60 * 60e3)) jobs.push({ id: 'ac_bed_' + c.key, slot: 'bed' });
  const AFT = { bf_before: 'bf_after', ln_before: 'ln_after', dn_before: 'dn_after' };
  gl.forEach(e => {
    const as = AFT[e.slot]; if (!as) return;
    const t = Date.parse(e.ts), dt = now - t;
    if (dt < 120 * 60e3 || dt >= 145 * 60e3) return;
    if (!recent.some(x => Array.isArray(x.meal) && x.meal.length && Date.parse(x.ts) >= t - 30 * 60e3 && Date.parse(x.ts) <= t + 90 * 60e3)) return;
    if (gl.some(x => x.slot === as && Date.parse(x.ts) >= t && Date.parse(x.ts) <= t + 8 * 3600e3)) return;
    if (as === 'dn_after' && gl.some(x => x.slot === 'bed' && Math.abs(now - Date.parse(x.ts)) < 60 * 60e3)) return; /* bedtime reading just logged: skip the duplicate */
    jobs.push({ id: 'ac_' + String(e.id).slice(0, 40) + '_a', slot: as });
  });
  /* after-dinner and bedtime due together: keep only one (after-dinner stands in for bedtime) */
  if (jobs.some(j => j.slot === 'dn_after')) { for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].slot === 'bed') jobs.splice(i, 1); }
  if (!jobs.length) return [];
  const claimed = [], done = [];
  for (const j of jobs) { try { if ((await redis(['SET', 'ysg:autoc:' + j.id, '1', 'NX', 'EX', '259200'])) === 'OK') claimed.push(j); } catch (e) {} }
  if (!claimed.length) return [];
  const release = async list => { for (const j of list) { try { await redis(['DEL', 'ysg:autoc:' + j.id]); } catch (e) {} } };
  let r;
  try { r = await libreReading(); try { await redis(['SET', 'ysg:cgmok', String(Date.now())]); } catch (e) {} }
  catch (e) { try { await redis(['SET', 'ysg:cgmerr', JSON.stringify({ c: e.code || 'cgm_fail', at: Date.now() })]); } catch (x) {} await release(claimed); return []; }
  const ageMin = (now - Date.parse(r.ts)) / 60000;
  if (!(ageMin <= 20) || ageMin < -5) { await release(claimed); return []; }
  for (const j of claimed) {
    const e = cleanEntry({ id: j.id, ts: r.ts, slot: j.slot, glucose: r.mg, sn: true, note: 'تسجيل تلقائي من الحساس' });
    if (!e) { await release([j]); continue; }
    try {
      await redis(['HSET', 'ysg:entries', e.id, JSON.stringify(e)]);
      try { await redis(['HSET', 'ysg:recent', e.id, JSON.stringify(e)]); } catch (x) {}
      done.push(e.id);
      try { await entryAlerts(e, false, '', host); } catch (x) {}
    } catch (x) { await release([j]); }
  }
  return done;
}
async function runCron(host, force) {
  /* deep night 00:00-06:00 Cairo: check every 10 minutes instead of 5 (saves commands; every alert window is wider than 10 min) */
  if (!force) { const qc = cairo(Date.now()); if (qc.h < 6 && Math.floor(qc.m / 5) % 2 === 1) return { sent: [], note: 'quiet_hours' }; }
  try { await backupNow(force && force.now ? force.now : Date.now()); } catch (e) {}
  try { await autoCgm(host, force && force.now ? force.now : Date.now()); } catch (e) {}
  const subsFlat = await redis(['HGETALL', 'ysg:subs']); const subs = [];
  /* a subscription whose app was not opened for 14 days is an abandoned install: drop it so one phone never gets the same reminder twice (the app refreshes its subscription on every open) */
  const staleCut = Date.now() - 14 * 24 * 3600e3;
  for (let i = 1; i < (subsFlat || []).length; i += 2) { try { const sb = JSON.parse(subsFlat[i]);
    if (sb && Number(sb.t) > 0 && Number(sb.t) < staleCut) { try { await redis(['HDEL', 'ysg:subs', String(subsFlat[i - 1])]); await redis(['DEL', 'ysg:inbox:' + String(subsFlat[i - 1])]); } catch (x) {} continue; }
    if (sb && sb.role === 'edit') subs.push(sb); } catch (e) {} }
  if (!subs.length) return { sent: [], note: 'no_subscribers' };
  const now = force && force.now ? force.now : Date.now(), c = cairo(now);
  let settings = {}; try { settings = JSON.parse(await redis(['GET', 'ysg:settings']) || '{}') || {}; } catch (e) {}
  const night = c.h >= 22 || c.h < 4, morning = c.h >= 6 && c.h < 11, vn = typeof settings.visitNext === 'string' ? settings.visitNext : '';
  const visitSoon = vn && vn.slice(0, 10) >= c.key && vn.slice(0, 10) <= cairo(now + 24 * 3600e3).key;
  const today = sday(now), recentAll = await recentEntries(now), E = recentAll.filter(e => sday(Date.parse(e.ts)) === today);
  const hasRead = sl => E.some(e => e.slot === sl && e.glucose != null);
  /* any glucose reading inside a time window (Cairo hours; after midnight counts as 24+) ends the matching reminder */
  const anyIn = (h1, h2) => E.some(e => { if (e.glucose == null) return false; const h = cairo(Date.parse(e.ts)).h, hh = h < 4 ? h + 24 : h; return hh >= h1 && hh < h2; });
  const due = [];
  const fastD = fastDueAt(recentAll, now), fastOn = c.h >= 4 && c.h < 10;
  if (settings.cgm && cgmReady()) {
    /* sensor users: tap the notification and the app reads the sensor and logs it */
    const mins = c.h * 60 + c.m, hsh = x => { let h = 0; for (const ch of x) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
    const lastG = E.filter(e => e.glucose != null).map(e => Date.parse(e.ts)).sort((x, y) => y - x)[0] || 0;
    if (fastOn && now >= fastD.at + 30 * 60e3 && !hasRead('fast') && !anyIn(4, 11)) due.push(['cgmfast', 'قراءة الصيام', 'اضغط لتسجيلها من الحساس']);
    if (c.h < 1 && !hasRead('bed') && !anyIn(21, 28)) due.push(['cgmbed', 'قبل النوم', 'اضغط للتسجيل من الحساس']);
  } else if (!settings.cgm) {
    if (fastOn && now >= fastD.at && !hasRead('fast') && !anyIn(4, 11)) due.push(['fast', 'قراءة الصيام', fastD.dinner ? 'مرّت 8 ساعات على العشاء' : 'لم تُسجَّل اليوم بعد']);
    if (night && !hasRead('bed') && !anyIn(21, 28)) due.push(['bed', 'قبل النوم', 'سجّل قراءتك قبل النوم']);
  }
  if ((settings.tresAm ? (c.h >= 6 && c.h < 22 && !recentAll.some(e => e.tresiba > 0 && now - Date.parse(e.ts) < 18 * 3600e3)) : (night && !E.some(e => e.tresiba > 0)))) due.push(['tres', 'ترسيبا', 'لم تُسجَّل جرعة اليوم']);
  if (vn && vn > c.stamp) {
    const vd = vn.slice(0, 10), vt = t12(vn.slice(11, 16));
    if (vd === c.key && c.h >= 8 && c.h < 11) due.push(['visit:' + vd, 'زيارة الطبيب', 'اليوم ' + vt]);
    else if (vd === cairo(now + 24 * 3600e3).key && c.h >= 20 && c.h < 22) due.push(['visitp:' + vd, 'زيارة الطبيب', 'غدًا ' + vt]);
  }
  if (vn && vn <= c.stamp && vn.slice(0, 10) === c.key) {
    const mins = (Date.parse(c.stamp + ':00Z') - Date.parse(vn + ':00Z')) / 60000;
    if (mins >= 30 && mins <= 360) due.push(['visitdone:' + vn.slice(0, 10), 'زيارة الطبيب', 'سجّل الزيارة وموعد القادمة']);
  }
  /* settings alerts: ketone after high sugar (realtime) */
  const RR = recentAll.filter(e => e.glucose != null).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const lastR = RR[RR.length - 1], kHi = settings.ketHigh || 300, kHr = settings.ketHours || 3;
  if (lastR && lastR.glucose > kHi && now - Date.parse(lastR.ts) < 6 * 3600e3) {
    let t0 = Date.parse(lastR.ts);
    for (let i = RR.length - 2; i >= 0 && RR[i].glucose > kHi; i--) t0 = Date.parse(RR[i].ts);
    if (Date.parse(lastR.ts) - t0 >= (kHr - 0.25) * 3600e3 && !recentAll.some(e => e.ketT && Date.parse(e.ts) >= t0))
      due.push(['ket:' + t0, 'تحليل الكيتون', 'السكر فوق ' + kHi + ' منذ فترة']);
  }
  /* before-meal reading logged but no Apidra dose logged afterwards */
  RR.filter(e => ['bf_before', 'ln_before', 'dn_before'].includes(e.slot) && !(e.apidra > 0)).forEach(e => {
    const t = Date.parse(e.ts), dt = now - t;
    if (dt >= 20 * 60e3 && dt < 90 * 60e3 && !recentAll.some(x => x.apidra > 0 && Date.parse(x.ts) >= t - 5 * 60e3 && Date.parse(x.ts) <= t + dt))
      due.push(['nodose:' + t, 'جرعة أبيدرا', 'قراءة ' + ({ bf_before: 'قبل الفطار', ln_before: 'قبل الغداء', dn_before: 'قبل العشاء' })[e.slot] + ' بدون جرعة مسجّلة']);
  });
  /* 2 hours after an Apidra dose: remind to check sugar (unless a reading was logged after the dose) */
  if (!settings.cgm) recentAll.filter(e => e.apidra > 0).forEach(e => {
    const t = Date.parse(e.ts), dt = now - t;
    if (dt >= 2 * 3600e3 && dt < 4 * 3600e3 && !RR.some(r => Date.parse(r.ts) >= t + 30 * 60e3 || (/_after$/.test(String(r.slot || '')) && Date.parse(r.ts) >= t)))
      due.push(['apd:' + t, 'قراءة بعد الأكل', 'مرّت ساعتان على أبيدرا ' + (Number.isInteger(e.apidra) ? e.apidra : String(e.apidra))]);
  });
  const SP = (Array.isArray(settings.supps) && settings.supps.length) ? settings.supps : [{ k: 'omega', n: 'الأوميجا', g: 'bf' }, { k: 'milga', n: 'ميلجا أدفانس', g: 'bf' }, { k: 'calmag', n: 'الكال ماج', g: 'ln' }, { k: 'd3', n: 'فيتامين D3', g: 'ln' }];
  /* omega after breakfast / vitamins after lunch: 1h after the meal's Apidra dose, or a fixed time when no dose was logged; once a day, only if not logged yet */
  [['omega', settings.suppOmega, settings.omegaAt || '10:30', 5, 11, SP.filter(x => x.g === 'bf').map(x => [x.k, x.n, [x.k]]), 'بعد الفطار'], ['vit', settings.suppVit, settings.vitAt || '15:30', 12, 17, SP.filter(x => x.g === 'ln').map(x => [x.k, x.n, (x.k === 'calmag' || x.k === 'd3') ? [x.k, 'vit'] : [x.k]]), 'بعد الغداء']].forEach(([k, on, at, h1, h2, items, when]) => {
    if (!on) return;
    const miss = items.filter(([, , keys]) => !recentAll.some(e => (e.supp || []).some(x => keys.includes(x)) && sday(Date.parse(e.ts)) === today)).map(x => x[1]);
    if (!miss.length) return;
    const meal = E.filter(e => e.apidra > 0).map(e => Date.parse(e.ts)).filter(t => { const h = cairo(t).h; return h >= h1 && h < h2; }).sort((a, b) => a - b)[0];
    let ok;
    if (meal) ok = now - meal >= 3600e3 && now - meal < 5 * 3600e3;
    else { const [hh, mm] = at.split(':').map(Number), mins = c.h * 60 + c.m, tgt = hh * 60 + mm; ok = mins >= tgt && mins < tgt + 180; }
    /* supplement reminders are off (ok / when unused) */
  });
  /* yesterday's Tresiba missing */
  if (!settings.tresAm && c.h >= 8 && c.h < 11) {
    const yk = sday(now - 24 * 3600e3), Y = recentAll.filter(e => sday(Date.parse(e.ts)) === yk);
    if (Y.length && !Y.some(e => e.tresiba > 0)) due.push(['trY', 'ترسيبا', 'لم تُسجَّل جرعة أمس']);
  }
  /* monthly medication: every day from the 1st until confirmed */
  if (c.h === 10 && settings.medGot !== c.key.slice(0, 7)) due.push(['med', 'العلاج الشهري', 'لم يُسجَّل استلامه بعد']);
  /* low reading: remind to re-check 2 hours later if nothing newer was logged */
  if (lastR && !settings.cgm) {
    const dt = now - Date.parse(lastR.ts), loR = lastR.slot === 'fast' ? (settings.fastLow || 75) : (settings.low || 90);
    if (lastR.glucose < loR) {
      const t = Date.parse(lastR.ts);
      if (dt >= 15 * 60e3 && dt < 30 * 60e3) due.push(['hypo15:' + t, 'أعد القياس', 'مرّت 15 دقيقة على ' + lastR.glucose]);
      else if (dt >= 30 * 60e3 && dt < 60 * 60e3) due.push(['hypo30:' + t, 'أعد القياس', 'لا قراءة بعد ' + lastR.glucose + ' منذ 30 دقيقة']);
    }
    if (lastR.glucose < loR && dt >= 2 * 3600e3 && dt < 6 * 3600e3)
      due.push(['low2h:' + Date.parse(lastR.ts), 'قراءة جديدة', 'آخر قراءة ' + lastR.glucose + ' قبل ساعتين']);
  }
  /* settings alerts: once a day around 9am (strips, needles, ketone strips, lab checks) */
  if (c.h === 9) {
    const flag = await redis(['SET', 'ysg:flag:daily:' + c.key, '1', 'NX', 'EX', '172800']);
    if (flag === 'OK') {
      const dayNo = k => Math.floor(Date.parse(k + 'T00:00:00Z') / 86400e3), todayN = dayNo(c.key);
      const dueIn = (dateStr, months) => { const d = new Date(dateStr + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + (months || 0)); return Math.floor(d.getTime() / 86400e3) - todayN; };
      const gentle = l => l === 30 || l === 14 || l === 7 || l === 3 || l === 1 || l === 0 || (l < 0 && (-l - 1) % 7 === 0);
      const all = []; const flat = await redis(['HGETALL', 'ysg:entries']);
      for (let i = 1; i < (flat || []).length; i += 2) { try { all.push(JSON.parse(flat[i])); } catch (x) {} }
      const stamp = e => cairo(Date.parse(e.ts)).stamp;
      if (settings.stripStart) {
        const total = settings.stripN || 50, used = all.filter(e => e.glucose != null && !e.sn && e.note !== 'تسجيل تلقائي من الحساس' && stamp(e) >= settings.stripStart).length, left = total - used;
        const sl = [3, 0].find(x => left <= x);
        if (sl !== undefined) due.push(['stockstrips' + sl, 'شرائط السكر', left <= 0 ? 'انتهت العلبة. ابدأ علبة جديدة' : left === 1 ? 'باقي شريط واحد' : left === 2 ? 'باقي شريطان' : 'باقي ' + left + ' شرائط']);
      }
      if (settings.needleStart) {
        const total = settings.needleN || 100; let used = settings.needleUsed || 0;
        all.forEach(e => { if (stamp(e) < settings.needleStart) return; if (e.apidra > 0 && e.needle === 'new') used++; if (e.tresiba > 0 && (e.needleT || (e.apidra > 0 ? null : e.needle)) === 'new') used++; });
        const left = total - used;
        const nl = [3, 0].find(x => left <= x);
        if (nl !== undefined) due.push(['stockneedles' + nl, 'أسنان الأقلام', left <= 0 ? 'انتهت الأسنان' : left === 1 ? 'باقي سن واحد' : left === 2 ? 'باقي سنّان' : 'باقي ' + left + ' أسنان']);
      }
      [['A', 'apidra', 'أبيدرا'], ['T', 'tresiba', 'ترسيبا']].forEach(([k, f, nm]) => {
        const cnt = settings['stock' + k], at = settings['stockAt' + k];
        if (!(cnt > 0) || !at) return;
        let used = 0, sum14 = 0, firstMs = now;
        all.forEach(e => { if (!(e[f] > 0)) return; const t = Date.parse(e.ts); if (t < firstMs) firstMs = t; if (stamp(e) >= at) used += e[f]; if (now - t < 14 * 86400e3) sum14 += e[f]; });
        let daily = k === 'A' ? (settings.fixBf || 0) + (settings.fixLn || 0) + (settings.fixDn || 0) : (settings.plan || 0);
        if (!(daily > 0)) daily = sum14 / Math.max(3, Math.min(14, (now - firstMs) / 86400e3));
        if (!(daily > 0)) return;
        const left = Math.max(0, cnt * 300 - used), days = Math.floor(left / daily), thr = settings.stockDays || 14;
        const lvl = [7, 0].find(x => days <= x);
        if (lvl === undefined) return;
        due.push(['stock' + k + lvl, 'مخزون ' + nm, days <= 0 ? 'شبه منتهٍ' : 'يكفي ' + days + ' يومًا (' + Math.round(left) + ' وحدة)']);
      });
      (settings.supps || []).forEach(x => {
        if (!(x.pc > 0) || x.base == null || !x.at) return;
        const un = x.un === 'علبة' || x.un === 'شريط' ? x.un : (x.k === 'omega' ? 'علبة' : 'شريط'), uu = x.u > 0 ? x.u : (x.k === 'omega' ? 30 : 10);
        const used = all.filter(e => Array.isArray(e.supp) && e.supp.includes(x.k) && stamp(e) >= x.at).length, left = Math.max(0, x.base - used);
        /* monthly use: last 30 days (one a day while under a week of data); alert when under 7 days are left */
        const atMs = Date.parse(String(x.at) + 'Z') - 2 * 3600e3, from = Math.max(isNaN(atMs) ? 0 : atMs, now - 30 * 86400e3), obs = Math.min(30, Math.max(1, (now - from) / 86400e3));
        const n30 = all.filter(e => Array.isArray(e.supp) && e.supp.includes(x.k) && Date.parse(e.ts) >= from).length, rate = (obs >= 7 && n30 > 0) ? n30 / obs : 1, daysLeft = Math.floor(left / rate);
        if (left > 0 && daysLeft >= 7) return;
        const lvl = 1;
        due.push(['stockS' + x.k + lvl, 'مخزون ' + x.n, left <= 0 ? 'انتهى ' + x.n + '.' : x.n + ': يكفي ' + Math.max(1, daysLeft) + ' يومًا']);
      });
    }
  }
  /* dangerous ketone result */
  const lastK = recentAll.filter(e => e.ketT).sort((x, y) => Date.parse(x.ts) - Date.parse(y.ts)).pop();
  if (lastK && now - Date.parse(lastK.ts) < 12 * 3600e3) {
    const kd = lastK.ketT === 'b' ? Number(lastK.ketV) >= 1.5 : !['neg', 'small'].includes(lastK.ketV);
    if (kd) due.push(['ketd:' + lastK.ts, 'كيتون مرتفع', 'كلّم الطبيب الآن واتبع خطته']);
  }
  /* night: as soon as the after-dinner reading is logged, tell the exact time of tomorrow's fasting reading (once). The morning one is the 'fast' / 'cgmfast' reminder, once at that time. */
  if (fastD.dinner && now < fastD.at && now - (fastD.at - 8 * 3600e3) < 6 * 3600e3 && recentAll.some(e => e.slot === 'dn_after' && e.glucose != null && Date.parse(e.ts) - 2 * 3600e3 === fastD.at - 8 * 3600e3) && !recentAll.some(e => e.slot === 'fast' && Date.parse(e.ts) > fastD.at - 8 * 3600e3))
    due.push(['fastplan:' + fastD.at, 'قراءة الصايم', 'الساعة ' + t12(cairo(fastD.at).stamp.slice(11, 16))]);
  const sent = [];
  if (!due.length) return { sent };
  const v = await getVapid();
  for (const [type, title, body] of due) {
    const mark = type.startsWith('stock') ? await redis(['SET', 'ysg:sent:' + type, '1', 'NX', 'EX', '864000']) : await redis(['SET', 'ysg:sent:' + type + ':' + today + (['tres', 'trY'].includes(type) ? ':h' + Math.floor(now / 10800e3) : ''), '1', 'NX', 'EX', '172800']);
    if (mark !== 'OK') continue;
    for (const sb of subs) await pushTo(sb, { t: title, b: body, tag: type.split(':')[0] }, v, host);
    sent.push(type.split(':')[0]);
  }
  return { sent };
}

/* calendar feed of the next doctor visit (floating local time, so it shows at the same clock time wherever the phone is) */
function icsEsc(t) { return String(t == null ? '' : t).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,'); }
function icsFold(line) {
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > 73) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += n;
  }
  out.push(cur); return out.join('\r\n');
}
function buildIcs(st) {
  const vn = typeof st.visitNext === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(st.visitNext) ? st.visitNext : '';
  const fl = d => d.replace(/[-:]/g, '') + '00';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//youssef-sugar//ar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc('مواعيد يوسف'), 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  if (vn) {
    const start = new Date(vn + ':00Z'), end = new Date(start.getTime() + 3600e3);
    const endS = end.toISOString().slice(0, 16);
    const note = st.visitNote ? String(st.visitNote).trim().slice(0, 300) : '';
    L.push('BEGIN:VEVENT', 'UID:visit-' + vn.replace(/\D/g, '') + '@youssefsuger', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART:' + fl(vn), 'DTEND:' + fl(endS), 'SUMMARY:' + icsEsc('زيارة الدكتور'));
    if (note) L.push('DESCRIPTION:' + icsEsc(note));
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('زيارة الدكتور غدًا'), 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('زيارة الدكتور بعد ساعتين'), 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
async function calKey(reset) {
  if (reset) { const k = crypto.randomBytes(16).toString('hex'); await redis(['SET', 'ysg:calkey', k]); return k; }
  let k = await redis(['GET', 'ysg:calkey']);
  if (!k) { await redis(['SET', 'ysg:calkey', crypto.randomBytes(16).toString('hex'), 'NX']); k = await redis(['GET', 'ysg:calkey']); }
  return String(k || '');
}

const handler = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!REDIS_URL || !REDIS_TOKEN) return res.status(500).json({ error: 'storage_not_configured' });
  try {
    if (req.method === 'GET' && req.query && req.query.inbox !== undefined) {
      const id = String(req.query.inbox);
      if (!/^[a-f0-9]{32}$/.test(id)) return res.status(400).json({ error: 'bad_id' });
      const raw = await redis(['LRANGE', 'ysg:inbox:' + id, '0', '-1']);
      if (raw && raw.length) await redis(['DEL', 'ysg:inbox:' + id]);
      let msgs = []; for (const r of raw || []) { try { msgs.push(JSON.parse(r)); } catch (e) {} }
      /* a reminder that reached the phone late must not show if the thing was logged in the meantime */
      try {
        let rec = null; const nowT = Date.now(), keep = [];
        for (const m of msgs) {
          const base = String(m.tag || '').split(':')[0];
          if (m.at && nowT - m.at > 2 * 60e3 && /^(tres|trY|fast|bed|cgmfast|cgmbed|cgmr1|cgmr2)$/.test(base)) {
            rec = rec || await recentEntries(nowT);
            const done = /^(tres|trY)$/.test(base)
              ? rec.some(e => e.tresiba > 0 && Date.parse(e.ts) >= m.at - (base === 'tres' ? 18 : 6) * 3600e3)
              : rec.some(e => e.glucose != null && Date.parse(e.ts) >= m.at - 2 * 3600e3);
            if (done) continue;
          }
          keep.push(m);
        }
        msgs = keep;
      } catch (e) {}
      return res.status(200).json({ msgs });
    }
    if (req.method === 'GET' && req.query && req.query.cron !== undefined) {
      /* the cron address is public: if CRON_SECRET is set it must be presented; either way it can run at most once every 40 s */
      const cs = process.env.CRON_SECRET;
      if (cs && !same(String(req.headers.authorization || ''), 'Bearer ' + cs)) return res.status(401).json({ error: 'unauthorized' });
      try { if (!(await redis(['SET', 'ysg:cronlock', '1', 'NX', 'EX', '40']))) return res.status(200).json({ sent: [], note: 'too_soon' }); } catch (e) {}
      return res.status(200).json(await runCron(req.headers.host || 'localhost'));
    }
    if (req.method === 'GET' && req.query && req.query.cal !== undefined) {
      const given = String(req.query.cal || ''), key = await calKey(false);
      if (!/^[a-f0-9]{32}$/.test(given) || !key || !same(given, key)) return res.status(404).json({ error: 'not_found' });
      let st = {}; try { st = JSON.parse(await redis(['GET', 'ysg:settings']) || '{}') || {}; } catch (e) {}
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', 'inline; filename="youssef.ics"');
      return res.status(200).send(buildIcs(st));
    }
    const auth = await loadAuth();
    /* brute-force guard: 5 different wrong numbers from one address lock it for 15 minutes (the same wrong number repeated counts once) */
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '?';
    try {
      const lk = Number(await redis(['GET', 'ysg:lock:' + ip])) || 0;
      if (lk > Date.now()) return res.status(429).json({ error: 'locked', wait: Math.ceil((lk - Date.now()) / 1000) });
    } catch (e) {}
    const role = roleFor(req.headers['x-pin'], auth);
    if (!role) {
      const given = String(req.headers['x-pin'] || '');
      if (given) {
        try {
          const bk = 'ysg:bad:' + ip;
          await redis(['SADD', bk, crypto.createHash('sha256').update(given).digest('hex').slice(0, 16)]);
          await redis(['EXPIRE', bk, '900']);
          if ((Number(await redis(['SCARD', bk])) || 0) >= 5) {
            await redis(['SET', 'ysg:lock:' + ip, String(Date.now() + 900000), 'EX', '900']);
            await redis(['DEL', bk]);
          }
        } catch (e) {}
      }
      await new Promise(r => setTimeout(r, 800));
      return res.status(401).json({ error: 'bad_pin' });
    }
    const isProtected = !!(PIN || (auth && auth.editHash));
    /* barcode lookup (Open Food Facts, free). Returns the name and carbs per 100 g only when the database has them; never guesses. */
    if (req.method === 'GET' && req.query && req.query.bc !== undefined) {
      if (role !== 'edit') return res.status(403).json({ error: 'read_only' });
      const code = String(req.query.bc || '').replace(/\D/g, '');
      if (code.length < 8 || code.length > 14) return res.status(400).json({ error: 'bad_code' });
      try { const ck = await redis(['GET', 'ysg:bc:' + code]); if (ck) return res.status(200).json(Object.assign({ ok: true, found: true, cached: true }, JSON.parse(ck))); } catch (e) {}
      let j = null;
      try {
        const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 7000);
        const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=product_name,product_name_ar,brands,quantity,serving_quantity,nutriments', { headers: { 'User-Agent': 'YoussefSugarApp/1.0 (family diabetes log)', 'Accept': 'application/json' }, signal: ac.signal });
        clearTimeout(tm);
        if (r.status === 404) j = { status: 0 };
        else if (!r.ok) throw new Error('off_' + r.status);
        else j = await r.json();
      } catch (e) { return res.status(200).json({ ok: false, error: 'lookup_failed' }); }
      const pr = j && j.status === 1 && j.product;
      if (!pr) return res.status(200).json({ ok: true, found: false });
      const cl = v => String(v || '').replace(/\s+/g, ' ').trim();
      const nm = cl(pr.product_name_ar) || cl(pr.product_name), br = cl(String(pr.brands || '').split(',')[0]);
      const cv = pr.nutriments ? Number(pr.nutriments['carbohydrates_100g']) : NaN;
      const out = { name: nm.slice(0, 60), brand: br.slice(0, 30), carb100: (Number.isFinite(cv) && cv >= 0 && cv <= 100) ? Math.round(cv * 10) / 10 : null, qty: cl(pr.quantity).slice(0, 20), serving: Number(pr.serving_quantity) > 0 ? Number(pr.serving_quantity) : null };
      if (!out.name && out.carb100 == null) return res.status(200).json({ ok: true, found: false });
      if (out.name && out.carb100 != null) { try { await redis(['SET', 'ysg:bc:' + code, JSON.stringify(out), 'EX', String(30 * 86400)]); } catch (e) {} }
      return res.status(200).json(Object.assign({ ok: true, found: true }, out));
    }
    if (req.method === 'GET' && req.query && req.query.errlog !== undefined) {
      if (role !== 'edit') return res.status(403).json({ error: 'read_only' });
      const l = (await redis(['LRANGE', 'ysg:errlog', '0', '29'])) || [];
      return res.status(200).json({ log: l.map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean) });
    }
    /* lightweight read for the phone widget (works with the view PIN). With the continuous sensor on it uses the live Libre value, otherwise the last logged reading. */
    if (req.method === 'GET' && req.query && req.query.last !== undefined) {
      const rec = (await recentEntries(Date.now())).filter(e => e && e.glucose != null && Number.isFinite(Date.parse(e.ts))).sort((x, y) => Date.parse(y.ts) - Date.parse(x.ts));
      let st = {}; try { st = JSON.parse(await redis(['GET', 'ysg:settings']) || '{}') || {}; } catch (e) {}
      const pick = e => e ? { g: Number(e.glucose), t: Date.parse(e.ts), s: typeof e.slot === 'string' ? e.slot.slice(0, 20) : '' } : null;
      const nowT = Date.now();
      let series = rec.filter(e => nowT - Date.parse(e.ts) <= 24 * 3600e3).slice(0, 120).reverse().map(pick);
      let last = pick(rec[0]), prev = pick(rec[1]), src = 'log', tr = null;
      if (st.cgm && cgmReady()) {
        try {
          const lv = await libreReading(); const lt = Date.parse(lv.ts);
          if (lv.mg > 0 && Number.isFinite(lt) && nowT - lt <= 30 * 60e3 && (!last || lt >= last.t)) {
            prev = last && last.t < lt ? last : prev;
            last = { g: lv.mg, t: lt, s: '' }; src = 'cgm'; tr = lv.trend;
            series = series.filter(x => x.t < lt - 60e3).concat([last]);
          }
        } catch (e) { /* fall back to the last logged reading */ }
      }
      return res.status(200).json({ ok: true, last, prev, series, src, tr, low: Number(st.low) || 90, high: Number(st.high) || 250, fastLow: Number(st.fastLow) || 75, fastHigh: Number(st.fastHigh) || 150, now: nowT });
    }
    if (req.method === 'GET') {
      const [flat, settingsRaw] = await Promise.all([redis(['HGETALL', 'ysg:entries']), redis(['GET', 'ysg:settings'])]);
      let entries = [];
      for (let i = 1; i < (flat || []).length; i += 2) {
        try { entries.push(JSON.parse(flat[i])); } catch (e) {}
      }
      const total = entries.length, dq = Number(req.query && req.query.days);
      if (dq > 0 && dq <= 400) { const cut = Date.now() - dq * 86400e3; entries = entries.filter(e => Date.parse(e.ts) >= cut); }
      let settings = null;
      try { settings = settingsRaw ? JSON.parse(settingsRaw) : null; } catch (e) {}
      let cgmInfo = null;
      if (cgmReady()) { try { const m = await redis(['MGET', 'ysg:cgmok', 'ysg:cgmerr']); cgmInfo = { ok: m && m[0] ? Number(m[0]) : null, err: m && m[1] ? JSON.parse(m[1]) : null }; } catch (x) {} }
      return res.status(200).json({ entries, settings, role, protected: isProtected, cgmReady: cgmReady(), cgmInfo, total, partial: entries.length < total });
    }
    if (req.method === 'POST') {
      const b = req.body || {};
      if (role !== 'edit' && !['vapid', 'subscribe', 'unsubscribe', 'testpush', 'clientlog', 'ask'].includes(b.action)) return res.status(403).json({ error: 'read_only' });
      if (b.action === 'clientlog') {
        const m = String(b.m || '').slice(0, 300), s = String(b.s || '').slice(0, 160), v = String(b.v || '').slice(0, 20), u = String(b.u || '').slice(0, 40);
        if (!m) return res.status(400).json({ error: 'bad' });
        const h = crypto.createHash('sha256').update(m + '|' + s + '|' + v).digest('hex').slice(0, 16);
        if (await redis(['SET', 'ysg:errseen:' + h, '1', 'NX', 'EX', '600'])) {
          await redis(['LPUSH', 'ysg:errlog', JSON.stringify({ t: Date.now(), m, s, v, u, r: role })]);
          await redis(['LTRIM', 'ysg:errlog', '0', '99']);
        }
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'ask') {
        try { return res.status(200).json(await askBot(b.q)); }
        catch (e) { if (e.code === 'limit') return res.status(200).json({ limited: true }); return res.status(e.code === 'no_ai_key' || e.code === 'bad' ? 400 : 502).json({ error: e.code || 'ai_failed' }); }
      }
      if (b.action === 'vapid') { const v = await getVapid(); return res.status(200).json({ key: v.pub }); }
      if (b.action === 'calkey') return res.status(200).json({ key: await calKey(b.reset === true) });
      if (b.action === 'subscribe') {
        const ep = b.sub && String(b.sub.endpoint || '');
        if (!ep || ep.length > 700 || !PUSH_HOST_OK.test(ep)) return res.status(400).json({ error: 'bad_sub' });
        await redis(['HSET', 'ysg:subs', subId(ep), JSON.stringify({ endpoint: ep, role: role === 'edit' ? 'edit' : 'view', t: Date.now() })]);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'unsubscribe') {
        const ep = String(b.endpoint || ''); if (!ep) return res.status(400).json({ error: 'bad_sub' });
        await redis(['HDEL', 'ysg:subs', subId(ep)]); await redis(['DEL', 'ysg:inbox:' + subId(ep)]);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'testpush') {
        const ep = String(b.endpoint || ''); if (!PUSH_HOST_OK.test(ep)) return res.status(400).json({ error: 'bad_sub' });
        const st = await pushTo({ endpoint: ep }, { t: 'الإشعارات تعمل', b: 'ستصلك التذكيرات على هذا الهاتف', tag: 'test' }, await getVapid(), req.headers.host || 'localhost');
        return res.status(200).json({ ok: st >= 200 && st < 300, status: st });
      }
      if (b.action === 'setauth') {
        const ep = normPin(b.editPin), vp = b.viewPin ? normPin(b.viewPin) : '';
        if (ep.length < 4 || ep.length > 32) return res.status(400).json({ error: 'bad_pin_format' });
        if (vp && (vp.length < 4 || vp.length > 32 || vp === ep)) return res.status(400).json({ error: 'bad_pin_format' });
        const salt = crypto.randomBytes(16).toString('hex');
        const next = { salt, editHash: hashPin(ep, salt), viewHash: vp ? hashPin(vp, salt) : null };
        await redis(['SET', 'ysg:auth', JSON.stringify(next)]);
        authCache = { at: Date.now(), val: next };
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'setaikey') {
        const k = String(b.key || '').trim();
        if (!/^sk-ant-[A-Za-z0-9_\-]{10,300}$/.test(k)) return res.status(400).json({ error: 'bad_key' });
        await redis(['SET', 'ysg:aikey', k]);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'care') {
        let cur = null; try { cur = JSON.parse((await redis(['GET', 'ysg:settings'])) || 'null'); } catch (x) {}
        if (!cur) return res.status(200).json({ ok: true, settings: null });
        if (Array.isArray(b.seen)) cur.careSeen = b.seen.slice(-40).map(k => String(k).slice(0, 120));
        if (b.dis && typeof b.dis === 'object') {
          cur.careDis = Object.assign({}, cur.careDis || {});
          Object.keys(b.dis).slice(0, 20).forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(b.dis[k]))) cur.careDis[String(k).slice(0, 120)] = String(b.dis[k]); });
          const keep = {}, ks = Object.keys(cur.careDis).sort((x, y) => cur.careDis[y].localeCompare(cur.careDis[x])).slice(0, 150); ks.forEach(k => { keep[k] = cur.careDis[k]; }); cur.careDis = keep;
        }
        await redis(['SET', 'ysg:settings', JSON.stringify(cur)]);
        return res.status(200).json({ ok: true, settings: { careSeen: cur.careSeen || [], careDis: cur.careDis || {} } });
      }
      if (b.action === 'cgm') {
        try { const r = await libreReading(); try { await redis(['SET', 'ysg:cgmok', String(Date.now())]); } catch (x) {} return res.status(200).json(r); }
        catch (e) { try { await redis(['SET', 'ysg:cgmerr', JSON.stringify({ c: e.code || 'cgm_fail', at: Date.now() })]); } catch (x) {} return res.status(e.code === 'cgm_not_configured' ? 400 : 502).json({ error: e.code || 'cgm_fail' }); }
      }
      if (b.action === 'food') {
        const img = String(b.image || '');
        if (img.length < 100 || img.length > 3000000 || !/^[A-Za-z0-9+/=]+$/.test(img)) return res.status(400).json({ error: 'bad_image' });
        try { return res.status(200).json(await analyzeFood(img)); }
        catch (e) { return res.status(e.code === 'no_ai_key' ? 400 : 502).json({ error: e.code || 'ai_failed' }); }
      }
      if (b.action === 'backups') {
        const ks = (await redis(['KEYS', 'ysg:bk:*'])) || [];
        const days = ks.map(k => k.slice(7)).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse();
        const out = [];
        for (const d of days) out.push({ d, n: Number(await redis(['GET', 'ysg:bkn:' + d])) || 0 });
        return res.status(200).json({ backups: out });
      }
      if (b.action === 'restorebk') {
        const d = String(b.d || ''); if (!/^\d{4}-\d\d-\d\d$/.test(d)) return res.status(400).json({ error: 'bad_date' });
        const raw = await redis(['GET', 'ysg:bk:' + d]); if (!raw) return res.status(404).json({ error: 'no_backup' });
        let data; try { data = JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')); } catch (x) { return res.status(500).json({ error: 'bad_backup' }); }
        let ok = 0; const recent72 = Date.now() - 72 * 3600e3;
        const list = Array.isArray(data.entries) ? data.entries : [];
        for (let i = 0; i < list.length; i += 300) {
          const a = ['HSET', 'ysg:entries'], r = ['HSET', 'ysg:recent'];
          list.slice(i, i + 300).forEach(x => { const e = cleanEntry(x); if (!e) return; a.push(e.id, JSON.stringify(e)); ok++; if (Date.parse(e.ts) > recent72) r.push(e.id, JSON.stringify(e)); });
          if (a.length > 2) await redis(a);
          if (r.length > 2) await redis(r);
        }
        let restoredSettings = false;
        if (data.settings) { const cs = cleanSettings(data.settings); if (cs) { const prevRaw = await redis(['GET', 'ysg:settings']); if (prevRaw) await redis(['SET', 'ysg:settings:prev', prevRaw]); await redis(['SET', 'ysg:settings', JSON.stringify(cs)]); restoredSettings = true; } }
        return res.status(200).json({ ok: true, restored: ok, settings: restoredSettings });
      }
      if (b.action === 'import') {
        if (!Array.isArray(b.entries) || b.entries.length > 1000) return res.status(400).json({ error: 'bad_import' });
        const args = ['HSET', 'ysg:entries']; let ok = 0, skipped = 0;
        for (const raw of b.entries) {
          const e = cleanEntry(raw);
          if (!e) { skipped++; continue; }
          args.push(e.id, JSON.stringify(e)); ok++;
        }
        if (ok) await redis(args);
        if (b.settings) { const cs = cleanSettings(b.settings); if (cs) await redis(['SET', 'ysg:settings', JSON.stringify(cs)]); }
        return res.status(200).json({ ok: true, imported: ok, skipped });
      }
      if (b.action === 'add') {
        const e = cleanEntry(b.entry);
        if (!e) return res.status(400).json({ error: 'bad_entry' });
        const prevRaw = await redis(['HGET', 'ysg:entries', e.id]); let prevG = null; try { prevG = prevRaw ? JSON.parse(prevRaw).glucose : null; } catch (x) {}
        const existed = !!prevRaw && prevG === e.glucose;
        await redis(['HSET', 'ysg:entries', e.id, JSON.stringify(e)]);
        try { await redis(['HSET', 'ysg:recent', e.id, JSON.stringify(e)]); } catch (x) {}
        try { await entryAlerts(e, existed, String(b.src || ''), req.headers.host || 'localhost'); } catch (x) {}
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'delete') {
        if (!/^[A-Za-z0-9_-]{4,64}$/.test(String(b.id || ''))) return res.status(400).json({ error: 'bad_id' });
        await redis(['HDEL', 'ysg:entries', String(b.id)]);
        try { await redis(['HDEL', 'ysg:recent', String(b.id)]); } catch (x) {}
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'settings') {
        const clean = cleanSettings(b.settings);
        if (!clean) return res.status(400).json({ error: 'bad_settings' });
        const prevRaw = await redis(['GET', 'ysg:settings']);
        let prev = null; try { prev = JSON.parse(prevRaw || 'null'); } catch (x) {}
        const real = o => Object.keys(o || {}).filter(k => !['low', 'high', 'scale'].includes(k) && o[k] != null && o[k] !== '' && o[k] !== false && !(Array.isArray(o[k]) && !o[k].length)).length;
        if (prev && real(prev) >= 4 && real(clean) === 0 && !b.force) return res.status(409).json({ error: 'looks_empty' });
        if (prevRaw) await redis(['SET', 'ysg:settings:prev', prevRaw]);
        await redis(['SET', 'ysg:settings', JSON.stringify(clean)]);
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'bad_action' });
    }
    return res.status(405).json({ error: 'method_not_allowed' });
  } catch (err) {
    return res.status(500).json({ error: 'server_error' });
  }
};

async function meter(req) {
  const dc = cmdTotal - cmdFlushed + 1, dr = reqTotal - reqFlushed; cmdFlushed = cmdTotal; reqFlushed = reqTotal;
  const ym = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 7);
  const r = await fetch(REDIS_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(['EVAL', "redis.call('HINCRBY',KEYS[1],'c',ARGV[1]) redis.call('HINCRBY',KEYS[1],'r',ARGV[2]) redis.call('EXPIRE',KEYS[1],5000000) return redis.call('HMGET',KEYS[1],'c','r')", '1', 'ysg:use:' + ym, String(dc), String(dr)]) });
  const j = await r.json(); if (j.error || !Array.isArray(j.result)) return;
  const vals = { c: Number(j.result[0]) || 0, r: Number(j.result[1]) || 0 };
  for (const [m, limit] of [['c', QUOTA.cmdLimit], ['r', QUOTA.invLimit]]) {
    const pct = Math.floor(vals[m] / limit * 100);
    const lvl = pct >= 95 ? 95 : pct >= 80 ? 80 : 0; if (!lvl) continue;
    const key = m + lvl + ym; if (quotaSent.has(key)) continue; quotaSent.add(key);
    const first = await redis(['SET', 'ysg:sent:quota:' + key, '1', 'NX', 'EX', '3000000']); if (!first) continue;
    const msg = m === 'c'
      ? { t: 'اقتراب من حد قاعدة البيانات', b: 'استهلاك Redis وصل ' + pct + '٪ من ' + (limit / 1000) + ' ألف أمر هذا الشهر. راجع لوحة Upstash.' }
      : { t: 'اقتراب من حد طلبات السيرفر', b: 'عدد الطلبات وصل ' + pct + '٪ من ' + (limit / 1000) + ' ألف طلب هذا الشهر (أقل حد معلن للخطة المجانية). راجع لوحة Vercel.' };
    await notifyOthers([msg], null, req.headers.host, true);
  }
}
module.exports = async (req, res) => {
  reqTotal++;
  try { await handler(req, res); } finally { try { await meter(req); } catch (e) {} }
};

module.exports.config = { maxDuration: 30 };
module.exports.runCron = runCron;
