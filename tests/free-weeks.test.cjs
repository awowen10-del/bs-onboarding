// Free weeks (Black Friday 2026): someone can train before their six weeks begin.
//
// m.sixStart is the day their six weeks start. Until then they have started (first session done,
// welcome email and welcome guides sent) but the clock sits at day 0: no day 2, 7, 14... email, no
// weekly nutrition guide, no membership email, no "finished". On that day the clock starts by
// itself and everything runs as it always has. A coach can set, change or clear the date on the
// Edit form, and the new-payer webhook sets it when the workflow calling it sends the date
// (the Black Friday paid workflow does; the normal sign-up workflow doesn't).
const assert = require("assert");
const { boot, daysFromToday, dateInput } = require("./lib/env.cjs");
const tick = require("../netlify/functions/challenge-tick.js");
const { sixStartFrom, sixStartFor, BF_SIX_START, FREE_DEC_FROM, FREE_DEC_TO } = require("../netlify/functions/new-challenger.js");

const fmt = (ts) => new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const challenger = (id, name, day, extra) => Object.assign({
  id, name, coach: "Dan", dob: null, personal: "", email: id + "@example.com",
  day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true,
  completed: ["intro"], doneMeta: {}, checks: {}, missed: [],
  outcome: null, signedUp: false, extraDays: 0, pausedDays: 0, pausedAt: null,
  followUpOn: null, followUpStatus: null, notes: "",
}, extra || {});

/* ---------- the tracker: on their free weeks ---------- */
{
  // first session 20 days ago, six weeks start in 30 days
  const app = boot({ members: [challenger("a", "Annie", 20, { sixStart: daysFromToday(30) })] });
  const a = app.find("a");
  assert.strictEqual(app.ctx.currentDay(a), 0, "the clock sits at day 0");
  assert.strictEqual(app.ctx.status(a), "live", "they are still on the board");
  assert.strictEqual(app.ctx.inFreeWeeks(a), true);
  assert.strictEqual(app.ctx.finishDate(a), daysFromToday(30 + 42), "they finish six weeks after that day");
  assert.strictEqual(app.ctx.challengeEnd(a), daysFromToday(72), "and that is when a membership would start");
  const html = app.html("memberList");
  assert.ok(html.includes("Free weeks"), "the card says so");
  assert.ok(html.includes("Six weeks start " + fmt(daysFromToday(30))), "and when the six weeks begin");
  assert.ok(!html.includes("Day 20 of 42"), "not the day count from their first session");
}

/* ---------- the tracker: once the six weeks have begun ---------- */
{
  // first session 50 days ago, six weeks began 9 days ago
  const app = boot({ members: [challenger("a", "Annie", 50, { sixStart: daysFromToday(-9) })] });
  const a = app.find("a");
  assert.strictEqual(app.ctx.currentDay(a), 9, "the day counts from the day the six weeks began");
  assert.strictEqual(app.ctx.inFreeWeeks(a), false);
  assert.strictEqual(app.ctx.finishDate(a), daysFromToday(33));
  assert.ok(app.html("memberList").includes("Day 9 of 42"));
}
{
  // the day itself is day 0
  const app = boot({ members: [challenger("a", "Annie", 40, { sixStart: daysFromToday(0) })] });
  assert.strictEqual(app.ctx.currentDay(app.find("a")), 0);
  assert.strictEqual(app.ctx.inFreeWeeks(app.find("a")), false);
}

/* ---------- nobody else changes ---------- */
{
  const app = boot({ members: [challenger("a", "Annie", 20), challenger("b", "Ben", 20, { sixStart: daysFromToday(-60) })] });
  assert.strictEqual(app.ctx.currentDay(app.find("a")), 20, "no date: the clock runs from the first session");
  assert.strictEqual(app.ctx.currentDay(app.find("b")), 20, "a date before their first session is ignored");
  assert.strictEqual(app.find("a").sixStart, null, "older records get the field");
}

/* ---------- a pause during the free weeks doesn't eat into the six weeks ---------- */
{
  const app = boot({ members: [challenger("a", "Annie", 20, { sixStart: daysFromToday(30), pausedAt: daysFromToday(-5) })] });
  app.ctx.resume("a");
  assert.strictEqual(app.find("a").pausedDays, 0, "nothing banked");
}
{
  // paused 10 days ago, six weeks began 4 days ago: only those 4 days count
  const app = boot({ members: [challenger("a", "Annie", 30, { sixStart: daysFromToday(-4), pausedAt: daysFromToday(-10) })] });
  assert.strictEqual(app.ctx.currentDay(app.find("a")), 0);
  app.ctx.resume("a");
  assert.strictEqual(app.find("a").pausedDays, 4);
}

