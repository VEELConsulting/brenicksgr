// The contact form ("Send Brief"). Each brief is saved, joins the Chat Desk queue as a lead and alerts Lionel's phone.
// The visitor is told "received" only after the brief is saved.
// POST {id, firstName, lastName, email, company, service, tier, budget, timeline, message}  → 200 {ok:true} | 4xx/5xx {error}
// GET                                                                                       → 200 {ok:true} when briefs can be saved (the Watchdog asks hourly)
import { redis, readBody } from './_redis.js';

const APP = process.env.COMMAND_APP_URL || 'https://brenicks-command.pages.dev';
const KEEP = 31536000; // one year
const SORRY = 'We could not save your message. Please email hello@brenicks.com or call +1 919 435 4190.';
const SERVICES = { 'ai-implementation': 'AI Implementation', pilot: 'AI Pilot', implementation: 'AI Implementation', salesforce: 'Salesforce Consulting', 'web-design': 'Web Design', multiple: 'Multiple Services', both: 'Multiple Services', unsure: 'Not sure yet' };
const line = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

export function parse(b) {
  const o = { firstName: line(b.firstName, 80), lastName: line(b.lastName, 80), email: line(b.email, 200), company: line(b.company, 160), service: line(b.service, 40), tier: line(b.tier, 40), budget: line(b.budget, 40), timeline: line(b.timeline, 40), message: String(b.message == null ? '' : b.message).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 5000) };
  const missing = [];
  if (!o.firstName) missing.push('firstName');
  if (!o.lastName) missing.push('lastName');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) missing.push('email');
  if (!o.message) missing.push('message');
  return { brief: o, missing };
}
export const record = (o, id, at) => {
  const service = SERVICES[o.service] || '';
  const text = ['Contact form', `Name: ${o.firstName} ${o.lastName}`, `Email: ${o.email}`, o.company && `Company: ${o.company}`, service && `Interested in: ${service}${o.tier ? ' (' + o.tier + ')' : ''}`, o.budget && `Budget: ${o.budget}`, o.timeline && `Timeline: ${o.timeline}`, '', o.message].filter((x) => x === '' || x).join('\n');
  const hot = o.timeline === 'asap' || /^(10k|30k|100k)/.test(o.budget);
  return { session: 'brief-' + id, kind: 'brief', at, last_at: at, first_message: `${o.firstName} ${o.lastName}: ${o.message}`.slice(0, 300), transcript: [{ role: 'user', content: text, at }], messages: 1, status: 'open', path: '/contact/', lead: true, contact: { name: `${o.firstName} ${o.lastName}`, email: o.email }, intent: { service: service || null, stage: null, pages: null, users: null, asked_price: false }, heat: { level: hot ? 'hot' : 'lead', score: hot ? 6 : 3 }, alerted: hot ? 'hot' : 'lead' };
};
async function alertLionel(rec, o) {
  if (!process.env.DASH_TOKEN) return false;
  const body = `${rec.contact.name}${o.company ? ', ' + o.company : ''}. ${rec.intent.service || 'No service chosen'}. ${o.email}. "${o.message.slice(0, 90)}"`;
  try {
    const r = await fetch(APP + '/api/notify', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.DASH_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: rec.heat.level === 'hot' ? 'HOT BRIEF on brenicks.com' : 'New brief on brenicks.com', body, url: '/desk/', tag: rec.session, level: rec.heat.level }), signal: AbortSignal.timeout(8000) });
    return r.ok && (await r.json()).sent > 0;
  } catch (e) { return false; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') { await redis([['PING']]); res.status(200).json({ ok: true }); return; }
    if (req.method !== 'POST') { res.status(405).json({ error: 'Send the form from the contact page.' }); return; }
    const b = await readBody(req);
    if (b.website) { res.status(200).json({ ok: true }); return; } // a hidden box that only robots fill in
    const { brief, missing } = parse(b);
    if (missing.length) { res.status(400).json({ error: 'Please check the marked boxes.', missing }); return; }
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const [count] = await redis([['INCR', 'rl:brief:' + ip], ['EXPIRE', 'rl:brief:' + ip, 3600]]);
    if (count > 10) { res.status(429).json({ error: 'That is a lot of messages in one hour. Please email hello@brenicks.com.' }); return; }
    const id = /^[a-z0-9]{12,32}$/.test(b.id || '') ? b.id : crypto.randomUUID().replace(/-/g, '');
    const now = new Date().toISOString(), rec = record(brief, id, now);
    // The same press sent twice (a retry on a weak signal) is kept once.
    const [saved, listed] = await redis([['SET', 'chat:' + rec.session, JSON.stringify(rec), 'NX', 'EX', KEEP], ['ZADD', 'chats', Date.now(), rec.session], ['LPUSH', 'events', JSON.stringify({ at: now, type: 'brief', path: '/contact/', label: rec.intent.service || 'brief' })], ['LTRIM', 'events', 0, 499]]);
    if (saved === undefined || listed == null) throw new Error('the store refused it');
    if (saved === 'OK') { const told = await alertLionel(rec, brief); if (!told) console.error('Brief saved, but no phone was reached:', rec.session); }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Brief not saved:', String(e.message || e));
    res.status(503).json({ error: SORRY });
  }
}
