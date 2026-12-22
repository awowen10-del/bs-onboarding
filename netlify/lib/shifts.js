/**
 * shifts.js — the coaches' post-session checklist.
 *
 * GoTeamUp says who coached what. Each morning's or evening's sessions are one shift with one
 * checklist, whoever was on it; either coach can do it. Checklists are kept in their own private
 * table (db/3-shift-checklists.sql), one row a shift: '2026-12-23-late'.
 *
 * The questions are written once, here. The page draws whatever this says.
 * ENV: TEAMUP_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_KEY, GHL_TOKEN, WEBHOOK_SECRET,
 *      SLACK_WEBHOOK_URL (the team channel), SLACK_ASH_WEBHOOK_URL (a private message to Ash)
 */
const { editRow, headers } = require('./rows');
const env = (k) => String(process.env[k] || '').trim();
const TABLE = 'shift_checklists', TU = 'https://goteamup.com/api/v2', PROVIDER = '1653275';
const HOUR = 3600000, DAY = 24 * HOUR;
const FIRST_DAY = env('SHIFTS_FROM') || '2026-12-23';        // nothing before this is asked for
const LATE_AFTER = DAY, SHOW_FOR = 7 * DAY, LOCK_FOR = 10 * 60000;
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const GROUPS = { six: '6 week trialist', new90: 'First 90 days', member: 'Member', other: 'Not on the tracker yet' };
const ITEMS = [
  { id: 'ticked', type: 'check', label: 'Everyone ticked off their session' },
  { id: 'wow', type: 'people', label: 'Any WOW moments to capitalise on?', hint: 'New job, promotion, birthday, milestone', ask: "What's the moment, and how do we act on it?", prefix: 'WOW moment: ' },
  { id: 'six', type: 'people', group: 'six', label: 'Any 6 week trialist updates?', missed: true, ask: "How's it going?" },
  { id: 'new90', type: 'people', group: 'new90', label: 'Any updates on people in their first 90 days?', missed: true, ask: "What's the update?" },
  { id: 'member', type: 'people', group: 'member', label: 'Any member updates?', ask: "What's the update?" },
  { id: 'other', type: 'text', label: 'Anything else from the session?', hint: 'How it went, or something for Ash or another coach', ask: 'What do we need to know?' },
  { id: 'trainerize', type: 'yesno', label: 'Is Trainerize up to date?', askOn: 'no', ask: "What's outstanding?" },
  { id: 'pass', type: 'text', inside: 'trainerize', label: 'Anything the next team needs updating on?', ask: 'What do they need to know?' },
  { id: 'onboarding', type: 'yesno', label: 'Onboarding checklist complete?', go: 'today', goText: "Open Today's moves" },
  { id: 'newmembers', type: 'check', when: 'firstMonday', label: "New members' engagement checked", hint: "Who's below their aim?", go: 'first90', goText: 'Open First 90 days' },
  { id: 'reset', type: 'check', label: 'Hoovered, gym reset' },
];
function itemsFor(day) {
  const d = new Date(day + 'T12:00:00Z'), monday = d.getUTCDay() === 1;
  return ITEMS.filter((i) => !i.when || (monday && (i.when === 'monday' || d.getUTCDate() <= 7)));
}

