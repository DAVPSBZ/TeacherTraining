/*******************************************************************
 *  TEACHER TRAINING DATA ENTRY – Google Apps Script Web App
 *  Files: Code.gs | Index.html | Admin.html | Style.html
 *  First run  setupSampleSheet()  once, then Deploy > Web app.
 *  Admin page: <web-app-url>?page=admin
 *******************************************************************/

const SHEETS = { SETTINGS: 'Settings', SESSIONS: 'Sessions', LISTS: 'Lists' };

const DIFFS = [
  { k: 'elesson',  label: 'E-Lesson Planning' },
  { k: 'interdis', label: 'Interdisciplinary Projects' },
  { k: 'art',      label: 'Art Integration into your Subject topics' },
  { k: 'exp',      label: 'Experiential Learning' },
  { k: 'bagless',  label: 'Bagless Schooling Days' },
  { k: 'skills',   label: '21st-Century Skills' },
  { k: 'stress',   label: 'Stress Management' },
  { k: 'career',   label: 'Career Counselling' },
  { k: 'council',  label: 'Importance and Sustainable Execution of Students Council' }
];
const TEXTS = [
  { k: 'strength',   label: 'Mention your strength as teacher of your subject' },
  { k: 'best',       label: 'Mention your best practices in teaching your subject' },
  { k: 'suggestion', label: 'Suggestion regarding conduction of Workshop / Delivery of Content' },
  { k: 'satisfied',  label: 'Are you satisfied with the Previous Workshop conducted? (Explain)' }
];
const MIN_WORDS = 10;

/* ------------------------- helpers ------------------------- */
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function tz_() { return ss_().getSpreadsheetTimeZone() || 'Asia/Kolkata'; }
function csvList_(v, def) { return String(v || def).split(',').map(x => x.trim()).filter(String); }
function inList_(a, v) { return (a || []).some(x => String(x).toLowerCase() === String(v).toLowerCase()); }
function words_(s) { return (String(s || '').trim().match(/\S+/g) || []).length; }
function include(f) { return HtmlService.createHtmlOutputFromFile(f).getContent(); }

function doGet(e) {
  const admin = e && e.parameter && e.parameter.page === 'admin';
  return HtmlService.createTemplateFromFile(admin ? 'Admin' : 'Index').evaluate()
    .setTitle(admin ? 'Admin – Training Data' : 'Teacher Training Data Entry')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ------------------------- JSON API (used by the GitHub Pages front-end) ------------------------- */
const API_ = { getConfig: getConfig, getForEdit: getForEdit, submitForm: submitForm, makePdf: makePdf, adminLogin: adminLogin, adminData: adminData };
function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = API_[req.fn];
    if (!fn) throw new Error('Unknown function');
    out = { ok: true, result: fn.apply(null, req.args || []) };
  } catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------- config ------------------------- */
function getConfig() {
  const ss = ss_(), tz = tz_();
  const settings = {};
  (ss.getSheetByName(SHEETS.SETTINGS).getDataRange().getValues()).forEach(r => { if (r[0]) settings[String(r[0]).trim()] = r[1]; });

  const lv = ss.getSheetByName(SHEETS.LISTS).getDataRange().getValues();
  const lists = {};
  lv[0].forEach((h, c) => {
    if (!h) return;
    lists[String(h).trim()] = lv.slice(1).map(r => String(r[c]).trim()).filter(String);
  });

  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const fmt = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '').trim();
  const sessions = ss.getSheetByName(SHEETS.SESSIONS).getDataRange().getValues().slice(1)
    .filter(r => r[0]).map(r => {
      const s = fmt(r[1]), e = fmt(r[2]);
      return { name: String(r[0]).trim(), start: s, end: e, open: (!s || today >= s) && (!e || today <= e) };
    });

  return {
    title: settings.FormTitle || 'Teacher Training Data Entry',
    subtitle: settings.FormSubtitle || '',
    logo: settings.LogoUrl || 'https://davrecruit.davcmc.in/CBT/logo.png',
    footer: settings.Footer || '',
    lists: lists, sessions: sessions, diffs: DIFFS, texts: TEXTS, minWords: Number(settings.MinWords) || MIN_WORDS, today: today,
    noPeriod: csvList_(settings.NoPeriodClasses, 'Nursery,LKG,UKG,I,II'),   // classes that do NOT ask periods/week
    noChapter: csvList_(settings.NoChapterClasses, 'Nursery'),               // classes that ask Topic only
    url: ScriptApp.getService().getUrl(),
    deadline: String(settings.DeadlineText || '20 DECEMBER 2026 | ON OR BEFORE 02:00 PM'),
    deadlineAt: settings.DeadlineAt instanceof Date ? Utilities.formatDate(settings.DeadlineAt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX") : String(settings.DeadlineAt || '2026-12-20T14:00:00+05:30')
  };
}

