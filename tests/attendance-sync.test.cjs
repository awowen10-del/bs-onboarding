// TeamUp attendance sync: weeks, what counts, and when someone became a member.
const assert = require("assert");
const { isoWeekKey, memberSince, foldAttendances, isTraining, goneFromTracker, openGymBy } = require("../netlify/functions/attendance-sync-background.js");
const U = (s) => Date.parse(s + "T12:00:00Z");
// ISO weeks, Monday start
assert.equal(isoWeekKey(U("2026-11-23")), "2026-W48");   // Monday
assert.equal(isoWeekKey(U("2026-11-29")), "2026-W48");   // Sunday, same week
assert.equal(isoWeekKey(U("2026-11-30")), "2026-W49");
assert.equal(isoWeekKey(U("2027-01-01")), "2026-W53");   // Friday 1 Jan 2027 belongs to 2026's last week
assert.equal(isoWeekKey(U("2025-12-29")), "2026-W01");
// what counts
for (const t of ["Bodysculpt PT", "BUILD", "SWEAT", "Capacity", "Online PT"]) assert.ok(isTraining(t), t);
for (const t of ["Intro Session", "One-to-One Review", "OLYMPIC LIFTING WORKSHOP", "Quiz", "Group Goal Setting", "Cold Water Immersion", "Bodysculpt Games", null]) assert.ok(!isTraining(t), String(t));
// member since: plan changes don't restart the clock, leaving and coming back does
assert.equal(memberSince([{ start: "2022-05-26", end: "2026-11-01", status: "cancelled" }, { start: "2026-11-01", end: null, status: "active" }]), "2022-05-26");
assert.equal(memberSince([{ start: "2021-01-10", end: "2021-06-01", status: "cancelled" }, { start: "2026-09-01", end: null, status: "active" }]), "2026-09-01");
assert.equal(memberSince([{ start: "2024-02-01", end: null, status: "complete" }, { start: "2025-03-01", end: null, status: "active" }]), "2024-02-01");  // no end date on record: assume unbroken
assert.equal(memberSince([{ start: "2026-10-01", end: null, status: "hold" }]), "2026-10-01");
assert.equal(memberSince([]), null);
// folding: attended only (no-shows and late cancels never counted), training only, members only, latest day
const weeks = {}, last = {};
foldAttendances([
  { customer: 1, status: "attended", event: { starts_at: "2026-11-24T07:00:00Z", offering_type: { name: "Bodysculpt PT" } } },
  { customer: 1, status: "attended", event: { starts_at: "2026-11-26T07:00:00Z", offering_type: { name: "BUILD" } } },
  { customer: 1, status: "no_show", event: { starts_at: "2026-11-27T07:00:00Z", offering_type: { name: "Bodysculpt PT" } } },
  { customer: 1, status: "late_cancelled", event: { starts_at: "2026-11-28T07:00:00Z", offering_type: { name: "Bodysculpt PT" } } },
  { customer: 1, status: "attended", event: { starts_at: "2026-11-25T07:00:00Z", offering_type: { name: "Intro Session" } } },
  { customer: 2, status: "attended", event: { starts_at: "2026-11-24T07:00:00Z", offering_type: { name: "Bodysculpt PT" } } },
], weeks, last, new Set(["1"]));
assert.deepEqual(weeks, { "1": { "2026-W48": 2 } });   // the no-show is not counted anywhere
assert.deepEqual(last, { "1": "2026-11-26" });
// the Members tab follows GHL: gone by email, else full name; already-left people untouched
const ret = [{ id: "1", name: "Sarah  Doyle" }, { id: "2", name: "Mark Lee", email: "MARK@x.com" }, { id: "3", name: "Amy Ray", left: true }, { id: "4", name: "Kim Day" }];
const gone = [{ firstName: "sarah", lastName: "doyle" }, { email: "mark@x.com", firstName: "Marcus", lastName: "Lee" }, { firstName: "Amy", lastName: "Ray" }];
assert.deepEqual(goneFromTracker(ret, gone).map((m) => m.id), ["1", "2"]);
// open gym: members' live bookings only
const og = (id, name, status = "registered") => ({ customer: { id }, status, event: { name, starts_at: "2026-12-15T10:00:00Z" } });
assert.deepEqual(openGymBy([og(1, "Open Gym"), og(1, "Open Gym", "late_cancelled"), og(2, "Bodysculpt PT"), og(3, "Open Gym"), og(4, "Open Gym", "not_registered")], new Set(["1", "2", "4"])), { 1: ["2026-12-15T10:00:00Z"] });
console.log("attendance-sync: ok");

/* ---------- who is booked in (2 Jan 2027) ---------- */
const S = require("../netlify/functions/attendance-sync-background.js");
const bk = (id, at, status = "registered") => ({ customer: { id }, status, event: { starts_at: at } });
// a waiting list place counts, and is marked as one; somebody else's booking isn't read
assert.deepEqual(S.bookingsBy([bk(1, "2027-01-07T18:00:00Z"), bk(1, "2027-01-05T18:00:00Z", "not_registered"), bk(1, "2027-01-04T07:00:00Z", "attended"), bk(9, "2027-01-05T18:00:00Z")], new Set(["1"])),
  { upcoming: { 1: ["2027-01-04T07:00:00Z", "2027-01-05T18:00:00Z", "2027-01-07T18:00:00Z"] }, waiting: { 1: ["2027-01-05T18:00:00Z"] } });
