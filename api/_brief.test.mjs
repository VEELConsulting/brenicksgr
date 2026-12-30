// node api/_brief.test.mjs   (no network; the store and the phone alert are stubbed)
import assert from 'node:assert/strict';
process.env.UPSTASH_REDIS_REST_URL = 'https://store.test'; process.env.UPSTASH_REDIS_REST_TOKEN = 't'; process.env.DASH_TOKEN = 'd'.repeat(32);
const db = new Map(), z = new Set(); let alerts = [], down = false, phone = true;
globalThis.fetch = async (u, o) => {
  if (String(u).includes('/api/notify')) { if (!phone) throw new Error('no phone'); alerts.push(JSON.parse(o.body)); return Response.json({ sent: 1 }); }
  if (down) return new Response('', { status: 500 });
  return Response.json(JSON.parse(o.body).map((c) => { const [k, a, v] = c;
    if (k === 'SET') { if (c.includes('NX') && db.has(a)) return { result: null }; db.set(a, v); return { result: 'OK' }; }
    if (k === 'GET') return { result: db.get(a) ?? null }; if (k === 'MGET') return { result: c.slice(1).map((x) => db.get(x)) };
    if (k === 'INCR') { db.set(a, (db.get(a) || 0) + 1); return { result: db.get(a) }; }
    if (k === 'ZADD') { z.add(c[3]); return { result: 1 }; } if (k === 'ZREVRANGE') return { result: [...z] }; return { result: 'OK' }; }));
};
const { default: brief } = await import('./brief.js'); const { default: desk } = await import('./desk.js');
const call = async (h, method, body, extra = {}) => { let code, out; const res = { setHeader() {}, status(c) { code = c; return this; }, json(j) { out = j; }, end() {} }; await h({ method, body, query: {}, headers: { 'x-forwarded-for': extra.ip || '1.1.1.1', authorization: 'Bearer ' + process.env.DASH_TOKEN } }, res); return [code, out]; };
const good = { id: 'a'.repeat(24), firstName: 'Ann', lastName: 'Lee', email: 'ann@x.co', company: 'X', service: 'web-design', budget: '10k-30k', timeline: 'flexible', message: 'A new\nsite <b>' };
console.error = () => {};
assert.deepEqual(await call(brief, 'GET'), [200, { ok: true }]);
assert.deepEqual(await call(brief, 'POST', good), [200, { ok: true }]);
assert.equal(alerts.length, 1); assert.equal(alerts[0].level, 'hot'); assert.ok(alerts[0].body.includes('ann@x.co'));
await call(brief, 'POST', good); assert.equal(alerts.length, 1); assert.equal(z.size, 1); // pressed twice, kept once
const [, q] = await call(desk, 'GET'); assert.equal(q.chats[0].kind, 'brief'); assert.equal(q.chats[0].contact.email, 'ann@x.co'); assert.ok(q.chats[0].lead && q.chats[0].transcript[0].content.includes('Budget: 10k-30k'));
assert.equal((await call(desk, 'POST', { session: 'brief-' + good.id, by: 'L', action: 'reply', text: 'hi' }))[0], 400); assert.equal((await call(desk, 'POST', { session: 'brief-' + good.id, by: 'L', action: 'claim' }))[0], 200);
assert.deepEqual((await call(brief, 'POST', { ...good, email: 'nope', message: ' ' }))[1].missing, ['email', 'message']);
assert.deepEqual(await call(brief, 'POST', { ...good, id: '', website: 'spam' }), [200, { ok: true }]); assert.equal(z.size, 1);
phone = false; assert.equal((await call(brief, 'POST', { ...good, id: 'b'.repeat(24) }))[0], 200); assert.equal(z.size, 2); // saved even when no phone answers
down = true; const [c, e] = await call(brief, 'POST', { ...good, id: 'c'.repeat(24) }); assert.equal(c, 503); assert.match(e.error, /hello@brenicks/); assert.equal((await call(brief, 'GET'))[0], 503); down = false;
let last; for (let i = 0; i < 11; i++) last = await call(brief, 'POST', { ...good, id: '' }, { ip: '9.9.9.9' }); assert.equal(last[0], 429);
console.log('brief: all checks passed');