/* ------------------------- response sheets ------------------------- */
function headers_() {
  const h = ['Timestamp', 'Training Session', 'Email', 'Teacher Name', 'OASIS Number', 'WhatsApp Number',
    'In Zonal Subject WhatsApp Group', 'Designation', 'Nature of Appointment', 'School', 'Subject',
    'Classes Teaching (Periods/Week)', 'Master Trainer', 'In Master Trainer WhatsApp Group', 'Master Trainer Levels',
    'Last CMC Training Date', 'Last CMC Training Level'];
  ['1st', '2nd', '3rd', '4th'].forEach(o => h.push(o + ' Need - Class', o + ' Need - Chapter No', o + ' Need - Chapter Name', o + ' Need - Topic', o + ' Need - Level'));
  DIFFS.forEach(d => h.push('Difficulty: ' + d.label));
  TEXTS.forEach(t => h.push(t.label));
  h.push('Previous Training Attended Level', 'Edit Count', 'Last Edited', '_JSON');
  return h;
}
function sheetName_(s) {
  let n = String(s).replace(/[\[\]\*\/\\\?:]/g, '-').substring(0, 99).trim();
  if ([SHEETS.SETTINGS, SHEETS.SESSIONS, SHEETS.LISTS].indexOf(n) > -1) n = 'R_' + n;
  return n;
}
function sheetFor_(session, create) {
  const ss = ss_(), n = sheetName_(session);
  let sh = ss.getSheetByName(n);
  if (!sh && create) {
    sh = ss.insertSheet(n);
    const h = headers_();
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#4f46e5').setFontColor('#fff').setWrap(true);
    sh.setFrozenRows(1);
    sh.getRange(2, 5, sh.getMaxRows() - 1, 2).setNumberFormat('@'); // OASIS + WhatsApp as text
    sh.hideColumns(h.length);
  }
  return sh;
}
function findRow_(sh, wa) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const v = sh.getRange(2, 6, last - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === String(wa)) return i + 2;
  return 0;
}
function toRow_(d, ts, ec, edited) {
  const row = [ts, d.session, d.email, d.name, d.oasisNA ? 'Not Created / Not Applicable' : d.oasis, String(d.whatsapp),
    d.zonal, d.designation, d.appointment, d.school, d.subject,
    d.classes.map(c => c.periods ? c.cls + ' (' + c.periods + '/wk)' : c.cls).join(', '),
    d.isMT, d.isMT === 'Yes' ? d.mtGroup : '', d.isMT === 'Yes' ? d.mtLevels.join(', ') : '',
    d.isMT === 'Yes' ? d.lastTrainDate : '', d.isMT === 'Yes' ? d.lastTrainLevel : ''];
  d.needs.forEach(n => row.push(n.cls, n.chNo || '', n.chName || '', n.topic || '', n.level));
  DIFFS.forEach(x => row.push(d.diff[x.k]));
  TEXTS.forEach(x => row.push(d.txt[x.k]));
  row.push(d.prevLevel, ec, edited || '', JSON.stringify(d));
  return row;
}

/* ------------------------- validation ------------------------- */
function validate_(d, cfg) {
  const need = (v, m) => { if (!String(v || '').trim()) throw new Error(m + ' is required'); };
  const mw = cfg.minWords;
  need(d.session, 'Training Session');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email || '')) throw new Error('Valid Email is required');
  if (!/^[A-Za-z ]+$/.test(d.name || '') || !d.name.trim()) throw new Error("Teacher's Name must have alphabets and spaces only");
  if (!d.oasisNA && !/^\d+$/.test(d.oasis || '')) throw new Error('OASIS Number must be numeric');
  if (!/^\d{10}$/.test(d.whatsapp || '')) throw new Error('WhatsApp Number must be 10 digits');
  ['designation', 'appointment', 'zonal', 'school', 'subject', 'isMT', 'prevLevel'].forEach(k => need(d[k], k));
  if (!d.classes || !d.classes.length || d.classes.some(c => !inList_(cfg.noPeriod, c.cls) && !(Number(c.periods) > 0))) throw new Error('Select classes and periods per week');
  if (d.isMT === 'Yes') {
    need(d.mtGroup, 'Master Trainer WhatsApp group'); need(d.lastTrainDate, 'Last Training date'); need(d.lastTrainLevel, 'Last Training level');
    if (!d.mtLevels || !d.mtLevels.length) throw new Error('Select Master Trainer level(s)');
  }
  if (!d.needs || d.needs.length !== 4 || d.needs.some(n => {
    const topicOnly = inList_(cfg.noChapter, n.cls);
    return !n.cls || !n.level || !String(n.topic || '').trim() || (!topicOnly && (!n.chNo || !String(n.chName || '').trim()));
  })) throw new Error('All 4 Training Needs are compulsory (Class, Topic, Level and Chapter No./Name)');
  if (d.needs.some(n => !d.classes.some(c => c.cls === n.cls))) throw new Error('Training Need class must be one of the classes you teach');
  DIFFS.forEach(x => { if (words_(d.diff[x.k]) < mw) throw new Error(x.label + ': minimum ' + mw + ' words'); });
  TEXTS.forEach(x => { if (words_(d.txt[x.k]) < mw) throw new Error(x.label + ': minimum ' + mw + ' words'); });
}

