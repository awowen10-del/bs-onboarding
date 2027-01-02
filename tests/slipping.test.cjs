// Who's slipping away (22 Dec 2026): the At Risk groups and their order, staff left out, nobody on
// that list reading "On track", closures worked out, and a missed birthday kept for a week.
const assert = require("assert");
const { boot, daysFromToday } = require("./lib/env.cjs");
const D = 864e5, y = (d) => new Date(Date.now() - d * D).toISOString().slice(0, 10);

/* ---------- 1: the groups ---------- */
{
  const app = boot({}), c = app.ctx, W = {}, last = {}, members = [];
  const add = (name, since, counts, lastIn, more) => { const tid = String(members.length + 1); members.push({ id: "g" + tid, name, tid, since: y(since), plan: "Membership - Gold", ...more });
    W[tid] = {}; counts.forEach((n, i) => { W[tid][c.isoWeekKeyOf(Date.now() - (counts.length - i) * 7 * D)] = n; }); if (lastIn != null) last[tid] = y(lastIn); };
  add("Small Drop", 300, [2, 2, 2, 2, 2, 2, 1, 1], 9);
  add("Big Drop", 300, [3, 3, 3, 3, 1, 1, 0, 0], 15);
  add("New Quiet", 60, [2, 1, 1, 0, 0, 0, 0], 30);
  add("New Quieter", 70, [2, 1, 0, 0, 0, 0, 0, 0], 45);
  add("Zero Eight", 400, [0, 0, 0, 0, 0, 0, 0, 0], 80);
  add("Zero Longer", 700, [0, 0, 0, 0, 0, 0, 0, 0], 200);
  add("Year Gone", 900, [0, 0, 0, 0, 0, 0, 0, 0], 400);
  add("Coming In", 300, [2, 2, 2, 2, 2, 2, 2, 2], 3);
  add("Stella Staff", 400, [3, 3, 3, 3, 0, 0, 0, 0], 40, { staff: true });
  add("Zero Paused", 400, [0, 0, 0, 0, 0, 0, 0, 0], 80, { paused: true });
  c.__t.taActions = { items: [] }; c.__t.taNotes = {}; c.__t.taExtrasLoaded = true;
  c.__t.tuAtt = { updated: new Date().toISOString(), upcomingRead: true, upcoming: {}, members, weeks: W, last };
  const names = () => { const r = c.taRisk(); return Object.fromEntries(Object.keys(r).filter((k) => r[k].length).map((k) => [k, r[k].map((x) => x.t.name)])); };
  assert.deepEqual(names(), { top: ["New Quieter", "New Quiet", "Big Drop", "Small Drop"], rest: ["Coming In"], long: ["Zero Eight", "Zero Longer"], check: ["Year Gone"] });

  // the screen: every group has its heading, and staff aren't on it
  c.setTaView("risk"); const h = app.html("taTable");
  const at = ['Check in with these<span class="gcount">4</span>', "Not been in for 8 weeks or more", "Check their membership", "Also no bookings"].map((t) => h.indexOf(t));
  assert.ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), JSON.stringify(at));
  assert.ok(!h.includes("Stella") && !h.includes("Zero Paused"));
  assert.ok(/little while since we've seen you/.test(c.taCheckinMsg(members[4])) && /not got any sessions booked/.test(c.taCheckinMsg(members[0])));

  // nobody on the list is "On track" on the table or their profile
  const chip = (n) => { c.openTaProfile(members.find((m) => m.name === n).id); return /ta-chip [^"]*">([^<]*)</.exec(app.html("taProfileBody") || app.html("taProfile"))[1]; };
  assert.equal(chip("Coming In"), "Nothing booked"); assert.equal(chip("Year Gone"), "Check their membership"); assert.equal(chip("Small Drop"), "At risk"); assert.equal(chip("Stella Staff"), "Staff");
  c.setTaView("all"); assert.ok(!app.html("taTable").includes(">On track<"));
  c.__t.tuAtt.upcoming = { 8: [new Date(Date.now() + 2 * D).toISOString()] };
  assert.equal(chip("Coming In"), "On track", "booked in and coming twice a week");

  // checked in with: off the ten for a week. Somebody long gone doesn't use up one of the ten
  c.__t.taNotes = { g4: [{ type: "attendance", text: "Checked in: no sessions booked", at: new Date().toISOString() }], g5: [{ type: "attendance", text: "Checked in: been away a while", at: new Date().toISOString() }] };
  assert.deepEqual(c.taRisk().top.map((r) => r.t.name), ["New Quiet", "Big Drop", "Small Drop"]);
  assert.equal(c.riskJobLeft(), 3);
}

/* ---------- 2: bank holidays and closures ---------- */
{
  const app = boot({}), c = app.ctx, on = (a, b) => [...c.closuresBetween(new Date(a + "T00:00").getTime(), new Date(b + "T00:00").getTime())];
  assert.deepEqual([2026, 2027, 2028].map((n) => c.easterSunday(n).toDateString().slice(4, 10)), ["Apr 05", "Mar 28", "Apr 16"]);
  assert.deepEqual(on("2027-03-22", "2027-03-28"), ["Good Friday"]);
  assert.deepEqual(on("2026-12-21", "2027-01-03"), ["Christmas", "New Year"]);
  assert.deepEqual(on("2027-08-30", "2027-08-30"), ["the August bank holiday"]);
  assert.deepEqual(on("2027-02-01", "2027-02-28"), []);
  c.__t.cuBlocks = { "2027-02-10T17:00": { dan: { why: "Away" } } }; assert.deepEqual(on("2027-02-08", "2027-02-14"), [], "Dan being away isn't the gym being shut");
  c.__t.cuBlocks = { "2027-02-10T17:00": { dan: { why: "Gym closed for painting" } } }; assert.deepEqual(on("2027-02-08", "2027-02-14"), ["Gym closed for painting"]);
}

/* ---------- 3: a missed birthday stays for a week ---------- */
{
  const dob = (n) => { const d = new Date(daysFromToday(n)); return "1991-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const M = (id, name, n, joined = 200, more) => ({ id, name, joined: daysFromToday(-joined), completed: ["welcome_card"], missed: [], doneMeta: {}, dob: dob(n), ...more });
  const app = boot({ retention: [M("a", "Three Ago", -3), M("b", "Seven Ago", -7), M("c", "Eight Ago", -8), M("d", "In Two", 2), M("e", "Joined Since", -4, 2), M("f", "Ignored", -2, 200, { birthdayIgnored: true })] });
  const h = app.html("retTodayList");
  assert.deepEqual([...h.matchAll(/id="act-(\w)-birthday"/g)].map((m) => m[1]), ["b", "a", "d"]);
  assert.ok(h.includes(">3 days late<") && h.includes(">7 days late<") && /happy belated birthday/.test(h));
  app.ctx.birthdayTick("a", "retention"); app.releaseNow();
  assert.ok(!app.html("retTodayList").includes('id="act-a-birthday"'), "ticked: it doesn't come back as next year's");
  assert.equal(app.ctx.birthdayDue(app.findMember("a")), false);
}
console.log("slipping: ok");
