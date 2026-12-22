/* The hourly run of shift-watch-background.js (schedule in netlify.toml). */
exports.handler = async () => {
  const r = await fetch(`${process.env.URL}/.netlify/functions/shift-watch-background`, { method: 'POST', headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET }, body: '{}' });
  console.log('SHIFT-WATCH started: ' + r.status);
  return { statusCode: 200 };
};
