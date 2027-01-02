// One window per person, the Challengers list, Birthdays, Find, and the crosses key.
const assert = require("assert"), fs = require("fs"), path = require("path"); const { boot, daysFromToday } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const C = (id, name, day, x = {}) => ({ id, name, coach: "Dan", day0: day === null ? null : daysFromToday(-day), booked: daysFromToday(-(day || 0)), firstSessionDone: day !== null, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...x });
const M = (id, name, x = {}) => ({ id, name, coach: "Gaz", email: "", joined: daysFromToday(-100), completed: [], missed: [], doneMeta: {}, checks: {}, ...x });
const dob = (n) => { const d = new Date(daysFromToday(n)), p = (v) => String(v).padStart(2, "0"); return "1988-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };

/* 1. the same window however you get there, whatever state they're in */
{
  const a = boot({ members: [C("w", "Wes Week", 9), C("n", "Ned New", null, { completed: [] }), C("f", "Fin Fred", 60), C("l", "Len Left", 20, { outcome: "left" }), C("p", "Pam Pause", 20, { pausedAt: daysFromToday(-2) })] }), c = a.ctx;
  for (const id of ["w", "n", "f", "l", "p"]) {
    c.openPerson(id); const name = a.html("ciDrawer"); c.closePerson(); c.ciOpen(id); assert.equal(a.html("ciDrawer"), name, id);
    assert.ok(a.el("ciBg").classList.contains("show") && /Their journey/.test(name) && /Edit details/.test(name) && /removeMember/.test(name), id); c.ciClose();
  }
  assert.ok(!/personBg|personBody/.test(HTML), "the second window has gone");
  c.openPerson("w"); c.didntFinish("w"); assert.ok(a.el("ciBg").classList.contains("show") && /Undo decision/.test(a.html("ciDrawer")), "it stays open, with the way back");
  c.openPerson("f"); assert.ok(/what did they decide/.test(a.html("ciDrawer")) && !/Leaving early/.test(a.html("ciDrawer")), "asked once, at the top");
}
/* 2. the line, the filter and Home give one number for decisions, and a paused person isn't in it */
{
  const a = boot({ members: [C("a", "Ann", 30), C("b", "Bob", 60), C("p", "Pam", 40, { pausedAt: daysFromToday(0) }), C("e", "Eve", 9), C("x", "Xan", 36, { extraDays: 14 })] }), c = a.ctx;
  c.renderConvBar(); const n = c.decisionsDue().length; assert.equal(n, 2);
  assert.ok(a.html("convBar").includes(`<b>${n}</b> to decide`));
  assert.ok(new RegExp('data-filter="undecided"[\\s\\S]*?tally">' + n + "<").test(a.html("memberFilters")));
}
/* 3. free weeks: the same words on the card, in the window and in Find */
{
  const a = boot({ members: [C("f", "Fay Free", 33, { sixStart: daysFromToday(10) })] }), c = a.ctx, say = "Free weeks, day 33";
  c.openPerson("f"); for (const h of [c.memberCardHtml(a.find("f")), a.html("ciDrawer"), c.findPeople("fay")[0].sub]) assert.ok(h.includes(say) && !/0 of 42/.test(h), h.slice(0, 200));
}
/* 4. Find: somebody who finished and joined is there once, as a member */
{
  const a = boot({ members: [C("c", "Sam Same", 60, { outcome: "stayed" }), C("d", "Sam Other", 9)], retention: [M("m", "Sam Same", { fromChallenger: "c" })] });
  assert.deepEqual(a.ctx.findPeople("sam").map((r) => r.name + ":" + r.tag).sort(), ["Sam Other:Challenger", "Sam Same:Member"]);
}
/* 5. Birthdays: two months, buttons only when it's close, and who's missing one */
{
  const a = boot({ twoMonths: true, retention: [M("s", "Soon Sue", { dob: dob(3) }), M("f", "Far Fred", { dob: dob(150) }), M("g", "Gone Gil", { dob: dob(-4) }), M("n", "No Nell")] }), h = () => a.html("birthdayList");
  assert.ok(h().includes("Soon Sue") && !h().includes("Far Fred") && /Show the whole year \(1 more\)/.test(h()));
  assert.ok(h().includes("Gone Gil"), "one missed last week still shows, even from last month");
  a.ctx.__t.bdayYear = true; a.ctx.renderBirthdays(); const row = (n) => h().split('<div class="bday-row').find((r) => r.includes(n)).split("</details>")[0].split('<button type="button" class="home-more')[0];
  assert.ok(/>Done</.test(row("Soon Sue")) && !/bday-act/.test(row("Far Fred")));
  assert.ok(/1 person has no date of birth</.test(h()) && /openRetEdit\('n'\)/.test(h()) && !/Show examples/.test(HTML));
}
/* 6. a cross means what the key says, and GoTeamUp is GoTeamUp */
{
  const a = boot({ retention: [M("m", "Mo", { joined: daysFromToday(-40), missed: ["welcome_card", "day30"] })] }); a.ctx.setRetTodayView("table"); const h = a.html("retTodayTable");
  assert.ok(/Mo, Welcome card: not sent/.test(h) && /couldn’t reach them"/.test(h) && /Card or gift not sent/.test(h));
  assert.ok(!/(?<!Go)TeamUp/.test(HTML)); assert.ok(HTML.includes('href="https://bodysculpt4.trainerize.com" target="_blank" rel="noopener"'));
}
console.log("one-window.test.cjs: OK");
