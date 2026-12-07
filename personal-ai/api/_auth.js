const crypto = require('crypto');
module.exports = function check(req) {
  const pass = process.env.APP_PASSWORD, key = process.env.BANGUNWEB_API_KEY;
  if (!pass || !key) return { status: 500, msg: 'APP_PASSWORD atau BANGUNWEB_API_KEY belum diisi di Vercel.' };
  const a = Buffer.from(String(req.headers['x-app-password'] || ''));
  const b = Buffer.from(pass);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { status: 401, msg: 'Password salah.' };
  return null;
};
module.exports.BASE = (process.env.BANGUNWEB_BASE_URL || 'https://router.bangunweb.com/v1').replace(/\/+$/, '');
