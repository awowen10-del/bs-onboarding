// Someone who stopped coming: one tap from any card, off the check-ins, counted as not staying.
const assert = require("assert"); const { boot, daysFromToday } = require("./lib/env.cjs");
const will = { id: "w", name: "Will Gone", coach: "Dan", day0: daysFromToday(-40), booked: daysFromToday(-40), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null };
const a = boot({ members: [will] }), c = a.ctx, w = () => a.find("w");
assert.ok(c.ciPeople().some((p) => p.m.id === "w") && c.chatDue(w()));
c.ciOpen("w"); const d = a.html("ciDrawer"); assert.ok(/openEdit\('w'\)/.test(d) && /didntFinish\('w'\)/.test(d), "the check-in card edits and closes them off");
assert.ok(/didntFinish\('w'\)/.test(c.memberCardHtml(w())), "and their card, now the chat is due");
c.didntFinish("w");
assert.equal(w().outcome, "left"); assert.equal(w().dnf.day, 40);
assert.ok(!c.ciPeople().length && !c.chatDue(w()), "off the check-ins, no chat due");
assert.ok(/class="mstate">Didn’t finish</.test(c.memberCardHtml(w())) && /Undo decision \(didn’t finish\)/.test(a.html("ciDrawer")));
c.renderConvBar(); assert.ok(/left \(1 didn’t finish\)/.test(a.html("convBar")) && /0%/.test(a.html("convBar")));
c.toastUndoGo(); assert.equal(w().outcome, null); assert.ok(!w().dnf && c.ciPeople().length === 1, "undo puts them straight back");
c.didntFinish("w"); c.setOutcome("w", "left"); assert.ok(!w().dnf, "a plain Left is a plain Left");
console.log("didnt-finish.test.cjs: OK");
