// A challenger's first PT session from GoTeamUp (Ash, 2 Jan 2027). It sets off real emails, so what
// matters most is what it must never do: guess who somebody is, touch a date a coach typed, or act
// on an answer it didn't get.
const assert = require("assert");
process.env.TZ = "Europe/London";
const F = require("../netlify/lib/first-session"), tick = require("../netlify/functions/challenge-tick.js");
const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const D = 864e5, NOW = Date.parse("2027-01-11T10:20:00Z"), day = (s) => F.ukDay(s + "T12:00:00Z");
const row = (d, status = "registered", type = "Bodysculpt PT", h = "18") => ({ status, event: { starts_at: `${d}T${h}:00:00Z`, offering_type: { name: type } } });
const M = (more) => ({ id: "op" + Date.parse("2027-01-08T09:00:00Z") + "abcd", name: "Nina Newstart", email: "n@x.test", completed: ["intro"], booked: null, day0: null, firstSessionDone: false, outcome: null, ...more });
const go = (m, rows) => F.decide(m, F.ptSessions(rows, F.joinedAt(m)), NOW), after = (m, rows) => ({ ...m, ...go(m, rows).patch });

// PT only, and only since they joined this time
assert.deepEqual(F.ptSessions([row("2026-06-01", "attended"), row("2027-01-09", "attended", "Intro Session"), row("2027-01-09", "registered", "One-to-One Review"), row("2027-01-10", "attended", "BUILD"), row("2027-01-10", "attended", "Online PT"), row("2027-01-12"), row("2027-01-11", "registered", "BodySculpt PT 2")], F.joinedAt(M())).map((s) => s.day), [day("2027-01-11"), day("2027-01-12")]);
assert.equal(F.joinedAt({ id: "c1" }), null, "no joining day on the card: nobody guesses");
// booked, moved, cancelled, missed
let m = after(M(), [row("2027-01-12")]); assert.deepEqual([m.booked, m.bookedTu, m.firstSessionDone], [day("2027-01-12"), true, false]); assert.equal(go(m, [row("2027-01-12")]).kind, "same");
m = after(m, [row("2027-01-12", "late_cancelled"), row("2027-01-14")]); assert.equal(m.booked, day("2027-01-14"), "the booking moved, so the date did");
assert.deepEqual([go(m, []).kind, after(m, []).booked, after(m, []).bookedGone], ["cancelled", null, day("2027-01-14")]);
assert.equal(go({ ...m, booked: day("2027-01-09") }, [row("2027-01-09", "no_show")]).kind, "missed", "a no-show clears it too: a date that's passed sends emails");
assert.ok(!go({ ...m, booked: day("2027-01-10") }, [row("2027-01-10")]).patch, "been, but not ticked off yet: it stands");
assert.ok(!go(m, [row("2027-01-13", "not_registered"), row("2027-01-14")]).patch, "a waiting list place isn't a first session");
// a typed date is never touched
const T = M({ booked: day("2027-01-13") });
for (const rows of [[], [row("2027-01-12")], [row("2027-01-10", "attended")]]) assert.ok(!go(T, rows).patch); assert.equal(go(T, [row("2027-01-12")]).kind, "differs");
assert.deepEqual(go(M({ booked: day("2027-01-10") }), [row("2027-01-10", "attended")]).patch, { firstSessionDone: true, day0: day("2027-01-10") }, "the same day as typed: it can start");
// attended: the same as They came, from that session's date, and nothing about their free weeks changes
m = after(M({ sixStart: day("2027-01-18") }), [row("2027-01-09", "attended"), row("2027-01-12")]); assert.deepEqual([m.day0, m.booked, m.firstSessionDone, m.sixStart], [day("2027-01-09"), day("2027-01-09"), true, day("2027-01-18")]);
assert.ok(!after(M({ completed: [] }), [row("2027-01-09", "attended")]).firstSessionDone, "not before the intro is ticked");
assert.ok(!after(M({ startUndone: true }), [row("2027-01-09", "attended")]).firstSessionDone, "a coach reset it: not started again behind their back");
for (const x of [{ outcome: "left" }, { outcome: "stayed" }, { firstSessionDone: true, day0: 1 }, { pausedAt: 1 }]) assert.equal(go(M(x), [row("2027-01-12")]), null);