/* ------------------------- submit / edit ------------------------- */
function submitForm(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const cfg = getConfig(), tz = tz_();
    const s = cfg.sessions.filter(x => x.name === d.session)[0];
    if (!s || !s.open) return { ok: false, msg: 'This Training Session form is not active.' };
    try { validate_(d, cfg); } catch (e) { return { ok: false, msg: e.message }; }
    d.name = d.name.trim().replace(/\s+/g, ' ');

    const sh = sheetFor_(d.session, true), r = findRow_(sh, d.whatsapp), now = new Date();
    const L = headers_().length;
    let ts = now, ec = 0;

    if (d.editMode) {
      if (!r) return { ok: false, msg: 'No earlier response found for this WhatsApp number.' };
      if ((Number(sh.getRange(r, L - 2).getValue()) || 0) >= 1) return { ok: false, msg: 'You have already used your one-time edit for this session.' };
      ts = sh.getRange(r, 1).getValue(); ec = 1;
      sh.getRange(r, 1, 1, L).setValues([toRow_(d, ts, 1, now)]);
    } else {
      if (r) return { ok: false, msg: 'A response with this WhatsApp number already exists for this session. Please use "Edit my response".' };
      const row = toRow_(d, now, 0, '');
      sh.getRange(sh.getLastRow() + 1, 1, 1, L).setValues([row]);
    }
    const f = v => Utilities.formatDate(new Date(v), tz, 'dd-MMM-yyyy HH:mm:ss');
    return { ok: true, edited: !!d.editMode, ts: f(ts), ref: 'TTS-' + Utilities.formatDate(now, tz, 'yyMMddHHmm') + '-' + d.whatsapp.slice(-4), data: d };
  } finally { lock.releaseLock(); }
}

function getForEdit(session, wa) {
  const cfg = getConfig(), s = cfg.sessions.filter(x => x.name === session)[0];
  if (!s || !s.open) return { ok: false, msg: 'This session form is not active.' };
  if (!/^\d{10}$/.test(wa || '')) return { ok: false, msg: 'Enter a valid 10 digit WhatsApp number.' };
  const sh = sheetFor_(session, false);
  const r = sh ? findRow_(sh, wa) : 0;
  if (!r) return { ok: false, msg: 'No response found for this WhatsApp number in the selected session.' };
  const L = headers_().length, row = sh.getRange(r, 1, 1, L).getValues()[0];
  if ((Number(row[L - 3]) || 0) >= 1) return { ok: false, msg: 'Your one-time edit for this session has already been used.' };
  return { ok: true, data: JSON.parse(row[L - 1]) };
}

function makePdf(html, name) {
  const blob = Utilities.newBlob(html, 'text/html', 'r.html').getAs('application/pdf');
  return { name: (name || 'Report') + '.pdf', b64: Utilities.base64Encode(blob.getBytes()) };
}

/* ------------------------- admin ------------------------- */
function adminLogin(pw) {
  const st = {};
  ss_().getSheetByName(SHEETS.SETTINGS).getDataRange().getValues().forEach(r => { if (r[0]) st[String(r[0]).trim()] = r[1]; });
  if (String(pw) !== String(st.AdminPassword || '')) return { ok: false };
  const t = Utilities.getUuid();
  CacheService.getScriptCache().put('adm_' + t, '1', 21600);
  return { ok: true, token: t, config: getConfig() };
}
function adminData(token, session) {
  if (!CacheService.getScriptCache().get('adm_' + token)) throw new Error('Session expired. Please login again.');
  const ss = ss_(), tz = tz_(), L = headers_().length, out = [];
  const reserved = Object.keys(SHEETS).map(k => SHEETS[k]);
  const sheets = session && session !== '__ALL__' ? [sheetFor_(session, false)] : ss.getSheets().filter(s => reserved.indexOf(s.getName()) < 0);
  sheets.forEach(sh => {
    if (!sh || sh.getLastRow() < 2 || sh.getLastColumn() < L) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, L).getValues().forEach(r => {
      try {
        const o = JSON.parse(r[L - 1]);
        o.ts = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'dd-MMM-yyyy HH:mm') : r[0];
        o.ec = r[L - 3];
        out.push(o);
      } catch (e) {}
    });
  });
  return out;
}

