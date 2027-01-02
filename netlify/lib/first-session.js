/**
 * first-session.js — a challenger's first PT session, read from GoTeamUp (Ash, 2 Jan 2027).
 *
 * For everyone on the roster who hasn't started: their first Bodysculpt PT booking since they joined
 * this challenge becomes their first session date, and once GoTeamUp says they attended it, their six
 * weeks start from that day, as if a coach had pressed "They came". Runs with the hourly bookings look
 * (attendance-sync-background.js), so always before the 8am emails.
 *
 * A date a coach typed is never changed: the tracker shows both and asks. `bookedTu` on the card means
 * the date came from here, so it may follow a moved booking or be cleared when it's cancelled.
 *
 * LIVE below is the switch. Off, nothing on the roster changes: the 'first-sessions' row says who would
 * change and which emails would follow. Emails matter here: challenge-tick.js counts from the booked
 * date once it has passed, and from the start date after that.
 *
 * Row 'first-sessions': { at, live, people:{ id:{ tid, day, attended } }, dry:[...], errors } (ids, no names).
 */
const { editRow } = require('./rows');
const { ukMidnight } = require('./free-weeks');
const LIVE = false;
const ROW = 'first-sessions', DAY = 86400000;
const PT = /^body\s*sculpt pt\b/i, NOT_PT = /intro|review|online|consult|assessment/i;
const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
/* Midnight in Warrington on the day something happens, the way the tracker stores dates. */
function ukDay(at) { const [y, m, d] = new Date(at).toLocaleDateString('en-CA', { timeZone: 'Europe/London' }).split('-').map(Number); return ukMidnight(y, m, d); }
/* When they joined this challenge: it's in the card's id. Null if it isn't, and then nobody guesses. */
const joinedAt = (m) => { const x = /^(?:op|m)(\d{13})/.exec(String((m && m.id) || '')); return x ? ukDay(Number(x[1])) : null; };
const introDone = (m) => (m.completed || []).includes('intro');
const waiting = (m) => !!m && !(m.firstSessionDone && m.day0) && !m.outcome && !m.left && !m.pausedAt;

/* GoTeamUp's rows -> their PT sessions since they joined, soonest first. Pure. */
function ptSessions(rows, since) {
  return (rows || []).filter((a) => a && a.event && a.event.starts_at && Date.parse(a.event.starts_at) >= since)
    .filter((a) => { const t = (a.event.offering_type && a.event.offering_type.name) || ''; return PT.test(t) && !NOT_PT.test(t); })
    .map((a) => ({ day: ukDay(a.event.starts_at), status: a.status })).sort((a, b) => a.day - b.day);
}
/* What to do about one person. `list` is ptSessions(), read without a problem. Pure.
   { day, attended, kind, patch }: kind 'start' | 'date' | 'moved' | 'cancelled' | 'missed' | 'differs' | 'same' | 'none'. */
function decide(m, list, now) {
  if (!waiting(m)) return null;
  const today = ukDay(now), came = list.find((s) => s.status === 'attended'), booked = list.filter((s) => s.status === 'registered');
  const next = came || booked.find((s) => s.day >= today) || booked[booked.length - 1];      // one that's been but isn't ticked off yet still stands
  const typed = !!m.booked && !m.bookedTu;
  if (!next) {
    if (typed || !m.booked) return { kind: 'none' };
    const was = list.filter((s) => s.day === m.booked).pop();
    return { kind: was && was.status === 'no_show' ? 'missed' : 'cancelled', patch: { booked: null, bookedTu: false, bookedGone: m.booked, bookedGoneWhy: was && was.status === 'no_show' ? 'missed' : 'cancelled' } };
  }
  const out = { day: next.day, attended: !!came };
  if (typed && m.booked !== next.day) return { ...out, kind: 'differs' };
  const date = m.booked === next.day ? {} : { booked: next.day, bookedTu: true, bookedGone: null, bookedGoneWhy: null };
  // not before the intro is ticked (their first emails go on that), nor after a coach has reset the start
  if (came && introDone(m) && !m.startUndone) return { ...out, kind: 'start', patch: { ...date, firstSessionDone: true, day0: next.day } };
  return date.booked ? { ...out, kind: m.booked ? 'moved' : 'date', patch: date } : { ...out, kind: 'same' };
}
/* Exact email first, then full name, and only if exactly one person has it. Throws if GoTeamUp doesn't answer. */
async function findCustomer(m, tu) {
  const ask = async (q) => (await tu(`customers?query=${encodeURIComponent(q)}&page_size=100&fields=id,email,first_name,last_name`)).results || [];
  const one = (l) => (l.length === 1 ? String(l[0].id) : null);
  if (norm(m.email)) { const l = (await ask(norm(m.email))).filter((c) => norm(c.email) === norm(m.email)); if (l.length) return one(l); }
  return norm(m.name).includes(' ') ? one((await ask(norm(m.name))).filter((c) => norm(`${c.first_name || ''} ${c.last_name || ''}`) === norm(m.name))) : null;
}
/* Everything the 8am job would do for this card over the next week, a day at a time. Nothing is sent. */
function emailsAhead(m, tags, now, { plan, today0, fromMs }) {
  let have = tags.slice(); const out = [], first = new Date(now).getUTCHours() < 8 ? 0 : 1;
  for (let d = first; d < first + 7; d++) {
    const t0 = today0(new Date(now)) + d * DAY, p = plan(m, have, t0, fromMs); if (p.skip) continue;
    const go = [...p.add, ...p.guides.map((g) => g.tag), ...p.weekly.map((g) => g.tag)];
    if (go.length) out.push({ on: new Date(t0).toISOString().slice(0, 10), go });
    have = have.filter((t) => !p.remove.includes(t)).concat(go);
  }
  return out;
}

