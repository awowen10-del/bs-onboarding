// Notes on the tracker page. Assertions: the notes come from GHL and are never stored here; the
// icon is on every surface and lights when there is something to read; a half-written note is
// never lost; an unmatched client asks who they are; older tracker notes stay on show until
// they are copied; nothing in a note can run as code.
const assert = require("assert");
const { boot, daysFromToday } = require("./lib/env.cjs");

const LIVE = { id: "sam", name: "Sam Live", coach: "Grace", personal: "wedding in June", email: "sam@x.com",
  day0: daysFromToday(-7), booked: daysFromToday(-7), firstSessionDone: true, completed: ["intro"], doneMeta: {},
  checks: {}, missed: [], outcome: null, signedUp: false, extraDays: 0, pausedDays: 0, pausedAt: null };
const NOTSTARTED = { id: "new", name: "Ned New", coach: "Dan", booked: daysFromToday(3), day0: null,
  firstSessionDone: false, completed: [], doneMeta: {}, checks: {}, missed: [], outcome: null };
const CONTACT = { id: "ghlSam0001", name: "Sam Live", email: "sam@x.com" };
const NOTE = { id: "n1", text: "Knee niggle", type: "Training", by: "Dan", at: "2026-12-01T10:00:00Z", fromTracker: true };
const tick = () => new Promise((r) => setTimeout(r, 15));

async function online(reply, opts = {}) {
  const calls = [];
  const app = boot({ cloud: { rows: { roster: [LIVE, NOTSTARTED], seeded: true, ...(opts.rows || {}) }, auth: { session: { access_token: "tok", user: { email: "dan@x" } } } },
    fetch: async (url, o) => {
      if (/\/shift$/.test(String(url))) return { ok: true, status: 200, json: async () => ({ mine: [], missed: [] }) };      // the home screen asking about shifts
      const body = JSON.parse(o.body); calls.push({ url, body, auth: o.headers.Authorization });
      const r = await reply(body, calls.length);
      return { ok: !r.error, json: async () => r };
    } });
  await tick();
  return { app, calls };
}

