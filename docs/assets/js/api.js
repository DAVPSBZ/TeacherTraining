/* Talks to the Google Apps Script web app with fetch().
   Exposes a tiny `google.script.run`-style helper so app.js stays simple:
     google.script.run.withSuccessHandler(ok).withFailureHandler(fail).someAction(args...)          */
(function () {
  var cfg = window.CBP_CONFIG || {};
  var READS = { getInitData: 1, getSubmitted: 1, getStatus: 1, loadDraft: 1 };
  var NAMES = ['getInitData', 'getSubmitted', 'getStatus', 'submitFeedback', 'saveDraft', 'loadDraft', 'discardDraft'];
  window.CBP_DEMO = !cfg.API_URL;

  /* ---------- real server ---------- */
  function remote(name, args) {
    var url = String(cfg.API_URL || '').trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)) {
      return Promise.reject(new Error('API_URL in assets/js/config.js is not a valid Apps Script link. It must look like https://script.google.com/macros/s/XXXX/exec (ending in /exec).'));
    }
    var opts;
    if (READS[name]) {
      url += (url.indexOf('?') < 0 ? '?' : '&') + 'action=' + encodeURIComponent(name) +
             '&args=' + encodeURIComponent(JSON.stringify(args)) + '&_=' + Date.now();
      opts = { method: 'GET', redirect: 'follow' };
    } else {
      /* text/plain keeps this a "simple" request, so the browser sends no CORS pre-flight */
      opts = { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
               body: JSON.stringify({ action: name, args: args }) };
    }
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) opts.signal = ctl.signal;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 40000);
    return fetch(url, opts).then(function (r) {
      if (!r.ok) throw new Error('Server error (' + r.status + ')');
      return r.text();
    }).then(function (t) {
      var j;
      try { j = JSON.parse(t); } catch (e) {
        throw new Error('The server returned a web page instead of data. In Apps Script use Deploy > Manage deployments > Edit > Who has access: "Anyone", and use the /exec link.');
      }
      if (!j.ok) throw new Error(j.error || 'Server error');
      return j.data;
    }).catch(function (e) {
      if (e && e.name === 'AbortError') throw new Error('The server did not answer within 40 seconds. Please try again.');
      if (e && /Failed to fetch|NetworkError|Load failed/i.test(e.message)) {
        throw new Error('Cannot reach the server. Check your internet, and that the Apps Script web app is deployed with access "Anyone".');
      }
      throw e;
    }).then(function (d) { clearTimeout(timer); return d; }, function (e) { clearTimeout(timer); throw e; });
  }

  /* ---------- demo data (used only when API_URL is empty) ---------- */
  var SUB = {}, DR = {};
  var SS = ['SESSION -01', 'SESSION -02', 'SESSION -03', 'SESSION -04'];
  var recs = [
    { school: 'DAV Public School, Buxar (BR-008)', subject: 'Mathematics', teacher: 'A. Kumar', contact: '9876543210', level: 'Secondary' },
    { school: 'DAV Public School, Buxar (BR-008)', subject: 'Science', teacher: 'S. Singh', contact: '', level: 'Middle, Secondary' },
    { school: 'DAV Public School, Buxar (BR-008)', subject: 'Science', teacher: 'R. Devi', contact: '', level: '' },
    { school: 'DAV Public School, Patna (BR-021)', subject: 'English', teacher: 'M. Prasad', contact: '', level: '' }
  ];
  function nowStamp() { return new Date().toISOString().slice(0, 19).replace('T', ' '); }
  var demo = {
    getInitData: function () {
      return { title: 'Feedback System (CBP)', logo: 'https://davrecruit.davcmc.in/assets/img/logo.png', records: recs,
        closingMs: Date.now() + 179 * 86400e3 + 3 * 3600e3, nowMs: Date.now(), sessions: SS,
        defaultLevels: ['Primary', 'Middle', 'Secondary', 'Senior Secondary'],
        givenTopic: ['Very Relevant', 'Relevant', 'Somewhat Relevant', 'Not Relevant'],
        opinion: ['Very Useful', 'Useful', 'Average', 'Not Useful'],
        ratings: ['Excellent', 'Very Good', 'Good', 'Average', 'Poor'] };
    },
    getSubmitted: function (a, b, c) { return SUB[[a, b, c].join('|')] || []; },
    getStatus: function () {
      var all = { 'SESSION -01': '2027-01-12 10:02:11', 'SESSION -02': '2027-01-12 10:02:11', 'SESSION -03': '2027-01-12 10:02:11', 'SESSION -04': '2027-01-12 10:02:11' };
      return { sessions: SS, rows: [
        { date: '2027-01-12', school: recs[0].school, subject: 'Mathematics', teacher: 'A. Kumar', sessions: all, last: '2027-01-12 10:02:11' },
        { date: '2027-01-12', school: recs[0].school, subject: 'Science', teacher: 'S. Singh', sessions: { 'SESSION -01': '2027-01-12 11:20:00', 'SESSION -03': '2027-01-12 11:20:00' }, last: '2027-01-12 11:20:00' },
        { date: '2027-01-13', school: recs[3].school, subject: 'English', teacher: 'M. Prasad', sessions: { 'SESSION -02': '2027-01-13 09:15:40' }, last: '2027-01-13 09:15:40' }] };
    },
    submitFeedback: function (p) {
      var k = [p.school, p.subject, p.date].join('|'), n = p.sessions.map(function (s) { return s.session; });
      SUB[k] = (SUB[k] || []).concat(n);
      return { ok: true, saved: n, ref: 'CBP-' + Math.random().toString(16).slice(2, 6).toUpperCase(), stamp: nowStamp() };
    },
    saveDraft: function (p) {
      var q = p.profile || {};
      if (!q.school || !q.subject || !q.teacher || !q.date) return { ok: false, msg: 'Select school, subject, teacher and workshop date to save a draft.' };
      var u = nowStamp(); DR[[q.school, q.subject, q.teacher, q.date].join('|')] = { data: p, updated: u };
      return { ok: true, updated: u };
    },
    loadDraft: function (a, b, c, d) { var x = DR[[a, b, c, d].join('|')]; return x ? { found: true, data: x.data, updated: x.updated } : { found: false }; },
    discardDraft: function (a, b, c, d) { delete DR[[a, b, c, d].join('|')]; return { ok: true }; }
  };
  function local(name, args) {
    return new Promise(function (res) { setTimeout(function () { res(demo[name].apply(null, args)); }, 350); });
  }

  /* ---------- runner ---------- */
  function call(name, args) { return window.CBP_DEMO ? local(name, args) : remote(name, args); }
  function runner(ok, fail) {
    var r = {
      withSuccessHandler: function (f) { return runner(f, fail); },
      withFailureHandler: function (f) { return runner(ok, f); }
    };
    NAMES.forEach(function (n) {
      r[n] = function () {
        var a = [].slice.call(arguments);
        call(n, a).then(function (d) { if (ok) ok(d); }, function (e) { if (fail) fail(e); else console.error(e); });
      };
    });
    return r;
  }
  window.google = { script: { run: runner(null, null) } };
})();
