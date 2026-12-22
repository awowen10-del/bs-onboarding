// Search, counts and wording (22 Dec 2026): Find reaches everyone at the gym, the member numbers
// agree, one set of words, names tidied on the screen only, imports are the owner's.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const D = 864e5, y = (d) => new Date(Date.now() - d * D).toISOString().slice(0, 10);
const C = (id, name, day, more) => ({ id, name, coach: "Grace", day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
const M = (id, name, more) => ({ id, name, joined: daysFromToday(-50), coach: "Dan", completed: [], missed: [], doneMeta: {}, ...more });

/* ---------- 1: find ---------- */
{
  const app = boot({ members: [C("c", "Sam Challenger", 5)], retention: [M("r", "Sam Onlist", { email: "sam@x" }), M("l", "Sam Leftus", { left: true })] }), c = app.ctx;
  const t = (id, name, more) => ({ id, name, tid: id, since: y(400), plan: "Membership - Gold", ...more });
  c.__t.tuAtt = { updated: "", weeks: {}, last: {}, members: [t("1", "Sam Onlist", { email: "sam@x" }), t("2", "Sam Gymonly"), t("3", "Sam Staffer", { staff: true })].concat(Array.from({ length: 20 }, (_, i) => t("m" + i, "Zoe Number" + i))) };
  assert.deepEqual([...c.findPeople("sam")].map((r) => r.kind + ":" + r.name), ["challenger:Sam Challenger", "gym:Sam Gymonly", "member:Sam Onlist", "gym:Sam Staffer", "member:Sam Leftus"], "everyone, once each");
  app.el("findInput").value = "zoe"; c.renderFind(); assert.ok(/8 more\. Keep typing/.test(app.html("findList")), "never cuts people off without saying so");
  c.findGo("gym", "2"); assert.ok(app.html("taProfileBody").includes("Sam Gymonly"));
  // the counts: the banner, the menu and the list are the same number, and the big one says what it is
  c.renderAll(); assert.equal(app.el("retCount").textContent, "1");
  assert.ok(/<strong>1<\/strong> member looked after on this list\. All <strong>22<\/strong> are on Attendance/.test(app.html("retTodayBanner")), app.html("retTodayBanner"));
}

/* ---------- 2: names ---------- */
{
  const c = boot({}).ctx;
  for (const [a, b] of [["SARAH O'BRIEN", "Sarah O'Brien"], ["sarah Jones", "Sarah Jones"], ["Sarah JONES", "Sarah Jones"], ["Ian McHugh", "Ian McHugh"], ["Jan van der Berg", "Jan van der Berg"], ["JJ Smith", "JJ Smith"], ["anne-marie cole", "Anne-Marie Cole"], ["", ""]]) assert.equal(c.ciName(a), b);
  const app = boot({ members: [C("c", "WENDY WOOD", 9)] });
  app.ctx.setTodayView("table"); app.ctx.openPerson("c");
  assert.ok(![app.html("todayList"), app.html("todayTable"), app.html("memberList"), app.html("personBody")].join().includes("WENDY"), "tidy on every screen");
  assert.equal(app.find("c").name, "WENDY WOOD", "and never in the record");
}

/* ---------- 3: one set of words ---------- */
{
  const shown = HTML.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/trialist|Not on the clock|>Missed|Missed ✕|'Missed'|>Actioned|'Actioned'/.test(shown));
  const { ITEMS } = require("../netlify/lib/shifts.js"); if (ITEMS) assert.ok(!/trialist/.test(JSON.stringify(ITEMS)));
  assert.ok(!/trialist/.test(fs.readFileSync(path.join(__dirname, "../netlify/lib/shifts.js"), "utf8")));
}

/* ---------- 4: the whole journey, and when a membership started ---------- */
{
  const app = boot({ members: [C("n", "Now Nora", 9), C("f", "Fin Fred", 60), C("s", "Stay Sue", 60, { outcome: "stayed", signedUp: true }), C("l", "Left Len", 20, { outcome: "left" })] });
  app.ctx.setTodayView("table"); const [top, under] = app.html("todayTable").split("<details");
  assert.ok(/Now Nora/.test(top) && !/Fin Fred|Stay Sue|Left Len/.test(top)); assert.ok(/Finished or left<\/span><span class="gcount">3</.test(under) && /Fin Fred/.test(under));
  const card = (id) => app.ctx.memberCardHtml(app.find(id));
  assert.ok(/Membership starts /.test(card("n")) && /Membership started /.test(card("s")) && /6 weeks finished /.test(card("f")));
}

/* ---------- 5: the checklist marks everything at once ---------- */
{
  const app = boot({}), c = app.ctx, sf = (c.__t.sf = { items: [{ id: "tick", type: "check" }, { id: "yn", type: "yesno", askOn: "no", ask: "x" }, { id: "who", type: "people" }], a: {}, notes: [], bad: null, msg: "" });
  assert.deepEqual(Object.keys(c.shMissing()), ["tick", "yn", "who"]); assert.equal(c.shMissing().tick, "Not done yet?");
  sf.a = { tick: { v: false }, yn: { v: "no", text: "" }, who: { v: "yes" } }; assert.deepEqual(Object.keys(c.shMissing()), ["yn", "who"], "saying it's not done is an answer");
  sf.bad = c.shMissing(); c.shOk("yn"); assert.ok(/^One question/.test(sf.msg)); c.shOk("who"); assert.equal(sf.msg, "");
}

/* ---------- 6: imports are the owner's ---------- */
(async () => {
  const as = async (role) => { const a = boot({ cloud: { rows: { roster: [], seeded: true }, auth: { coaches: { "a@x": { name: "Ash", role, active: true } }, session: { access_token: "t", user: { email: "a@x" } } } } }); await settle(60); return a; };
  const o = await as("owner"), k = await as("coach");
  assert.ok(!o.el("tabImports").classList.contains("hide") && k.el("tabImports").classList.contains("hide"));
  o.ctx.showTracker("shifts"); assert.equal(o.ctx.setTab("shifts", "imports"), "imports"); k.ctx.showTracker("shifts"); assert.equal(k.ctx.setTab("shifts", "imports"), "shifts");
  assert.ok(!/openImport\(|att-file/.test(HTML.split('id="view-imports"')[1].split("</section>").slice(1).join("").split("<script>")[0].replace(/<div class="modal-bg"[\s\S]*/, "")));
  console.log("words: ok"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
