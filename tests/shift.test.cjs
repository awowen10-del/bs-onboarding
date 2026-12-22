// The post-session checklist: whose shift, who was in, what's saved, and where it goes.
const assert = require("assert");
Object.assign(process.env, { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_KEY: "svc", TEAMUP_TOKEN: "t", GHL_TOKEN: "g", WEBHOOK_SECRET: "sec", SLACK_WEBHOOK_URL: "https://slack.test/team", SLACK_ASH_WEBHOOK_URL: "https://slack.test/ash", URL: "https://site.test" });
const S = require("../netlify/lib/shifts"), fn = require("../netlify/functions/shift"), watch = require("../netlify/functions/shift-watch-background");
const D = S.FIRST_DAY, realNow = Date.now; let now = Date.parse(D + "T11:30:00Z"); Date.now = () => now;
const ev = (h, who, x = {}) => ({ id: h, name: "Bodysculpt PT", status: "active", starts_at: `${D}T${h}:00:00Z`, ends_at: `${D}T${h}:50:00Z`, instructors: who.map((name) => ({ name })), ...x });
let packs, events, people, tables, slack, notes, slackDown, tuDown, handed, tick;
const reset = () => {
  tick = 0; slackDown = tuDown = false; handed = []; slack = { team: [], ash: [] }; notes = {};
  events = [ev("06", ["Grace Terry"]), ev("10", ["Grace Terry"]), ev("11", ["Dan Baker"], { name: "Unstuck Chat with a Coach" }), ev("16", ["Gareth Scott", "Daniel Baker"]), ev("20", ["Gareth Scott"]), ev("17", ["Dan Baker"], { status: "cancelled" })];
  people = [["Emma Goulden", "em@x", "attended"], ["emma dalby", "ed@x", "attended"], ["New Person", "np@x", "attended"], ["Luke Purcell", "lp@x", "late_cancelled"], ["Not Coming", "nc@x", "not_registered"], ["Helpful", "HS@x", "attended"]].map(([n, email, status], i) => ({ status, event: ev("06", []), customer: { id: 100 + i, first_name: n.split(" ")[0], last_name: n.split(" ")[1], email } }));
  const pack = (i, n, email, from, to, status = "active") => ({ status, start_date: from, expiration_date: to, customer: { id: i, first_name: n.split(" ")[0], last_name: n.split(" ")[1], email } });
  packs = [pack(100, "Emma Goulden", "em@x", "2026-12-01", "2027-01-10"), pack(200, "Robbie Untracked", "ru@x", "2026-12-01", "2027-01-02"), pack(201, "Not Started", "ns@x", "2027-01-04", "2027-02-14"), pack(202, "Ran Out", "ro@x", "2026-11-01", "2026-12-12"), pack(900, "Old Hand", "oh@x", "2026-11-01", "2026-12-12", "completed")];
  tables = { bodysculpt: { roster: { value: [{ id: "em", name: "Emma Goulden", email: "em@x" }, { id: "lp", name: "Luke Purcell", email: "LP@x" }, { id: "gone", name: "Left Already", outcome: "left" }] },
    "attendance-teamup": { value: { members: [{ id: "ghlEmmaDalby1", tid: "101", name: "Emma Dalby", email: "ed@x", since: "2026-11-20" }, { id: "ghlOldHand001", tid: "900", name: "Old Hand", email: "oh@x", since: "2024-01-01" }] } },
    retention: { value: [{ id: "ret1", name: "Just Stayed", email: "js@x", joined: Date.parse("2026-12-18") }, { id: "ret2", name: "Old Hand", email: "oh@x" }, { id: "ret3", name: "Moved Away", left: true }] },
    "checkin-briefs": { value: { briefs: { em: { period: { from: "2026-12-14", to: "2026-12-20" }, slack: [], current: { period: { from: "2026-12-21" }, slack: [] } } } } } }, shift_checklists: {} };
};
const contacts = [{ id: "ghlEmmaGould1", firstName: "Emma", lastName: "Goulden", email: "em@x" }, { id: "ghlEmmaDalby1", firstName: "Emma", lastName: "Dalby", email: "ed@x" }];
global.fetch = async (url, o = {}) => {
  const u = new URL(url), b = o.body && JSON.parse(o.body), q = (k) => u.searchParams.get(k), res = (s, v) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(v), json: async () => JSON.parse(JSON.stringify(v)) });
  if (u.host === "slack.test") { if (slackDown) return res(500, {}); slack[u.pathname.slice(1)].push(b); return res(200, {}); }
  if (u.host === "site.test") { handed.push(b.id); return res(202, {}); }
  if (u.host === "goteamup.com") { if (tuDown) return res(500, {}); if (u.pathname.endsWith("/events")) return o.headers["Teamup-Request-Mode"] === "customer" && o.headers.Authorization.startsWith("Token") ? res(200, { results: events }) : res(403, {}); if (u.pathname.endsWith("/memberships")) return res(200, { results: [{ id: 1, name: "Membership - Gold" }, { id: 6, name: "6 Week Challenge" }] }); if (u.pathname.endsWith("/customer_memberships")) { assert.equal(q("membership"), "6"); return res(200, { results: packs }); } return res(200, { results: people }); }
  if (u.host === "sb.test") {
    if (u.pathname === "/auth/v1/user") { const t = o.headers.Authorization.slice(7); return ["dan", "grace", "gaz", "ash"].includes(t) ? res(200, { email: t + "@x" }) : res(401, {}); }
    if (u.pathname.endsWith("/coaches")) { const all = ["Ash", "Dan", "Gaz", "Grace"]; const e = q("email"); return res(200, e ? all.filter((n) => "eq." + n.toLowerCase() + "@x" === e).map((name) => ({ name, role: name === "Ash" ? "owner" : "coach" })) : all.map((name) => ({ name }))); }
    const T = tables[u.pathname.split("/").pop()];
    if (o.method === "POST") { if (T[b.key]) return res(409, {}); T[b.key] = { value: b.value, updated_at: b.updated_at }; return res(201, [{}]); }
    if (o.method === "PATCH") { const k = q("key").slice(3), r = T[k]; if ("eq." + r.updated_at !== q("updated_at") && !(q("updated_at") === "is.null" && !r.updated_at)) return res(200, []); T[k] = { value: b.value, updated_at: new Date(Date.parse(b.updated_at) + ++tick).toISOString() }; return res(200, [{}]); }
    if (q("key").startsWith("like.")) return res(200, Object.keys(T).filter((k) => k.startsWith("20")).sort().reverse().map((k) => T[k]));
    const r = T[q("key").slice(3)]; return res(200, r ? [r] : []);
  }
  if (u.pathname === "/contacts/search" && b.filters) return res(200, { contacts: [{ id: "st1", firstName: "Helpful", lastName: "Staff", email: "hs@x", tags: ["staff"] }, { id: "st2", firstName: "Old", lastName: "Hand", email: "oh@x", tags: ["staffordshire"] }] });
  if (u.pathname === "/contacts/search") return res(200, { contacts: contacts.filter((c) => (c.firstName + " " + c.lastName).toLowerCase() === b.query.toLowerCase()) });
  if (u.pathname.endsWith("/duplicate")) return res(200, { contact: contacts.find((c) => c.email === q("email")) || null });
  const [, , id, sub] = u.pathname.split("/"); if (!sub) return contacts.some((c) => c.id === id) ? res(200, { contact: contacts.find((c) => c.id === id) }) : res(404, {});
  if (o.method === "POST") { (notes[id] = notes[id] || []).push({ id: "n" + ++tick, body: b.body, dateAdded: "2026-12-23" }); return res(201, {}); }
  return res(200, { notes: notes[id] || [] });
};
const call = async (who, body) => { const r = await fn.handler({ httpMethod: "POST", headers: { authorization: "Bearer " + who }, body: JSON.stringify(body) }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
const E = D + "-early", L = D + "-late";
const no = () => Object.fromEntries(S.ITEMS.map((i) => [i.id, i.type === "check" ? { v: true } : { v: i.id === "trainerize" || i.id === "onboarding" ? "yes" : "no" }]));
(async () => {
  reset();
  assert.equal((await call("nobody", { action: "home" })).status, 401);
  // whose shift
  let r = await call("grace", { action: "home" }); assert.deepEqual(r.mine.map((s) => [s.id, s.late, s.sessions]), [[E, false, 2]], "chats aren't sessions");
  assert.deepEqual((await call("gaz", { action: "home" })).mine.map((s) => [s.id, s.coaches]), [[L, ["Dan", "Gaz"]]]);
  assert.deepEqual((await call("dan", { action: "home" })).mine.map((s) => s.id), [L], "a chat or a cancelled class doesn't put him on the morning");
  assert.deepEqual((await call("ash", { action: "home" })).missed, [], "nothing is missed yet");
  // GoTeamUp swaps the coach: it moves with them
  events[0].instructors = events[1].instructors = [{ name: "Gareth Scott" }]; now += 21 * 60000;
  assert.deepEqual((await call("grace", { action: "home" })).mine, []); events[0].instructors = events[1].instructors = [{ name: "Grace Terry" }]; now += 21 * 60000; await call("grace", { action: "home" });
  // who was in, and which list they're on
  r = await call("grace", { action: "open", id: E }); const by = Object.fromEntries(r.people.map((p) => [p.name, p]));
  assert.deepEqual([by["Emma Goulden"].group, by["Emma Dalby"].group, by["Old Hand"].group, by["New Person"].group], ["six", "new90", "member", "other"]);
  assert.deepEqual([by["Emma Goulden"].here, by["Luke Purcell"].here, by["Old Hand"].here, by["Not Coming"], by["Left Already"]], ["came", "cancelled late", undefined, undefined, undefined]);
  assert.deepEqual([by["Just Stayed"].group, by["Moved Away"], r.people.filter((p) => p.name === "Old Hand").length], ["new90", undefined, 1], "just stayed on counts as a member; nobody twice"); assert.ok(!JSON.stringify(r.people).includes("@"), "no emails go to the page"); assert.ok(!r.items.some((i) => i.when), "the Monday jobs are only on a Monday");
  // GoTeamUp says who's on the 6 weeks, today
  assert.deepEqual([by["Robbie Untracked"].group, by["Not Started"], by["Ran Out"], by["Old Hand"].group, by["Luke Purcell"].group], ["six", undefined, undefined, "member", "six"], "live packs count, future and finished don't, the Challengers list still does");
  assert.equal(r.people.filter((p) => p.name === "Emma Goulden").length, 1); assert.ok(by["Emma Goulden"].pid.startsWith("r:"), "still their own card"); assert.ok(!r.items.some((i) => i.id === "atrisk"));
  assert.deepEqual([S.itemsFor("2027-01-04"), S.itemsFor("2027-01-11")].map((l) => l.filter((i) => i.when).length), [1, 0]);
  assert.ok(!Object.keys(by).some((n) => n.startsWith("Helpful")), "staff who train aren't clients"); assert.ok(by["Old Hand"], "only the exact tag counts");
  // practice: Ash only, real names, and nothing leaves
  { const before = JSON.stringify(tables), A = no(); A.six = { v: "yes" };
    assert.equal((await call("grace", { action: "open", id: "practice" })).status, 403); assert.equal((await call("grace", { action: "save", id: "practice", answers: A })).status, 403);
    const o = await call("ash", { action: "open", id: "practice" }); assert.ok(o.shift.practice && o.people.length > 3);
    assert.equal((await call("ash", { action: "save", id: "practice", answers: { ...A, wow: {} }, notes: [] })).status, 400, "same rules as the real one");
    const d = await call("ash", { action: "save", id: "practice", answers: A, notes: [{ q: "six", pid: by["Emma Goulden"].pid, text: "Trying it" }] });
    assert.ok(d.practice && d.slackPost.some((t) => t.includes("*Emma Goulden*: Trying it")));
    assert.equal(JSON.stringify(tables), before, "nothing saved"); assert.deepEqual([slack.team.length, slack.ash.length, handed.length, Object.keys(notes).length], [0, 0, 0, 0], "nothing sent"); }
  // nothing half done gets in
  const A = no(); for (const [x, m] of [[{ ...A, six: {} }, /Answer/], [{ ...A, six: { v: "yes" } }, /Add who/], [{ ...A, other: { v: "yes" } }, /Fill in/]]) { const e = await call("grace", { action: "save", id: E, answers: x, notes: [] }); assert.equal(e.status, 400); assert.match(e.error, m); }
  assert.equal(slack.team.length, 0);
  // a real one
  Object.assign(A, { six: { v: "yes" }, new90: { v: "yes" }, member: { v: "yes" }, other: { v: "yes", text: "Quiet one <!channel>", follow: true, who: "Ash" } });
  const N = [{ q: "six", pid: by["Luke Purcell"].pid, text: "Message him", follow: true, who: "Grace" }, { q: "six", pid: by["Emma Goulden"].pid, text: "60kg squat" }, { q: "new90", pid: by["Emma Dalby"].pid, text: "Sore knee\nswap lunges" }, { q: "member", pid: by["New Person"].pid, text: "First one back" }];
  r = await call("grace", { action: "save", id: E, token: "tok", answers: A, notes: N, by: "Ash" });
  assert.equal(r.status, 200); assert.equal(r.shift.done.by, "Grace", "the name comes from the login"); assert.equal(r.shift.slack, true); assert.deepEqual(handed, [E]);
  const post = JSON.stringify(slack.team[0]); assert.equal(slack.team.length, 1);
  for (const x of ["*Emma Goulden*: 60kg squat", "*Emma Dalby*: Sore knee", "*Luke Purcell* (cancelled late): Message him", "Follow up: Grace", "Wednesday - Early", "&lt;!channel&gt;"]) assert.ok(post.includes(x), x);
  assert.equal((await call("grace", { action: "save", id: E, token: "tok", answers: A, notes: N })).status, 200, "sent twice by a bad signal: fine");
  r = await call("dan", { action: "save", id: E, token: "zz", answers: A, notes: N }); assert.equal(r.status, 409); assert.match(r.error, /Grace has already/); assert.equal(slack.team.length, 1);
  // the clients' notes
  const bg = (b) => watch.handler({ headers: { "x-webhook-secret": "sec" }, body: JSON.stringify(b) });
  assert.equal((await watch.handler({ headers: {}, body: "{}" })).statusCode, 401);
  await Promise.all([bg({ id: E }), bg({ id: E })]); await bg({ id: E });
  assert.deepEqual(Object.values(notes).map((l) => l.length), [1, 1], "once each, whoever asks");
  assert.equal(notes.ghlEmmaGould1[0].body, `60kg squat\n\n— Training note by Grace (tracker, written Wed 23 Dec 2026, early)`);
  const shown = require("../netlify/functions/client-notes").tidy(notes.ghlEmmaDalby1[0]); assert.deepEqual([shown.text, shown.type, shown.by], ["Sore knee\nswap lunges", "Training", "Grace"]);
  const done = tables.shift_checklists[E].value; assert.deepEqual(done.notes.filter((n) => n.name).map((n) => n.ghl), ["none", "saved", "saved", "none"], "not in GHL: said, not guessed");
  // Dan's card: only the person it's about
  assert.deepEqual(tables.bodysculpt["checkin-briefs"].value.briefs.em.current.slack.map((x) => [x.text, x.coach]), [["60kg squat", "Grace"]]);
  const brief = require("../netlify/functions/checkin-brief-background")._test, lines = brief.pickedLines([done]);
  assert.deepEqual(brief.notesAbout({ id: "em", name: "Emma Goulden" }, lines, null).map((x) => x.text), ["60kg squat"], "the other Emma's knee stays off her card");
  assert.equal(brief.checklistLines([{ ts: "1798000000", ...slack.team[0] }], true).length, 0, "not read a second time from Slack");
  // follow-ups
  r = await call("dan", { action: "list" }); assert.ok(!JSON.stringify(r.shifts).includes("@")); const f = r.shifts.find((s) => s.id === E).notes.filter((n) => n.follow); assert.deepEqual(f.map((n) => n.who), ["Ash", "Grace"]);
  r = await call("dan", { action: "followup", id: E, nid: f[1].nid, done: true }); assert.equal(r.shift.notes.find((n) => n.nid === f[1].nid).followDone.by, "Dan");
  // missed: Ash told once, privately, at 24 hours and not before
  now = Date.parse(D + "T20:50:00Z") + 24 * 3600000 - 60000; await watch.run(now); assert.equal(slack.ash.length, 0);
  now += 120000; await watch.run(now); await watch.run(now + 3600000); assert.equal(slack.ash.length, 1); assert.match(slack.ash[0].text, /Wednesday late.*Dan and Gaz/s); assert.equal(slack.team.length, 1, "never in the team channel");
  assert.equal((await call("gaz", { action: "home" })).mine[0].late, true); assert.deepEqual((await call("ash", { action: "home" })).missed.map((s) => s.id), [L]);
  assert.deepEqual((await call("dan", { action: "home" })).missed, [], "only Ash sees everyone's");
  // two coaches press send together; Slack is down; GoTeamUp is down
  slackDown = tuDown = true; const both = await Promise.all(["dan", "gaz"].map((w) => call(w, { action: "save", id: L, token: w, answers: no(), notes: [] })));
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]); assert.equal(both.find((x) => x.status === 200).shift.slack, false);
  slackDown = false; await watch.run(now); assert.equal(slack.team.length, 2, "posts by itself once Slack is back"); await watch.run(now); assert.equal(slack.team.length, 2);
  assert.deepEqual((await call("ash", { action: "home" })).missed, []);
  // summer: 6am in Warrington is 5am on GoTeamUp's clock
  assert.deepEqual(S.shiftsFrom([ev("06", ["Grace Terry"], { starts_at: "2027-07-01T11:00:00Z", ends_at: "2027-07-01T11:50:00Z" })]).map((s) => s.id), ["2027-07-01-late"]);
  assert.ok(S.firstNinety("2026-12-01", "2027-03-07") && !S.firstNinety("2026-12-01", "2027-03-08"));
  Date.now = realNow; console.log("shift.test.cjs: OK");
})().catch((e) => { console.error(e); process.exit(1); });
