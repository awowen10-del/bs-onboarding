// From week 5 a challenger's line changes colour: they're due the chat about staying on.
const assert = require("assert"); const { boot, daysFromToday } = require("./lib/env.cjs");
const who = (day, x = {}) => ({ id: "p", name: "Pat", coach: "Dan", day0: daysFromToday(-day), booked: daysFromToday(-day), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, ...x });
const card = (m) => { const a = boot({ members: [m] }); return a.ctx.memberCardHtml(a.find("p")); };
const purple = (m) => { const h = card(m); assert.equal(/chat-fill/.test(h), /Membership chat due/.test(h), "colour and words together"); return /chat-fill/.test(h); };
assert.deepEqual([27, 28, 36, 45].map((d) => purple(who(d))), [false, true, true, true], "week 5 starts on day 28, and it stays until they've decided");
assert.equal(purple(who(30, { outcome: "stayed" })), false); assert.equal(purple(who(30, { outcome: "left" })), false);
assert.equal(purple(who(30, { extraDays: 7 })), false, "added time moves it"); assert.equal(purple(who(35, { extraDays: 7 })), true);
assert.equal(purple(who(30, { pausedAt: daysFromToday(0) })), false, "paused stays the paused colour");
console.log("chat-due.test.cjs: OK");
