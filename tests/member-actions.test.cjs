// Tracker -> GHL/TeamUp actions: only known actions, only members, only fresh, and capped.
const assert = require("assert");
const { describe, validRequest } = require("../netlify/functions/member-actions.js");
const members = [{ id: "g1", name: "Sarah" }];
const now = Date.parse("2026-11-25T12:00:00Z"), at = "2026-11-25T11:58:00Z";
assert.equal(validRequest({ type: "left", ghlId: "g1", at }, members, [], now), null);
assert.equal(validRequest({ type: "delete", ghlId: "g1", at }, members, [], now), "unknown action");
assert.equal(validRequest({ type: "pause", days: 45, ghlId: "g1", at }, members, [], now), "pause must be 30 or 60 days");
assert.equal(validRequest({ type: "pause", days: 30, ghlId: "zz", at }, members, [], now), "not on the members list");
assert.match(validRequest({ type: "left", ghlId: "g1", at: "2026-11-25T10:00:00Z" }, members, [], now), /too old/);
const five = Array(5).fill(0).map((_, i) => ({ type: "left", status: "done", doneAt: "2026-11-25T09:0" + i + ":00Z" }));
assert.match(validRequest({ type: "left", ghlId: "g1", at }, members, five, now), /daily limit/);
assert.equal(describe({ type: "pause", days: 60, name: "Sarah" }).tag, "pause 60 days");
assert.equal(describe({ type: "left", name: "Sarah" }).tag, "cancelled member");

// the handler: signed-in coaches only, one request each, and the login's name on it
(async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_KEY: "svc", GHL_TOKEN: "g", TEAMUP_TOKEN: "t" });
  const { handler } = require("../netlify/functions/member-actions.js");
  const iso = (m) => new Date(Date.now() - m * 60000).toISOString();
  let row = { items: [{ id: "mine", type: "pause", days: 30, ghlId: "g1", name: "Sarah", by: "Ash", at: iso(0), status: "queued" },
    { id: "theirs", type: "left", ghlId: "g1", name: "Sarah", by: "Gaz", at: iso(1), status: "queued" }, { id: "stale", type: "left", ghlId: "g1", at: iso(60), status: "queued" }] };
  const writes = [];
  global.fetch = async (url, o = {}) => {
    const r = (s, b) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(b), json: async () => b }), u = new URL(url);
    if (u.pathname === "/auth/v1/user") return o.headers.Authorization === "Bearer dan" ? r(200, { email: "dan@x" }) : r(401, {});
    if (u.pathname === "/rest/v1/coaches") return r(200, [{ name: "Dan", role: "coach" }]);
    if (u.host === "sb.test") { if (o.method === "PATCH") { row = JSON.parse(o.body).value; return r(200, [{ key: "member-actions" }]); }
      return r(200, [{ value: u.search.includes("member-actions") ? JSON.parse(JSON.stringify(row)) : { members } }]); }
    if (o.method && o.method !== "GET") writes.push([u.pathname, o.body]);
    return r(200, u.host === "goteamup.com" ? { results: [] } : { contact: {} });
  };
  const call = (t, b) => handler({ httpMethod: "POST", headers: t ? { authorization: "Bearer " + t } : {}, body: JSON.stringify(b) });
  assert.equal((await call(null, { id: "mine" })).statusCode, 401);
  assert.equal((await call("stranger", { id: "mine" })).statusCode, 401);
  assert.equal(writes.length, 0, "nothing happens for a stranger");
  assert.equal((await call("dan", { id: "mine" })).statusCode, 200);
  const by = Object.fromEntries(row.items.map((x) => [x.id, x]));
  assert.equal(by.mine.status, "done"); assert.equal(by.mine.by, "Dan", "the login's name, not the page's");
  assert.ok(writes.some(([p, b]) => p.endsWith("/tasks") && b.includes("by Dan")));
  assert.equal(by.theirs.status, "queued", "someone else's request is left to them"); assert.equal(by.stale.status, "failed");
  console.log("member-actions: ok");
})().catch((e) => { console.error(e); process.exit(1); });
