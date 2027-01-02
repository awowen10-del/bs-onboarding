// "Stayed on" asks when their membership starts, and that one date is used everywhere (Ash, 2 Jan 2027).
const assert = require("assert");
const { boot, daysFromToday, dateInput } = require("./lib/env.cjs");
const { plan, today0 } = require("../netlify/functions/challenge-tick.js");
const P = (day, more) => ({ id: "a", name: "Ann Archer", email: "a@x.test", coach: "Dan", day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro"], missed: [], doneMeta: {}, checks: {}, outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
const A = (m, more) => { const a = boot({ members: [m], ...more }); a.m = () => a.find("a"); a.r = () => a.retention()[0]; a.date = () => a.el("st-date").value; return a; };

// the buttons ask, and it's filled in: the end of their six weeks, or today if that's been
let a = A(P(30)); a.ctx.setMemberFilter("all"); assert.ok(/stOpen\('a'\)/.test(a.html("memberList")) && !/setOutcome\('a','stayed'\)/.test(a.html("memberList")));
a.ctx.stOpen("a"); assert.equal(a.date(), dateInput(daysFromToday(12))); assert.ok(/day their six weeks end/.test(a.el("stSub").textContent));
a.ctx.stClose(); assert.ok(a.m().outcome === null && !a.r() && !a.m().memberStart, "Cancel changes nothing");
let b = A(P(60)); b.ctx.stOpen("a"); assert.equal(b.date(), dateInput(daysFromToday(0)));
b.el("st-date").value = ""; b.ctx.stSave(); assert.ok(b.m().outcome === null && /Pick the day/.test(b.el("stMsg").textContent));
// one date, both places; Undo puts back both
a.ctx.stOpen("a"); a.el("st-date").value = dateInput(daysFromToday(20)); a.ctx.stSave();
assert.deepEqual([a.m().outcome, a.m().memberStart, a.r().joined], ["stayed", daysFromToday(20), daysFromToday(20)]);
a.ctx.toastUndoGo(); assert.ok(a.m().outcome === null && !a.m().memberStart && !a.r());
a.ctx.stOpen("a"); a.ctx.stSave(); a.ctx.setOutcome("a", null); assert.ok(!a.r() && !a.m().memberStart, "Undo decision, later on, does too");
// the emails go by the same date, whatever it is
for (const n of [-3, 0, 1, 12]) { const t = { ...P(30), outcome: "stayed", memberStart: daysFromToday(n) }; assert.equal(plan(t, [], today0(), null).add.includes("member start"), n <= 0, "start in " + n + " days"); assert.equal(A(t).ctx.challengeEnd(t), daysFromToday(n)); }
// and the page and the morning job agree about the end when nobody has typed one
for (const x of [P(41), P(42), P(50, { extraDays: 7 }), P(50, { extraDays: 8 }), P(45, { pausedDays: 3 }), P(45, { pausedDays: 4 }), P(50, { sixStart: daysFromToday(-42) })]) assert.equal(A(x).ctx.challengeEnd(x) <= daysFromToday(0), plan({ ...x, outcome: "stayed" }, [], today0(), null).add.includes("member start"));
// already a member here from before: their date moves too, and Undo moves it back
b = A(P(30), { retention: [{ id: "r1", name: "Ann Archer", fromChallenger: "a", joined: daysFromToday(-5), personal: "x", completed: ["welcome_card"], missed: [], doneMeta: {} }] });
b.ctx.stOpen("a"); b.ctx.stSave(); assert.equal(b.r().joined, daysFromToday(12)); b.ctx.toastUndoGo(); assert.equal(b.r().joined, daysFromToday(-5));
// payment moved on somebody nobody has marked asks the same thing
b = A(P(30)); b.ctx.payMoved("a"); assert.ok(b.el("stBg").classList.contains("show") && b.m().outcome === null); b.ctx.stSave(); assert.ok(b.m().outcome === "stayed" && b.m().paymentMoved && b.r().joined === b.m().memberStart);
b = A(P(30, { outcome: "stayed", memberStart: daysFromToday(12) })); b.ctx.payMoved("a"); assert.ok(b.m().paymentMoved && !b.el("stBg").classList.contains("show"));

// afterwards the profile edits it, in both places, and says if their emails have gone
b = A(P(50)); b.ctx.stOpen("a"); b.ctx.stSave(); b.ctx.openRetEdit(b.r().id); assert.equal(b.el("rf-joined-on").textContent, "");
b.el("rf-joined").value = dateInput(daysFromToday(3)); b.ctx.saveRetMember(); assert.deepEqual([b.r().joined, b.m().memberStart], [daysFromToday(3), daysFromToday(3)]);
b.ctx.openEdit("a"); b.el("f-mstart").value = dateInput(daysFromToday(5)); b.ctx.saveMember(); assert.deepEqual([b.r().joined, b.m().memberStart], [daysFromToday(5), daysFromToday(5)]);
assert.ok(!b.ctx.memberEmailsOn(b.m())); b.ctx.applyRows([{ key: "challenge-flags", value: { a: { emails: "2027-01-01" } } }]); assert.ok(b.ctx.memberEmailsOn(b.m())); b.ctx.openEdit("a"); assert.ok(/already started/.test(b.el("f-mstart-on").textContent)); b.ctx.openRetEdit(b.r().id); assert.ok(/already started/.test(b.el("rf-joined-on").textContent)); b.ctx.applyRows([{ key: "challenge-flags", value: {} }]);
b.m().memberStart = daysFromToday(-4); assert.ok(b.ctx.memberEmailsOn(b.m())); b.ctx.openEdit("a"); assert.ok(/already started/.test(b.el("f-mstart-on").textContent));
// somebody who didn't come through the six weeks: only their own date
b = A(P(30), { retention: [{ id: "r9", name: "Gym Only", coach: "Dan", joined: daysFromToday(-50), completed: [], missed: [], doneMeta: {} }] }); b.ctx.openRetEdit("r9"); b.el("rf-joined").value = dateInput(daysFromToday(-40)); b.ctx.saveRetMember(); assert.ok(b.r().joined === daysFromToday(-40) && !b.m().memberStart);
console.log("stayed-on: ok");