/* ---------- days and shifts (pure) ---------- */
const london = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};
const addDay = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const words = (day, o) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const shiftName = (s) => `${words(s.day, { weekday: 'long' })} ${s.part}`;
/* Classes people train in. Chats, intros and reviews are appointments, not a shift. */
const NOT_A_SESSION = /intro|review|workshop|quiz|goal setting|cold water|social|consult|assessment|\bchat\b|catch[- ]?up/i;
const isSession = (e) => !!e && e.status === 'active' && !e.is_appointment && !NOT_A_SESSION.test(e.name || '');
const shiftId = (ms) => { const l = london(ms); return `${l.day}-${l.hour < 12 ? 'early' : 'late'}`; };
/* GoTeamUp has full names; the tracker uses what everyone calls them. */
const CALLED = { ashley: 'Ash', gareth: 'Gaz', daniel: 'Dan' };
const calledName = (full) => { const f = String(full || '').trim().split(/\s+/)[0] || ''; return CALLED[f.toLowerCase()] || f; };
function shiftsFrom(events) {
  const by = {};
  for (const e of events || []) {
    if (!isSession(e)) continue;
    const at = Date.parse(e.starts_at), id = shiftId(at);
    const s = by[id] = by[id] || { id, day: id.slice(0, 10), part: id.slice(11), coaches: [], startsAt: at, endsAt: 0, sessions: 0 };
    s.sessions++; s.startsAt = Math.min(s.startsAt, at); s.endsAt = Math.max(s.endsAt, Date.parse(e.ends_at) || at + HOUR);
    for (const i of Array.isArray(e.instructors) ? e.instructors : []) { const n = calledName(i.name); if (n && !s.coaches.includes(n)) s.coaches.push(n); }
  }
  return Object.values(by).map((s) => ({ ...s, coaches: s.coaches.sort() })).sort((a, b) => a.id.localeCompare(b.id));
}
const isLate = (s, now = Date.now()) => !s.done && !s.cancelled && now > s.endsAt + LATE_AFTER;
const isAsked = (s, now = Date.now()) => !s.done && !s.cancelled && s.day >= FIRST_DAY && now < s.endsAt + SHOW_FOR;

/* ---------- who's who (pure) ---------- */
/* Same rules as the tracker's own screens: on the 6 weeks until a coach says stayed or left; first
   90 days is the first 13 weeks from the Monday after they joined. */
