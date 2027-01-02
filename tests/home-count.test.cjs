// Home adds up: the headline is the number of things under "Yours", and nothing of yours is anywhere else.
const assert = require("assert"); const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const words = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const P = (id, day, coach, more) => ({ id, name: "P " + id, coach, day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro", "d1_text"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
const all = ["intro", "d1_text", "wk2", "wk3", "wk4", "wk5"];
const shift = (id, back, coach, late) => ({ id, day: new Date(Date.now() - back * 864e5).toISOString().slice(0, 10), part: "early", coaches: [coach], late });
const people = [P("a", 7, "Dan"), P("b", 23, "Dan", { completed: ["intro", "d1_text", "wk2", "wk3"] }), P("c", 7, "Grace"), P("d", 30, "Dan", { completed: all }), P("e", 31, "Grace", { completed: all })];
const home = async (role, name, shifts) => { const a = boot({ cloud: { rows: { seeded: true, "member-notes": {}, roster: people, retention: [] }, auth: { coaches: { "x@x": { name, role, active: true } }, session: { access_token: "t", user: { email: "x@x" } } } },
  fetch: async () => ({ ok: true, json: async () => shifts }) }); await settle(80); a.ctx.renderAll(); return a; };
const group = (a, label) => { const h = a.html("homeUrgent"), i = h.indexOf('<div class="group-label">' + label); if (i < 0) return ""; const j = h.indexOf('<div class="group-label">', i + 10); return h.slice(i, j < 0 ? undefined : j); };
const count = (g) => Number((g.match(/class="gcount">(\d+)/) || [])[1]), rows = (g) => (g.match(/class="(?:sh-job|urgent-row|action)[ "]/g) || []).length;
(async () => {
  const a = await home("coach", "Dan", { mine: [shift("m", 0, "Dan")], missed: [shift("x1", 2, "Grace", true), shift("x2", 3, "Gaz", true), shift("x3", 4, "Grace", true)] });
  const lead = () => words(a.html("homeLead")), yours = group(a, "Yours"), n = Number(lead().match(/Dan, (\d+) to do/)[1]);
  assert.equal(n, 4, "his checklist, two check-ins and one decision: " + lead()); assert.equal(count(yours), n); assert.equal(rows(yours), n, "the headline is what you can see under Yours");
  assert.ok(/post-session checklist/.test(yours) && yours.indexOf("checklist") < yours.indexOf("home-act-"), "the checklist is first"); assert.ok(/P D</.test(yours) && !/P E</.test(yours), "his own decision is his");
  // order: yours, the team, then other people's decisions
  const h = a.html("homeUrgent"), at = ["Yours", "Rest of the team", "Decisions needed"].map((l) => h.indexOf('<div class="group-label">' + l)); assert.ok(at[0] === 0 && at[0] < at[1] && at[1] < at[2], String(at));
  assert.ok(/P E</.test(group(a, "Decisions needed")) && !/P D</.test(group(a, "Decisions needed")), "nobody is in two places");
  // missed checklists are one card, and it opens Shift notes
  const team = group(a, "Rest of the team"); assert.equal((h.match(/checklists? missed/gi) || []).length, 1); assert.ok(/onclick="shiftNotes\(\)[^>]*>\s*<span>\s*<b>3 checklists missed<\/b>/.test(team)); assert.equal(count(team), rows(team));
  // ticked: off both numbers at once, still there to undo
  a.ctx.toggleDone("a", "wk2", true); assert.ok(lead().startsWith("Dan, 3 to do")); assert.equal(count(group(a, "Yours")), 3); assert.equal(rows(group(a, "Yours")), 4);
  // the practice checklist is on Shift notes, not here
  const o = await home("owner", "Ash", { mine: [], missed: [] }); assert.ok(!/Practice/.test(o.html("homeUrgent") + o.html("homeLead"))); assert.ok(/nothing with your name on it/.test(o.html("homeLead")));
  o.ctx.shiftNotes(); await settle(20); assert.ok(/Practise a checklist/.test(o.html("shiftBody")));

  // the 1-year gift waits for people who have stopped coming
  const ymd = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10), gift = (last) => { const t = { id: "g1", tid: "1", name: "Gia Gift", email: "g@x", since: ymd(366), plan: "Gold" };
    o.ctx.__t.tuAtt = { updated: new Date().toISOString(), upcomingRead: new Date().toISOString(), members: [t], weeks: { 1: {} }, last: last === null ? {} : { 1: ymd(last) }, upcoming: {}, openGym: {} };
    o.ctx.__t.retention = [{ id: "g", name: "Gia Gift", email: "g@x", joined: daysFromToday(-366), completed: ["welcome_card", "day30", "day60"], missed: [], doneMeta: {} }]; return o.ctx.retJobs().some((j) => j.key === "anniversary"); };
  assert.deepEqual([gift(5), gift(59), gift(60), gift(345), gift(5)], [true, true, false, false, true], "60 days away, no gift; back in, it's due again");
  console.log("home-count.test.cjs: OK"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
