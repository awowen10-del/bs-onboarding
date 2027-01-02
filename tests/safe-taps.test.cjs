// Phase 1 of the clarity pass (22 Dec 2026): a slip of the finger can always be taken back, a
// double tap never reaches the next person, and "due", "late" and every count mean one thing.
const assert = require("assert");
const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const D = [["d1_text", 1], ["wk2", 7], ["wk3", 14], ["wk4", 21], ["wk5", 28], ["wk6", 35]];
const P = (id, name, day, more) => ({ id, name, coach: "Dan", day0: day == null ? null : daysFromToday(-day), booked: day == null ? null : daysFromToday(-day), firstSessionDone: day != null,
  completed: ["intro", ...D.filter(([, d]) => day >= d).map(([k]) => k).slice(0, -1)], missed: [], doneMeta: {}, checks: {}, outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
const M = (id, name, joined, more) => ({ id, name, coach: "Gaz", joined: daysFromToday(-joined), completed: [], missed: [], doneMeta: {}, ...more });
const ymd = (n) => { const d = new Date(daysFromToday(n)); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const row = (a, id, list = "todayList") => { const h = a.html(list), i = h.indexOf('id="' + id + '"'); return i < 0 ? null : h.slice(h.lastIndexOf("<div", i), i + 6000).split('<div class="action')[1]; };
const json = JSON.stringify;

(async () => {
  /* 1. double taps */
  let a = boot({ members: [P("a", "Ann A", 9), P("b", "Bob B", 9)] });
  assert.equal(a.ctx.tapTooSoon(true), false); assert.equal(a.ctx.tapTooSoon(true), true, "a second tap straight after is ignored");
  assert.equal(a.ctx.tapTooSoon(false), true, "…so is opening a card with it");
  await settle(650); assert.equal(a.ctx.tapTooSoon(true), false, "and a real one later isn't");
  const order = () => [...a.html("todayList").matchAll(/id="act-(\w)-wk2"/g)].map((m) => m[1]).join("");
  assert.equal(order(), "ab");
  a.ctx.toggleDone("a", "wk2", true);
  assert.equal(order(), "ab", "the ticked row keeps its place");
  assert.ok(/ held/.test(row(a, "act-a-wk2")) && /undoHeld/.test(row(a, "act-a-wk2")) && !/toggleDone\('a','wk2'/.test(row(a, "act-a-wk2")), "it says Done and offers its own Undo");
  assert.equal(a.el("todayCount").textContent, "1", "but it's off the count at once");
  assert.equal(a.cached().find((m) => m.id === "a").completed.includes("wk2"), true, "and saved at once");
  a.ctx.toggleDone("b", "wk2", true);
  a.ctx.undoHeld("a|wk2");                                             // the first one, not only the last
  assert.ok(!a.find("a").completed.includes("wk2") && a.find("b").completed.includes("wk2"), "each row's Undo is its own");
  a.ctx.toastUndoGo(); assert.ok(a.find("b").completed.includes("wk2"), "the bar went with the row that was undone");
  a.releaseNow(); assert.equal(order(), "a", "then the row goes");

  // Undo puts back that tick and nothing else, even two on one person
  a = boot({ members: [P("a", "Ann A", 9, { missed: ["d1_text"], completed: ["intro"], doneMeta: {} })] });
  a.ctx.toggleDone("a", "wk2", true); a.ctx.toggleDone("a", "d1_text", true); a.ctx.undoHeld("a|wk2");
  assert.deepEqual([a.find("a").completed.join(), a.find("a").missed.join()], ["intro,d1_text", ""]);
  a.ctx.undoHeld("a|d1_text"); assert.deepEqual([a.find("a").completed.join(), a.find("a").missed.join()], ["intro", "d1_text"]);

  /* 2. an intro: nothing is saved or sent until the Undo time is up */
  const calls = [], fetchFn = async (u, o) => { calls.push([u, o]); return { ok: true, json: async () => ({ mine: [], missed: [] }) }; };
  const cloud = (members, rows = {}) => ({ cloud: { rows: { roster: members, retention: [], seeded: true, "member-notes": {}, ...rows }, auth: { session: { access_token: "tok", user: { email: "dan@x" } } } }, fetch: fetchFn });
  const guides = () => calls.filter((c) => /guides-now/.test(c[0]));
  a = boot(cloud([P("n", "Nina N", null, { completed: [] })])); await settle(60);
  a.ctx.toggleDone("n", "intro", true); await settle(500);
  assert.ok(!a.find("n").completed.includes("intro") && !guides().length, "still only on this screen");
  assert.ok(/ held/.test(row(a, "act-n-intro")) && a.el("todayCount").textContent === "0");
  a.ctx.undoHeld("n|intro"); await a.release(); await settle(500);
  assert.ok(!a.find("n").completed.includes("intro") && !guides().length && !a.stored("bsj_held"), "undone: it never happened");
  a.ctx.toggleDone("n", "intro", true); await a.release(); await settle(600);
  assert.ok(a.cloud.table.get("roster")[0].completed.includes("intro"), "left alone, it goes through");
  assert.equal(a.cloud.table.get("roster")[0].doneBy.intro, "Dan");
  assert.equal(guides().length, 1); assert.equal(guides()[0][1].headers.Authorization, "Bearer tok", "and says who is asking");
  // the page is shut inside those seconds: the next visit finishes it
  a = boot({ ...cloud([P("n", "Nina N", null, { completed: [] })]), stored: { bsj_held: json([{ jid: "j1", do: "tick", list: "members", id: "n", key: "intro", who: "Grace", at: new Date().toISOString() }]) } }); await settle(700);
  assert.ok(a.cloud.table.get("roster")[0].completed.includes("intro") && a.cloud.table.get("roster")[0].doneBy.intro === "Grace" && !a.stored("bsj_held"));

  /* 3. "Checked in" and "Card and fizz sent" wait for the Undo time too */
  const card = { cards: { k1: { contactId: "k1", name: "Ann Iversary", email: "", address: [], date: ymd(0), card: "", label: "" }, k2: { contactId: "k2", name: "Tom Orrow", address: [], date: ymd(1) }, k3: { contactId: "k3", name: "Yes Terday", address: [], date: ymd(-1) } } };
  a = boot(cloud([], { "anniversary-cards": card })); await settle(60);
  assert.ok(/>Today</.test(row(a, "act-ac-k1", "retTodayList") || ""), "an anniversary today says Today");
  assert.ok(/>Tomorrow</.test(row(a, "act-ac-k2", "retTodayList")) && />1 day late</.test(row(a, "act-ac-k3", "retTodayList")));
  const sent = () => a.cloud.table.get("anniversary-cards").cards.k1.sent;
  a.ctx.acMarkSent("k1"); assert.ok(/ held/.test(row(a, "act-ac-k1", "retTodayList"))); await settle(50); assert.ok(!sent(), "GHL isn't told yet");
  a.ctx.undoHeld("ac|k1"); await settle(50); assert.ok(!sent() && />Done<\/button>/.test(row(a, "act-ac-k1", "retTodayList")));
  a.ctx.acMarkSent("k1"); await a.release(); assert.equal(sent().by, "Dan"); assert.equal(row(a, "act-ac-k1", "retTodayList"), null);
  a.ctx.taMarkCheckedIn("g1"); await settle(50); assert.ok(!a.cloud.table.get("member-notes").g1);
  a.ctx.undoHeld("risk|g1"); await a.release(); assert.ok(!a.cloud.table.get("member-notes").g1);
  a.ctx.taMarkCheckedIn("g1"); await a.release(); assert.equal(a.cloud.table.get("member-notes").g1.length, 1);

  /* 4. the whole-journey tables say what changed, and give it back */
  a = boot({ members: [P("a", "Ann A", 9)], retention: [M("m", "Mo M", 40)] });
  a.ctx.tableCellTap("a", "wk2"); assert.ok(/Done: Ann, Week 2 check-in/.test(a.html("toast")) && /Undo/.test(a.html("toast")));
  a.ctx.tableCellTap("a", "wk2"); assert.ok(a.find("a").missed.includes("wk2"));
  a.ctx.toastUndoGo(); assert.ok(a.find("a").completed.includes("wk2") && !a.find("a").missed.includes("wk2"), "back one step, not to the start");
  a.ctx.retTableCellTap("m", "day30"); assert.ok(a.findMember("m").completed.includes("day30")); a.ctx.toastUndoGo(); assert.ok(!a.findMember("m").completed.includes("day30"));
  a = boot({ members: [P("n", "Nina N", null, { completed: [] })] });
  a.ctx.tableCellTap("n", "intro"); assert.ok(!a.find("n").completed.length && a.ctx.cellStatus(a.find("n"), { id: "intro", phase: "intro" }) === "done");
  a.ctx.tableCellTap("n", "intro"); await a.release(); assert.ok(!a.find("n").completed.length, "tapping it again takes it back");

  /* 5. reset start asks by name, and comes back whole */
  a = boot({ members: [P("a", "Ann Archer", 9, { pausedDays: 3, extraDays: 7 })] });
  const was = json(a.find("a")); let asked = "";
  a.ctx.confirm = (t) => { asked = t; return false; }; a.ctx.resetStart("a");
  assert.ok(/Ann Archer/.test(asked) && /7 days/.test(asked)); assert.equal(json(a.find("a")), was, "No means nothing happens");
  a.ctx.confirm = () => true; a.ctx.resetStart("a"); assert.equal(a.find("a").day0, null);
  a.ctx.toastUndoGo(); assert.equal(json(a.find("a")), was);

  /* 6. overdue check-ins stay, one per person, and every screen has the same number */
  a = boot({ members: [P("a", "Ann A", 34), P("b", "Bob B", 23, { completed: ["intro"] }), P("c", "Cat C", 7), P("d", "Dee D", 50), P("e", "Eve E", 9, { pausedAt: daysFromToday(-1) }),
    P("f", "Fay F", 9, { outcome: "stayed" }), P("g", "Gil G", 9, { outcome: "left", pausedAt: daysFromToday(-2) })] });
  const due = (id) => { const x = a.ctx.checkinDue(a.find(id)); return x && [x.item.id, x.late]; };
  assert.deepEqual(due("a"), ["wk5", 6]); assert.deepEqual(due("b"), ["d1_text", 22], "the oldest, once"); assert.deepEqual(due("c"), ["wk2", 0], "due today isn't late");
  assert.deepEqual(due("d"), ["wk6", 15], "still there after the last day"); for (const id of ["e", "f", "g"]) assert.equal(due(id), null, id);
  assert.equal(a.ctx.dueToday(a.find("b")).length, 1);
  assert.equal(a.ctx.homeUrgent().length, 3); assert.equal(a.el("ciCount").textContent, "4"); assert.equal(a.el("todayCount").textContent, "4");
  assert.ok(/>3 late</.test(a.html("ciBoard")) && /1 due today/.test(a.html("ciBoard")));
  a.find("d").outcome = "left"; assert.equal(due("d"), null, "until somebody says what they decided");

  /* 7. nobody with an outcome is on the board, and search says what happened to them */
  assert.deepEqual(a.ctx.ciPeople().map((p) => p.m.id).sort().join(""), "abce");
  const found = (n) => a.ctx.findPeople(n)[0].sub;
  assert.ok(/^Left/.test(found("Gil"))); assert.ok(/^Stayed on/.test(found("Fay"))); assert.ok(/^Paused/.test(found("Eve")));
  a.find("g").dnf = { at: ymd(0) }; assert.ok(/^Didn’t finish/.test(found("Gil")));
  const win = (id) => { a.ctx.openPerson(id); return a.html("ciDrawer"); };
  assert.ok(!/Resume journey/.test(win("g"))); assert.ok(/Resume journey/.test(win("e"))); a.ctx.closePerson();

  /* 8. days are counted by the calendar, across both clock changes */
  const at = (s) => new Date(s + "T00:00:00").getTime();
  assert.equal(a.ctx.dayGap(at("2027-03-27"), at("2027-03-29")), 2, "clocks go forward"); assert.equal(a.ctx.dayGap(at("2026-10-24"), at("2026-10-26")), 2, "clocks go back");
  assert.equal(a.ctx.daysUntil(ymd(0)), 0); assert.equal(a.ctx.daysUntil(ymd(1)), 1);
  assert.equal(a.ctx.lateBy(daysFromToday(0)), 0); assert.equal(a.ctx.lateBy(daysFromToday(-1)), 1); assert.equal(a.ctx.lateBy(daysFromToday(1)), 0);

  /* 9. adding guides is for signed-in coaches */
  const src = require("fs").readFileSync(require.resolve("../netlify/functions/guides-now-background.js"), "utf8");
  assert.ok(src.indexOf("coachFrom(event)") > 0 && src.indexOf("coachFrom(event)") < src.indexOf("await guidesNow("));
  assert.equal((await require("../netlify/functions/guides-now-background.js").handler({ body: json({ id: "n" }), headers: {} })).statusCode, 401);
  console.log("safe-taps.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
