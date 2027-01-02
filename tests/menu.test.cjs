// The menu: one section open at a time, the same sections along the bottom of a phone.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot, daysFromToday } = require("./lib/env.cjs");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const a = boot({ members: [{ id: "s", name: "Sam", coach: "Dan", day0: daysFromToday(-8), booked: daysFromToday(-8), firstSessionDone: true, completed: ["intro"], doneMeta: {}, checks: {}, missed: [], outcome: null, extraDays: 0, pausedDays: 0, pausedAt: null }] }), c = a.ctx;
const hid = (id) => a.el(id).classList.contains("hide"), on = (id) => a.el(id).getAttribute("aria-current") === "true";
assert.ok(hid("nav-onboarding") && hid("nav-retention") && hid("nav-shifts") && on("dock-home"), "all closed at home");
const n = a.el("todayCount").textContent; assert.ok(+n > 0); assert.equal(+a.el("navN-onboarding").textContent, +n); assert.equal(+a.el("dockN-onboarding").textContent, +n, "the same number everywhere");
assert.ok(!hid("dockN-onboarding") && hid("dockN-shifts"), "nothing waiting, no badge");
c.navGo("onboarding"); assert.ok(!hid("nav-onboarding") && hid("nav-retention") && on("dock-onboarding") && on("navHead-onboarding") && !on("dock-home"));
c.showTracker("shifts"); c.setTab("shifts", "birthdays"); c.navGo("retention"); assert.ok(hid("nav-shifts") && on("dock-retention"));
c.navGo("shifts"); assert.ok(a.el("view-shifts").classList.contains("active"), "Team opens on Shift notes, where its number is");
for (const [k, tab, lands] of [["onboarding", "playbook", "today"], ["onboarding", "checkins", "today"], ["retention", "ret-attendance", "ret-today"], ["retention", "ret-members", "ret-today"]]) {
  c.showTracker(k); c.setTab(k, tab); c.navGo(null); c.navGo(k); assert.ok(a.el("view-" + lands).classList.contains("active"), k + " opens on Today's moves, not " + tab); }
c.navGo(null); assert.ok(on("dock-home") && !a.el("view-birthdays").classList.contains("active"));
for (const v of ["shifts", "birthdays", "imports"]) { assert.equal(HTML.split('data-view="' + v + '"').length, 2, v + " is in the menu once"); assert.ok(HTML.includes('id="view-' + v + '" data-tracker="shifts"')); }
assert.equal((HTML.slice(HTML.indexOf('<nav class="dock"')).split("</nav>")[0].match(/<button/g) || []).length, 5, "five on the phone bar");
assert.ok(!/tab-soon|Coming soon/.test(HTML), "nothing in the menu that isn't built");
console.log("menu.test.cjs: OK");