(async () => {
  // who is who: email first, a name only when one person has it
  const people = [{ id: 1, email: "N@x.test", first_name: "N", last_name: "N" }, { id: 2, email: "a@x", first_name: "Jo", last_name: "Smith" }, { id: 3, email: "b@x", first_name: "Jo", last_name: "Smith" }, { id: 4, email: "z@x", first_name: "Una", last_name: "Nique" }];
  const tu = async () => ({ results: people });
  assert.equal(await F.findCustomer(M(), tu), "1"); assert.equal(await F.findCustomer(M({ name: "Jo Smith", email: "c@x" }), tu), null); assert.equal(await F.findCustomer(M({ name: "una nique", email: "" }), tu), "4");
  await assert.rejects(F.findCustomer(M(), async () => { throw new Error("down"); }));

  // the emails a change would set off, from the morning job's own rules
  const o = { plan: tick.plan, today0: tick.today0, fromMs: null }, base = ["6wc day 0", ...["welcome", "nutracheck", "myfitnesspal"].map((g) => "6wc guide " + g)];
  assert.ok(!F.emailsAhead(M(), base, NOW, o).some((d) => d.go.some((t) => /^6wc day/.test(t))), "no date: no day 2 email");
  assert.ok(F.emailsAhead(M({ booked: day("2027-01-10") }), base, NOW, o).some((d) => d.go.includes("6wc day 2")), "a date alone is enough to send it");

  // a run: switched off it writes nobody, switched on it writes only what it should, and a failure writes nothing
  Object.assign(process.env, { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_KEY: "k" }); const log = console.log, old = global.fetch; console.log = () => {};
  const db = { roster: { value: [M(), { ...T, id: T.id + "t" }, { id: "m1", name: "Else" }], updated_at: "2027-01-01T00:00:00Z" } }, wrote = [];
  global.fetch = async (u, q = {}) => { const k = /key=eq\.([a-z-]+)/.exec(u); if (q.method) { const b = JSON.parse(q.body), key = k ? k[1] : b.key; wrote.push(key); db[key] = { value: b.value, updated_at: b.updated_at }; return { ok: true, status: 200, json: async () => [{ key }] }; } return { ok: true, json: async () => (db[k[1]] ? [db[k[1]]] : []) }; };
  const fake = { ...tick, findContact: async () => ({ tags: base }) }, run = (more) => F.run({ tu: async () => ({ results: [people[0]] }), tuAll: async () => [row("2027-01-12")], tick: fake, now: NOW, ...more });
  assert.equal(F.LIVE, false, "off until Ash has seen the dry run");
  const r = await run({}); assert.deepEqual([r.dry.map((x) => x.kind), wrote], [["date", "differs"], ["first-sessions"]]); assert.ok(!JSON.stringify(db["first-sessions"]).includes("Nina"), "no names in the report");
  wrote.length = 0; await run({ live: true, tuAll: async () => { throw new Error("down"); } }); assert.deepEqual(wrote, ["first-sessions"]); assert.equal(db.roster.value[0].booked, null);
  await run({ live: true }); assert.deepEqual(db.roster.value.map((x) => x.booked), [day("2027-01-12"), T.booked, undefined]);
  await run({ live: true, tuAll: async () => [] }); assert.equal(db.roster.value[0].booked, null, "cancelled");
  global.fetch = old; console.log = log;

  // on the tracker: both dates, and the coach chooses
  const c1 = { id: "a", name: "Ann Archer", coach: "Dan", day0: null, firstSessionDone: false, completed: ["intro"], missed: [], doneMeta: {}, checks: {}, outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, booked: daysFromToday(2) };
  const app = async (f, more) => { const a = boot({ cloud: { rows: { roster: [{ ...c1, ...more }], retention: [], seeded: true, "member-notes": {}, "first-sessions": { live: true, people: { a: f } } }, auth: { session: { access_token: "t", user: { email: "dan@x" } } } } }); await settle(60); return a; };
  let a = await app({ day: daysFromToday(4) }); assert.ok(/GoTeamUp says/.test(a.html("todayList")) && /firstUse\('a',true\)/.test(a.html("todayList")));
  a.ctx.firstUse("a", false); a.releaseNow(); assert.ok(a.find("a").booked === daysFromToday(2) && !/GoTeamUp says/.test(a.html("todayList")), "kept, and not asked again");
  a = await app({ day: daysFromToday(4) }); a.ctx.firstUse("a", true); assert.equal(a.find("a").booked, daysFromToday(4)); a.ctx.toastUndoGo(); assert.equal(a.find("a").booked, daysFromToday(2));
  a = await app({ day: daysFromToday(-1), attended: true }); a.ctx.firstUse("a", true); assert.deepEqual([a.find("a").day0, a.find("a").firstSessionDone], [daysFromToday(-1), true]);
  a = await app({}, { booked: null, bookedGone: daysFromToday(3), bookedGoneWhy: "cancelled" }); assert.ok(/They cancelled .*Ask for a new date/.test(a.html("todayList"))); assert.ok(/They came, start their 6 weeks/.test(a.html("todayList")), "They came is still there");
  a.ctx.setBookedDate("a", "2027-03-01"); assert.ok(!a.find("a").bookedTu && !a.find("a").bookedGone);
  a = await app({}, { firstSessionDone: true, day0: daysFromToday(-3) }); a.ctx.confirm = () => true; a.ctx.resetStart("a"); assert.equal(a.find("a").startUndone, true);
  console.log("first-session: ok");
})().catch((e) => { console.error(e); process.exit(1); });
