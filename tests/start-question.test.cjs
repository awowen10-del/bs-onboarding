// Joined in the run-up to January with no start date: the tracker asks "now or 4 January?", and
// the morning job holds their challenge emails until a coach answers.
// The clock is fixed, so this keeps passing after January.
const RealDate = Date;
const NOW = RealDate.UTC(2026, 11, 22, 10);
global.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(NOW); }
  static now() { return NOW; }
};
const assert = require("assert");
const { boot } = require("./lib/env.cjs");
const tick = require("../netlify/functions/challenge-tick.js");
const { needsStartAnswer } = require("../netlify/lib/free-weeks.js");
const U = RealDate.UTC, DAY = 86400000, JAN4 = U(2027, 0, 4);
const card = (o) => Object.assign({
  id: "op" + U(2026, 11, 20, 12) + "abcd", name: "Annie", coach: "Dan", dob: null, personal: "", email: "a@b.c",
  day0: U(2026, 11, 21), booked: U(2026, 11, 21), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [],
  sixStart: null, outcome: null, signedUp: false, extraDays: 0, pausedDays: 0, pausedAt: null, followUpOn: null, followUpStatus: null, notes: "",
}, o || {});

/* who gets asked: the page and the morning job must agree */
const cases = [
  ["paid, trained, no date", {}, true],
  ["paid in the gap between the offers (Alberto)", { id: "op" + U(2026, 10, 24, 12) + "x", day0: U(2026, 10, 30), booked: U(2026, 10, 30) }, true],
  ["typed in by a coach", { id: "m" + U(2026, 11, 20, 12) + "x" }, true],
  ["no first session yet", { day0: null, booked: null, firstSessionDone: false }, true],
  ["has the January date", { sixStart: JAN4 }, false],
  ["a coach answered: now", { sixStartSet: true }, false],
  ["left", { outcome: "left" }, false],
  ["joined before the offers", { id: "op" + U(2026, 10, 12, 12) + "x" }, false],
  ["typed in late, first session before the offers", { id: "m" + U(2026, 10, 26, 12) + "x", day0: U(2026, 9, 29) }, false],
  ["first session booked for January", { day0: null, booked: U(2027, 0, 5), firstSessionDone: false }, false],
  ["joined after 4 January", { id: "op" + U(2027, 0, 6) + "x", day0: null, booked: null }, false],
  ["an old record", { id: "a" }, false],
];
for (const [what, o, want] of cases) {
  assert.strictEqual(needsStartAnswer(card(o), NOW), want, "morning job: " + what);
  assert.strictEqual(boot({ members: [card(o)] }).ctx.needsStartAnswer(card(o)), want, "page: " + what);
}

/* the page: asked on Home and on their card, and one tap settles it */
for (const [january, six] of [[true, JAN4], [false, null]]) {
  const app = boot({ members: [card()] }), id = card().id;
  assert.ok(app.html("homeUrgent").includes("Do their six weeks start now or on 4 Jan?"), "on Home");
  assert.ok(app.ctx.memberCardHtml(app.find(id)).includes("When do their six weeks start?"), "on their card");
  app.ctx.answerStart(id, january);
  assert.strictEqual(app.find(id).sixStart, six); assert.strictEqual(app.find(id).sixStartSet, true);
  assert.ok(!app.html("homeUrgent").includes("Do their six weeks start"), "gone from Home");
  assert.ok(!app.ctx.memberCardHtml(app.find(id)).includes("When do their six weeks start?"));
  assert.strictEqual(app.ctx.inFreeWeeks(app.find(id)), january);
}
{
  const app = boot({ members: [card({ day0: null, booked: null, firstSessionDone: false })] });
  assert.ok(app.ctx.memberCardHtml(app.find(card().id)).includes("When do their six weeks start?"), "before their first session too");
}

/* the morning job: nothing challenge-related until it's answered, then the right emails */
const guides = ["6wc guide welcome", "6wc guide nutracheck", "6wc guide myfitnesspal"], TODAY = U(2026, 11, 22), THU = U(2026, 11, 31);
let p = tick.plan(card(), [], TODAY);
assert.deepEqual(p.add, [], "no challenge email"); assert.strictEqual(p.ask, true);
assert.strictEqual(p.guides.length, 3, "the welcome guides still go");
assert.deepEqual(tick.plan(card(), guides, THU).weekly, [], "no weekly guide");
assert.deepEqual(tick.plan(card(), guides, THU).add, []);
assert.deepEqual(tick.plan(card(), guides, U(2027, 1, 20)).add, [], "still waiting: never finished or lapsed by accident");
assert.deepEqual(tick.plan(card({ sixStartSet: true }), guides, TODAY).add, ["6wc day 0"], "now: the normal emails");
assert.deepEqual(tick.plan(card({ sixStart: JAN4, sixStartSet: true }), guides, TODAY).add, ["bf first session"], "January: the free weeks email");
assert.deepEqual(tick.plan(card({ sixStart: JAN4, sixStartSet: true }), [...guides, "bf first session", "bf six weeks soon"], JAN4 + 2 * DAY).add, ["6wc day 2"]);

/* Alberto as the card and tags stand now: only the reminder on 29 December, then day 2 */
{
  const a = card({ id: "op1795521904781oxs5", day0: U(2026, 10, 30), sixStart: JAN4, sixStartSet: true });
  let tags = ["6wc signed up", ...guides]; const got = [];
  for (let t = U(2026, 11, 23); t <= JAN4 + 2 * DAY; t += DAY) {
    const q = tick.plan(a, tags, t); assert.deepEqual(q.weekly, []); assert.deepEqual(q.guides, []);
    if (q.add.length) got.push(new RealDate(t).toISOString().slice(0, 10) + " " + q.add);
    tags = tags.filter((x) => !q.remove.includes(x)).concat(q.add);
  }
  assert.deepEqual(got, ["2026-12-29 bf six weeks soon", "2027-01-06 6wc day 2"]);
}
console.log("start-question: ok");
