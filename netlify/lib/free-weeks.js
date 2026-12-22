/**
 * free-weeks.js — who trains free until a set day (Black Friday), and from when.
 *
 * NEXT YEAR: change all three dates below, before the first person can pay, and the same two
 * (ASK_FROM, ASK_SIX) next to needsStartAnswer in index.html.
 * Dates are that day's midnight in Warrington, like every date on the tracker.
 */
function ukMidnight(y, mo, d) {
  const t = Date.UTC(y, mo - 1, d);
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }).format(t)) % 24;
  return t - h * 3600000;
}
const BF_TAG = 'black friday';
const BF_FROM = ukMidnight(2026, 11, 15);      // the offer opened
const BF_TO = ukMidnight(2026, 11, 23);        // exclusive: midnight at the end of Sun 22 Nov
const BF_SIX_START = ukMidnight(2027, 1, 4);   // Monday 4 January 2027

/* A card made by a payment has the time it was made in its id. */
const madeAt = (m) => { const x = /^op(\d{13})/.exec(String((m && m.id) || '')); return x ? Number(x[1]) : null; };

/* The day this person's six weeks should start, when their card has none. Null = nothing to fix.
   The date is set the moment they pay, from their GHL tag. In November 2026 four of the seven
   were missed, most likely because the tag wasn't there yet, and their six weeks ran in December.
   So the morning job asks this about everyone, before it sends anything. A date a coach has
   set or cleared on the Edit form (sixStartSet) is left alone. */
function missingSixStart(m, tags, now) {
  if (!m || m.sixStart || m.sixStartSet || m.outcome) return null;
  const made = madeAt(m);
  if (made === null || made < BF_FROM || made >= BF_TO || now >= BF_SIX_START) return null;
  return (tags || []).map((t) => String(t).trim().toLowerCase()).includes(BF_TAG) ? BF_SIX_START : null;
}

/* Joined in the run-up to January and nobody has said when their six weeks start: the tracker asks
   the coach, and their challenge emails and weekly guides wait for the answer. For anyone the
   payment didn't settle, like free weeks agreed on the phone. Either answer sets sixStartSet.
   Not asked: a first session before the offer opened, or on or after the January start day.
   Keep in step with needsStartAnswer() in index.html. */
function needsStartAnswer(m, now) {
  if (!m || m.sixStart || m.sixStartSet || m.outcome) return false;
  const x = /^(?:op|m)(\d{13})/.exec(String(m.id || ''));
  if (!x || Number(x[1]) < BF_FROM || Number(x[1]) >= BF_SIX_START) return false;
  const begin = m.day0 || m.booked;
  return begin ? begin >= BF_FROM && begin < BF_SIX_START : now < BF_SIX_START;
}
module.exports = { ukMidnight, BF_TAG, BF_FROM, BF_TO, BF_SIX_START, missingSixStart, needsStartAnswer };
