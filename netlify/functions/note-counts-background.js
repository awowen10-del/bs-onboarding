/* How many GHL notes each client has, for the notes icons: a note typed straight into GHL lights
   the icon the next morning. Counts only, never the words. Started by note-counts-daily.js. */
const { resolve, notesFor, readRow, patchRow, LINKS, COUNTS } = require('./client-notes');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const [roster, retention, att, links] = await Promise.all(['roster', 'retention', 'attendance-teamup', LINKS].map(readRow));
  const arr = (x) => (Array.isArray(x) ? x : []);
  const people = [
    ...arr(att.members).map((t) => ({ id: t.id, ghlId: t.id, name: t.name, email: t.email })),
    ...arr(roster).filter((m) => m.outcome !== 'left').map((m) => ({ id: m.id, name: m.name, email: m.email })),
    ...arr(retention).filter((m) => !m.left).map((m) => ({ id: m.id, from: m.fromChallenger, name: m.name, email: m.email })),
  ].filter((p) => p.id);
  const counts = {}; let unmatched = 0, errors = 0;
  for (let i = 0; i < people.length; i += 4) {
    await Promise.all(people.slice(i, i + 4).map(async (p) => {
      try { const r = await resolve(p, links); if (r.contact) counts[p.id] = (await notesFor(r.contact.id)).length; else unmatched++; }
      catch (e) { errors++; }
    }));
    await sleep(1000);          // GHL allows 100 calls in 10 seconds, shared with everything else
  }
  await patchRow(COUNTS, counts);
  console.log(`NOTE-COUNTS: ${Object.keys(counts).length} counted, ${unmatched} not matched, ${errors} errors`);
}
exports.handler = async (event) => {
  const s = process.env.WEBHOOK_SECRET;
  if (!s || (event.headers || {})['x-webhook-secret'] !== s) return { statusCode: 401, body: 'Unauthorized' };
  await run();
  return { statusCode: 200 };
};
exports.run = run;
