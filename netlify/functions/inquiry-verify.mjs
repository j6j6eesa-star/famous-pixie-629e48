import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

const table = 'inquiry_visual_challenges';
const lifetimeMs = 3 * 60_000;
const numeralPaths = [
  'M12 5C5 5 4 11 4 20s1 15 8 15 8-6 8-15S19 5 12 5Z',
  'M6 11l7-6v30M7 35h12',
  'M4 11c1-8 16-9 16 0 0 7-15 12-16 24h17',
  'M5 7c12-6 20 3 11 10l-5 2c15-1 12 20-7 15',
  'M16 35V5L3 25h19',
  'M20 5H6L5 19c5-5 15-3 15 6 0 10-11 13-16 7',
  'M19 7C6 0 3 17 4 25c1 14 17 13 17 1 0-10-12-11-16-3',
  'M4 5h17L9 35',
  'M12 19C1 18 1 5 12 5s11 13 0 14Zm0 0c12 0 12 16 0 16s-12-16 0-16Z',
  'M5 33c13 7 16-10 15-18C19 1 3 2 3 14c0 10 12 11 16 3'
];
const digest = (id, code) => createHash('sha256').update(id + ':' + code).digest('hex');
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control':'no-store' } });

function draw(code) {
  const digits = Array.from(code, (digit, index) => {
    const angle = randomInt(-9, 10);
    const x = 6 + 25 * index;
    const y = randomInt(2, 5);
    return `<path transform="translate(${x} ${y}) rotate(${angle} 12 20)" d="${numeralPaths[Number(digit)]}"/>`;
  }).join('');
  const noise = `M2 ${randomInt(8, 15)} L108 ${randomInt(29, 41)} M2 ${randomInt(32, 42)} L108 ${randomInt(6, 17)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 44"><rect width="110" height="44" fill="#eee"/><g fill="none" stroke="#111" stroke-width="3.9" stroke-linecap="round" stroke-linejoin="round">${digits}</g><path d="${noise}" fill="none" stroke="#000" stroke-width=".75" opacity=".65"/></svg>`;
}

async function supabase(path, init = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Server configuration is missing');
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    ...init.headers
  };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const response = await fetch(new URL('/rest/v1/' + path, url), {
    ...init,
    headers
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const code = typeof payload?.code === 'string' && /^[A-Z0-9]{5,9}$/.test(payload.code)
      ? payload.code : 'unknown';
    console.error('Supabase request failed', {
      stage: path.startsWith('rpc/') ? 'lookup' : 'captcha',
      status: response.status,
      code
    });
    throw new Error('Database request failed');
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

export default async request => {
  try {
    if (request.method === 'GET') {
      const id = randomUUID();
      const code = String(randomInt(0, 10_000)).padStart(4, '0');
      const now = Date.now();
      await supabase(table + '?expires_at=lt.' + encodeURIComponent(new Date(now).toISOString()), {method:'DELETE'});
      await supabase(table, {method:'POST', headers:{Prefer:'return=minimal'}, body:JSON.stringify({
        id, answer_hash:digest(id,code), expires_at:new Date(now+lifetimeMs).toISOString()
      })});
      return reply({id, image:'data:image/svg+xml;base64,' + Buffer.from(draw(code)).toString('base64')});
    }
    if (request.method !== 'POST') return reply({error:'method'},405);
    const data = await request.json().catch(() => null);
    if (!data || typeof data.challenge !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(data.challenge)) {
      return reply({error:'captcha'},422);
    }
    const [row] = await supabase(table + '?id=eq.' + data.challenge + '&select=answer_hash,expires_at', {
      method:'DELETE', headers:{Prefer:'return=representation'}
    });
    const code = typeof data.code === 'string' ? data.code : '';
    if (!row || Date.parse(row.expires_at) <= Date.now() || !/^\d{4}$/.test(code)
        || !timingSafeEqual(Buffer.from(row.answer_hash,'hex'),Buffer.from(digest(data.challenge,code),'hex'))) {
      return reply({error:'captcha'},422);
    }
    if (typeof data.outgoing !== 'string' || !/^\d{6}$/.test(data.outgoing)
        || typeof data.identity !== 'string' || !/^\d{1,32}$/.test(data.identity)) {
      return reply({error:'input'},400);
    }
    const record = await supabase('rpc/public_application_lookup',{method:'POST',body:JSON.stringify({
      p_outgoing_number:data.outgoing, p_identity_number:data.identity
    })});
    console.info('Lookup completed', {matched: record != null});
    return reply({record});
  } catch (error) {
    console.error('Inquiry failed', {method: request.method, type: error?.name});
    return reply({error:'unavailable'},503);
  }
};
