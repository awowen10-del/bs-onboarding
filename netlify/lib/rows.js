/**
 * rows.js — change one of the tracker's rows without undoing anybody else.
 *
 * A row is one JSON value. Reading it, changing it and writing it back whole loses whatever a
 * coach saved in between. editRow writes only if the row is still the one it read, and starts
 * again from the newer one if it isn't. The page does the same (writeIfUnchanged in index.html).
 *
 *   await editRow('roster', (value) => newValue)     return undefined to leave the row alone
 *
 * `change` may run more than once, so it must do nothing but work out the new value.
 */
const env = (k) => String(process.env[k] || '').trim();
const base = (table) => env('SUPABASE_URL') + '/rest/v1/' + table;
const headers = (more) => ({ apikey: env('SUPABASE_SERVICE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_KEY'), 'Content-Type': 'application/json', ...more });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function editRow(key, change, table = 'bodysculpt') {
  for (let i = 0; i < 10; i++) {
    const got = await fetch(`${base(table)}?key=eq.${encodeURIComponent(key)}&select=value,updated_at`, { headers: headers() });
    if (!got.ok) throw new Error('read failed: ' + got.status);
    const row = (await got.json())[0];
    const value = await change(row ? row.value : undefined);
    if (value === undefined) return undefined;
    const seen = row && row.updated_at;
    const body = JSON.stringify({ key, value, updated_at: new Date(Math.max(Date.now(), (Date.parse(seen || 0) || 0) + 1)).toISOString() });
    const put = row
      ? await fetch(`${base(table)}?key=eq.${encodeURIComponent(key)}&updated_at=${seen ? 'eq.' + encodeURIComponent(seen) : 'is.null'}&select=key`, { method: 'PATCH', headers: headers({ Prefer: 'return=representation' }), body })
      : await fetch(base(table), { method: 'POST', headers: headers({ Prefer: 'return=representation' }), body });
    if (!put.ok && put.status !== 409) throw new Error(`write failed: ${put.status} ${await put.text()}`);
    if (put.ok && (!row || (await put.json()).length)) return value;
    await sleep(40 + Math.random() * 120 * (i + 1));                 // somebody saved first: go again on theirs
  }
  throw new Error('write failed: ' + key + ' kept changing');
}
module.exports = { editRow, headers };
