// The emailed sign-in code: only to a switched-on coach, only to the address on the list, not too
// often, and never given away in the answer or the log.
const assert = require("assert");
Object.assign(process.env, { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_KEY: "svc", GHL_TOKEN: "g", GHL_LOCATION_ID: "loc" });
const fn = require("../netlify/functions/coach-code.js");
let rows = {}, sent = [], users = new Set(), codes = 0, contacts = {}, breakGhl = false; const logs = []; const log = console.log; console.log = (x) => logs.push(String(x));
global.fetch = async (url, o = {}) => {
  const u = new URL(url), b = o.body && JSON.parse(o.body), r = (s, j) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(j), json: async () => j });
  if (u.pathname === "/rest/v1/coaches") { assert.equal(u.searchParams.get("active"), "is.true"); return r(200, { "eq.dan@x.com": [{ name: "Dan" }], "eq.gaz@x.com": [{ name: "Gaz" }] }[u.searchParams.get("email")] || []); }
  if (u.pathname === "/rest/v1/bodysculpt") { if (o.method) { rows[b.key] = b.value; return r(200, [{ key: b.key }]); } const k = u.searchParams.get("key").slice(3); return r(200, rows[k] ? [{ value: rows[k] }] : []); }
  if (u.pathname === "/auth/v1/admin/users") { assert.ok(!("password" in b)); if (users.has(b.email)) return r(422, {}); users.add(b.email); return r(200, {}); }
  if (u.pathname === "/auth/v1/admin/generate_link") { codes++; return r(200, { email_otp: "48291" + codes, action_link: "x" }); }
  if (u.pathname === "/contacts/search/duplicate") return r(200, { contact: contacts[u.searchParams.get("email")] || null });
  if (u.pathname === "/contacts/upsert") return r(200, { contact: { id: "new1", email: b.email } });
  if (u.pathname === "/conversations/messages") { if (breakGhl) return r(500, {}); sent.push(b); return r(201, {}); }
  throw new Error("unexpected " + url);
};
const ask = async (email) => { const r = await fn.handler({ httpMethod: "POST", headers: {}, body: JSON.stringify({ email }) }); return r.statusCode + r.body; };
(async () => {
  const yes = await ask(" Dan@X.com ");
  assert.equal(sent.length, 1); assert.equal(sent[0].contactId, "new1"); assert.ok(sent[0].html.includes("482911")); assert.ok(!yes.includes("482911"));
  assert.equal(await ask("stranger@x.com"), yes, "a stranger gets the same answer…"); assert.equal(sent.length, 1, "…and no email"); assert.equal(users.size, 1, "…and no login");
  assert.equal(await ask("dan@x.com"), yes); assert.equal(sent.length, 1, "one a minute");
  const now = Date.now(); for (let i = 2; i < 9; i++) await fn.sendCode("dan@x.com", now + i * 61000);
  assert.equal(sent.length, 5, "five an hour"); assert.equal(await fn.sendCode("dan@x.com", now + 2 * 3600000), "sent", "a returning coach works too");
  contacts["gaz@x.com"] = { id: "someone", email: "other@x.com" }; const n = sent.length;
  assert.equal(await ask("gaz@x.com"), yes); assert.equal(sent.length, n, "never to a contact whose main address is different");
  breakGhl = true; contacts = {}; rows = {}; assert.equal(await ask("gaz@x.com"), yes);
  assert.ok((await ask("nonsense")).startsWith("400"));
  assert.ok(!/4829|@x\.com/.test(logs.join()), "no codes or addresses in the log"); assert.ok(!JSON.stringify(rows).includes("4829"));
  log("coach-code.test.cjs: OK");
})().catch((e) => { console.error(e); process.exit(1); });
