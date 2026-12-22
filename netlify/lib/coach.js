/* Who is asking? The tracker sends its Supabase session; Supabase says whose it is, and the
   coaches table says whether they are one of ours and still switched on. The name used for notes
   and actions comes from here, never from what the page says. Returns { name, role } or null. */
const env = (k) => String(process.env[k] || '').trim();
async function coachFrom(event) {
  const h = event.headers || {}, m = /^Bearer (\S+)$/.exec(h.authorization || h.Authorization || '');
  if (!m) return null;
  const key = env('SUPABASE_SERVICE_KEY'), base = env('SUPABASE_URL');
  const res = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: 'Bearer ' + m[1] } });
  if (!res.ok) return null;
  const email = String((await res.json()).email || '').trim().toLowerCase();
  if (!email) return null;
  const r = await fetch(`${base}/rest/v1/coaches?email=eq.${encodeURIComponent(email)}&active=is.true&select=name,role`, { headers: { apikey: key, Authorization: 'Bearer ' + key } });
  if (!r.ok) throw new Error('coaches list ' + r.status);
  return (await r.json())[0] || null;
}
module.exports = { coachFrom };
