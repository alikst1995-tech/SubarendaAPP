// ==UserScript==
// @name         Субаренда → ADS
// @description  Сам заполняет договор в ADS данными брони из приложения «Учёт субаренды»
// @version      1
// @match        https://ads.org.kz/*
// @match        https://www.ads.org.kz/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
(function () {
  function parse(t) {
    var d = {};
    String(t || '').split(/\n/).forEach(function (l) {
      var i = l.indexOf(':'); if (i > 0) d[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
    });
    return d;
  }
  function num(s) { return String(s || '').replace(/[^\d]/g, ''); }
  function day(s) { var m = String(s || '').match(/(\d\d)\.(\d\d)\.(\d{4})(?:\D+(\d\d?):(\d\d))?/); return m && { d: m[1], m: m[2], y: m[3], hh: ('0' + (m[4] || '12')).slice(-2), mm: m[5] || '00' }; }
  function phone(s) { var n = num(s); if (n.length === 11 && /^[78]/.test(n)) n = n.slice(1); return n.length === 10 ? '+7 ' + n.slice(0, 3) + ' ' + n.slice(3, 6) + ' ' + n.slice(6, 8) + ' ' + n.slice(8) : ''; }
  function label(el) {
    var t = (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('aria-label') || '';
    for (var p = el.parentElement, k = 0; !t && p && k < 4; p = p.parentElement, k++) {
      if (p.querySelectorAll('input,textarea').length > 1) break;
      var c = p.cloneNode(true); [].forEach.call(c.querySelectorAll('input,textarea,select'), function (x) { x.remove(); });
      t = c.innerText || c.textContent || '';
    }
    return (t + ' ' + (el.placeholder || '')).toLowerCase().replace(/\s+/g, ' ');
  }
  function put(el, v) {
    if (el._flatpickr && v instanceof Date) { el._flatpickr.setDate(v, true); return true; }
    if (v instanceof Date) {
      var z = function (n) { return ('0' + n).slice(-2); }, iso = v.getFullYear() + '-' + z(v.getMonth() + 1) + '-' + z(v.getDate());
      v = el.type === 'date' ? iso : el.type === 'datetime-local' ? iso + 'T' + z(v.getHours()) + ':' + z(v.getMinutes()) : z(v.getDate()) + '.' + z(v.getMonth() + 1) + '.' + v.getFullYear();
    }
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus();
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    ['input', 'change'].forEach(function (e) { el.dispatchEvent(new Event(e, { bubbles: true })); });
    el.blur();
    el.style.background = '#e7f8ec';
    return true;
  }
  function run(text, quiet) {
    var d = parse(text);
    if (!d['заезд'] || !d['выезд']) { if (quiet) return null; alert('Не нашёл данные брони. Сначала нажмите в приложении «Скопировать и открыть ADS».'); return; }
    var a = day(d['заезд']), b = day(d['выезд']);
    var vals = {
      nights: num(d['суток']), price: num(d['цена за сутки']), prepay: num(d['предоплата']) || '0', deposit: num(d['депозит']),
      fio: d['фио'] || '', iin: num(d['иин']), docnum: d['номер документа'] || '', issuer: d['кем выдан'] || '',
      issued: (function (x) { return x && new Date(+x.y, x.m - 1, +x.d); })(day(d['дата выдачи'])),
      start: a && new Date(+a.y, a.m - 1, +a.d, +a.hh, +a.mm), end: b && new Date(+b.y, b.m - 1, +b.d, +b.hh, +b.mm), phone: phone(d['телефон гостя'])
    };
    var rules = [
      ['fio', 'ФИО', function (l) { return /фио/.test(l) && !/дополнительн/.test(l); }],
      ['iin', 'ИИН', function (l) { return /иин/.test(l); }],
      ['docnum', 'Номер документа', function (l) { return /номер (удостоверения|паспорта|документа)/.test(l); }],
      ['issued', 'Дата выдачи', function (l) { return /дата выдачи/.test(l); }],
      ['issuer', 'Кем выдан', function (l) { return /кем выдан/.test(l); }],
      ['phone', 'Телефон', function (l) { return /телефон/.test(l); }],
      ['nights', 'Суток', function (l) { return /количество суток|суток на котор/.test(l); }],
      ['start', 'Начало', function (l) { return /дата начала/.test(l); }],
      ['end', 'Окончание', function (l) { return /дата окончания/.test(l); }],
      ['price', 'Цена за сутки', function (l) { return /арендной платы|плата за 1 сут|за 1 сутки/.test(l); }],
      ['prepay', 'Предоплата', function (l) { return /предоплат/.test(l); }],
      ['deposit', 'Депозит', function (l) { return /депозит/.test(l); }]
    ];
    var done = {}, inputs = [].slice.call(document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea'));
    inputs.forEach(function (el) {
      var l = label(el);
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (done[r[0]] || !vals[r[0]] || !r[2](l)) continue;
        try { if (put(el, vals[r[0]])) done[r[0]] = 1; } catch (e) {}
        break;
      }
    });
    var ok = rules.filter(function (r) { return done[r[0]]; }).map(function (r) { return r[1]; });
    var miss = rules.filter(function (r) { return vals[r[0]] && !done[r[0]]; }).map(function (r) { return r[1]; });
    if (quiet) return { ok: ok, miss: miss, n: inputs.length };
    alert('Заполнено: ' + (ok.join(', ') || 'ничего') + (miss.length ? '\nНе нашёл поле: ' + miss.join(', ') : '') + '\n\nПроверьте всё перед отправкой.');
  }
  var KEY = 'subarendaAds';
  function toast(msg) {
    var d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:24px;z-index:2147483647;background:#0b1020;color:#fff;padding:14px 16px;border-radius:14px;font:15px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)';
    (document.body || document.documentElement).appendChild(d);
    setTimeout(function () { d.remove(); }, 7000);
  }
  var m = location.hash.match(/[#&]sb=([^&]+)/);
  if (m) {
    try {
      var t = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
      localStorage.setItem(KEY, JSON.stringify({ t: t, at: Date.now() }));
    } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search);
  }
  function data() {
    try {
      var x = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (x && Date.now() - x.at < 3600000) return x.t;
      localStorage.removeItem(KEY);
    } catch (e) {}
    return null;
  }
  function hasForm() {
    return [].some.call(document.querySelectorAll('input'), function (el) { return /дата начала|иин/.test(label(el)); });
  }
  var timer = null;
  function check() {
    timer = null;
    var t = data();
    if (!t || !hasForm()) return;
    var r = run(t, true);
    if (r && r.ok.length) {
      localStorage.removeItem(KEY);
      toast('✅ Субаренда: заполнено ' + r.ok.length + ' полей' + (r.miss.length ? '. Не нашёл: ' + r.miss.join(', ') : '') + '. Проверьте перед отправкой.');
    }
  }
  function soon() { if (!timer && data()) timer = setTimeout(check, 600); }
  new MutationObserver(soon).observe(document, { childList: true, subtree: true });
  soon();
})();