/* ---------- the Edit form ---------- */
{
  const app = boot({ members: [challenger("a", "Annie", 5)] });
  app.ctx.openEdit("a");
  assert.strictEqual(app.el("f-sixstart").value, "", "blank means the day of their first session");
  app.el("f-sixstart").value = dateInput(daysFromToday(40));
  app.ctx.saveMember();
  assert.strictEqual(app.find("a").sixStart, daysFromToday(40));
  assert.strictEqual(app.find("a").sixStartSet, true, "the morning job won't change a coach's date");
  assert.strictEqual(app.ctx.currentDay(app.find("a")), 0, "and the clock goes back to day 0");
  app.ctx.openEdit("a");
  assert.strictEqual(app.el("f-sixstart").value, dateInput(daysFromToday(40)));
  app.el("f-sixstart").value = "";
  app.ctx.saveMember();
  assert.strictEqual(app.find("a").sixStart, null, "clearing it puts the clock back on their first session");
  assert.strictEqual(app.ctx.currentDay(app.find("a")), 5);
}
{
  // not started yet: the card still says when the six weeks begin
  const app = boot({ members: [challenger("a", "Annie", 0, { firstSessionDone: false, day0: null, booked: daysFromToday(2), sixStart: daysFromToday(50) })] });
  assert.ok(app.ctx.memberCardHtml(app.find("a")).includes("Six weeks start " + fmt(daysFromToday(50))));
}

/* ---------- the coach still checks in during the free weeks ---------- */
{
  const ids = (app, id) => Array.from(app.ctx.dueToday(app.find(id)), (it) => it.id);
  // the day after their first session: the morning-after text, off the real first session
  let app = boot({ members: [challenger("a", "Annie", 1, { sixStart: daysFromToday(40) })] });
  assert.deepEqual(ids(app, "a"), ["d1_text"]);
  // a week in: the first free weeks check-in
  app = boot({ members: [challenger("a", "Annie", 7, { sixStart: daysFromToday(40), completed: ["intro", "d1_text"] })] });
  assert.deepEqual(ids(app, "a"), ["fw1"]);
  assert.strictEqual(app.ctx.dueToday(app.find("a"))[0].title, "Free weeks check-in");
  assert.ok(app.html("todayList").includes("Free weeks check-in"), "it is on Today's moves");
  assert.ok(app.html("todayList").includes("Free weeks, day 7"));
  // ticked off like any other, and it stays ticked
  app.ctx.toggleDone("a", "fw1", true);
  assert.deepEqual(ids(app, "a"), []);
  assert.ok(app.find("a").completed.includes("fw1"));
  // three weeks in, the first two done: the third
  app = boot({ members: [challenger("a", "Annie", 21, { sixStart: daysFromToday(20), completed: ["intro", "d1_text", "fw1", "fw2"] })] });
  assert.deepEqual(ids(app, "a"), ["fw3"]);
  // a week missed stays, oldest first, until somebody marks it
  app = boot({ members: [challenger("a", "Annie", 16, { sixStart: daysFromToday(20), completed: ["intro", "d1_text"] })] });
  assert.deepEqual(ids(app, "a"), ["fw1"]);
  // no check-in is planned on or after the day the six weeks begin
  app = boot({ members: [challenger("a", "Annie", 14, { sixStart: daysFromToday(0), completed: ["intro", "d1_text", "fw1"] })] });
  assert.deepEqual(ids(app, "a"), [], "day 0 of the six weeks: no free weeks check-in");
  // once the six weeks are running, the normal check-ins come due from that day
  app = boot({ members: [challenger("a", "Annie", 50, { sixStart: daysFromToday(-7), completed: ["intro", "d1_text"] })] });
  assert.deepEqual(ids(app, "a"), ["wk2"], "the Week 2 check-in, seven days into the six weeks");
  // and nobody without free weeks sees any of it
  app = boot({ members: [challenger("a", "Annie", 7, { completed: ["intro", "d1_text"] })] });
  assert.deepEqual(ids(app, "a"), ["wk2"]);
  app = boot({ members: [challenger("a", "Annie", 1)] });
  assert.deepEqual(ids(app, "a"), ["d1_text"]);
}

