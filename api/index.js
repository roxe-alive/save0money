const crypto = require('node:crypto');
const { neon } = require('@neondatabase/serverless');
const { OAuth2Client } = require('google-auth-library');

const clientId = process.env.GOOGLE_CLIENT_ID;
const google = new OAuth2Client(clientId);
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const valid = (n) => Number.isInteger(n) && n > 0 && n <= 10000000;
const cookie = (v, age) => `sid=${v}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;

async function state(sql, id) {
  const [user] = await sql`SELECT name, target, per FROM users WHERE id = ${id}`;
  const savings = await sql`SELECT id, amount, to_char(date, 'YYYY-MM-DD') AS date,
    (EXTRACT(DOY FROM date)::int - 1) / 7 + 1 AS week
    FROM savings WHERE user_id = ${id} ORDER BY id DESC`;
  const saved = savings.reduce((s, x) => s + x.amount, 0);
  const remaining = Math.max(0, user.target - saved);
  const from = Math.max(Date.now(), Date.parse('2027-01-01'));
  const weeksLeft = Math.max(1, Math.ceil((Date.parse('2028-01-01') - from) / 604800000));
  return { ...user, savings, saved, remaining, timesLeft: Math.ceil(remaining / user.per),
    weeksLeft, perWeek: Math.ceil(remaining / weeksLeft) };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, data) => res.status(code).json(data);
  try {
    const { method } = req;
    const { action, id: item } = req.query;
    if (action === 'config') return send(200, { clientId });
    if (method !== 'GET' && !req.headers['content-type']?.startsWith('application/json')) return send(415, {});
    const sql = neon(process.env.DATABASE_URL);

    if (action === 'login' && method === 'POST') {
      let p;
      try { p = (await google.verifyIdToken({ idToken: req.body.credential, audience: clientId })).getPayload(); }
      catch { return send(401, {}); }
      const token = crypto.randomBytes(32).toString('hex');
      await sql`INSERT INTO users (id, name) VALUES (${p.sub}, ${p.name || 'Saver'}) ON CONFLICT (id) DO NOTHING`;
      await sql`DELETE FROM sessions WHERE expires < now()`;
      await sql`INSERT INTO sessions VALUES (${hash(token)}, ${p.sub}, now() + interval '30 days')`;
      res.setHeader('Set-Cookie', cookie(token, 2592000));
      return send(200, await state(sql, p.sub));
    }

    const token = req.cookies.sid || '';
    const [session] = await sql`SELECT user_id FROM sessions WHERE hash = ${hash(token)} AND expires > now()`;
    if (!session) return send(401, {});
    const uid = session.user_id;
    const { amount, target, per } = req.body || {};

    if (action === 'state' && method === 'GET') {
      // falls through to the reply below
    } else if (action === 'logout' && method === 'POST') {
      await sql`DELETE FROM sessions WHERE hash = ${hash(token)}`;
      res.setHeader('Set-Cookie', cookie('', 0));
      return send(200, {});
    } else if (action === 'settings' && method === 'PUT' && valid(target) && valid(per)) {
      await sql`UPDATE users SET target = ${target}, per = ${per} WHERE id = ${uid}`;
    } else if (action === 'savings' && method === 'POST' && valid(amount)) {
      await sql`INSERT INTO savings (user_id, amount) VALUES (${uid}, ${amount})`;
    } else if (action === 'savings' && method === 'PUT' && valid(amount) && valid(Number(item))) {
      await sql`UPDATE savings SET amount = ${amount} WHERE id = ${Number(item)} AND user_id = ${uid}`;
    } else if (action === 'savings' && method === 'DELETE' && valid(Number(item))) {
      await sql`DELETE FROM savings WHERE id = ${Number(item)} AND user_id = ${uid}`;
    } else return send(400, {});
    send(200, await state(sql, uid));
  } catch (e) {
    console.error(e);
    send(500, {});
  }
};
