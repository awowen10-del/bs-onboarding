// Several coaches in the tracker at once: nobody's work is lost, whoever saves first, whether or
// not live updates got through, and a laptop that wakes up with an old copy can't put it back.
const assert = require("assert");
const { boot, daysFromToday } = require("./lib/env.cjs");
const w = (ms) => new Promise((r) => setTimeout(r, ms)), copy = (x) => JSON.parse(JSON.stringify(x));
const P = (id, more) => ({ id, name: id.toUpperCase(), coach: "Grace", day0: daysFromToday(-1), booked: daysFromToday(-1), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, ...more });
const people = [...Array(12)].map((_, i) => P("p" + i));
const coaches = Object.fromEntries(["Dan", "Gaz", "Grace", "Ash"].map((n) => [n.toLowerCase() + "@x", { name: n, role: "coach", active: true }]));
const start = async (who, db, auth = {}, more = {}) => { const c = Object.assign(auth, { db, coaches, session: { access_token: "t", user: { email: who + "@x" } } });
  const a = boot({ cloud: { rows: { roster: copy(people), retention: [], seeded: true, "member-notes": {} }, auth: c }, ...more }); a.auth = c; await w(40); return a; };
const row = (db, k = "roster") => db.table.get(k), one = (db, id) => row(db).find((m) => m.id === id);
(async () => {
  // 1. Gaz's laptop slept through Dan's work (no live updates), then he ticks someone else
  let db = {}, dan = await start("dan", db), gaz = await start("gaz", db, { live: false });
  dan.ctx.toggleDone("p0", "d1_text", true); await w(600);
  assert.ok(!gaz.find("p0").completed.includes("d1_text"), "his screen is out of date");
  gaz.ctx.toggleDone("p1", "d1_text", true); await w(600);
  assert.ok(one(db, "p0").completed.includes("d1_text") && one(db, "p1").completed.includes("d1_text"), "both ticks are there");
  assert.deepEqual([one(db, "p0").doneBy.d1_text, one(db, "p1").doneBy.d1_text], ["Dan", "Gaz"]);
  assert.ok(gaz.find("p0").completed.includes("d1_text"), "and his screen has caught up");
  assert.ok(dan.find("p1").completed.includes("d1_text"), "Dan hears about it live");
  // 2. same client, different things; and one unticks while the other ticks
  dan.find("p0").personal = "Likes dogs"; dan.ctx.save(); gaz.find("p0").coach = "Gaz"; gaz.ctx.save(); await w(900);
  assert.deepEqual([one(db, "p0").personal, one(db, "p0").coach], ["Likes dogs", "Gaz"]);
  dan.ctx.toggleDone("p0", "d1_text", false); gaz.ctx.toggleDone("p0", "wk2", true); await w(900);
  assert.ok(!one(db, "p0").completed.includes("d1_text") && one(db, "p0").completed.includes("wk2"), "the untick and the tick both stand");
  // 3. removing and adding people
  const n = row(db).length; dan.ctx.removeMember("p5"); gaz.ctx.toggleDone("p6", "d1_text", true); await w(900);
  assert.equal(row(db).length, n - 1); assert.ok(!one(db, "p5"), "stays removed"); assert.ok(one(db, "p6").completed.includes("d1_text"));
  // 4. four coaches, slow internet, all ticking at once
  db = {}; const four = await Promise.all(["dan", "gaz", "grace", "ash"].map((c) => start(c, db, { lag: 25, live: c !== "ash" })));
  await w(120);
  for (let i = 0; i < 12; i++) { four[i % 4].ctx.toggleDone("p" + i, "d1_text", true); four[(i + 1) % 4].ctx.toggleDone("p" + i, "wk2", true); await w(Math.random() * 90); }
  for (let i = 0; i < 40 && !row(db).every((m) => m.completed.includes("d1_text") && m.completed.includes("wk2")); i++) await w(150);
  assert.ok(row(db).every((m) => m.completed.includes("d1_text") && m.completed.includes("wk2")), "all 24 ticks survive");
  assert.deepEqual(row(db).map((m) => m.doneBy.d1_text), [...Array(12)].map((_, i) => ["Dan", "Gaz", "Grace", "Ash"][i % 4]));
  // 5. "Checked in" on two members at once
  four.forEach((a, i) => a.ctx.taMarkCheckedIn("m" + (i % 2))); await Promise.all(four.map((a) => a.release())); await w(1500); assert.equal(row(db, "member-notes").m0.length + row(db, "member-notes").m1.length, 4);
  // 6. no internet: kept, shown as not saved, and added on top of what others did meanwhile
  db = {}; dan = await start("dan", db); const off = {}; gaz = await start("gaz", db, off);
  gaz.auth.offline = true; const gz = gaz; gz.ctx.toggleDone("p2", "d1_text", true); await w(600);
  assert.ok(!one(db, "p2").completed.includes("d1_text")); assert.ok(/Not saved/.test(gz.el("syncBanner").textContent)); assert.ok(gz.stored("bsj_pending_roster"));
  dan.ctx.toggleDone("p3", "d1_text", true); await w(600);
  const kept = gz.stored("bsj_pending_roster");
  gaz.auth.offline = false; await gz.ctx.refreshFromCloud(); await w(100);
  assert.ok(one(db, "p2").completed.includes("d1_text") && one(db, "p3").completed.includes("d1_text")); assert.equal(gz.stored("bsj_pending_roster"), null);
  // …even if the page was closed before it could save
  gaz.ctx.toggleDone("p2", "d1_text", false); await w(600);
  const again = await start("gaz", db, {}, { stored: { bsj_pending_roster: kept } }); await w(600);
  assert.ok(one(db, "p2").completed.includes("d1_text") && one(db, "p3").completed.includes("d1_text"));
  // 7. an answer with nobody in it (locked out) is never saved over
  db.table.delete("roster"); again.ctx.toggleDone("p4", "d1_text", true); await w(600);
  assert.ok(!db.table.has("roster")); assert.ok(/sign in again/.test(again.el("syncBanner").textContent));
  // 8. nothing changed, nothing written
  db = {}; dan = await start("dan", db); const writes = db.upserts.length; dan.ctx.save(); await w(600); await dan.ctx.refreshFromCloud(); assert.equal(db.upserts.length, writes);
  console.log("two-coaches.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
