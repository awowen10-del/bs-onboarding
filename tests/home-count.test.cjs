// Home adds up: the headline is the number of things under Overdue and Today, and nothing of yours is anywhere else.
const assert = require("assert"); const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const words = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const P = (id, day, coach, more) => ({ id, name: "P " + id, coach, day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro", "d1_text"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
const all = ["intro", "d1_text", "wk2", "wk3", "wk4", "wk5"];
const shift = (id, back, coach, late) => ({ id, day: new Date(Date.now() - back * 864e5).toISOString().slice(0, 10), part: "early", coaches: [coach], late });
const people = [P("a", 7, "Dan"), P("b", 23, "Dan", { completed: ["intro", "d1_text", "wk2", "wk3"] }), P("c", 7, "Grace"), P("d", 30, "Dan", { completed: all }), P("e", 31, "Grace", { completed: all })];
const home = async (role, name, shifts) => { const a = boot({ cloud: { rows: { seeded: true, "member-notes": {}, roster: people, retention: [] }, auth: { coaches: { "x@x": { name, role, active: true } }, session: { access_token: "t", user: { email: "x@x" } } } },
  fetch: async () => ({ ok: true, json: async () => shifts }) }); await settle(80); a.ctx.renderAll(); return a; };
const at1 = (h, label, from = 0) => { const m = new RegExp('<h2 class="g-h[^"]*">' + label).exec(h.slice(from)); return m ? from + m.index : -1; };
const group = (a, label) => { const h = a.html("homeUrgent"), i = at1(h, label); if (i < 0) return ""; const j = at1(h, "", i + 10); return h.slice(i, j < 0 ? undefined : j); };
const count = (g) => Number((g.match(/class="gcount">(\d+)/) || [])[1]), rows = (g) => (g.match(/class="action[ "]/g) || []).length;
(async () => {
  const a = await home("coach", "Dan", { mine: [shift("m", 0, "Dan")], missed: [shift("x1", 2, "Grace", true), shift("x2", 3, "Gaz", true), shift("x3", 4, "Grace", true)] });
  const lead = () => words(a.html("homeLead")), yours = group(a, "Overdue") + group(a, "Today"), n = Number(lead().match(/Dan, (\d+) to do/)[1]);
  assert.equal(n, 4, "his checklist, two check-ins and one decision: " + lead()); assert.equal(count(group(a, "Overdue")) + count(group(a, "Today")), n, "Overdue and Today add up to the title"); assert.ok(/class="g-h over"/.test(group(a, "Overdue")) && !/checklist/.test(group(a, "Overdue"))); assert.equal(rows(yours), n, "the headline is what you can see under them");
  assert.ok(/post-session checklist/.test(yours) && group(a, "Today").indexOf("checklist") < group(a, "Today").indexOf("home-act-"), "the checklist is first"); assert.ok(/P D</.test(yours) && !/P E</.test(yours), "his own decision is his");
  // order: yours, the team, then other people's decisions
  const h = a.html("homeUrgent"), at = ["Overdue", "Today", "For the team", "Decisions needed"].map((l) => at1(h, l)); assert.ok(at[0] === 0 && at.every((n, i) => !i || n > at[i - 1]), String(at));
  assert.ok(/P E</.test(group(a, "Decisions needed")) && !/P D</.test(group(a, "Decisions needed")), "nobody is in two places");
  // missed checklists are one card, and it opens Shift notes
  const team = group(a, "For the team"); assert.equal((h.match(/checklists? missed/gi) || []).length, 1); assert.ok(/onclick="event.stopPropagation\(\);shiftNotes\(\)[^>]*>3 checklists missed<\/button>/.test(team)); assert.equal(count(team), rows(team));
  // ticked: off both numbers at once, still there to undo
  a.ctx.toggleDone("a", "wk2", true); assert.ok(lead().startsWith("Dan, 3 to do")); const now = group(a, "Overdue") + group(a, "Today"); assert.equal(count(group(a, "Overdue")) + count(group(a, "Today")), 3); assert.equal(rows(now), 4);
  // one solid button on the page, and it starts the checklist
  assert.deepEqual([...a.html("homeUrgent").matchAll(/class="btn sm main"[^>]*>([^<]*)/g)].map((m) => m[1]), ["Start"]);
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
