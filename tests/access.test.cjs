// Everyone can use it (22 Dec 2026): real buttons, labelled boxes, readable small text.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot, daysFromToday } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
/* every box in a pop-up form has a label that points at it, and every pop-up has a name */
for (const bg of ["modalBg", "extBg", "fuBg", "importBg", "retModalBg"]) {
  const part = HTML.split('<div class="modal-bg" id="' + bg + '"')[1].split('<div class="modal-bg"')[0].split("<script")[0];
  assert.ok(/role="dialog" aria-modal="true" aria-labelledby="(\w+)"/.test(part), bg); assert.ok(part.includes('id="' + RegExp.$1 + '"'), bg + " is named by something that exists");
  for (const [, id] of part.matchAll(/<(?:input|select|textarea)[^>]*id="([\w-]+)"/g))
    assert.ok(part.includes('for="' + id + '"') || new RegExp("<label[^>]*>\\s*<input[^>]*id=\"" + id + '"').test(part), id + " has a label");
}
/* rows and table squares are buttons that say what they are */
const app = boot({ members: [{ id: "a", name: "ANN TWO", coach: "Grace", day0: daysFromToday(-9), booked: daysFromToday(-9), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null }], retention: [{ id: "r", name: "Rae", joined: daysFromToday(-30), coach: "Dan", completed: [], missed: [], doneMeta: {} }] });
app.ctx.setTodayView("table"); app.ctx.setRetTodayView && app.ctx.setRetTodayView("table");
assert.ok(/<button type="button" class="cell late|<button type="button" class="cell overdue" title="[^"]+" aria-label="Ann Two, Week 2 check-in: late"/.test(app.html("todayTable")));
assert.ok(!/<span class="cell[^>]*onclick/.test(app.html("todayTable") + app.html("retTodayTable")));
assert.ok(!/<div class="body"[^>]*>(?:(?!<button|role="button")[\s\S])*?<\/div>\s*<span class="job-end">/.test(app.html("todayList") + app.html("homeJobs")), "every row can be opened from the keyboard");
/* small text: 4.5 to 1 on every plain surface it sits on */
const root = HTML.split(":root{")[1].split("\n  }")[0], v = (n) => new RegExp("--" + n + ":(#[0-9a-f]{6})").exec(root)[1];
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)).reduce((t, c, i) => t + c * [.2126, .7152, .0722][i], 0);
for (const ink of ["ink-dim", "ink-faint", "spark-deep", "amber", "green", "red"]) for (const bg of ["card", "navy", "navy-2"]) {
  const a = lum(v(ink)), b = lum(v(bg)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); assert.ok(k >= 4.5, ink + " on " + bg + " is " + k.toFixed(2)); }
assert.ok(/UNDO_MS = 10000/.test(HTML)); assert.ok(!/\.ci-tick\{[^}]*opacity:0/.test(HTML), "the tick is always there");
console.log("access: ok");
