/**
 * client-notes.js — Netlify function
 *
 * One set of notes per client, kept in GHL. The tracker shows them and adds to them through
 * here. The GHL key stays on the server, the notes are never copied into Supabase (only a count,
 * for the icon), and nothing is answered unless the caller is signed in as a coach.
 *
 * POST JSON, header Authorization: Bearer <the tracker's Supabase session>
 *   { action:'list',   person:{ id, from, name, email, ghlId } }
 *   { action:'add',    person, contactId, text, type }          signed with the login's name
 *   { action:'search', q }
 *   { action:'link',   person, contactId }        a coach says which GHL contact this is
 *
 * GHL has one user (Ash), so a note from here carries the coach's name on its last line:
 *   "Knee niggle\n\n— Training note by Dan (tracker)"
 *
 * Rows: 'note-counts' { key: n } for the icons, 'note-links' { personId: contactId }.
 * ENV: GHL_TOKEN, GHL_LOCATION_ID, SUPABASE_URL, SUPABASE_SERVICE_KEY
 */
const { coachFrom } = require('../lib/coach');
const GHL = 'https://services.leadconnectorhq.com';
const LOCATION = () => env('GHL_LOCATION_ID') || 'I88mpb966qBRVCCDbEx5';
const TYPES = ['General', 'Training', 'Attendance'];
const COUNTS = 'note-counts', LINKS = 'note-links';
const MAX = 5000;
const env = (k) => String(process.env[k] || '').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isId = (x) => typeof x === 'string' && /^[A-Za-z0-9]{10,40}$/.test(x);
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const fail = (status, msg) => { const e = new Error(msg); e.status = status; return e; };

async function json(url, opts) {
  const res = await fetch(url, opts); const text = await res.text();
  if (!res.ok) { const e = new Error(`${url.split('?')[0].replace(/^https:\/\/[^/]+/, '')} ${res.status}: ${text.slice(0, 160)}`); e.upstream = res.status; throw e; }
  return text ? JSON.parse(text) : {};
}
async function ghl(path, method = 'GET', body) {
  for (let i = 0; ; i++) {
    try {
      return await json(GHL + path, { method, body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: 'Bearer ' + env('GHL_TOKEN'), Version: '2021-07-28', 'Content-Type': 'application/json', Accept: 'application/json' } });
    } catch (e) { if (e.upstream === 429 && i < 2) { await sleep(1200 * (i + 1)); continue; } throw e; }
  }
}
const sbHeaders = () => ({ apikey: env('SUPABASE_SERVICE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_KEY'), 'Content-Type': 'application/json' });
async function readRow(key) {
  const rows = await json(`${env('SUPABASE_URL')}/rest/v1/bodysculpt?key=eq.${key}&select=value`, { headers: sbHeaders() });
  return (rows[0] && rows[0].value) || {};
}
async function patchRow(key, patch) {
  const value = { ...(await readRow(key)), ...patch };
  await json(`${env('SUPABASE_URL')}/rest/v1/bodysculpt?on_conflict=key`, { method: 'POST',
    headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }) });
}