/* ---------- the morning job ---------- */
{
  const DAY = 86400000, t0 = Date.UTC(2026, 11, 10);                 // Thursday 10 December 2026
  const SIX = Date.UTC(2027, 0, 4);                                  // Monday 4 January 2027
  const m = (o) => Object.assign({ email: "a@b.c", completed: ["intro"], firstSessionDone: true, day0: Date.UTC(2026, 10, 18), sixStart: SIX }, o || {});
  assert.ok(tick.currentDay(m(), t0) < 0, "before the six weeks, the day is negative");

  let p = tick.plan(m({ day0: t0 - DAY }), [], t0);
  assert.deepEqual(p.add, ["bf first session"], "their own first-session email goes at the start");
  assert.deepEqual(tick.plan(m({ day0: t0 - 14 * DAY }), [], t0).add, ["bf first session"], "a coach can tick it up to two weeks late");
  assert.deepEqual(tick.plan(m({ day0: t0 - 15 * DAY }), [], t0).add, [], "later than that, no first-session email");
  assert.strictEqual(p.guides.length, 3, "and the three welcome guides");
  assert.deepEqual(p.weekly, [], "no weekly nutrition guide on a Thursday in the free weeks");

  p = tick.plan(m(), ["bf first session"], t0);
  assert.deepEqual(p.add, [], "then nothing: no day 2, 7 or 14 email in December");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], Date.UTC(2026, 11, 30)).add, [], "nor the membership emails, six weeks after their first session");
  assert.ok(!tick.plan(m(), ["bf first session", "bf six weeks soon"], Date.UTC(2027, 0, 3)).add.includes("6wc finished"), "and they are not finished");

  assert.strictEqual(tick.currentDay(m(), SIX), 0, "4 January is day 0");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], SIX).add, [], "no Day 0 email on the day");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], SIX + 2 * DAY).add, ["6wc day 2"], "day 2 goes on 6 January");
  assert.deepEqual(tick.plan(m(), ["6wc day 2", "bf first session", "bf six weeks soon"], SIX + 7 * DAY).add, ["6wc day 7"]);
  const thu = Date.UTC(2027, 0, 7);                                  // the first Thursday of their six weeks
  assert.ok(tick.plan(m(), ["6wc day 2", "bf first session", "bf six weeks soon"], thu).weekly.length > 0, "the weekly guides start in week 1");
  assert.deepEqual(tick.plan(m(), ["6wc day 41", "bf first session", "bf six weeks soon"], SIX + 42 * DAY).add, ["6wc finished"], "finished six weeks after 4 January");

  // not started yet, first session booked for November: nothing fires off the booked date either
  const booked = { email: "a@b.c", completed: ["intro"], booked: Date.UTC(2026, 10, 18), sixStart: SIX };
  assert.deepEqual(tick.plan(booked, ["bf first session"], t0).add, []);

  // someone without the date is untouched
  const plain = { email: "a@b.c", completed: ["intro"], firstSessionDone: true, day0: t0 - 7 * DAY };
  assert.deepEqual(tick.plan(plain, ["6wc day 2"], t0).add, ["6wc day 7"]);
  assert.deepEqual(tick.plan(Object.assign({ sixStart: null }, plain), ["6wc day 2"], t0).add, ["6wc day 7"]);
}

