const check = require('./_auth'); const BASE = check.BASE;
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  const bad = check(req);
  if (bad) return res.status(bad.status).json({ error: bad.msg });
  const b = req.body || {};
  if (typeof b.model !== 'string' || !b.model || !Array.isArray(b.messages) || !b.messages.length)
    return res.status(400).json({ error: 'model dan messages wajib diisi.' });
  const cleanContent = (content) => {
    if (typeof content === 'string') return content.slice(0, 20000);
    if (!Array.isArray(content)) return String(content || '').slice(0, 20000);
    return content.slice(0, 12).flatMap(part => {
      if (part?.type === 'text' && typeof part.text === 'string')
        return [{ type: 'text', text: part.text.slice(0, 40000) }];
      const url = part?.image_url?.url;
      if (part?.type === 'image_url' && typeof url === 'string' &&
          /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url) &&
          url.length <= 3 * 1024 * 1024)
        return [{ type: 'image_url', image_url: { url } }];
      return [];
    });
  };
  const systemMessages = b.messages.filter(m => m?.role === 'system').slice(-1);
  const recentMessages = b.messages.filter(m => m?.role !== 'system').slice(-12);
  const messages = [...systemMessages, ...recentMessages].map(m => ({
    role: ['user', 'assistant', 'system'].includes(m.role) ? m.role : 'user',
    content: cleanContent(m.content)
  }));
  const max_tokens = Math.min(Math.max(parseInt(b.max_tokens) || 1000, 1), 2000);
  try {
    const up = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.BANGUNWEB_API_KEY}` },
      body: JSON.stringify({ model: b.model, messages, max_tokens, stream: true })
    });
    const ct = up.headers.get('content-type') || '';
    if (!up.ok || ct.includes('application/json')) {
      const t = await up.text();
      if (!up.ok) return res.status(up.status).json({ error: t.slice(0, 400) });
      res.setHeader('Content-Type', 'application/json'); return res.status(200).send(t);
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' });
    const rd = up.body.getReader();
    while (true) { const { done, value } = await rd.read(); if (done) break; res.write(Buffer.from(value)); }
    res.end();
  } catch (e) {
    if (!res.headersSent) res.status(502).json({ error: 'Gagal menghubungi BangunWeb: ' + e.message }); else res.end();
  }
};