function firstNinety(since, day) {
  if (!since) return false;
  const d = new Date(since + 'T12:00:00Z'), dow = d.getUTCDay() || 7;
  if (dow !== 1) d.setUTCDate(d.getUTCDate() + 8 - dow);
  return Date.parse(day + 'T12:00:00Z') < d.getTime() + 13 * 7 * DAY;
}
function whoIsWho(roster, att, retention, day) {
  const stayed = (Array.isArray(retention) ? retention : []).filter((m) => m && m.id && !m.left);
  const card = (t) => stayed.find((m) => m.email && norm(m.email) === norm(t.email)) || stayed.find((m) => norm(m.name) === norm(t.name));
  const out = [], seen = new Set(), key = (x) => [x.email && 'e' + norm(x.email), x.name && 'n' + norm(x.name)].filter(Boolean);
  const add = (p) => { if (!p.name || key(p).some((k) => seen.has(k))) return; key(p).forEach((k) => seen.add(k)); out.push(p); };
  for (const m of Array.isArray(roster) ? roster : []) if (m && m.id && !m.outcome && !m.left) add({ pid: 'r:' + m.id, id: m.id, name: String(m.name || '').trim(), email: m.email || '', group: 'six' });
  for (const t of (att && att.members) || []) if (t && t.id) add({ pid: 'm:' + t.id, id: (card(t) || t).id, ghlId: t.id, tid: String(t.tid || ''), name: String(t.name || '').trim(), email: t.email || '', group: firstNinety(t.since, day) ? 'new90' : 'member' });
  // just stayed on: a member here before the attendance data knows them
  for (const m of stayed) add({ pid: 's:' + m.id, id: m.id, name: String(m.name || '').trim(), email: m.email || '', group: m.joined && firstNinety(london(m.joined).day, day) ? 'new90' : 'member' });
  return out;
}
const CAME = { attended: 'came', no_show: 'no show', late_cancelled: 'cancelled late' };
const customerName = (c) => String(c.name || [c.first_name, c.last_name].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
/* GoTeamUp decides who's on their 6 weeks: anyone whose 6 Week Challenge covers this day counts,
   whether or not they've been added to the tracker. The Challengers list still counts too. */
function withSixWeeks(people, packs, day) {
  const list = people.map((p) => ({ ...p }));
  for (const m of packs || []) {
    const c = m.customer;
    if (!c || typeof c !== 'object' || m.status !== 'active' || !(m.start_date <= day) || (m.expiration_date && m.expiration_date < day)) continue;
    const name = customerName(c), tid = String(c.id);
    let p = list.find((x) => x.tid === tid) || (c.email && list.find((x) => norm(x.email) === norm(c.email))) || list.find((x) => norm(x.name) === norm(name));
    if (!p) { if (!name) continue; p = { pid: 't:' + tid, id: 't' + tid, name, email: c.email || '' }; list.push(p); }
    p.group = 'six'; p.tid = p.tid || tid;
  }
  return list;
}
/* Put who was on the shift on top of everyone we know. */
function withAttendance(people, attendances, id) {
  const list = people.map((p) => ({ ...p }));
  for (const a of attendances || []) {
    const e = a.event, c = a.customer;
    if (!e || !c || typeof c !== 'object' || !isSession(e) || shiftId(Date.parse(e.starts_at)) !== id || /not_registered|^cancel|wait/.test(a.status || '')) continue;
    const name = customerName(c), tid = String(c.id);
    let p = list.find((x) => x.tid === tid) || (c.email && list.find((x) => norm(x.email) === norm(c.email))) || list.find((x) => norm(x.name) === norm(name));
    if (!p) { if (!name) continue; p = { pid: 't:' + tid, id: 't' + tid, tid, name, email: c.email || '', group: 'other' }; list.push(p); }
    const here = CAME[a.status] || 'booked';
    if (!p.here || here === 'came') p.here = here;          // came to one and missed another: they came
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- what a coach sends in (pure) ---------- */
const clean = (s, max) => String(s == null ? '' : s).replace(/\r/g, '').trim().slice(0, max);
function readForm(b, shift, people, team, coach) {
  const items = itemsFor(shift.day), A = (b && b.answers) || {}, answers = {}, notes = [];
  for (const it of items) {
    const a = A[it.id] || {};
    if (it.type === 'check') { answers[it.id] = { v: a.v === true }; continue; }
    if (a.v !== 'yes' && a.v !== 'no') throw fail(400, `Answer "${it.label}" first.`);
    answers[it.id] = { v: a.v };
    if (it.type !== 'people' && a.v === (it.askOn || 'yes') && it.ask) {
      const text = clean(a.text, 3000);
      if (!text) throw fail(400, `Fill in "${it.label}" first.`);
      answers[it.id].text = text;
      if (it.type === 'text' && a.follow) notes.push({ q: it.id, name: '', text, follow: true, who: team.includes(a.who) ? a.who : coach });
    }
  }
  const sent = Array.isArray(b && b.notes) ? b.notes.slice(0, 60) : [];
  for (const n of sent) {
    const it = items.find((i) => i.id === n.q && i.type === 'people');
    if (!it || answers[it.id].v !== 'yes') continue;
    const p = people.find((x) => x.pid === n.pid), text = clean(n.text, 3000);
    if (!p) throw fail(400, "One of the names isn't on the list any more. Pick them again.");
    if (!text) throw fail(400, `Write something about ${p.name} first.`);
    notes.push({ q: it.id, pid: p.pid, id: p.id, ghlId: p.ghlId || '', name: p.name, email: p.email, group: p.group, here: p.here || '', text, ...(n.follow ? { follow: true, who: team.includes(n.who) ? n.who : coach } : {}) });
  }
  for (const it of items) if (it.type === 'people' && answers[it.id].v === 'yes' && !notes.some((n) => n.q === it.id)) throw fail(400, `Add who, or switch "${it.label}" to No.`);
  return { answers, notes: notes.map((n, i) => ({ nid: 'n' + (i + 1), ...n })) };
}

/* ---------- words for Slack and GHL (pure) ---------- */
const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const quote = (s) => '\n> ' + s.replace(/\n/g, '\n> ');
const MARK = 'from the tracker';
function slackPost(s) {
  const at = new Date(s.done.at).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const blocks = [{ type: 'header', text: { type: 'plain_text', text: '✅ Post-Shift Checklist', emoji: true } },
    { type: 'context', elements: [{ type: 'mrkdwn', text: `*${safe(s.done.by)}*  •  ${at}, ${words(s.day, { weekday: 'long' })} - ${s.part === 'early' ? 'Early' : 'Late'}  •  ${MARK}` }] }, { type: 'divider' }];
  const put = (text) => { for (let t = text; t; t = t.slice(2900)) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: t.slice(0, 2900) } }); };
  for (const it of itemsFor(s.day)) {
    const a = s.answers[it.id] || {};
    if (it.type === 'check') { put(`${a.v ? '✅' : '⬜'}  *${it.label}*`); continue; }
    const good = it.type === 'yesno' ? a.v === 'yes' : true;
    let t = `${good ? '✅' : '❌'}  *${it.label}*  ${a.v === 'yes' ? 'Yes' : 'No'}`;
    if (a.text) t += quote(safe(a.text));
    const mine = s.notes.filter((n) => n.q === it.id);
    for (const n of mine) {
      if (n.name) t += quote(`*${safe(n.name)}*${n.here && n.here !== 'came' && n.here !== 'booked' ? ` (${n.here})` : ''}: ${safe(n.text)}`);
      if (n.follow) t += quote(`_Follow up: ${safe(n.who)}_`);
    }
    put(t);
  }
  return { text: `Post-shift checklist from ${s.done.by}`, blocks: blocks.slice(0, 50) };
}
const noteText = (n) => `${(ITEMS.find((i) => i.id === n.q) || {}).prefix || ''}${n.text}${n.follow ? `\nFollow up: ${n.who}` : ''}`;
const writtenFor = (s) => `${words(s.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '')}, ${s.part}`;
const both = (names) => names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0] || 'Nobody named on GoTeamUp';
const missedPost = (s) => `⏰ The ${shiftName(s)} checklist (${words(s.day, { day: 'numeric', month: 'short' })}) still isn't done, 24 hours after the last session. On shift: ${both(s.coaches)}.\nhttps://bodysculpt-onboarding.netlify.app/#shift-notes`;

