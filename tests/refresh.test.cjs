// A refresh brings a coach back to the screen they were on. A new tab, or a different coach, starts on home.
const assert = require("assert"); const { boot, daysFromToday } = require("./lib/env.cjs");
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const SAM = { id: "sam", name: "Sam", coach: "Grace", day0: daysFromToday(-1), booked: daysFromToday(-1), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null };
const coaches = { "dan@x": { name: "Dan", role: "coach", active: true }, "grace@x": { name: "Grace", role: "coach", active: true } };
const start = async (who = "dan@x") => { const a = boot({ cloud: { rows: { roster: [SAM], seeded: true }, auth: { coaches, session: { access_token: "t", user: { email: who } } } } }); await tick(); a.ctx.location = { hash: "" }; return a; };
const tab = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
const shown = (a) => ["today", "checkins", "members", "birthdays", "playbook", "ret-today", "ret-members", "ret-attendance", "ret-catchups", "shifts", "rota", "holidays", "events", "sops"].filter((v) => a.el("view-" + v).classList.contains("active"));
const reopen = async (store, who) => { const a = await start(who); a.ctx.sessionStorage = store; const p = a.ctx.placeRead(); await a.ctx.placeFinish(p, a.ctx.placeStart(p)); return a; };
(async () => {
  const views = { onboarding: ["today", "checkins", "members", "playbook"], retention: ["ret-today", "ret-members", "ret-attendance", "ret-catchups"], shifts: ["birthdays", "rota", "holidays", "events", "sops"] };
  for (const tk in views) for (const v of views[tk]) {
    const store = tab(), a = await start(); a.ctx.sessionStorage = store; a.ctx.showTracker(tk); a.ctx.setTab(tk, v); a.ctx.placeSave();
    assert.deepEqual(shown(await reopen(store)), [v], "back on " + v);
  }
  const store = tab(); let a = await start(); a.ctx.sessionStorage = store;
  assert.equal(a.ctx.placeRead(), null, "a new tab has nowhere to go back to");
  a.ctx.enterTracker("onboarding"); a.ctx.setTab("onboarding", "members"); a.el("search").value = "sa"; a.ctx.openPerson("sam"); a.ctx.placeSave();
  let b = await reopen(store); assert.ok(b.el("personBg").classList.contains("show"), "their window is open again"); assert.equal(b.el("search").value, "sa");
  b = await reopen(store, "grace@x"); assert.deepEqual(shown(b), [], "another coach starts on home"); assert.ok(!b.el("personBg").classList.contains("show"));
  a.ctx.goHome(); a.ctx.closePerson(); a.ctx.placeSave(); assert.deepEqual(shown(await reopen(store)), [], "home comes back as home");
  store.m.bsj_place = "{broken"; assert.equal(a.ctx.placeRead(), null);
  console.log("refresh.test.cjs: OK");
})().catch((e) => { console.error(e); process.exit(1); });
