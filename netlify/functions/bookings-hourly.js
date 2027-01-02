/* Who is booked in, every hour the gym is open (schedule in netlify.toml). A scheduled function only
   gets 30 seconds, so this hands it to attendance-sync-background.js, bookings only. */
exports.handler = async () => {
  const res = await fetch(`${process.env.URL}/.netlify/functions/attendance-sync-background`, {
    method: 'POST', headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET }, body: '{"bookings":true}',
  });
  console.log('BOOKINGS refresh started: ' + res.status);
  return { statusCode: 200 };
};
