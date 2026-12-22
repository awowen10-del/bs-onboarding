// The tutorial (address ends ?tour). Two things must never slip: nothing in it can reach the real
// database or the real server jobs, and what it teaches has to match what the tracker does.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html"), practice = read("tour/practice.js"), words = read("tour/steps.js");
const { ITEMS, GROUPS } = require("../netlify/lib/shifts.js");

// the pretend world has to be in place before the real database library or the app
const loader = html.search(/tour\/practice\.js\?v=\d+"><\\\/script>/);
assert.ok(loader > 0, "the page loads the tutorial's pretend world");
assert.ok(loader < html.indexOf("supabase-js"), "before the real database library");
assert.ok(html.includes("if(/[?&]tour\\b/.test(location.search) && (()=>{ try{ return sessionStorage.getItem('bsj_tour_ok')==='1'"), "and only when the address says so, in a tab Ash opened it from");
assert.ok(/async function startTour\(\)\{\s*if\(!me \|\| me\.role!=='owner'\) return;/.test(html), "only Ash can start it");
assert.strictEqual((html.match(/class="tour(btn|-start)" hidden/g) || []).length, 2, "its buttons start hidden, and only Ash's sign-in shows them");
assert.strictEqual((html.match(/onclick="startTour\(\)"/g) || []).length, 2, "a button on the menu, and one on home for phones");

// run it with nothing but a pretend window, and try to get out
let left = 0;
const w = { fetch: () => { left++; }, XMLHttpRequest: function () { left++; }, WebSocket: function () { left++; } };
const real = { getItem: () => null, setItem: () => { real.writes = (real.writes || 0) + 1; } };
Object.defineProperty(w, "localStorage", { configurable: true, get: () => real });
Object.assign(w, { window: w, Date, Response, navigator: {}, setTimeout, Promise, console, JSON, Map, weekKeyOfTs: (t) => "w" + Math.floor(t / 6048e5) });
vm.createContext(w); vm.runInContext(practice, w);
(async () => {
  assert.strictEqual(new w.Date().getDay(), 1, "it is always Monday in the tutorial");
  const call = async (job, b) => (await w.fetch("/.netlify/functions/" + job, { body: JSON.stringify(b) })).json();
  assert.strictEqual((await call("shift", { action: "save", answers: {}, notes: [] })).practice, true, "sending a checklist is practice");
  assert.ok((await call("anything-else", {})).error, "a job it doesn't know is refused");
  assert.throws(() => new w.XMLHttpRequest(), /Practice/); assert.throws(() => new w.WebSocket("x"), /Practice/);
  w.supabase = { createClient: () => { left++; } };
  const db = w.supabase.createClient();
  await db.from("bodysculpt").upsert({ key: "roster", value: [] });
  assert.strictEqual((await db.from("bodysculpt").select("*").in("key", ["roster"])).data[0].value.length, 0, "saves land in memory");
  w.localStorage.setItem("a", 1);
  assert.strictEqual(left, 0, "nothing left the page"); assert.ok(!real.writes, "and this device's real storage wasn't touched");
  assert.strictEqual(JSON.stringify(w.tourItems.ITEMS), JSON.stringify(ITEMS), "the pretend checklist asks the real questions: copy netlify/lib/shifts.js into tour/practice.js");
  assert.strictEqual(JSON.stringify(w.tourItems.GROUPS), JSON.stringify(GROUPS));
  assert.ok(!/@(?!pretend\.test)[a-z]+\.[a-z]/i.test(practice), "no real email addresses in a public file");

  // the words
  const t = { window: {}, document: {}, innerWidth: 1280 }; t.goHome = () => {};
  for (const m of words.matchAll(/go:([A-Za-z]+)[,}]/g)) t[m[1]] = t[m[1]] || (() => {});
  delete t.risk; delete t.today; delete t.board;
  vm.createContext(t); vm.runInContext(words, t);
  const steps = t.window.TOUR.flatMap((l) => l.steps);
  steps.forEach((s) => {
    assert.ok(s.h, "every step has a heading");
    if (s.k === "flow") assert.ok(s.n.length > 2 && s.n.length < 7, s.h); else if (s.k === "quiz") assert.ok(s.a, s.h); else assert.ok(s.p && s.p.length < 175, "short enough to read out: " + s.h);
    if (!s.k) assert.ok(s.at && s.go, "it points at something: " + s.h);
  });
  ITEMS.filter((i) => !i.inside).forEach((i) => assert.ok(words.includes("#shQ-" + i.id), "every checklist question is taught: " + i.id));
  assert.ok(!/—|\p{Extended_Pictographic}/u.test(JSON.stringify(t.window.TOUR)), "no long dashes or emoji");
  console.log("tour: ok, " + t.window.TOUR.length + " levels, " + steps.length + " steps");
})().catch((e) => { console.error(e); process.exit(1); });
