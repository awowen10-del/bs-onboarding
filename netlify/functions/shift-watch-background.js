/* Every hour: bring shifts in from GoTeamUp, tell Ash privately about any checklist still missing
   24 hours after the last session (once each), and finish anything that didn't get to Slack or GHL.
   With { id } it only finishes that one, straight after a coach sends it. */
const S = require('../lib/shifts');
const { deliver, left } = require('../lib/shift-deliver');
async function run(now = Date.now()) {
  const out = { told: 0, finished: 0 };
  await S.syncShifts(now).catch((e) => console.log('SHIFT-WATCH sync: ' + e.message));
  for (const s of await S.allShifts(40)) {
    if (S.isAsked(s, now) && S.isLate(s, now) && !s.told) {
      try { await S.slackSend('SLACK_ASH_WEBHOOK_URL', { text: S.missedPost(s) }); await S.editShift(s.id, (v) => ({ ...v, told: now })); out.told++; }
      catch (e) { console.log('SHIFT-WATCH tell Ash: ' + e.message); }
    }
    if (left(s)) { await deliver(s.id, now); out.finished++; }
  }
  return out;
}
exports.handler = async (event) => {
  const s = process.env.WEBHOOK_SECRET;
  if (!s || (event.headers || {})['x-webhook-secret'] !== s) return { statusCode: 401, body: 'Unauthorized' };
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { /* the hourly run */ }
  if (b.id) await deliver(String(b.id)); else console.log('SHIFT-WATCH ' + JSON.stringify(await run()));
  return { statusCode: 200 };
};
exports.run = run;
