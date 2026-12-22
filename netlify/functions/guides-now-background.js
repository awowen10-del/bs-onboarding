/* Called by the tracker when a coach presses Done on an Intro. Adds that person's Trainerize guides
   straight away. Runs in the background as the three PDFs can take a while. See guidesNow().
   Only for a signed-in coach: it messages a real person. */
const { guidesNow } = require('./challenge-tick');
const { coachFrom } = require('../lib/coach');

exports.handler = async (event) => {
  try {
    if (!await coachFrom(event)) { console.log('GUIDES: not signed in, ignored'); return { statusCode: 401 }; }
    const { id } = JSON.parse(event.body || '{}');
    console.log(`GUIDES ${id}: ` + await guidesNow(id));
  } catch (e) {
    console.log('ERROR ' + e.message);
  }
};