(async () => {
  /* 1: read from GHL, signed in, nothing kept */
  {
    const { app, calls } = await online(() => ({ contact: CONTACT, how: "email", notes: [NOTE] }));
    app.ctx.openNotes("sam");
    assert.ok(app.html("notesBody").includes("Getting the notes"));
    await tick();
    assert.equal(calls[0].auth, "Bearer tok"); assert.equal(calls[0].body.action, "list"); assert.equal(calls[0].body.person.email, "sam@x.com");
    const h = app.html("notesBody");
    assert.ok(h.includes("Knee niggle") && h.includes("Dan · Training · 1 Dec 2026") && h.includes("sam@x.com"));
    app.ctx.closeNotes();
    assert.ok(app.html("memberList").includes("Notes: Sam Live") && app.html("memberList").includes("notes-btn has"), "icon lights");
    assert.ok(!JSON.stringify(app.cached()).includes("Knee") && !JSON.stringify(app.cloud.upserts).includes("Knee"), "a GHL note is never saved in the tracker");
    assert.equal(app.html("notesBody"), "");
  }
  /* 2: adding */
  {
    let fail = true;
    const { app, calls } = await online((b) => b.action === "add" ? (fail ? { error: "GHL is down" } : { contact: CONTACT, how: "email", notes: [{ ...NOTE, text: b.text }] }) : { contact: CONTACT, how: "email", notes: [] });
    app.ctx.openNotes("sam"); await tick();
    assert.ok(/Saves as <b>Dan<\/b>/.test(app.html("notesBody")), "whose name goes on it, with nothing to pick");
    app.ctx.__t.nt.draft = "Prefers <b>early</b>";
    await app.ctx.notesAdd();
    assert.ok(app.html("notesBody").includes("Not saved: GHL is down") && app.html("notesBody").includes("Prefers &lt;b&gt;early"), "a failed save keeps the words");
    app.ctx.confirm = () => false; app.ctx.closeNotes();
    assert.ok(app.el("notesBg").classList.contains("show"), "closing on an unsaved note asks first");
    fail = false; await app.ctx.notesAdd();
    const add = calls.at(-1).body;
    assert.ok(!("by" in add), "the server takes the name from the login");
    assert.deepEqual([add.contactId, add.text, add.type], [CONTACT.id, "Prefers <b>early</b>", "General"]);
    assert.ok(app.html("notesBody").includes("Saved to GHL") && !app.html("notesBody").includes("<b>early"), "shown as text, never as code");
    assert.equal(app.ctx.__t.nt.draft, "");
    app.ctx.closeNotes(); assert.ok(!app.el("notesBg").classList.contains("show"));
    // two presses, one note
    app.ctx.openNotes("sam"); await tick(); const before = calls.length;
    app.ctx.__t.nt.draft = "once";
    await Promise.all([app.ctx.notesAdd(), app.ctx.notesAdd()]);
    assert.equal(calls.length, before + 1);
  }
  /* 3: a slow answer for one person never lands in another's window */
  {
    const { app } = await online(async (b) => { if (b.person.id === "sam") await new Promise((r) => setTimeout(r, 40));
      return { contact: { id: b.person.id + "Contact01", name: b.person.name }, how: "name", notes: [{ ...NOTE, text: "about " + b.person.name }] }; });
    app.ctx.openNotes("sam"); app.ctx.closeNotes(); app.ctx.openNotes("new");
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(app.html("notesBody").includes("about Ned New") && !app.html("notesBody").includes("about Sam"));
  }
  /* 4: nobody matched: find them once */
  {
    const { app, calls } = await online((b) => b.action === "search" ? { contacts: [CONTACT] } : b.action === "link" ? { contact: CONTACT, how: "linked", notes: [NOTE] } : { contact: null, how: "none", notes: [] });
    app.ctx.openNotes("new"); await tick();
    assert.ok(/couldn't find them in GHL/.test(app.html("notesBody")) && !app.html("notesBody").includes("Save note"));
    app.el("ntFind").value = "sam"; await app.ctx.notesFind();
    assert.ok(app.html("notesBody").includes("This is them"));
    await app.ctx.notesLink(CONTACT.id);
    assert.equal(calls.at(-1).body.person.id, "new"); assert.ok(app.html("notesBody").includes("Knee niggle"));
  }
  /* 5: older tracker notes: shown and cleaned until copied, then gone; the record itself is untouched */
  {
    const old = '<b>Shoulder</b><script>alert(1)</script><img src=x onerror="alert(2)">';
    const rows = { roster: [{ ...LIVE, notes: old }] };
    const { app } = await online(() => ({ contact: CONTACT, how: "email", notes: [] }), { rows });
    assert.ok(app.html("memberList").includes("notes-btn has"));
    app.ctx.openNotes("sam"); await tick();
    const h = app.html("notesBody");
    assert.ok(h.includes("Older tracker notes") && h.includes("<b>Shoulder</b>") && !/<script|onerror/i.test(h));
    const text = app.ctx.notesText(app.find("sam"));
    const { app: b } = await online(() => ({ contact: CONTACT, how: "email", notes: [] }), { rows: { ...rows, "notes-moved": { people: { sam: text } } } });
    b.ctx.openNotes("sam"); await tick();
    assert.ok(!b.html("notesBody").includes("Older tracker notes")); assert.equal(b.find("sam").notes, old);
  }
  /* 6: an icon everywhere, that never sets off the card it sits in */
  {
    const app = boot({ members: [LIVE, NOTSTARTED] }); app.ctx.renderMemberTable();
    for (const id of ["todayList", "memberList", "todayTable"]) {
      const h = app.html(id); assert.ok(h.includes("openNotes('sam')") && !h.includes("notes-btn has"), id);
      (h.match(/<button[^>]*class="notes-btn[^"]*"[^>]*>/g) || []).forEach((b) => assert.ok(/onclick="event\.stopPropagation\(\)/.test(b)));
    }
    app.ctx.setMemberFilter("notonclock"); assert.ok(app.html("memberList").includes("Add notes: Ned New"));
  }
  /* 7: offline says so */
  { const app = boot({ members: [LIVE] }); app.ctx.openNotes("sam"); await tick(); assert.ok(/internet connection/.test(app.html("notesBody"))); }
  console.log("notes.test.cjs: OK");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
