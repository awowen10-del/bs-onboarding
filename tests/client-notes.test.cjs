// The server side of notes: who may ask, whose notes come back, and what gets written.
const assert = require("assert");
Object.assign(process.env, { SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_KEY: "svc", GHL_TOKEN: "g", GHL_LOCATION_ID: "loc" });
const fn = require("../netlify/functions/client-notes.js");
const people = [{ id: "contactSam01", firstName: "Sam", lastName: "Live", email: "sam@x.com" }, { id: "contactTwinA1", firstName: "Jo", lastName: "Twin", email: "a@x" }, { id: "contactTwinB1", firstName: "Jo", lastName: "Twin", email: "b@x" }];
let notes, rows, ghlCalls;
const reset = () => { notes = { contactSam01: [{ id: "1", body: "<p>Typed &amp; private</p>", userId: "ash", dateAdded: "2026-12-02" }, { id: "2", body: "Paused 30 days", dateAdded: "2026-12-03" }] }; rows = {}; ghlCalls = 0; };
global.fetch = async (url, o = {}) => {
  const res = (s, b) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(b), json: async () => b });
  const u = new URL(url), body = o.body && JSON.parse(o.body);
  if (u.host === "sb.test") {
    if (u.pathname === "/auth/v1/user") { const t = o.headers.Authorization; const e = { "Bearer dan": "Dan@x", "Bearer grace": "grace@x", "Bearer left": "left@x", "Bearer stranger": "someone@else.com" }[t]; return e ? res(200, { email: e }) : res(401, {}); }
    if (u.pathname === "/rest/v1/coaches") {
      assert.equal(u.searchParams.get("active"), "is.true");
      const c = { "eq.dan@x": ["Dan", 1], "eq.grace@x": ["Grace", 1], "eq.left@x": ["Gone", 0] }[u.searchParams.get("email")];
      return res(200, c && c[1] ? [{ name: c[0], role: "coach" }] : []);
    }
    if (o.method) { rows[body.key] = body.value; return res(200, [{ key: body.key }]); }
    const k = u.searchParams.get("key").slice(3); return res(200, rows[k] ? [{ value: rows[k] }] : []);
  }
  ghlCalls++;
  if (u.pathname === "/contacts/search") return res(200, { contacts: people.filter((p) => (p.firstName + " " + p.lastName).toLowerCase().includes(body.query.toLowerCase())) });
  if (u.pathname === "/contacts/search/duplicate") return res(200, { contact: people.find((p) => p.email === u.searchParams.get("email")) || null });
  const [, , id, sub] = u.pathname.split("/");
  if (!people.some((p) => p.id === id)) return res(400, { message: "not found" });
  if (sub !== "notes") return res(200, { contact: people.find((p) => p.id === id) });
  if (o.method === "POST") { (notes[id] = notes[id] || []).push({ id: "x" + notes[id].length, body: body.body, dateAdded: "2026-12-22" }); return res(201, {}); }
  return res(200, { notes: notes[id] || [] });
};
const call = async (body, token = "dan") => { const r = await fn.handler({ httpMethod: "POST", headers: token ? { authorization: "Bearer " + token } : {}, body: JSON.stringify(body) }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
const sam = { id: "sam", name: "Sam Live", email: "sam@x.com" };
(async () => {
  reset();
  for (const t of [null, "made-up", "stranger", "left"]) assert.equal((await call({ action: "list", person: sam }, t)).status, 401, t + " is turned away");
  assert.equal(ghlCalls, 0, "GHL is never asked for a stranger");
  let r = await call({ action: "list", person: sam });
  assert.equal(r.how, "email"); assert.deepEqual(r.notes.map((n) => [n.text, n.by]), [["Paused 30 days", "Automatic"], ["Typed & private", "Added in GHL"]]);
  assert.deepEqual(rows["note-counts"], { sam: 2 }, "only a number is kept");
  r = await call({ action: "add", person: sam, contactId: "contactSam01", text: "Knee niggle", type: "Training", by: "Ash" });      // claims to be Ash; the login says Dan
  assert.equal(notes.contactSam01.at(-1).body, "Knee niggle\n\n— Training note by Dan (tracker)");
  assert.deepEqual([r.notes[0].text, r.notes[0].by, r.notes[0].type], ["Knee niggle", "Dan", "Training"]);
  assert.deepEqual((await fn.coachNotesFor(sam)).map((n) => n.text), ["Knee niggle"], "private GHL notes never reach the message writer");
  assert.equal((await call({ action: "add", person: sam, contactId: "contactTwinA1", text: "x", by: "Dan" })).status, 409);
  assert.equal((await call({ action: "add", person: sam, contactId: "contactSam01", text: "  ", by: "Dan" })).status, 400);
  assert.equal(notes.contactSam01.length, 3);
  assert.equal((await call({ action: "list", person: { id: "z", name: "sam LIVE" } })).how, "name");
  assert.equal((await call({ action: "list", person: { id: "z", name: "Sam" } })).how, "none", "a first name is not enough");
  r = await call({ action: "list", person: { id: "jo", name: "Jo Twin" } });
  assert.ok(r.contact === null && r.choices.length === 2, "two people, one name: ask");
  await call({ action: "link", person: { id: "jo", name: "Jo Twin" }, contactId: "contactTwinB1" });
  assert.equal((await call({ action: "list", person: { id: "jo", name: "Jo Twin" } })).contact.id, "contactTwinB1");
  assert.equal((await call({ action: "list", person: { id: "r9", from: "jo", name: "Jo Twin" } })).contact.id, "contactTwinB1", "the link follows them to the member list");
  const s = fn.tidy({ body: fn.signed("Old", "General", "the team", "before 22 Dec 2026") });
  assert.deepEqual([s.text, s.by, s.written], ["Old", "the team", "before 22 Dec 2026"]);
  console.log("client-notes.test.cjs: OK");
})().catch((e) => { console.error(e); process.exit(1); });