/* ---------- reading and writing ---------- */
async function json(url, opts) {
  const r = await fetch(url, opts), t = await r.text();
  if (!r.ok) { const e = new Error(`${url.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`); e.upstream = r.status; throw e; }
  return t ? JSON.parse(t) : {};
}
let prefix = 'Bearer';
async function teamup(path, mode) {
  let out = [], url = `${TU}/${path}`;
  for (let page = 0; url && page < 12; page++) {
    let j;
    for (let i = 0; ; i++) {
      try { j = await json(url, { headers: { Accept: 'application/json', Authorization: `${prefix} ${env('TEAMUP_TOKEN')}`, 'Teamup-Provider-ID': PROVIDER, 'Teamup-Request-Mode': mode } }); break; }
      catch (e) {
        if (i >= 3) throw e;
        // with the wrong prefix GoTeamUp says 401, or 403 on the timetable
        if ((e.upstream === 401 || e.upstream === 403) && prefix === 'Bearer') { prefix = 'Token'; continue; }
        if (e.upstream === 429 || e.upstream >= 500) { await new Promise((r) => setTimeout(r, 800 * (i + 1))); continue; }
        throw e;
      }
    }
    out = out.concat(j.results || []); url = j.next || null;
  }
  return out;
}
const span = (from, to) => [`${addDay(from, -1)}T23:00:00Z`, `${to}T23:59:59Z`];      // an hour early: British Summer Time
const timetable = (from, to) => { const [a, b] = span(from, to); return teamup(`events?starts_at_gte=${a}&starts_at_lte=${b}&expand=instructors&page_size=100`, 'customer'); };   // provider mode refuses this one
const attendance = (day) => { const [a, b] = span(day, day); return teamup(`attendances?event_starts_at_gte=${a}&event_starts_at_lte=${b}&expand=event,customer&page_size=100`, 'provider'); };

