// The front door. Each coach has their own login; Supabase checks it and nothing in the page can.
// Nothing loads until it is right, a login that isn't one of ours gets nowhere, and what a coach
// does carries their name without anyone picking it.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot, daysFromToday } = require("./lib/env.cjs");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
assert.ok(!/GYM_PASSWORD|TEAM_EMAIL|sb_secret_|service_role|Who sent it\?|Who checked in\?|Who's doing this/.test(html), "no password, private key or name picker in the page");
const tick = () => new Promise((r) => setTimeout(r, 20));
const SAM = { id: "sam", name: "Sam", coach: "Grace", day0: daysFromToday(-1), booked: daysFromToday(-1), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null };
const rows = { roster: [SAM], seeded: true, "member-notes": {} };
const row = (name, active = true) => ({ name, role: "coach", active });
(async () => {
  let app = boot({ cloud: { rows, auth: { password: "right", coaches: { "dan@x": row("Dan"), "gone@x": row("Gone", false) } } } }); await tick();
  const shut = () => !app.el("gate").classList.contains("hide"), said = () => app.el("gateErr").textContent;
  const go = async (e, p) => { app.el("gateEmail").value = e; app.el("gatePw").value = p; app.el("gateBtn").__fire("click"); await tick(); };
  assert.ok(shut(), "closed until signed in");
  await go("", "right"); assert.ok(shut() && /email first/.test(said()));
  await go("dan@x", ""); assert.ok(shut() && /Type your password/.test(said()));
  await go("dan@x", "bodysculpt"); assert.ok(shut() && /Wrong email or password/.test(said()), "the old password is no use");
  await go("stranger@x", "right"); assert.ok(shut() && /isn't set up/.test(said()), "a login that isn't a coach");
  await go("gone@x", "right"); assert.ok(shut() && /isn't set up/.test(said()), "a coach who has been switched off");
  assert.equal(app.cloud.client.auth.session, null, "…and neither is left signed in"); assert.equal(app.cloud.upserts.length, 0);
  await go(" Dan@X ", "right"); assert.ok(!shut()); assert.equal(app.el("gatePw").value, "");
  assert.equal(app.ctx.taWho(), "Dan");
  // what he does has his name on it
  app.ctx.toggleDone("sam", "d1_text", true); assert.equal(app.find("sam").doneBy.d1_text, "Dan");
  app.ctx.toggleDone("sam", "d1_text", false); assert.ok(!app.find("sam").doneBy.d1_text);
  app.ctx.taMarkCheckedIn("g1"); await app.release();
  assert.equal(app.cloud.lastWriteTo("member-notes").value.g1[0].by, "Dan");
  // a device already signed in goes straight in; one whose coach has since been switched off does not
  const s = { access_token: "t", user: { email: "dan@x" } };
  app = boot({ cloud: { rows, auth: { session: s } } }); await tick(); assert.ok(!shut());
  app = boot({ cloud: { rows, auth: { session: s, coaches: { "dan@x": row("Dan", false) } } } }); await tick(); assert.ok(shut() && /isn't set up/.test(said()));
  app = boot({ cloud: { rows, auth: { down: true } } }); await tick();
  await go("dan@x", "right"); assert.ok(shut() && /internet/.test(said()));
  // first time, or forgotten: code by email, then their own password
  {
    const asked = [], auth = { password: "forgotten-one", code: "123456" };
    const start = (o = {}) => boot({ cloud: { rows, auth: { ...auth, ...o } }, stored: o.stored, fetch: async (u, x) => { asked.push([u, JSON.parse(x.body)]); return { ok: true, json: async () => ({ ok: true }) }; } });
    app = start(); await tick();
    const press = async (id) => { app.el(id).__fire("click"); await tick(); }, on = (id) => !app.el(id).classList.contains("hide");
    await press("gateSend"); assert.equal(asked.length, 0); assert.ok(/email first/.test(said()));
    app.el("gateEmail").value = "Dan@x"; await press("gateSend");
    assert.deepEqual(asked, [["/.netlify/functions/coach-code", { email: "dan@x" }]]); assert.ok(on("gateCodeBox") && !on("gateIn"));
    app.el("gateCode").value = "999999"; await press("gateCodeBtn"); assert.ok(shut() && on("gateCodeBox") && /isn't right/.test(said()));
    app.el("gateCode").value = " 123 456 "; await press("gateCodeBtn"); assert.ok(shut() && on("gateNewBox"), "a code alone doesn't let them in: they choose a password first");
    app.el("gateNew").value = "short"; await press("gateNewBtn"); assert.ok(shut() && /8 characters/.test(said()));
    app.el("gateNew").value = "my own words"; app.el("gateNew2").value = "my own word"; await press("gateNewBtn"); assert.ok(shut() && /don't match/.test(said()));
    app.el("gateNew2").value = "my own words"; await press("gateNewBtn"); assert.ok(!shut()); assert.equal(app.ctx.taWho(), "Dan"); assert.equal(app.el("gateNew").value, "");
    assert.equal(app.stored("bsj_choose_pw"), null);
    // closed the page halfway: still has to choose one
    app = start({ session: s, stored: { bsj_choose_pw: "1" } }); await tick(); assert.ok(shut() && on("gateNewBox"));
  }
  // whose login it is, on every screen; and a shared device that asks, then signs out by itself
  {
    const s = { access_token: "t", user: { email: "dan@x" } }, ago = (min) => String(Date.now() - min * 60000);
    const open = async (stored) => { const a = boot({ cloud: { rows, auth: { session: s, password: "right" } }, stored }); a.reloads = 0; a.ctx.location = { reload() { a.reloads++; }, hash: "" }; await tick(); return a; };
    const asks = (a) => a.ctx.__t.asking;
    app = await open({ bsj_last_used: ago(600) }); assert.ok(!app.el("whoBar").classList.contains("hide")); app.ctx.checkIdle(); assert.ok(!asks(app) && !app.reloads, "a coach's own phone is never asked");
    app = await open({ bsj_shared: "1", bsj_last_used: ago(29) }); app.ctx.checkIdle(); assert.ok(!asks(app));
    app.ctx.localStorage.setItem("bsj_last_used", ago(31)); let stopped = 0;
    app.ctx.touched({ type: "pointerdown", preventDefault() { stopped++; }, stopPropagation() {} }); assert.ok(asks(app) && stopped === 1, "the first tap after a gap is asked about, not acted on");
    app.ctx.touched({ type: "keydown", preventDefault() {}, stopPropagation() {} }); assert.ok(asks(app), "touching it isn't an answer");
    app.ctx.answered(app.ctx.stillMe); assert.ok(asks(app), "a click already on its way when the question appears isn't an answer");
    await new Promise((r) => setTimeout(r, 850)); app.ctx.answered(app.ctx.stillMe); assert.ok(!asks(app)); app.ctx.checkIdle(); assert.ok(!asks(app), "answered: not asked again straight away"); assert.equal(app.ctx.taWho(), "Dan");
    app.ctx.localStorage.setItem("bsj_last_used", ago(121)); app.ctx.checkIdle(); await tick();
    assert.equal(app.cloud.client.auth.session, null, "two hours: signed out"); assert.equal(app.reloads, 1); assert.equal(app.stored("bsj_signed_out"), "1");
    app = await open({ bsj_shared: "1", bsj_last_used: ago(40) }); assert.ok(!shut() && asks(app), "opened again after 40 minutes: asked");
    app = await open({ bsj_shared: "1", bsj_last_used: ago(700) }); await tick(); assert.equal(app.cloud.client.auth.session, null); assert.ok(shut(), "next morning: signed out before anything shows");
    // ticking the box at the door is remembered on that device
    app = boot({ cloud: { rows, auth: { password: "right" } } }); await tick(); app.el("gateShared").checked = true; app.el("gateShared").__fire("change"); assert.equal(app.stored("bsj_shared"), "1");
  }
  console.log("login.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
