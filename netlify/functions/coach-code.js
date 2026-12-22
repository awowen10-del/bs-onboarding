/**
 * coach-code.js — Netlify function
 *
 * Emails a coach a sign-in code: their first time in, or when they've forgotten their password.
 * They type it on the tracker, then choose a password only they know.
 *
 * POST { email }. The answer is the same whether or not the address is a coach's, so this can't be
 * used to find out who works here. Supabase makes the code (one use, an hour, a new one cancels
 * the last) and checks it; this only delivers it, through GHL, because Supabase's own sender
 * won't email anyone outside the Supabase account. The code is never logged or sent back.
 *
 * Row 'coach-codes' { name: [times] } holds when codes went out, for the limits below.
 * ENV: SUPABASE_URL, SUPABASE_SERVICE_KEY, GHL_TOKEN (needs conversations/message.write), GHL_LOCATION_ID
 */
const { readRow, patchRow } = require('./client-notes');
const env = (k) => String(process.env[k] || '').trim();
const GHL = 'https://services.leadconnectorhq.com';
const ROW = 'coach-codes', GAP = 60 * 1000, HOUR = 3600 * 1000, MAX_AN_HOUR = 5;

async function call(url, headers, method = 'GET', body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let j = {}; try { j = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { ok: res.ok, status: res.status, j };
}
const sb = (path, method, body) => call(env('SUPABASE_URL') + path, { apikey: env('SUPABASE_SERVICE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_KEY') }, method, body);
const ghl = (path, method, body) => call(GHL + path, { Authorization: 'Bearer ' + env('GHL_TOKEN'), Version: '2021-07-28' }, method, body);

/* The code goes to exactly the address on the coaches list. A contact that merely has it as a
   second address is not good enough: GHL would send to their main one. */
async function contactFor(email, name) {
  const loc = env('GHL_LOCATION_ID') || 'I88mpb966qBRVCCDbEx5';
  const d = await ghl(`/contacts/search/duplicate?locationId=${loc}&email=${encodeURIComponent(email)}`);
  let c = d.j.contact;
  if (!c) { const u = await ghl('/contacts/upsert', 'POST', { locationId: loc, email, firstName: name }); c = u.j.contact; }
  if (!c || String(c.email || '').toLowerCase() !== email) throw new Error('no GHL contact with exactly this address');
  return c.id;
}
const emailHtml = (name, code) => `<div style="font-family:Arial,sans-serif;font-size:17px;line-height:1.5;color:#17181c;max-width:560px">
<p>Hi ${name},</p><p>Here's your code for the Bodysculpt tracker:</p>
<p style="font-size:34px;font-weight:bold;letter-spacing:6px;margin:20px 0">${code}</p>
<p>Type it in, then choose your own password. It works once and runs out in an hour.</p>
<p>Didn't ask for this? Ignore it and let Ash know.</p></div>`;

async function sendCode(email, now = Date.now()) {
  const r = await sb(`/rest/v1/coaches?email=eq.${encodeURIComponent(email)}&active=is.true&select=name`);
  if (!r.ok) throw new Error('coaches list ' + r.status);
  const coach = r.j[0]; if (!coach) return 'not a coach';
  const recent = ((await readRow(ROW))[coach.name] || []).filter((t) => now - t < HOUR);
  if (recent.length >= MAX_AN_HOUR || recent.some((t) => now - t < GAP)) return 'too soon';
  await patchRow(ROW, { [coach.name]: [...recent, now] });
  // their login is made here the first time, with no password; 422 = they already have one
  const u = await sb('/auth/v1/admin/users', 'POST', { email, email_confirm: true });
  if (!u.ok && u.status !== 422) throw new Error('create login ' + u.status);
  const g = await sb('/auth/v1/admin/generate_link', 'POST', { type: 'magiclink', email });
  const code = g.j.email_otp || (g.j.properties && g.j.properties.email_otp);
  if (!g.ok || !/^\d{6,10}$/.test(code || '')) throw new Error('make code ' + g.status);
  const m = await ghl('/conversations/messages', 'POST', { type: 'Email', contactId: await contactFor(email, coach.name),
    subject: 'Your tracker sign-in code', html: emailHtml(coach.name, code) });
  if (!m.ok) throw new Error('GHL email ' + m.status);
  return 'sent';
}

exports.handler = async (event) => {
  const out = (statusCode, o) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(o) });
  if (event.httpMethod !== 'POST') return out(405, { error: 'POST only' });
  let email = ''; try { email = String(JSON.parse(event.body || '{}').email || '').trim().toLowerCase(); } catch (e) { /* below */ }
  if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out(400, { error: "That doesn't look like an email address." });
  try { console.log('COACH-CODE: ' + await sendCode(email)); }
  catch (e) { console.log('COACH-CODE ERROR ' + e.message); }
  return out(200, { ok: true });
};
exports.sendCode = sendCode;
