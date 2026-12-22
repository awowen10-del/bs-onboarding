/**
 * shift.js — the post-session checklist, for signed-in coaches only.
 * POST { action:'home' }                      what this coach still owes; Ash also sees everyone's missed ones
 *      { action:'open', id }                  the questions and who was in, or the finished checklist
 *      { action:'save', id, token, answers, notes }
 *      { action:'list' }                      every past checklist and follow-up
 *      { action:'followup', id, nid, done }
 */
const S = require('../lib/shifts');
const { coachFrom } = require('../lib/coach');
const { postSlack } = require('../lib/shift-deliver');
const SYNC_AFTER = 20 * 60000;

const head = (s, now) => ({ id: s.id, day: s.day, part: s.part, coaches: s.coaches, sessions: s.sessions, startsAt: s.startsAt, endsAt: s.endsAt, late: S.isLate(s, now), done: s.done && { by: s.done.by, at: s.done.at } });
/* Emails and ids stay on the server. */
const full = (s, now) => ({ ...head(s, now), answers: s.answers, slack: !!s.slackAt,
  notes: (s.notes || []).map(({ nid, q, name, group, here, text, follow, who, followDone, ghl }) => ({ nid, q, name, group, here, text, follow, who, followDone, ghl })) });

async function act(b, coach, now) {
  if (b.action === 'home') {
    const sync = await S.oneShift('_sync');
    if (!sync || now - sync.at > SYNC_AFTER) await S.syncShifts(now).catch((e) => console.log('SHIFT sync: ' + e.message));
    const all = (await S.allShifts(40)), open = all.filter((s) => S.isAsked(s, now)).sort((x, y) => x.id.localeCompare(y.id));
    return { mine: open.filter((s) => s.coaches.includes(coach.name)).map((s) => head(s, now)),
      missed: coach.role === 'owner' ? open.filter((s) => S.isLate(s, now) && !s.coaches.includes(coach.name)).map((s) => head(s, now)) : [] };
  }
  if (b.action === 'list') {
    const all = (await S.allShifts(120)).filter((s) => s.done || S.isAsked(s, now));
    return { shifts: all.map((s) => (s.done ? full(s, now) : head(s, now))), items: S.ITEMS, groups: S.GROUPS };
  }
  if (b.id === 'practice') {
    // for Ash only, and nothing here is saved, posted or sent
    if (coach.role !== 'owner') throw S.fail(403, 'Only Ash can practise.');
    const { shift, from } = S.practiceShift(coach.name, now), [{ people, live }, team] = await Promise.all([S.peopleFor(shift, from), S.team()]);
    if (b.action === 'open') return { shift: { ...head(shift, now), practice: true }, items: S.itemsFor(shift.day), groups: S.GROUPS, team, live, people: people.map(({ pid, name, group, here }) => ({ pid, name, group, here })) };
    if (b.action !== 'save') throw S.fail(400, 'Unknown action');
    const s = { ...shift, ...S.readForm(b, shift, people, team, coach.name), done: { by: coach.name, at: now } };
    return { practice: true, shift: full(s, now), slackPost: S.slackPost(s).blocks.map((x) => (x.text ? x.text.text : x.elements ? x.elements[0].text : '')).filter(Boolean) };
  }
  if (typeof b.id !== 'string' || !/^20\d\d-\d\d-\d\d-(early|late)$/.test(b.id)) throw S.fail(400, 'Which shift?');
  const shift = await S.oneShift(b.id);
  if (!shift) throw S.fail(404, "That shift isn't on the tracker.");
  if (b.action === 'open') {
    if (shift.done) return { shift: full(shift, now), items: S.itemsFor(shift.day), groups: S.GROUPS };
    const [{ people, live }, team] = await Promise.all([S.peopleFor(shift), S.team()]);
    return { shift: head(shift, now), items: S.itemsFor(shift.day), groups: S.GROUPS, team, live,
      people: people.map(({ pid, name, group, here }) => ({ pid, name, group, here })) };
  }
  if (b.action === 'save') {
    const token = String(b.token || '').slice(0, 60);
    const mine = (v) => v.done && token && v.done.token === token;          // the answer got lost on the way back: it did save
    if (shift.done && !mine(shift)) throw S.fail(409, `${shift.done.by} has already done this one.`);
    if (!shift.done) {
      const [{ people }, team] = await Promise.all([S.peopleFor(shift), S.team()]);
      const form = S.readForm(b, shift, people, team, coach.name);
      await S.editShift(b.id, (v) => {
        if (v.done) { if (mine(v)) return undefined; throw S.fail(409, `${v.done.by} has already done this one.`); }
        return { ...v, ...form, done: { by: coach.name, at: now, token }, lock: now };
      });
      try { await postSlack(b.id); } catch (e) { console.log('SHIFT slack: ' + e.message); }
      await S.editShift(b.id, (v) => ({ ...v, lock: 0 }));
      // the clients' notes take a few seconds each: hand them over and let the coach go home
      if (S.env('URL')) await fetch(S.env('URL') + '/.netlify/functions/shift-watch-background', { method: 'POST', headers: { 'x-webhook-secret': S.env('WEBHOOK_SECRET') }, body: JSON.stringify({ id: b.id }) }).catch((e) => console.log('SHIFT hand-over: ' + e.message));
    }
    return { shift: full(await S.oneShift(b.id), now) };
  }
  if (b.action === 'followup') {
    let found = false;
    const v = await S.editShift(b.id, (x) => ({ ...x, notes: (x.notes || []).map((n) => (n.nid === b.nid && n.follow ? (found = true, { ...n, followDone: b.done ? { by: coach.name, at: now } : null }) : n)) }));
    if (!found) throw S.fail(404, "That follow-up isn't there any more.");
    return { shift: full(v, now) };
  }
  throw S.fail(400, 'Unknown action');
}

exports.handler = async (event) => {
  const out = (statusCode, o) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(o) });
  if (event.httpMethod !== 'POST') return out(405, { error: 'POST only' });
  try {
    const coach = await coachFrom(event);
    if (!coach) return out(401, { error: 'Please sign in again.' });
    let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { throw S.fail(400, 'Bad request'); }
    return out(200, await act(b || {}, coach, Date.now()));
  } catch (e) {
    if (e.status) return out(e.status, { error: e.message });
    console.log('SHIFT ERROR ' + e.message);
    return out(502, { error: "Couldn't reach the checklist just now. Try again in a minute." });
  }
};
