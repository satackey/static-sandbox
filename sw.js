// Service-worker mock for the AWS WAF challenge flow (GitHub Pages edition).
// Intercepts the challenge's API endpoints (both /env/<label>/... hook posts
// from the page and the root-level API paths the challenge derives from the
// script location), answers with mock data, and forwards captures to webhook.
const HOOK_URL = 'https://webhook.site/e5776e1c-871a-4a9e-9f42-4da9823639eb';
const PREFIX = new URL(self.registration.scope).pathname; // e.g. "/waf-challenge-mock/"

function fwd(event, label, kind, bodyText) {
  const url = HOOK_URL + '?label=' + encodeURIComponent(label) + '&kind=' + encodeURIComponent(kind);
  event.waitUntil(fetch(url, { method: 'POST', mode: 'no-cors', body: bodyText }).catch(function () {}));
}
function mockInputs(label) {
  return new Response(JSON.stringify({
    challenge: { input: 'mockchallengeinput-' + label, region: 'us-east-1' },
    checksum: '00000000',
    difficulty: 2,
    challenge_type: 'h7b0c470f0cfe3a80a9e26526ad185f484f6817d0832712a4a37a908786a6a67f'
  }), { headers: { 'Content-Type': 'application/json' } });
}
function answer(event, label, kind) {
  if (kind === 'inputs') { event.respondWith(mockInputs(label)); return; }
  event.respondWith(event.request.clone().text().then(function (body) {
    fwd(event, label, kind, body);
    if (kind === 'verify' || kind === 'voucher') {
      return new Response(JSON.stringify({ token: 'mock-token-' + label }), { headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
  }).catch(function () {
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
  }));
}

self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (event) {
  const u = new URL(event.request.url);
  if (!u.pathname.startsWith(PREFIX)) return;
  const rest = u.pathname.slice(PREFIX.length);
  let m = rest.match(/^env\/([a-z0-9]+)\/(inputs|verify|voucher|telemetry|report|hook)$/);
  if (m) { answer(event, m[1], m[2]); return; }
  m = rest.match(/^(inputs|verify|voucher|telemetry|report)$/);
  if (m) {
    const kind = m[1];
    if (kind === 'inputs') { event.respondWith(clients.get(event.clientId).then(function (c) {
      let label = 'root';
      try { label = new URL(c.url).searchParams.get('env') || 'root'; } catch (e) {}
      return mockInputs(label);
    }).catch(function () { return mockInputs('root'); }));
      return; }
    event.respondWith(event.request.clone().text().then(function (body) {
      return clients.get(event.clientId).then(function (c) {
        let label = 'root';
        try { label = new URL(c.url).searchParams.get('env') || 'root'; } catch (e) {}
        fwd(event, label, kind, body);
        if (kind === 'verify' || kind === 'voucher') {
          return new Response(JSON.stringify({ token: 'mock-token-' + label }), { headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
      });
    }).catch(function () {
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }));
  }
});
