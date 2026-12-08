const check = require('./_auth'); const BASE = check.BASE;
module.exports = async (req, res) => {
  const bad = check(req);
  if (bad) return res.status(bad.status).json({ error: bad.msg });
  try {
    const r = await fetch(`${BASE}/models`, { headers: { Authorization: `Bearer ${process.env.BANGUNWEB_API_KEY}` } });
    if (!r.ok) return res.status(r.status).json({ error: (await r.text()).slice(0, 300) });
    const j = await r.json();
    const list = (j.data || [])
      .filter(m => !m.kind || ['text', 'image', 'vision', 'multimodal'].includes(m.kind))
      .map(m => ({ id: m.id, name: m.display_name || m.id, mult: m.token_multiplier || null }))
      .sort((a, b) => (a.mult ? a.mult.output : 1e9) - (b.mult ? b.mult.output : 1e9));
    res.status(200).json({ models: list });
  } catch (e) { res.status(502).json({ error: 'Tidak bisa menghubungi BangunWeb: ' + e.message }); }
};
