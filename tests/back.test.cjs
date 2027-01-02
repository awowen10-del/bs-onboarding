// Back: every screen has an address, Back closes an open window first, then goes to the screen before.
const assert = require("assert"), fs = require("fs"), path = require("path"); const { boot, daysFromToday } = require("./lib/env.cjs");
const SAM = { id: "sam", name: "Sam Secret", coach: "Dan", day0: daysFromToday(-8), booked: daysFromToday(-8), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null };
// a browser's history, near enough: going back is not instant, and the page is told afterwards
const browser = (hash = "") => {
  const a = boot({ members: [SAM] }), c = a.ctx, list = [{ s: null, h: hash }]; let at = 0, left = false;
  c.location = { hash, pathname: "/", search: "" };
  const put = (s, u) => { const h = (u.split("#")[1] || ""); return { s, h: h ? "#" + h : "" }; };
  c.history = { get state() { return list[at].s; }, get length() { return list.length; },
    pushState(s, t, u) { list.length = at + 1; list.push(put(s, u)); at++; c.location.hash = list[at].h; },
    replaceState(s, t, u) { list[at] = put(s, u); c.location.hash = list[at].h; },
    go(n) { setTimeout(() => { if (at + n < 0) { left = true; return; } if (at + n >= list.length) return; at += n; c.location.hash = list[at].h; c.navPop({ state: list[at].s }); }, 1); } };
  const wait = () => new Promise((r) => setTimeout(r, 12)), back = async () => { c.history.go(-1); await wait(); };
  return { a, c, list, wait, back, hash: () => c.location.hash, left: () => left, shown: (v) => a.el("view-" + v).classList.contains("active"), open: (id) => a.el(id).classList.contains("show"),
    do: async (f) => { f(c); c.navSync(); await wait(); } };
};
(async () => {
  let b = browser(); b.c.navStart(); assert.equal(b.hash(), "", "home is the plain address");
  // each screen has its own address, all different, and its address opens it
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"), seen = new Set();
  for (const [, tk, v] of html.matchAll(/data-tracker="(\w+)" data-view="([\w-]+)"/g)) {
    if (v === "imports") continue;
    await b.do((c) => { c.showTracker(tk); c.setTab(tk, v); }); const h = b.hash(); assert.ok(h && !seen.has(h), v + " has its own address: " + h); seen.add(h);
    const fresh = browser(h); fresh.c.navShow(fresh.c.navRead(h)); assert.ok(fresh.shown(v), h + " opens " + v);
  }
  assert.ok(seen.size >= 9, "found the tabs: " + seen.size); assert.ok(seen.has("#retention/attendance"));
  // the menu opens Today's moves; Back goes to the tab you were on
  b = browser(); b.c.navStart();
  await b.do((c) => c.navGo("onboarding")); await b.do((c) => c.setTab("onboarding", "playbook")); await b.do((c) => c.navGo("retention"));
  await b.back(); assert.ok(b.shown("playbook"), "back on the Playbook"); await b.back(); assert.ok(b.shown("today")); await b.back(); assert.equal(b.hash(), ""); assert.ok(!b.left());
  // a window first, then the screen
  await b.do((c) => c.navGo("onboarding")); await b.do((c) => c.openPerson("sam")); await b.do((c) => c.openEdit("sam"));
  await b.back(); assert.ok(!b.open("modalBg") && b.open("ciBg")); await b.back(); assert.ok(!b.open("ciBg") && b.shown("today")); await b.back(); assert.equal(b.hash(), "", "then the screen before");
  // closed with its own button, it leaves no dead step behind
  await b.do((c) => c.navGo("onboarding")); await b.do((c) => c.openPerson("sam")); await b.do((c) => c.closePerson()); await b.back(); assert.equal(b.hash(), "");
  // something unsaved: Back asks, and No keeps it open and keeps its step
  await b.do((c) => c.navGo("onboarding")); await b.do((c) => c.openPerson("sam")); await b.do((c) => c.openNotes("sam")); b.c.closeNotes = () => {};
  await b.back(); assert.ok(b.open("notesBg") && b.open("ciBg"), "still there"); assert.equal(b.c.history.state.win, 2);
  // nobody's name or id in any of it
  assert.ok(!/sam|secret/i.test(JSON.stringify(b.list)), "no names or ids in the address or the history");
  // people have these bookmarked
  for (const [h, v] of [["#check-ins", "checkins"], ["#checkins", "checkins"], ["#shift-notes", "shifts"]]) { b = browser(h); b.c.navShow(b.c.navRead(h)); assert.ok(b.shown(v), h); }
  assert.equal(b.c.navRead("#made-up"), "");
  // a refresh with a window open: it's put back first (placeFinish), and its step is still there, not doubled
  b = browser("#onboarding/today"); b.c.history.replaceState({ bsj: 1, a: "onboarding/today", win: 0, y: 0 }, "", "/#onboarding/today"); b.c.history.pushState({ bsj: 1, a: "onboarding/today", win: 1, y: 0 }, "", "/#onboarding/today");
  b.c.navShow("onboarding/today"); b.c.openPerson("sam"); b.c.navStart(); await b.wait(); assert.equal(b.list.length, 2); await b.back(); assert.ok(!b.open("ciBg") && b.shown("today"));
  // the next coach starts on home
  b.c.navForget(); assert.equal(b.hash(), ""); assert.equal((html.match(/navForget\(\); location\.reload\(\)/g) || []).length, 2, "on both ways of signing out");
  console.log("back.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