/* ---------- free weeks emails: their own first-session email and a reminder ---------- */
{
  const DAY = 86400000, SIX = Date.UTC(2027, 0, 4);
  const m = (o) => Object.assign({ email: "a@b.c", completed: ["intro"], firstSessionDone: true, day0: Date.UTC(2026, 10, 18), sixStart: SIX }, o || {});
  let p = tick.plan(m(), [], Date.UTC(2026, 10, 18));
  assert.deepEqual(p.add, ["bf first session"], "their own first-session email, not the normal Day 0 one");
  assert.ok(!p.add.includes("6wc day 0"));
  assert.deepEqual(tick.plan(m(), ["bf first session"], Date.UTC(2026, 11, 10)).add, [], "nothing in December");
  assert.deepEqual(tick.plan(m(), ["bf first session"], Date.UTC(2026, 11, 28)).add, [], "not yet on Monday 28th");
  assert.deepEqual(tick.plan(m(), ["bf first session"], Date.UTC(2026, 11, 29)).add, ["bf six weeks soon"], "the reminder on Tuesday 29 December");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], Date.UTC(2026, 11, 30)).add, [], "once");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], SIX).add, [], "no Day 0 email on 4 January either");
  assert.deepEqual(tick.plan(m(), ["bf first session", "bf six weeks soon"], SIX + 2 * DAY).add, ["6wc day 2"], "then the normal emails from day 2");
  assert.deepEqual(tick.plan(m(), ["bf first session"], SIX + DAY).add, [], "no late reminder once the six weeks have started");
  const plain = { email: "a@b.c", completed: ["intro"], firstSessionDone: true, day0: Date.UTC(2026, 10, 18) };
  assert.deepEqual(tick.plan(plain, [], Date.UTC(2026, 10, 18)).add, ["6wc day 0"], "everyone else still gets the normal Day 0 email");
  // Intro ticked, first session not done yet: nothing yet, and never the normal Day 0 email
  const introOnly = { email: "a@b.c", completed: ["intro"], sixStart: SIX };
  assert.deepEqual(tick.plan(introOnly, [], Date.UTC(2026, 10, 17)).add, [], "waits for the first session tick");
  assert.deepEqual(tick.plan(Object.assign({ booked: Date.UTC(2026, 10, 19) }, introOnly), [], Date.UTC(2026, 10, 17)).add, []);
}

/* ---------- the date missed when they paid is put on by the morning job ---------- */
const { missingSixStart } = require("../netlify/lib/free-weeks.js");
{
  const paid = Date.UTC(2026, 10, 18, 17, 51), NOW = Date.UTC(2026, 10, 21, 8), JAN4 = Date.UTC(2027, 0, 4);
  const card = (o) => Object.assign({ id: "op" + paid + "ojup", sixStart: null, outcome: null }, o || {});
  const tags = ["6wc signed up", "Black Friday"];
  assert.strictEqual(missingSixStart(card(), tags, NOW), JAN4);
  assert.strictEqual(missingSixStart(card(), ["6wc signed up"], NOW), null, "no tag: a normal challenger");
  assert.strictEqual(missingSixStart(card({ sixStart: JAN4 }), tags, NOW), null, "already right");
  assert.strictEqual(missingSixStart(card({ sixStartSet: true }), tags, NOW), null, "a coach cleared it");
  assert.strictEqual(missingSixStart(card({ outcome: "left" }), tags, NOW), null);
  assert.strictEqual(missingSixStart(card({ id: "op" + Date.UTC(2026, 10, 14, 12) + "x" }), tags, NOW), null, "paid before the offer");
  assert.strictEqual(missingSixStart(card({ id: "op" + Date.UTC(2026, 10, 23, 1) + "x" }), tags, NOW), null, "paid after it closed");
  assert.strictEqual(missingSixStart(card({ id: "m" + paid + "x" }), tags, NOW), null, "typed in by a coach");
  assert.strictEqual(missingSixStart(card(), tags, JAN4), null, "never once the six weeks have begun");
}

/* ---------- who gets the date when they pay ---------- */
{
  const JAN4 = Date.UTC(2027, 0, 4);
  assert.strictEqual(sixStartFrom({ sixStart: "2027-01-04" }, null), JAN4, "the Black Friday workflow sends the date in the body");
  assert.strictEqual(sixStartFrom({}, { six: "2027-01-04" }), JAN4, "or on the end of the URL");
  assert.strictEqual(sixStartFrom({ six_start: " 2027-01-04 " }, {}), JAN4);
  assert.strictEqual(sixStartFrom({}, {}), null, "the normal sign-up workflow sends nothing: six weeks from their first session");
  assert.strictEqual(sixStartFrom({ name: "Annie", email: "a@b.c" }, null), null);
  assert.strictEqual(sixStartFrom({ sixStart: "4 January" }, null), null, "anything that is not a date is ignored");
  assert.strictEqual(sixStartFrom({ sixStart: "2027-02-31" }, null), null);
  assert.strictEqual(sixStartFrom({ sixStart: "2027-07-05" }, null), Date.UTC(2027, 6, 4, 23), "a summer date is midnight in Warrington, not UTC");
  assert.strictEqual(new Date(JAN4).getUTCDay(), 1, "4 January 2027 is a Monday");
}