/* tu, tuAll: the caller's GoTeamUp calls. tick: challenge-tick.js, asked only for a dry run. */
async function run({ tu, tuAll, tick, live = LIVE, now = Date.now() }) {
  let roster = [], seen = {};
  await editRow('roster', (v) => { roster = Array.isArray(v) ? v : []; return undefined; });      // read only
  await editRow(ROW, (v) => { seen = (v && v.people) || {}; return undefined; });
  const people = {}, lists = {}, dry = []; let errors = 0;
  for (const m of roster.filter(waiting)) {
    const since = joinedAt(m); if (since === null) continue;
    try {
      const tid = (seen[m.id] && seen[m.id].tid) || await findCustomer(m, tu);
      if (!tid) continue;
      const rows = await tuAll(`attendances?customer=${tid}&event_starts_at_gte=${new Date(since).toISOString()}&event_starts_at_lte=${new Date(now + 60 * DAY).toISOString()}`
        + '&expand=event,event.offering_type&fields=status,event.starts_at,event.offering_type.name&page_size=100&sort=event_starts_at');
      lists[m.id] = ptSessions(rows, since);
      const d = decide(m, lists[m.id], now);
      people[m.id] = { tid, ...(d.day ? { day: d.day, attended: d.attended } : {}) };
      if (!live && d.patch) {
        const c = m.email ? await tick.findContact(m.email) : null, o = { plan: tick.plan, today0: tick.today0, fromMs: process.env.CHALLENGE_FROM ? Date.parse(process.env.CHALLENGE_FROM + 'T00:00:00Z') : null };
        const tags = ((c && c.tags) || []).map(norm);
        dry.push({ id: m.id, kind: d.kind, was: m.booked || null, day: d.day || null, inGhl: !!c, emailsNow: emailsAhead(m, tags, now, o), emailsAfter: emailsAhead({ ...m, ...d.patch }, tags, now, o) });
      } else if (!live && d.kind === 'differs') dry.push({ id: m.id, kind: d.kind, was: m.booked, day: d.day, attended: d.attended });
    } catch (e) { errors++; if (seen[m.id]) people[m.id] = seen[m.id]; console.log('FIRST SESSION not read for one person: ' + e.message); }
  }
  let changed = [];
  if (live && Object.keys(lists).length) await editRow('roster', (v) => {
    changed = []; if (!Array.isArray(v)) return undefined;
    const next = v.map((m) => { const d = m && lists[m.id] && decide(m, lists[m.id], now); if (!d || !d.patch) return m; changed.push(d.kind); return { ...m, ...d.patch }; });      // decided again on the card as it is now
    return changed.length ? next : undefined;
  });
  await editRow(ROW, () => ({ at: new Date(now).toISOString(), live, people, errors, ...(live ? {} : { dry }) }));
  console.log(`FIRST SESSIONS ${live ? 'live' : 'dry run'}: ${Object.keys(people).length} looked up, ${live ? changed.length + ' changed' : dry.length + ' would change or differ'}, ${errors} not read`);
  return { people, dry, changed, errors };
}
module.exports = { LIVE, run, decide, ptSessions, findCustomer, emailsAhead, joinedAt, ukDay };
