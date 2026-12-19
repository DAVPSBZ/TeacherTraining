/* Lets the same pages work on GitHub Pages: emulates google.script.run using fetch() to the Apps Script web app (doPost). */
(function () {
  if (window.google && window.google.script && window.google.script.run) return; // running inside Apps Script
  window.PAGES_MODE = true;
  function call(fn, args, ok, fail) {
    const url = window.API_URL || '';
    if (!/^https:\/\/script\.google\.com\//.test(url)) { fail && fail(new Error('API_URL not set in docs/config.js')); return; }
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: fn, args: args }) })
      .then(r => r.json())
      .then(j => j.ok ? (ok && ok(j.result)) : (fail && fail(new Error(j.error || 'Server error'))))
      .catch(e => fail && fail(new Error('Network error: ' + e.message)));
  }
  function mk(ok, fail) {
    return new Proxy({}, { get: function (t, p) {
      if (p === 'withSuccessHandler') return f => mk(f, fail);
      if (p === 'withFailureHandler') return f => mk(ok, f);
      return function () { call(p, Array.prototype.slice.call(arguments), ok, fail); };
    } });
  }
  window.google = { script: { run: mk() } };
})();