/* ------------------------- SAMPLE SHEET ------------------------- */
function setupSampleSheet() {
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) ss = SpreadsheetApp.create('Teacher Training Data Entry – Sample');
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  const put = (name, rows, color) => {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clear();
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground(color).setFontColor('#fff');
    sh.setFrozenRows(1); sh.autoResizeColumns(1, rows[0].length);
    return sh;
  };
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x; };

  put(SHEETS.SETTINGS, [['Key', 'Value'],
    ['FormTitle', 'Teacher Training Data Entry'], ['FormSubtitle', 'Share your details & training needs for the upcoming workshop'],
    ['LogoUrl', 'https://davrecruit.davcmc.in/CBT/logo.png'], ['AdminPassword', 'admin@123'],
    ['MinWords', 10], ['DeadlineText', '20 DECEMBER 2026 | ON OR BEFORE 02:00 PM'], ['DeadlineAt', '2026-12-20T14:00:00+05:30'], ['NoPeriodClasses', 'Nursery,LKG,UKG,I,II'], ['NoChapterClasses', 'Nursery'],
    ['Footer', 'DAV College Managing Committee • Training Cell']], '#4f46e5');

  put(SHEETS.SESSIONS, [['Training Session', 'Form Active From', 'Form Active To'],
    ['Session 1 - Mathematics Oct 2026', d(-5), d(30)],
    ['Session 2 - Science Nov 2026', d(-2), d(45)],
    ['Session 3 - English Dec 2025 (Closed)', d(-90), d(-60)]], '#0ea5e9');

  const lists = {
    'Designation': ['PGT', 'TGT', 'PRT', 'NTT', 'Principal', 'Vice Principal', 'Head Mistress'],
    'Nature of Appointment': ['Regular', 'Contractual', 'Part Time', 'Guest Faculty'],
    'School': ['DAV Public School, Kolkata', 'DAV Model School, Durgapur', 'DAV Public School, Howrah', 'DAV Public School, Siliguri', 'DAV Public School, Asansol', 'DAV Public School, Kharagpur'],
    'Subject': ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'Sanskrit'],
    'Class': ['Nursery', 'LKG', 'UKG', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'],
    'Master Trainer Level': ['Primary', 'Middle', 'Secondary', 'Sr. Secondary'],
    'Need Level': ['Primary', 'Middle', 'Secondary', 'Sr. Secondary'],
    'Previous Training Level': ['Zonal', 'State', 'National', 'School Level', 'Never Attended']
  };
  const keys = Object.keys(lists), max = Math.max.apply(null, keys.map(k => lists[k].length));
  const rows = [keys];
  for (let i = 0; i < max; i++) rows.push(keys.map(k => lists[k][i] || ''));
  put(SHEETS.LISTS, rows, '#10b981');

  // sample responses
  const sess = 'Session 1 - Mathematics Oct 2026';
  const old = ss.getSheetByName(sheetName_(sess)); if (old) ss.deleteSheet(old);
  const sh = sheetFor_(sess, true);
  const filler = 'This is a sample detailed response written to satisfy the minimum fifteen words rule for validation.';
  const names = ['Anita Sharma', 'Rakesh Kumar Singh', 'Sunita Das', 'Mohan Lal Gupta', 'Priya Banerjee'];
  names.forEach((nm, i) => {
    const mt = i % 2 === 0;
    const dd = {
      session: sess, email: nm.split(' ')[0].toLowerCase() + '@example.com', name: nm, oasis: '10000' + i, oasisNA: false,
      designation: ['PGT', 'TGT', 'PRT'][i % 3], appointment: ['Regular', 'Contractual'][i % 2], whatsapp: '98300000' + (10 + i),
      zonal: 'Yes', school: lists.School[i % 4], subject: lists.Subject[i % 4],
      classes: [{ cls: 'IX', periods: 6 }, { cls: 'X', periods: 5 }], isMT: mt ? 'Yes' : 'No',
      mtGroup: 'Yes', mtLevels: ['Secondary'], lastTrainDate: Utilities.formatDate(d(-120), tz_(), 'yyyy-MM-dd'), lastTrainLevel: 'Secondary',
      needs: [0, 1, 2, 3].map(j => ({ cls: ['VI', 'VII', 'IX', 'X'][j], chNo: String(j + 1), chName: 'Sample Chapter ' + (j + 1), topic: 'Sample Topic ' + (j + 1), level: lists['Need Level'][(i + j) % 4] })),
      diff: {}, txt: {}, prevLevel: 'Zonal', editMode: false
    };
    DIFFS.forEach(x => dd.diff[x.k] = filler); TEXTS.forEach(x => dd.txt[x.k] = filler);
    sh.getRange(sh.getLastRow() + 1, 1, 1, headers_().length).setValues([toRow_(dd, new Date(), 0, '')]);
  });
  const def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  Logger.log('Sample sheet ready: ' + ss.getUrl());
}
