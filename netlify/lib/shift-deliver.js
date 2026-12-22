/* After a checklist is saved: Slack, then each client's notes in GHL, then the check-in cards.
   Every part is ticked off on the checklist as it's done, so a second go only does what's left. */
const S = require('./shifts');
const { editRow } = require('./rows');
const notes = require('../functions/client-notes');
const LINKS = notes.LINKS, COUNTS = notes.COUNTS;
const left = (s) => !!s.done && (!s.slackAt || s.notes.some((n) => n.name && !n.ghl));

async function postSlack(id) {
  const s = await S.oneShift(id);
  if (!s || !s.done || s.slackAt) return;
  await S.slackSend('SLACK_WEBHOOK_URL', S.slackPost(s));
  await S.editShift(id, (v) => ({ ...v, slackAt: Date.now() }));
}
const markNote = (id, nid, ghl) => S.editShift(id, (v) => ({ ...v, notes: v.notes.map((n) => (n.nid === nid ? { ...n, ghl } : n)) }));

/* On Dan's card straight away; tomorrow's brief reads the checklist itself. */
async function onCheckInCards(s) {
  const mine = s.notes.filter((n) => n.group === 'six' && String(n.pid || '').startsWith('r:'));
  if (!mine.length) return;
  await editRow('checkin-briefs', (v) => {
    if (!v || !v.briefs) return undefined;
    let hit = false; const briefs = { ...v.briefs };
    for (const n of mine) {
      const b = briefs[n.id]; if (!b) continue;
      const line = { day: s.day, coach: s.done.by, text: S.noteText(n), full: true, check: false };
      const has = (l) => (l || []).some((x) => x.day === line.day && x.text === line.text);
      if (b.current && s.day >= b.current.period.from) { if (!has(b.current.slack)) { briefs[n.id] = { ...b, current: { ...b.current, slack: [line, ...(b.current.slack || [])] } }; hit = true; } }
      else if (b.period && s.day >= b.period.from && s.day <= b.period.to && !has(b.slack)) { briefs[n.id] = { ...b, slack: [line, ...(b.slack || [])] }; hit = true; }
    }
    return hit ? { ...v, briefs } : undefined;
  });
}

async function deliver(id, now = Date.now()) {
  // one at a time: the save and the hourly check must not both post
  let mine = false;
  await S.editShift(id, (v) => { mine = false; if (!v || !left(v) || (v.lock && now - v.lock < S.LOCK_FOR)) return undefined; mine = true; return { ...v, lock: now }; });
  if (!mine) return { skipped: true };
  const out = { saved: 0, unmatched: 0, errors: [] };
  try {
    await postSlack(id).catch((e) => out.errors.push(e.message));
    const s = await S.oneShift(id), links = await notes.readRow(LINKS);
    for (const n of s.notes.filter((x) => x.name && !x.ghl)) {
      try {
        const { contact } = await notes.resolve({ id: n.id, name: n.name, email: n.email, ghlId: n.ghlId }, links);
        if (!contact) { await markNote(id, n.nid, 'none'); out.unmatched++; continue; }
        const text = S.noteText(n), when = S.writtenFor(s), had = await notes.notesFor(contact.id);
        const there = had.some((x) => x.text === text && x.written === when);      // a go that saved it but couldn't say so
        if (!there) await notes.addNote(contact.id, notes.signed(text, 'Training', s.done.by, when));
        await markNote(id, n.nid, 'saved'); out.saved++;
        await notes.patchRow(COUNTS, { [n.id]: had.length + (there ? 0 : 1) }).catch(() => {});
      } catch (e) { out.errors.push(`${n.nid}: ${e.message}`); }
    }
    await onCheckInCards(s).catch((e) => out.errors.push('cards: ' + e.message));
  } finally { await S.editShift(id, (v) => ({ ...v, lock: 0 })); }
  if (out.errors.length) console.log('SHIFT-DELIVER ' + id + ' ' + out.errors.join(' | ').slice(0, 600));
  return out;
}
module.exports = { deliver, postSlack, left };
