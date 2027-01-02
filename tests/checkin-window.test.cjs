// "Checked in": one small window with a note and a reminder, bookings beside every name, and nobody
// who's booked in being chased (Ash, 2 Jan 2027).
const assert = require("assert");
const { boot, daysFromToday, settle } = require("./lib/env.cjs");
const D = 864e5, pad = (n) => String(n).padStart(2, "0"), ymd = (n) => { const d = new Date(daysFromToday(n)); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const at = (n, h = 18) => new Date(daysFromToday(n) + h * 36e5).toISOString(), say = (n) => new Date(daysFromToday(n)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const { isoWeekKey } = require("../netlify/functions/attendance-sync-background.js");
const W = (l) => Object.fromEntries(l.map((n, i) => [isoWeekKey(Date.now() - (l.length - i) * 7 * D), n])), fade = W([3, 3, 3, 3, 1, 1, 0, 0]);
const G = (n, name) => ({ id: "contact000" + n, tid: String(n), name, email: n + "@x.test", since: ymd(-300), plan: "Gold" });
const people = [G(1, "Ruby Risk"), G(2, "Bea Booked"), G(3, "Will Waiting"), G(4, "Fred Fade")], [R, B, WL, F] = people.map((p) => p.id);
const att = (more) => ({ updated: new Date().toISOString(), bookingsAt: new Date().toISOString(), upcomingRead: true, attendedOnly: true, members: people, weeks: { 1: fade, 2: fade, 3: fade, 4: fade }, last: { 1: ymd(-20), 2: ymd(-20), 3: ymd(-20), 4: ymd(-20) },
  upcoming: { 2: [at(3), at(9)], 3: [at(5)] }, waiting: { 3: [at(5)] }, days: { 1: [ymd(-20), ymd(-3), ymd(-2)] }, ...more });
let notes, calls, ghlDown, loseAnswer;
const fetchFn = async (u, o) => {
  const b = JSON.parse((o && o.body) || "{}"); if (!/client-notes/.test(u)) return { ok: true, json: async () => ({ mine: [], missed: [] }) };
  calls.push(b); if (ghlDown) return { ok: false, json: async () => ({ error: "down" }) };
  if (b.action === "add") { notes.push({ text: b.text, at: new Date().toISOString() }); if (loseAnswer) throw new Error("lost"); }
  return { ok: true, json: async () => ({ contact: { id: b.person.ghlId, name: "x" }, how: "id", notes: notes.slice() }) };
};
const go = async (rows = {}, more = {}) => { notes = []; calls = []; ghlDown = loseAnswer = false;
  const a = boot({ cloud: { rows: { roster: [], retention: [], seeded: true, "member-notes": {}, "attendance-teamup": att(), ...rows }, auth: { session: { access_token: "tok", user: { email: "dan@x" } } } }, fetch: fetchFn, ...more });
  await settle(60); await a.ctx.taLoadExtras(true); a.ctx.renderAll(); a.row = (k) => a.cloud.table.get(k); a.top = () => a.ctx.taRisk().top.map((r) => r.t.name).sort().join(); a.list = () => a.html("retTodayList");
  a.fill = (note, when, date) => { a.el("ck-note").value = note; a.el("ck-when").value = when; a.ctx.ckWhen(); if (date) a.el("ck-date").value = date; };
  a.adds = () => calls.filter((c) => c.action === "add"); return a; };

(async () => {
  /* 1. booked in the next 14 days: not at risk, not labelled, numbers still there */
  let a = await go(), c = a.ctx;
  assert.equal(a.top(), "Fred Fade,Ruby Risk");
  c.setTaView("all"); let h = a.html("taTable").split("</table>")[0]; const line = (n) => h.split("<tr").find((x) => x.includes(n));
  assert.ok(line("Bea Booked").includes("Booked " + say(3)) && />Booked in</.test(line("Bea Booked")) && !/Gone quiet|Dropping|Under 2/.test(line("Bea Booked")));
  assert.ok(/20 days ago/.test(line("Bea Booked")) && /aria-label="Last 4 weeks: 1, 1, 0, 0"/.test(line("Bea Booked")), "the real numbers still show");
  assert.ok(line("Will Waiting").includes("On the waiting list, " + say(5)) && />Waiting list</.test(line("Will Waiting")) && !/Gone quiet|Booked in/.test(line("Will Waiting")));
  assert.ok(!/Booked (Mon|Tue|Wed|Thu|Fri|Sat|Sun|today)/.test(line("Ruby Risk")));
  c.openTaProfile(B); assert.ok(a.html("taProfileBody").includes("Booked " + say(3))); c.closeTaProfile(); await settle(40);
  // yesterday's booking is over, this morning's still counts today, a waiting list place that's been doesn't
  c.__t.tuAtt = att({ upcoming: { 1: [at(-1)], 2: [new Date(daysFromToday(0) + 1000).toISOString()], 4: [new Date(Date.now() - 1000).toISOString()] }, waiting: { 4: [] } });
  assert.ok(a.top().includes("Ruby Risk") && !a.top().includes("Bea Booked")); assert.equal(c.taBookedWord(people[1]), "Booked today");
  // GoTeamUp not answering is said, with the time of the list on screen
  c.setTaView("risk"); assert.ok(!/out of date/.test(a.html("taTable")));
  c.__t.tuAtt = att({ bookingsAt: new Date(Date.now() - 36e5).toISOString(), bookingsFailed: new Date().toISOString() }); c.renderAttendance();
  assert.ok(/Bookings might be out of date/.test(a.html("taTable")) && /didn’t answer/.test(a.html("taTable")));

  /* 2. the window: Cancel changes nothing, both boxes are optional, Undo takes it all back */
  a = await go(); c = a.ctx;
  assert.ok(a.list().includes(`ckOpen('${R}')`) && !a.list().includes("taMarkCheckedIn(")); c.setTaView("risk"); assert.ok(a.html("taTable").includes(`ckOpen('${R}')`) && !a.html("taTable").includes("taMarkCheckedIn("));
  c.ckOpen(R); assert.ok(a.el("ckBg").classList.contains("show") && /Ruby Risk/.test(a.el("ckTitle").textContent)); a.fill("Knee is sore", "week"); c.ckClose(); await a.release();
  assert.ok(!a.row("member-notes")[R] && !a.row("checkin-reminders") && !calls.length && !a.stored("bsj_held"), "Cancel");
  c.ckOpen(R); assert.equal(a.el("ck-note").value, "", "and it opens empty next time"); a.fill("Knee is sore", "week"); c.ckSave(); await settle(50);
  assert.ok(!a.row("member-notes")[R] && !calls.length, "nothing until the Undo time is up"); c.undoHeld("risk|" + R); await a.release();
  assert.ok(!a.row("member-notes")[R] && !a.row("checkin-reminders") && !calls.length && !a.stored("bsj_held"), "Undo");
  c.ckOpen(R); a.fill("", ""); c.ckSave(); await a.release();
  assert.equal(a.row("member-notes")[R].length, 1); assert.ok(!calls.length && !((a.row("checkin-reminders") || {}).items || {})[R]); assert.equal(a.top(), "Fred Fade");
  c.ckOpen(F); for (const [d, word] of [["", /Pick a date/], [ymd(0), /after today/]]) { a.fill("", "date"); a.el("ck-date").value = d; c.ckSave(); assert.ok(word.test(a.el("ckMsg").textContent) && a.el("ckBg").classList.contains("show")); }

  /* 3. the note goes to GHL and nowhere else; the reminder keeps them off the list until its day */
  a = await go(); c = a.ctx; c.ckOpen(R); a.fill("Knee is sore", "date", ymd(12)); c.ckSave(); await a.release(); await settle(40);
  assert.deepEqual(a.adds().map((x) => [x.text, x.type, x.contactId]), [["Knee is sore", "Attendance", R]]);
  assert.ok(!JSON.stringify(a.cloud.upserts).includes("Knee is sore") && !a.stored("bsj_held"), "the words are never in the tracker's data, or left on the device");
  assert.deepEqual([a.row("checkin-reminders").items[R].on, a.row("checkin-reminders").items[R].by], [ymd(12), "Dan"]);
  c.__t.taNotes = {}; c.setTaView("risk");
  assert.ok(!JSON.stringify(c.taRisk()).includes("Ruby") && /<b>1<\/b> more with a reminder set/.test(a.html("taTable"))); assert.ok(!a.list().includes("Check back in with"));

  /* 4. on the day it's a job for whoever set it, and not a second job on the ten */
  const due = (on, by = "Dan") => ({ "checkin-reminders": { items: { [R]: { on, by, at: at(-7, 9) } } } });
  a = await go(due(ymd(0))); c = a.ctx;
  assert.ok(/Check back in with Ruby Risk/.test(a.list()) && /2 sessions since the last check-in · Nothing booked/.test(a.list())); assert.equal(a.top(), "Fred Fade");
  assert.ok(c.homeLists().mine.some((r) => /Check back in with Ruby/.test(r.html({}))), "it's under Yours");
  c.ckOpen(R, "remind"); a.fill("All good", ""); c.ckSave(); await settle(20); assert.ok(/act-remind-/.test(a.list()) && / held/.test(a.list())); await a.release(); await settle(40);
  assert.ok(!a.row("checkin-reminders").items[R] && !/Check back in with/.test(a.list())); assert.equal(c.riskDoneThisWeek(), 0, "it isn't one of the week's ten");
  a = await go(due(ymd(-2), "Gaz")); assert.ok(/2 days late/.test(a.list())); assert.ok(!a.ctx.homeLists().mine.length && a.ctx.homeLists().team.some((r) => /Check back in with Ruby/.test(r.html({}))), "Gaz's, so not Dan's");
  a.ctx.ckMove(R); a.el("ck-date").value = ymd(4); a.ctx.ckSave(); await settle(20); assert.equal(a.row("checkin-reminders").items[R].on, ymd(-2)); await a.release();
  assert.deepEqual([a.row("checkin-reminders").items[R].on, a.row("checkin-reminders").items[R].by], [ymd(4), "Gaz"], "moved, still Gaz's"); assert.ok(!a.row("member-notes")[R] && !/Check back in with/.test(a.list()));
  // left: no reminder
  a = await go({ ...due(ymd(0)), "member-actions": { items: [{ ghlId: R, type: "left", status: "done", at: at(-1) }] } }); assert.ok(!/Check back in with/.test(a.list()));
  a = await go(due(ymd(0)), {}); a.ctx.__t.tuAtt = att({ members: people.slice(1) }); a.ctx.renderAll(); assert.ok(!/Check back in with/.test(a.list()));
  // somebody else's reminder, left alone in the window, stays theirs
  a = await go(due(ymd(5), "Gaz")); a.ctx.ckOpen(R); assert.equal(a.el("ck-date").value, ymd(5)); a.ctx.ckSave(); await a.release(); assert.equal(a.row("checkin-reminders").items[R].by, "Gaz");

  /* 5. GHL down: the check-in and reminder are saved once, the note waits and goes once */
  a = await go(); c = a.ctx; ghlDown = true; c.ckOpen(R); a.fill("Away till Feb", "week"); c.ckSave(); await a.release(); await settle(40);
  assert.ok(a.row("member-notes")[R].length === 1 && a.row("checkin-reminders").items[R] && /hasn’t reached GHL/.test(a.html("toast")) && /Away till Feb/.test(a.stored("bsj_held")));
  await c.editRow("checkin-reminders", {}, (v) => { delete v.items[R]; }); ghlDown = false; loseAnswer = true; await c.runLeftoverJobs(); assert.equal(notes.length, 1);
  loseAnswer = false; await c.runLeftoverJobs(); await settle(20);
  assert.equal(notes.length, 1, "the answer was lost, so it looked first: one note, not two"); assert.ok(!a.stored("bsj_held") && !a.row("checkin-reminders").items[R], "and a reminder dealt with since stays dealt with"); assert.equal(a.row("member-notes")[R].length, 1);
  // somebody else's note on this device isn't sent with Dan's name on it
  a = await go({}, { stored: { bsj_held: JSON.stringify([{ jid: "j1", do: "checkedin", id: R, text: "Checked in: no sessions booked", note: "From Grace", who: "Grace", at: at(0, 1) }]) } }); await settle(300);
  assert.ok(a.row("member-notes")[R][0].by === "Grace" && !a.adds().length && /From Grace/.test(a.stored("bsj_held")));
  console.log("checkin-window: ok");
})().catch((e) => { console.error(e); process.exit(1); });
