// Today's moves and Check-ins, as a coach reads them (rebuilt 22 Dec 2026, when the six week
// tabs went: they hid most of the check-ins behind the week you weren't looking at).
// One list, late first, and every job on every screen drawn by the same row.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { boot, daysFromToday, settle } = require("./lib/env.cjs");

const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

// a live challenger, n days into their journey
const live = (id, name, day) => ({
  id, name, coach: "Grace",
  day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true,
  // up to date but for the latest one: a person only ever has one check-in waiting
  completed: ["intro", ...[["d1_text", 1], ["wk2", 7], ["wk3", 14], ["wk4", 21], ["wk5", 28], ["wk6", 35]].filter(([, d]) => day >= d).map(([k]) => k).slice(0, -1)],
  doneMeta: {}, checks: {}, missed: [],
  outcome: null, signedUp: false, extraDays: 0, pausedDays: 0, pausedAt: null,
});
// somebody whose intro has not been run yet — the one card the intro lane holds
const preStart = (id, name) => ({
  id, name, coach: "Grace", booked: daysFromToday(2),
  completed: [], doneMeta: {}, checks: {}, missed: [],
  outcome: null, signedUp: false, extraDays: 0, pausedDays: 0, pausedAt: null,
});

const M = (id, name, joined, more) => ({ id, name, coach: "Dan", joined: daysFromToday(-joined), completed: ["welcome_card"], missed: [], doneMeta: {}, ...more });
const heads = (h) => [...h.matchAll(/<h2 class="g-h[^"]*">([^<]*)<span class="gcount">(\d+)/g)].map((m) => m[1] + " " + m[2]);
const ids = (h) => [...h.matchAll(/<div class="action job[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
const rowOf = (h, id) => { const i = h.indexOf('id="' + id + '"'); return i < 0 ? "" : h.slice(i).split('<div class="action job')[0]; };
const words = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const dob = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return "1991-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/* ---------- 1: one list, most overdue first ---------- */
{
  const app = boot({ members: [
    preStart("p", "Ned New"), live("t", "Tam Today", 7), live("a", "Ann Two", 9), live("b", "Bob Nine", 23), live("c", "Cat One", 2),
    { ...live("d", "Dob Soon", 3), completed: ["intro", "d1_text"], dob: dob(3) }, { ...preStart("w", "Will Wait"), completed: ["intro"], booked: daysFromToday(1) },
    { ...preStart("x", "Xan Gone"), completed: ["intro"], booked: daysFromToday(-4) },
  ] });
  const h = app.html("todayList");
  assert.deepStrictEqual(heads(h), ["Intro sessions to run 1", "Overdue 4", "Today 1", "Birthdays this week 1", "Waiting on a first session 1"]);
  assert.deepStrictEqual(ids(h), ["act-p-intro", "act-x-startclock", "act-a-wk2", "act-b-wk4", "act-c-d1_text", "act-t-wk2", "act-d-birthday", "act-w-startclock"], "longest late at the top");
  assert.strictEqual(app.el("todayCount").textContent, "7", "somebody whose first session is tomorrow isn't a job for today");
  // an empty section isn't on the screen
  assert.deepStrictEqual(heads(boot({ members: [live("a", "Ann Two", 9)] }).html("todayList")), ["Overdue 1"]);
  assert.ok(boot({ members: [] }).html("todayList").includes("All caught up"));
}

/* ---------- 2: what a row says ---------- */
{
  const app = boot({ members: [live("a", "ANN TWO", 9), live("t", "TOM TEXT", 1), preStart("p", "Ned New")], retention: [M("m", "Mo Month", 60), M("c", "Cal Card", 5, { completed: [] })] });
  const h = app.html("todayList"), r = app.html("retTodayList");
  assert.ok(/Ann Two Notes Voice note · Week 2 check-in Day 9 Grace 2 days late Done Couldn’t reach them/.test(words("<" + rowOf(h, "act-a-wk2"))), words(rowOf(h, "act-a-wk2")));
  assert.ok(/Tom Text .*Text · The morning after their first session Day 1 Grace Done/.test(words(rowOf(h, "act-t-d1_text"))), "names shouted in capitals are tidied");
  assert.ok(/Ned New .*In person · .*Grace Done Didn’t happen/.test(words(rowOf(h, "act-p-intro"))));
  assert.ok(/Mo Month .*Voice note\. .*Day 60 as a member .*Gaz Today Done Couldn’t reach them/.test(words(rowOf(r, "act-m-day60"))), "who for, what, why, who by, when");
  assert.ok(/Cal Card .*Card · Joined .* Anyone 5 days late Done Not sent/.test(words(rowOf(r, "act-c-welcome_card"))));
  assert.ok(!/Digital|Physical|— voice note/.test(h + r + app.html("playbookList")), "the old labels have gone");
  // a check-in opens the same panel as the Check-ins board: what to do, the message, then the numbers
  assert.ok(/onclick="ciOpen\(&#39;a&#39;\)"/.test(rowOf(h, "act-a-wk2")));
  app.ctx.ciOpen("a"); const d = app.html("ciDrawer");
  assert.equal(d.split("ciDone(").length, 2, "one Done");
  const order = ["What to do", "Their journey", "Notes\n", "Edit, pause or leaving", "ciDone("].map((x) => d.indexOf(x));
  assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), "the job, their journey, notes, then the rest: " + order);
  // an opened row stays open when somebody else's change redraws the screen
  app.el("act-p-intro").classList.add("x"); app.ctx.toggleExpand("p", "intro"); app.ctx.renderAll();
  assert.ok(/class="action job[^"]* open"[^>]*id="act-p-intro"/.test(app.html("todayList")));
}

/* ---------- 3: Retention, in the order that matters ---------- */
{
  const app = boot({ retention: [M("v", "Vi Voice", 65), M("w", "Wes Voice", 31), M("b", "Bea Day", 20, { dob: dob(2) }), M("c", "Cal Card", 5, { completed: [] }), M("g", "Gil Gift", 366)] });
  const h = app.html("retTodayList");
  assert.deepStrictEqual(heads(h), ["Voice notes 2", "Birthdays this week 1"]);
  assert.deepStrictEqual(ids(h), ["act-v-day60", "act-w-day30", "act-b-birthday", "act-c-welcome_card", "act-g-anniversary"]);
  assert.ok(/<details class="g-fold" ontoggle[^>]*><summary class="g-h"><span>Cards and gifts to send<\/span><span class="gcount">2<\/span><span class="od">2 overdue/.test(h), "cards and gifts are one line until you open it");
  app.ctx.jobGo("retention", "c", "welcome_card", null);
  assert.ok(/<details class="g-fold" open/.test(app.html("retTodayList")), "opening one from Home unfolds them");
}

/* ---------- 4: Home: yours first, then the team, then decisions ---------- */
(async () => {
  const app = boot({ cloud: { rows: { seeded: true, "member-notes": {}, roster: [live("a", "Ann Two", 9), { ...live("b", "Bob Dan", 7), coach: "Dan" }, { ...live("c", "Cat Dan", 23), coach: "Dan" },
    { ...live("k", "Kay Chat", 30), completed: ["intro", "d1_text", "wk2", "wk3", "wk4", "wk5"] }, { ...live("o", "Oz Over", 60), completed: ["intro", "d1_text", "wk2", "wk3", "wk4", "wk5", "wk6"] }],
    retention: Array.from({ length: 7 }, (_, i) => M("m" + i, "Mem " + i, 40)) }, auth: { session: { access_token: "t", user: { email: "dan@x" } } } }, fetch: async () => ({ ok: true, json: async () => ({ mine: [], missed: [] }) }) });
  await settle(80); app.ctx.renderAll();
  const h = app.html("homeUrgent"), lead = () => words(app.html("homeLead"));
  assert.strictEqual(lead(), "Dan, 2 to do today");
  assert.deepStrictEqual(heads(h), ["Overdue 1", "Today 1", "For the team 8", "Decisions needed 2"]);
  assert.deepStrictEqual(ids(h).slice(0, 2), ["home-act-c-wk4", "home-act-b-wk2"]);
  assert.strictEqual(ids(h).length, 7); assert.ok(/homeMore\('team'\)">Show 3 more</.test(h));
  app.ctx.homeMore("team"); assert.strictEqual(ids(app.html("homeUrgent")).length, 10);
  assert.ok(/Finished 1[78] days ago/.test(h) && /Day 30 of 42/.test(h));
  // the numbers are the badges' numbers
  assert.strictEqual(Number(app.el("todayCount").textContent) + Number(app.el("retTodayCount").textContent), 10);
  // done from Home: off the count at once, still there with its Undo
  app.ctx.toggleDone("c", "wk4", true);
  assert.strictEqual(lead(), "Dan, 1 to do today"); assert.deepStrictEqual(heads(app.html("homeUrgent")).slice(0, 2), ["Overdue 0", "Today 1"]); assert.ok(/undoHeld/.test(rowOf(app.html("homeUrgent"), "home-act-c-wk4")));
  app.ctx.undoHeld("c|wk4"); assert.strictEqual(lead(), "Dan, 2 to do today"); assert.deepStrictEqual(heads(app.html("homeUrgent")).slice(0, 2), ["Overdue 1", "Today 1"], "undone: back on both numbers");

  /* ---------- 5: decisions: four plain buttons, in the window until the chat is due, then on the card ---------- */
  const early = app.ctx.memberCardHtml(app.find("a")), due = app.ctx.memberCardHtml(app.find("k"));
  assert.ok(!/setOutcome|pause\(|openExt|resetStart|openEdit|removeMember/.test(early) && !/pause\(|openEdit|removeMember/.test(due), "a card is for reading");
  app.ctx.openPerson("a"); assert.ok(/Leaving early, or already decided\?/.test(app.html("ciDrawer")) && ["pause(", "openExt(", "resetStart(", "openEdit(", "removeMember(", "didntFinish("].every((x) => app.html("ciDrawer").includes(x))); app.ctx.closePerson();
  assert.deepStrictEqual([...due.matchAll(/<button class="([^"]*)"[^>]*>(Stayed on|Left|Left, follow up|Didn’t finish)</g)].map((m) => m[1] + ":" + m[2]), ["btn sm:Stayed on", "btn sm:Left", "btn sm second:Left, follow up", "btn sm second:Didn’t finish"]);
  app.ctx.setTodayView("table"); app.ctx.navGo("onboarding"); assert.ok(app.el("todayTable").classList.contains("hide"), "the menu always opens the list, not the table");
  console.log("board.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

/* ---------- 14: nothing drags ----------
   Cards are arranged by the journey and the calendar, so a coach dragging one somewhere would
   either be lying to themselves or silently rewriting what is due. That holds on the Check-ins
   board too since 27 Nov 2026: its column is the check-in due THIS WEEK, so a tick marks the
   card done where it stands and the calendar moves everyone along on Monday. */
{
  assert.ok(!/\bdraggable\b/i.test(HTML), "no element is made draggable");
  assert.ok(!/on(dragstart|dragover|dragend|drop|dragenter|dragleave)/i.test(HTML),
    "no drag or drop handler anywhere on the page");
  assert.ok(!/addEventListener\((['"])(dragstart|dragover|drop|dragend)\1/.test(HTML),
    "…and none wired up in script either");

  // the board: the column is the check-in that falls due this week, and a tick does not move it
  const wd = (new Date().getDay() + 6) % 7;                          // 0 = Monday
  const app = boot({ members: [{ ...live("a", "Sam Live", 14 + wd), completed: ["intro"] }] });   // week 3 opened this Monday
  const sam = () => app.find("a");
  const col = () => app.ctx.ciNext(sam());
  // d1 (day 1) and wk2 (day 7) fell in earlier weeks and are not ticked, so Sam is held at the
  // first of them, late
  assert.strictEqual(col().col, "w1", "an unticked check-in from an earlier week holds them there");
  assert.ok(col().late > 0, "…and it says late");
  // tick both, and Sam goes to the column of the check-in due this week: wk3, which was Monday's
  app.ctx.toggleDone("a", "d1_text", true);
  assert.strictEqual(col().col, "w1", "a tick made a moment ago stays where it is");
  app.releaseNow(); app.ctx.toggleDone("a", "wk2", true); app.releaseNow();
  const here = col();
  assert.strictEqual(here.col, "w3", "caught up: under the check-in due this week");
  assert.ok(!here.done, "…still to do");
  assert.strictEqual(here.late, wd, "…and late from the day after it was due, not from the next Monday");
  app.ctx.ciDone("a");
  assert.strictEqual(col().col, here.col, "ticking does NOT move the card");
  assert.ok(col().done, "…it is marked done where it stands");
  assert.ok(/^Done/.test(app.ctx.ciCardWord(Object.assign({ m: sam(), paused: false, stale: false }, col()))), "…and says Done");
  app.ctx.ciBack("a");
  assert.ok(!col().done && col().col === here.col, "Untick opens this week's check-in up again, same column");

  // Ticks dated before the start date are left over from an earlier challenge. They are
  // flagged, never silently believed and never silently removed.
  const s = sam();
  assert.strictEqual(app.ctx.ciStaleTicks(s).length, 0, "ticks made today are not stale");
  s.doneMeta.d1_text = new Date(s.day0 - 40 * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  s.doneMeta.wk2 = "Off tracker";
  assert.strictEqual(app.ctx.ciStaleTicks(s).map((x) => x.id).join(), "d1_text", "a tick from before they started is flagged; one with no date is left alone");
  assert.ok((s.completed || []).includes("d1_text"), "…but nothing was unticked for them");
}