// a failed read keeps the last good list, and says when it failed. It never makes everyone look unbooked
const good = { upcoming: { 1: ["x"] }, waiting: {}, upcomingRead: true, bookingsAt: "A" };
assert.deepEqual(S.withBookings(good, null, "B"), { ...good, bookingsFailed: "B" });
assert.ok(!S.withBookings({ members: [] }, null, "B").upcomingRead, "never read at all: still not read");
assert.deepEqual(S.withBookings({ ...good, bookingsFailed: "B" }, { upcoming: {}, waiting: {} }, "C"), { upcoming: {}, waiting: {}, upcomingRead: true, bookingsAt: "C" });
// reminders go when the person does, but never because a list came back empty
assert.deepEqual(S.dropReminders({ items: { a: 1, b: 2 } }, new Set(["a"])), { items: { a: 1 } });
assert.equal(S.dropReminders({ items: { a: 1 } }, new Set(["a"])), undefined); assert.equal(S.dropReminders({ items: { a: 1 } }, new Set()), undefined); assert.equal(S.dropReminders(undefined, new Set(["a"])), undefined);
assert.equal(new Date(S.londonMidnight(Date.parse("2027-01-04T10:15:30Z"))).toISOString(), "2027-01-04T00:00:00.000Z");
assert.equal(new Date(S.londonMidnight(Date.parse("2027-06-30T23:30:00Z"))).toISOString(), "2027-06-30T23:00:00.000Z", "summer time");
// which days they came, kept beside the weekly counts
{ const d = {}; foldAttendances([{ customer: 1, status: "attended", event: { starts_at: "2026-11-24T07:00:00Z", offering_type: { name: "BUILD" } } }, { customer: 1, status: "no_show", event: { starts_at: "2026-11-25T07:00:00Z", offering_type: { name: "BUILD" } } }], {}, {}, null, d); assert.deepEqual(d, { 1: ["2026-11-24"] }); }

// the hourly look: it changes the bookings and nothing else, whether or not GoTeamUp answers
(async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_KEY: "k", TEAMUP_TOKEN: "t", WEBHOOK_SECRET: "s" });
  const old = global.fetch, log = console.log; let row, asked = [], down = false;
  const say = (v, status = 200) => ({ ok: status < 300, status, text: async () => JSON.stringify(v), json: async () => v });
  global.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.startsWith("https://db.test") && !/eq\.attendance-teamup/.test(u)) return say([]);      // the first-session look finds nobody here
    if (u.startsWith("https://db.test")) { if (o.method === "PATCH") { Object.assign(row, JSON.parse(o.body)); return say([{ key: "k" }]); } return say([row]); }
    asked.push(u); if (down) return say({ no: 1 }, 403);
    return say({ results: /plans_to_attend/.test(u) ? [bk(1, new Date(Date.now() + 9 * 864e5).toISOString())] : [], next: null });
  };
  const fresh = () => ({ value: { members: [{ id: "g", tid: "1" }], weeks: { 1: { w: 2 } }, last: { 1: "d" }, updated: "U", upcoming: { 1: ["old"] }, upcomingRead: true }, updated_at: "2027-01-01T00:00:00Z" });
  console.log = () => {};
  const hit = (body, secret = "s") => S.handler({ headers: { "x-webhook-secret": secret }, body: JSON.stringify(body) });
  row = fresh(); assert.equal((await hit({ bookings: true }, "wrong")).statusCode, 401); assert.equal(asked.length, 0);
  await hit({ bookings: true });
  assert.equal(asked.length, 2, "two light calls"); const q = new URL(asked[0]).searchParams;
  const span = (Date.parse(q.get("event_starts_at_lte")) - Date.now()) / 864e5; assert.ok(span > 13.9 && span < 14.1, "two weeks ahead");
  assert.ok(/status/.test(q.get("fields")), "asks which are waiting list places");
  assert.equal(row.value.upcoming[1].length, 1); assert.notEqual(row.value.upcoming[1][0], "old"); assert.ok(row.value.bookingsAt);
  assert.deepEqual([row.value.weeks, row.value.last, row.value.updated], [{ 1: { w: 2 } }, { 1: "d" }, "U"], "the attendance is untouched");
  down = true; row = fresh(); await hit({ bookings: true });
  assert.deepEqual([row.value.upcoming, row.value.upcomingRead, !!row.value.bookingsFailed, row.value.bookingsAt], [{ 1: ["old"] }, true, true, undefined], "GoTeamUp down: the last good list stays");
  global.fetch = old; console.log = log;
  const toml = require("fs").readFileSync(require("path").join(__dirname, "../netlify.toml"), "utf8"); assert.ok(/"bookings-hourly"\]\s+schedule = "20 5-20 \* \* \*"/.test(toml));
  console.log("bookings: ok");
})().catch((e) => { console.error(e); process.exit(1); });
