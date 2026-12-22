/* The morning run of note-counts-background.js (schedule in netlify.toml). */
exports.handler = async () => {
  const res = await fetch(`${process.env.URL}/.netlify/functions/note-counts-background`, {
    method: 'POST', headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET }, body: '{}',
  });
  console.log('NOTE-COUNTS started: ' + res.status);
  return { statusCode: 200 };
};
