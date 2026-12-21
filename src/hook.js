// Deep-scan network hook. Registered by src/deepscan.js as a MAIN-world content script at
// document_start, only after the user turns on Deep scan and grants the optional permission.
//
// It never changes what the page receives: it reads a clone of matching JSON responses and keeps
// them in memory on window.__EXPDET_NET__ (max 50 entries, 1 MB each). Nothing leaves the page.
(function () {
  'use strict';
  var w = window;
  if (w.__EXPDET_HOOKED__) return;
  w.__EXPDET_HOOKED__ = true;
  var buf = (w.__EXPDET_NET__ = w.__EXPDET_NET__ || []);
  var MAX_ENTRIES = 50;
  var MAX_BYTES = 1024 * 1024;

  var VENDOR_ENDPOINTS = [
    /launchdarkly\.com\/sdk\/evalx\//i, /(featuregates\.org|statsigapi\.net|api\.statsig\.com|prodregistryv2\.org|featureassets\.org|statsigcdn\.com|assetsconfigcdn\.org|beyondwickedmapping\.org)\/v1\/initialize/i,
    /fscdn\.eppo\.cloud\/api\/flag-config\//i, /posthog\.com\/(decide|flags)/i, /cdn\.growthbook\.io\/api\/features\//i,
    /sdk\.split\.io\/api\//i, /cdn\.optimizely\.com\/datafiles\//i, /client-config\.kameleoon\.(com|eu|io)\//i,
    /decision\.flagship\.io\//i, /api\.lab(\.eu)?\.amplitude\.com\//i, /\.tt\.omtrdc\.net\/rest\/v1\/delivery/i,
    /direct\.dy-api\.(com|eu)\//i, /edge\.api\.flagsmith\.com\//i, /configcat\.com\/configuration-files/i,
    /sdk-api\.devcycle\.com\//i, /absmartly\.io\/v1\/context/i,
  ];
  var FIRST_PARTY_PATH = /\/(exp|experiments?|ab|abtests?|flags?|features?|variants?|buckets?|assign(ments?)?|config|toggles?)(\/|\?|$|[-_.])/i;

  function site(host) {
    var p = String(host || '').toLowerCase().split('.');
    if (p.length <= 2) return p.join('.');
    var two = /^(co|com|org|net|ac|gov|edu|ne|or)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2;
    return p.slice(two ? -3 : -2).join('.');
  }

  function resolve(url) {
    try { return new URL(String(url), w.location.href); } catch (e) { return null; }
  }

  function wanted(url) {
    var u = resolve(url);
    if (!u) return false;
    for (var i = 0; i < VENDOR_ENDPOINTS.length; i++) if (VENDOR_ENDPOINTS[i].test(u.href)) return true;
    return site(u.hostname) === site(w.location.hostname) && FIRST_PARTY_PATH.test(u.pathname + u.search);
  }

  function record(url, method, text) {
    try {
      if (typeof text !== 'string' || !text || text.length > MAX_BYTES) return;
      var body = JSON.parse(text);
      if (!body || typeof body !== 'object') return;
      var known = false;
      var hrefCheck = (resolve(url) || { href: String(url) }).href;
      for (var j = 0; j < buf.length; j++) if (buf[j].url === hrefCheck) known = true;
      if (!known && buf.length >= MAX_ENTRIES) return;
      var href = (resolve(url) || { href: String(url) }).href;
      // One entry per URL (latest wins), so repeated calls or rescans never fill the buffer.
      for (var i = 0; i < buf.length; i++) {
        if (buf[i].url === href) { buf[i] = { url: href, method: method, body: body }; return; }
      }
      buf.push({ url: href, method: method, body: body });
    } catch (e) { /* not JSON: ignore */ }
  }

  // fetch
  var origFetch = w.fetch;
  if (typeof origFetch === 'function') {
    w.fetch = function (input, init) {
      var p = origFetch.apply(this, arguments);
      try {
        var url = input && typeof input === 'object' && typeof input.url === 'string' ? input.url : String(input);
        var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (wanted(url)) {
          p.then(function (res) {
            try {
              var ct = (res && res.headers && res.headers.get && res.headers.get('content-type')) || '';
              if (ct && !/json/i.test(ct)) return;
              res.clone().text().then(function (t) { record(url, method, t); }, function () {});
            } catch (e) { /* ignore */ }
          }, function () {});
        }
      } catch (e) { /* never break the page */ }
      return p;
    };
  }

  // XMLHttpRequest
  var XHR = w.XMLHttpRequest && w.XMLHttpRequest.prototype;
  if (XHR) {
    var open = XHR.open;
    var send = XHR.send;
    XHR.open = function (method, url) {
      try { this.__expdet = { m: String(method || 'GET').toUpperCase(), u: url }; } catch (e) { /* ignore */ }
      return open.apply(this, arguments);
    };
    XHR.send = function () {
      try {
        var info = this.__expdet;
        var xhr = this;
        if (info && wanted(info.u)) {
          xhr.addEventListener('load', function () {
            try {
              if (xhr.responseType === '' || xhr.responseType === 'text') record(info.u, info.m, xhr.responseText);
              else if (xhr.responseType === 'json' && xhr.response) record(info.u, info.m, JSON.stringify(xhr.response));
            } catch (e) { /* ignore */ }
          });
        }
      } catch (e) { /* ignore */ }
      return send.apply(this, arguments);
    };
  }

  // sendBeacon: exposure payloads sent to the site's own endpoints.
  var nav = w.navigator;
  if (nav && typeof nav.sendBeacon === 'function') {
    var beacon = nav.sendBeacon;
    nav.sendBeacon = function (url, data) {
      try { if (wanted(url) && typeof data === 'string') record(url, 'BEACON', data); } catch (e) { /* ignore */ }
      return beacon.apply(this, arguments);
    };
  }
})();