/* ---------- Black Friday payers are known by their GHL tag ---------- */
(async () => {
  const JAN4 = Date.UTC(2027, 0, 4);
  const NOV = Date.UTC(2026, 10, 20, 12);
  assert.strictEqual(BF_SIX_START, JAN4);
  const tagged = async () => ({ tags: ["6wc signed up", "Black Friday "] });
  const plain = async () => ({ tags: ["6wc signed up", "email list"] });
  const nobody = async () => null;
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", tagged, NOV), JAN4, "tagged black friday: six weeks start 4 January");
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", plain, NOV), null, "a normal payer starts at their first session");
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", nobody, NOV), null, "not found in GHL: a normal start");
  assert.strictEqual(await sixStartFor({}, {}, "", tagged, NOV), null, "no email, nothing to look up");
  assert.strictEqual(await sixStartFor({ sixStart: "2027-02-01" }, {}, "a@b.c", plain, NOV), Date.UTC(2027, 1, 1), "a date the workflow sends wins");
  let calls = 0;
  const flaky = async () => { calls++; if (calls === 1) throw new Error("GHL down"); return { tags: ["black friday"] }; };
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", flaky, NOV), JAN4, "GHL failing once is tried again");
  const down = async () => { throw new Error("GHL down"); };
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", down, NOV), null, "GHL down twice: they are still added, with a normal start");

  /* Free December payers are known by when they pay (normal checkout, no tag) */
  const DEC10 = Date.UTC(2026, 11, 10, 12), DEC18_LATE = Date.UTC(2026, 11, 18, 23, 30), DEC19 = Date.UTC(2026, 11, 19, 0, 30);
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", plain, DEC10), JAN4, "paid on 10 Dec: six weeks start 4 January");
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", plain, DEC18_LATE), JAN4, "paid late on Fri 18 Dec: still in");
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", plain, DEC19), null, "paid on Sat 19 Dec: a normal start");
  assert.strictEqual(await sixStartFor({}, {}, "a@b.c", plain, Date.UTC(2026, 11, 8, 12)), null, "paid before the offer went live: a normal start");
  assert.strictEqual(await sixStartFor({}, {}, "", nobody, DEC10), JAN4, "no GHL lookup needed in December");
  assert.strictEqual(await sixStartFor({ sixStart: "2027-02-01" }, {}, "a@b.c", plain, DEC10), Date.UTC(2027, 1, 1), "a date the workflow sends still wins");
  assert.ok(FREE_DEC_FROM < FREE_DEC_TO);

  /* the morning job saves it to the card, before it works out the emails */
  {
    const real = global.fetch, paid = Date.UTC(2026, 10, 18, 17, 51), id = "op" + paid + "ojup";
    process.env.SUPABASE_URL = "https://x.test"; process.env.SUPABASE_SERVICE_KEY = "k";
    const other = { id: "z", name: "Someone else" };
    let row = [{ id, completed: ["intro"], sixStart: null }, other], writes = 0;
    global.fetch = async (u, o) => {
      if (!o.method) return { ok: true, json: async () => [{ value: JSON.parse(JSON.stringify(row)), updated_at: "2026-11-20T00:00:00Z" }] };
      writes++; row = JSON.parse(o.body).value; return { ok: true, status: 200, json: async () => [{ key: "roster" }] };
    };
    const at = Date.UTC(2026, 10, 21, 8), t = ["black friday"];
    let got = await tick.fillSixStart(row[0], t, false, at);
    assert.strictEqual(got.sixStart, JAN4); assert.strictEqual(writes, 0, "a dry run saves nothing");
    got = await tick.fillSixStart(row[0], t, true, at);
    assert.strictEqual(got.sixStart, JAN4); assert.strictEqual(row[0].sixStart, JAN4); assert.strictEqual(writes, 1);
    assert.deepEqual(row[1], other, "nobody else is touched");
    assert.deepEqual(tick.plan(Object.assign({ email: "a@b.c" }, got), t, at).add, [], "so no normal Day 0 email goes");
    await tick.fillSixStart(got, t, true, at); assert.strictEqual(writes, 1, "once");
    const stale = { id, completed: ["intro"], sixStart: null }; row[0].sixStart = null; row[0].sixStartSet = true;
    got = await tick.fillSixStart(stale, t, true, at);
    assert.ok(!got.sixStart && writes === 1, "a coach who cleared it a moment ago wins");
    global.fetch = async () => ({ ok: false, status: 500 });
    await assert.rejects(tick.fillSixStart(stale, t, true, at), "a failed save stops that person's emails");
    global.fetch = real;
  }
  console.log("free-weeks: ok");
})().catch((e) => { console.error(e); process.exit(1); });
