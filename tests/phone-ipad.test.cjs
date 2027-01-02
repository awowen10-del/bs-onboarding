// Phones and iPads: the rules a browser check proved, pinned so they don't slip back.
const assert = require("assert"), fs = require("fs"), path = require("path");
const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"), has = (s, why) => assert.ok(HTML.includes(s), why);
has(":is(.nav-label,.dock-ic) .count:not(.hide) + .tab-dot.on{display:none}", "the number or the birthday dot, never both");
for (const k of ["shifts"]) assert.ok(new RegExp('id="dockN-' + k + '"[^>]*></span><span[^>]*id="dockDot-' + k + '"|id="dockN-' + k + '"[^>]*>[^<]*</span>\\s*<span[^>]*tab-dot').test(HTML), "the dot sits straight after the number, which that rule needs");
has("body.has-who.in-tracker header.mast{position:sticky;top:0", "the tabs stay when a phone scrolls");
has("['whoBar','stillYou','dockBar']", "the strip on the menu takes the coach's colour");
assert.ok(/UNDO_MS = 10000/.test(HTML) && /toastTimer = setTimeout\(hideToast, UNDO_MS\)/.test(HTML), "Undo still lasts ten seconds");
const keep = HTML.match(/TOAST_KEEP_OFF = '([^']+)'/)[1];
for (const k of ["button", "input", "select", "textarea", "summary", "[role=alert]", ".sh-foot", ".sh-why"]) assert.ok(keep.split(",").includes(k), "Undo keeps off " + k);
assert.ok(!/filter\(e=>[^\n]*e\.textContent/.test(HTML.slice(HTML.indexOf("function toastFit"), HTML.indexOf("function toastUndoGo"))), "buttons with only an icon count too");
console.log("phone-ipad.test.cjs: OK");
