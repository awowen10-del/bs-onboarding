// A tick is stamped "3 Jan", with no year. Somebody who started in December and was ticked in
// January was read as ticked eleven months BEFORE they started, and the board said to check it.
const assert = require("assert");
const { boot } = require("./lib/env.cjs");
(async () => {
  const app = await boot(), y = new Date().getFullYear() - 2;
  const m = (tick) => ({ id: "a", name: "A", day0: new Date(y, 11, 15).getTime(), firstSessionDone: true, completed: ["intro", "wk2"], doneMeta: { wk2: tick }, checks: {}, missed: [] });
  assert.strictEqual(app.ctx.ciStaleTicks(m("3 Jan")).length, 0, "the January after they started");
  assert.strictEqual(app.ctx.ciStaleTicks(m("22 Dec")).length, 0, "a week in");
  assert.strictEqual(app.ctx.ciStaleTicks(m("1 Nov")).length, 1, "six weeks before they started is still spotted");
  console.log("january ticks: ok");
})().catch((e) => { console.error(e); process.exit(1); });