const db = (table, q) => json(`${env('SUPABASE_URL')}/rest/v1/${table}?${q}`, { headers: headers() });
const mainRow = async (key) => { const r = await db('bodysculpt', `key=eq.${key}&select=value`); return r[0] && r[0].value; };
const allShifts = async (limit = 60) => (await db(TABLE, `key=like.20*&select=value&order=key.desc&limit=${limit}`)).map((r) => r.value);
const oneShift = async (id) => { const r = await db(TABLE, `key=eq.${encodeURIComponent(id)}&select=value`); return r[0] && r[0].value; };
const editShift = (id, change) => editRow(id, change, TABLE);
const team = async () => (await db('coaches', 'active=is.true&select=name&order=name')).map((c) => c.name);
async function sixWeekPacks() {
  const kinds = (await teamup('memberships?page_size=100', 'provider')).filter((m) => /\b(6|six)[ -]?week/i.test(m.name || ''));
  return (await Promise.all(kinds.map((m) => teamup(`customer_memberships?membership=${m.id}&status=active&expand=customer&page_size=100`, 'provider')))).flat();
}
/* Our own people train too. Anyone tagged `staff` in GHL is never offered as a client. */
async function staffList() {
  const { ghl, LOCATION } = require('../functions/client-notes');
  const r = await ghl('/contacts/search', 'POST', { locationId: LOCATION(), page: 1, pageLimit: 100, filters: [{ field: 'tags', operator: 'contains', value: ['staff'] }] });
  return (r.contacts || []).filter((c) => (c.tags || []).some((t) => norm(t) === 'staff'));
}
const isStaff = (staff, p) => staff.some((c) => (c.email && p.email && norm(c.email) === norm(p.email)) || norm([c.firstName, c.lastName].filter(Boolean).join(' ')) === norm(p.name));
async function peopleFor(shift, id = shift.id) {
  const [roster, att, retention, packs, staff, came] = await Promise.all([mainRow('roster'), mainRow('attendance-teamup'), mainRow('retention'), sixWeekPacks().catch((e) => { console.log('SHIFTS 6 weeks: ' + e.message); return []; }), staffList().catch((e) => { console.log('SHIFTS staff: ' + e.message); return []; }),
    attendance(shift.day).catch((e) => { console.log('SHIFTS who was in: ' + e.message); return null; })]);
  return { people: withAttendance(withSixWeeks(whoIsWho(roster, att, retention, shift.day), packs, shift.day), came || [], id).filter((p) => !isStaff(staff, p)), live: !!came };
}

/* A pretend shift for Ash to try the checklist with. It uses who was really in, and is never kept. */
function practiceShift(name, now = Date.now()) {
  const l = london(now), id = l.hour < 12 ? addDay(l.day, -1) + '-late' : l.day + '-early';
  return { shift: { id: 'practice', day: id.slice(0, 10), part: id.slice(11), coaches: [name], sessions: 0, startsAt: now, endsAt: now }, from: id };
}

/* Bring the last couple of days' shifts in from GoTeamUp. A done one is never touched. */
async function syncShifts(now = Date.now()) {
  const today = london(now).day, from = [addDay(today, -2), FIRST_DAY].sort().at(-1);
  if (from > today) return [];
  const got = shiftsFrom(await timetable(from, today)).filter((s) => s.day >= from && s.day <= today);
  const have = (await allShifts(20)).filter((s) => s.day >= from && s.day <= today);
  const facts = (s) => JSON.stringify([s.coaches, s.startsAt, s.endsAt, s.sessions, !!s.cancelled]);
  for (const s of got) {
    const h = have.find((x) => x.id === s.id);
    if (h && (h.done || facts(h) === facts(s))) continue;
    await editShift(s.id, (v) => (v && v.done ? undefined : { ...(v || {}), ...s, cancelled: false }));
  }
  for (const h of have) if (!h.done && !h.cancelled && !got.some((s) => s.id === h.id)) await editShift(h.id, (v) => (v.done ? undefined : { ...v, cancelled: true }));
  await editShift('_sync', () => ({ at: now }));
  return got;
}
async function slackSend(which, body) {
  const url = env(which);
  if (!url) throw new Error(which + ' is not set');
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Slack ' + r.status + ' ' + (await r.text()).slice(0, 120));
}

module.exports = { practiceShift, ITEMS, GROUPS, TABLE, MARK, FIRST_DAY, LOCK_FOR, itemsFor, shiftsFrom, whoIsWho, withAttendance, firstNinety, readForm, slackPost, noteText, writtenFor, missedPost, shiftName,
  isLate, isAsked, london, addDay, fail, env, allShifts, oneShift, editShift, team, peopleFor, syncShifts, slackSend };
