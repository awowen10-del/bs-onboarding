// One-off: copies the notes written in the tracker onto the same people in GHL.
//   node db/move-notes.mjs          shows what it would do, changes nothing
//   node db/move-notes.mjs --go     does it
// Run it after the new page is live and BEFORE 2-lock-tracker.sql (it uses the page's own key).
// Nothing is deleted: the originals stay in the tracker's data, and 'notes-moved' says what went,
// so it can be run again safely. Anyone it can't match keeps their note on show in the tracker.
import fs from 'fs'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const go = process.argv.includes('--go'), root = new URL('..', import.meta.url).pathname;
const html = fs.readFileSync(root + 'index.html', 'utf8');
const envFile = Object.fromEntries(fs.readFileSync(os.homedir() + '/Documents/Claude/Projects/ghl-mcp-server/.env', 'utf8').split('\n')
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
Object.assign(process.env, { GHL_TOKEN: envFile.GHL_API_KEY, GHL_LOCATION_ID: envFile.GHL_LOCATION_ID,
  SUPABASE_URL: html.match(/SUPABASE_URL:\s*"([^"]+)"/)[1], SUPABASE_SERVICE_KEY: html.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/)[1] });
const fn = require('../netlify/functions/client-notes.js');
const arr = (x) => (Array.isArray(x) ? x : []);
// must match notesText() in index.html, which decides whether a note still shows as "older"
const seen = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const [roster, retention, memberNotes, moved0, links] = await Promise.all(['roster', 'retention', 'member-notes', 'notes-moved', fn.LINKS].map(fn.readRow));
const moved = { people: moved0.people || {}, notes: moved0.notes || {} };
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const jobs = [];
for (const m of [...arr(roster), ...arr(retention)]) {
  const t = seen(m.notes); if (!t || moved.people[m.id] === t) continue;
  const twin = jobs.find((j) => j.people && j.text0 === t && j.people.includes(m.fromChallenger));
  if (twin) { twin.people.push(m.id); continue; }             // handed over with the same note: one copy
  jobs.push({ person: { id: m.id, from: m.fromChallenger, name: m.name, email: m.email }, people: [m.id], text0: t, body: fn.signed(fn.plain(m.notes), 'General', 'the team', 'before ' + day(Date.now())) });
}
for (const [id, list] of Object.entries(memberNotes)) for (const n of arr(list)) {
  if (/^Checked in/i.test(n.text || '') || !n.text || moved.notes[n.id]) continue;
  jobs.push({ person: { id, ghlId: id, name: '' }, note: n.id, body: fn.signed(n.text, n.type === 'attendance' ? 'Attendance' : 'Training', n.by || 'the team', day(n.at)) });
}
let ok = 0; const missed = [], how = {};
for (const j of jobs) {
  const r = await fn.resolve(j.person, links);
  if (!r.contact) { missed.push(j.person.name + ' (' + r.how + ')'); continue; }
  how[r.how] = (how[r.how] || 0) + 1;
  if (go) {
    const have = await fetch(`https://services.leadconnectorhq.com/contacts/${r.contact.id}/notes`, { headers: H() }).then((x) => x.json());
    if (!(have.notes || []).some((n) => (n.bodyText || n.body || '').trim() === j.body.trim())) {
      const x = await fetch(`https://services.leadconnectorhq.com/contacts/${r.contact.id}/notes`, { method: 'POST', headers: H(), body: JSON.stringify({ body: j.body }) });
      if (!x.ok) { missed.push(j.person.name + ' (GHL ' + x.status + ')'); continue; }
    }
    if (j.people) j.people.forEach((id) => { moved.people[id] = j.text0; }); else moved.notes[j.note] = 1;
    await fn.patchRow('notes-moved', moved);
  }
  ok++;
}
function H() { return { Authorization: 'Bearer ' + process.env.GHL_TOKEN, Version: '2021-07-28', 'Content-Type': 'application/json' }; }
console.log(`${jobs.length} notes to copy. ${ok} ${go ? 'copied' : 'would copy'}, matched by`, how, `\nNot matched, left in the tracker: ${missed.length ? missed.join(', ') : 'none'}`);
