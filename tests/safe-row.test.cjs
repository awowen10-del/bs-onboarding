// The jobs' safe save: a coach saving while a job is running loses nothing, and nor does the job.
const assert = require("assert");
Object.assign(process.env, { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_KEY: "svc", WEBHOOK_SECRET: "s" });
const rows = {}; let onRead = null, n = 0;
const put = (k, v) => { rows[k] = { value: JSON.parse(JSON.stringify(v)), updated_at: new Date(1.8e12 + ++n).toISOString().replace("Z", "+00:00") }; };
global.fetch = async (url, o = {}) => {
  const u = new URL(url), r = (s, b) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(b), json: async () => JSON.parse(JSON.stringify(b)) });
  const k = (u.searchParams.get("key") || "").slice(3);
  if (!o.method) { const got = r(200, rows[k] ? [rows[k]] : []); const v = await got.json(); if (onRead) { const f = onRead; onRead = null; f(); } return { ...got, json: async () => v }; }
  const b = JSON.parse(o.body);
  if (o.method === "POST") { if (rows[b.key]) return r(409, {}); rows[b.key] = { value: b.value, updated_at: b.updated_at }; return r(201, [{ key: b.key }]); }
  assert.equal(o.method, "PATCH", "never writes over a row it hasn't checked");
  if ("eq." + rows[k].updated_at !== u.searchParams.get("updated_at")) return r(200, []);
  assert.ok(Date.parse(b.updated_at) > Date.parse(rows[k].updated_at), "the clock only goes forward");
  rows[k] = { value: b.value, updated_at: b.updated_at }; return r(200, [{ key: k }]);
};
const { editRow } = require("../netlify/lib/rows.js");
(async () => {
  put("x", { a: 1 }); onRead = () => put("x", { a: 1, coach: "ticked" });
  await editRow("x", (v) => ({ ...v, job: "added" })); assert.deepEqual(rows.x.value, { a: 1, coach: "ticked", job: "added" });
  await editRow("new", () => ({ first: 1 })); assert.deepEqual(rows.new.value, { first: 1 });
  onRead = () => put("late", { coach: 1 }); await editRow("late", (v) => ({ ...(v || {}), job: 1 })); assert.deepEqual(rows.late.value, { coach: 1, job: 1 });
  const before = rows.x.updated_at; await editRow("x", () => undefined); assert.equal(rows.x.updated_at, before);
  await Promise.all([...Array(6)].map((_, i) => editRow("x", (v) => ({ ...v, ["j" + i]: i })))); assert.equal(Object.keys(rows.x.value).filter((k) => /^j\d/.test(k)).length, 6);
  // the real sign-up and birthday jobs, with a coach ticking at the same moment
  const post = (f, body) => require("../netlify/functions/" + f).handler({ httpMethod: "POST", headers: { "content-type": "application/json" }, queryStringParameters: { secret: "s" }, body: JSON.stringify({ secret: "s", ...body }) });
  put("roster", [{ id: "sam", name: "Sam Example", completed: [] }]);
  onRead = () => put("roster", [{ id: "sam", name: "Sam Example", completed: ["d1_text"] }]);
  assert.equal((await post("new-challenger", { name: "Nina New" })).statusCode, 200);
  assert.deepEqual(rows.roster.value.map((m) => [m.name, m.completed]), [["Sam Example", ["d1_text"]], ["Nina New", []]]);
  onRead = () => put("roster", rows.roster.value.map((m) => ({ ...m, coach: "Gaz" })));
  assert.equal(JSON.parse((await post("set-dob", { name: "Sam Example", dob: "1990-04-23" })).body).result, "updated");
  assert.deepEqual(rows.roster.value.map((m) => [m.coach, m.dob]), [["Gaz", "1990-04-23"], ["Gaz", null]]);
  console.log("safe-row.test.cjs: OK");
})().catch((e) => { console.error(e); process.exit(1); });
