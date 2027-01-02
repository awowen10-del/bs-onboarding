// From week 5 a challenger's line changes colour: they're due the chat about staying on.
const assert = require("assert"); const { boot, daysFromToday } = require("./lib/env.cjs");
const who = (day, x = {}) => ({ id: "p", name: "Pat", coach: "Dan", day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, ...x });
const card = (m) => { const a = boot({ members: [m] }); return a.ctx.memberCardHtml(a.find("p")); };
const purple = (m) => { const h = card(m); assert.equal(/chat-fill/.test(h), /<b>Membership chat<\/b> what did they decide/.test(h), "colour and words together"); return /chat-fill/.test(h); };
assert.deepEqual([27, 28, 36, 45].map((d) => purple(who(d))), [false, true, true, true], "week 5 starts on day 28, and it stays until they've decided");
assert.equal(purple(who(30, { outcome: "stayed" })), false); assert.equal(purple(who(30, { outcome: "left" })), false);
assert.equal(purple(who(30, { extraDays: 7 })), false, "added time moves it"); assert.equal(purple(who(35, { extraDays: 7 })), true);
assert.equal(purple(who(30, { pausedAt: daysFromToday(0) })), false, "paused stays the paused colour");
/* the check-ins board says it too: purple from week 5, on the arrow and on the person */
{
  const P = (id, day, more) => ({ id, name: "Pat " + id, coach: "Dan", day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null, ...more });
  const SEEN = { completed: ["intro", "d1_text", "wk2", "wk3", "wk4", "wk5"] };
  const a2 = boot({ members: [P("early", 9), P("late", 37, SEEN), P("rest", 37, { ...SEEN, pausedAt: daysFromToday(-1) }), P("behind", 37), P("stay", 37, { outcome: "stayed" })] }); a2.ctx.renderCheckins();
  const cols = a2.html("ciBoard").split("<section").slice(1), card = (id) => a2.html("ciBoard").split('data-id="' + id + '"')[1].split("</div>")[0];
  assert.ok(/ci-chat/.test(card("late")) && !/ci-chat/.test(card("early")));
  for (const s of cols) assert.equal(/ talk"/.test(s), /data-id="late"/.test(s), "only week 5 onwards goes purple");
  assert.ok(/ci-chat/.test(card("behind")) && !/ci-chat/.test(card("rest")), "behind on check-ins still says it's chat time; paused doesn't");
  assert.ok(!a2.html("ciBoard").includes('data-id="stay"'), "decided, so off the board");
}
console.log("chat-due.test.cjs: OK");