/* ---------- the notes themselves (pure) ---------- */
const SIGN = /\n*— (General|Training|Attendance) note by ([^\n(]{1,40}) \(tracker(?:, written ([^)\n]{1,40}))?\)\s*$/;
function signed(text, type, by, written) {
  return `${text}\n\n— ${type} note by ${by} (tracker${written ? ', written ' + written : ''})`;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
function plain(html) {
  return String(html || '').replace(/<\s*(script|style)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<li\b[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/(p|div|h\d|ul|ol)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENT[k]).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function tidy(n) {
  const raw = /<\/?(p|br|div|li|ul|ol|span|strong|em|b|i|h\d|a)\b[^>]*>/i.test(n.body || '') ? plain(n.body) : String(n.bodyText || n.body || '').trim();
  const s = SIGN.exec(raw);
  return { id: n.id, text: s ? raw.slice(0, s.index).trim() : raw, title: n.title || undefined, pinned: !!n.pinned, at: n.dateAdded,
    type: s ? s[1] : undefined, by: s ? s[2].trim() : (n.userId ? 'Added in GHL' : 'Automatic'), written: (s && s[3]) || undefined, fromTracker: !!s };
}
async function notesFor(contactId) {
  const list = ((await ghl(`/contacts/${contactId}/notes`)).notes || []).map(tidy).filter((n) => n.text || n.title);
  return list.sort((a, b) => (b.pinned - a.pinned) || String(b.at).localeCompare(String(a.at)));
}

/* ---------- whose notes ---------- */
const contactOut = (c) => ({ id: c.id, name: [c.firstName, c.lastName].filter(Boolean).join(' ') || c.contactName || c.email || 'No name', email: c.email || '' });
async function search(q) {
  const r = await ghl('/contacts/search', 'POST', { locationId: LOCATION(), page: 1, pageLimit: 20, query: String(q).slice(0, 80) });
  return (r.contacts || []).map(contactOut);
}
/* A coach's own link first, then the GHL id the attendance sync knows, then email, then the full
   name, but only when exactly one contact has it. Two people with one name is never guessed at. */
async function resolve(p, links) {
  const linked = links[p.id] || (p.from && links[p.from]);
  for (const [id, how] of [[linked, 'linked'], [p.ghlId, 'id']]) {
    if (!isId(id)) continue;
    try { const c = (await ghl('/contacts/' + id)).contact; if (c) return { contact: contactOut(c), how }; }
    catch (e) { if (![400, 404].includes(e.upstream)) throw e; }      // deleted or merged in GHL: carry on and look again
  }
  if (p.email) {
    const r = await ghl(`/contacts/search/duplicate?locationId=${LOCATION()}&email=${encodeURIComponent(p.email)}`);
    if (r.contact) return { contact: contactOut(r.contact), how: 'email' };
  }
  if (norm(p.name).includes(' ')) {
    const same = (await search(p.name)).filter((c) => norm(c.name) === norm(p.name));
    if (same.length === 1) return { contact: same[0], how: 'name' };
    if (same.length > 1) return { contact: null, choices: same.slice(0, 8), how: 'several' };
  }
  return { contact: null, how: 'none' };
}
/* What coaches wrote, for the check-in briefs. Only tracker notes: anything typed straight into
   GHL may be private, and never goes to the message writer. */
async function coachNotesFor(person) {
  const { contact } = await resolve(person, await readRow(LINKS));
  return contact ? (await notesFor(contact.id)).filter((n) => n.fromTracker).slice(0, 8) : [];
}

const cleanPerson = (p) => {
  if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 60 || p.id === '__proto__') throw fail(400, 'Which client?');
  return { id: p.id, from: typeof p.from === 'string' ? p.from.slice(0, 60) : '', name: String(p.name || '').slice(0, 120),
    email: String(p.email || '').trim().slice(0, 160), ghlId: isId(p.ghlId) ? p.ghlId : '' };
};
const count = (id, n) => patchRow(COUNTS, { [id]: n }).catch((e) => console.log('CLIENT-NOTES count: ' + e.message));

async function act(b, coach) {
  if (b.action === 'search') {
    const q = String(b.q || '').trim();
    return { contacts: q.length < 2 ? [] : (await search(q)).slice(0, 8) };
  }
  const p = cleanPerson(b.person);
  if (b.action === 'list') {
    const r = await resolve(p, await readRow(LINKS));
    if (!r.contact) return { ...r, notes: [] };
    const notes = await notesFor(r.contact.id);
    await count(p.id, notes.length);
    return { ...r, notes };
  }
  if (b.action === 'link') {
    if (!isId(b.contactId)) throw fail(400, 'Which GHL contact?');
    const c = (await ghl('/contacts/' + b.contactId)).contact;
    if (!c) throw fail(404, "That contact isn't in GHL any more.");
    await patchRow(LINKS, { [p.id]: c.id });
    const notes = await notesFor(c.id);
    await count(p.id, notes.length);
    return { contact: contactOut(c), how: 'linked', notes };
  }
  if (b.action === 'add') {
    const text = String(b.text || '').trim();
    if (!text) throw fail(400, 'The note is empty.');
    if (text.length > MAX) throw fail(400, 'That note is too long. Split it in two.');
    // resolved again here, so a note can only land on the client whose notes are open
    const r = await resolve(p, await readRow(LINKS));
    if (!r.contact || r.contact.id !== b.contactId) throw fail(409, 'This client is matched to someone else in GHL now. Close the notes and open them again.');
    await ghl(`/contacts/${r.contact.id}/notes`, 'POST', { body: signed(text, TYPES.includes(b.type) ? b.type : 'General', coach.name) });
    try { const notes = await notesFor(r.contact.id); await count(p.id, notes.length); return { ...r, notes }; }
    catch (e) { return { ...r, saved: true, notes: null }; }           // it IS saved: never invite a second go
  }
  throw fail(400, 'Unknown action');
}

exports.handler = async (event) => {
  const out = (statusCode, o) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(o) });
  if (event.httpMethod !== 'POST') return out(405, { error: 'POST only' });
  try {
    const coach = await coachFrom(event);
    if (!coach) return out(401, { error: 'Please sign in again.' });
    let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { throw fail(400, 'Bad request'); }
    return out(200, await act(b || {}, coach));
  } catch (e) {
    if (e.status) return out(e.status, { error: e.message });
    console.log('CLIENT-NOTES ERROR ' + e.message);
    return out(502, { error: "Couldn't reach GHL just now. Try again in a minute." });
  }
};
Object.assign(exports, { signed, tidy, plain, resolve, notesFor, coachNotesFor, readRow, patchRow, norm, LINKS, COUNTS });
