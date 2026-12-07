export const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inl = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')

function block(t) {
  let o = '', p = [], L = null
  const fp = () => { if (p.length) { o += '<p>' + p.map(inl).join('<br>') + '</p>'; p = [] } }
  const fl = () => { if (L) { o += `</${L}>`; L = null } }
  for (const ln of t.split('\n')) {
    let m
    if ((m = ln.match(/^\s*([-*]|\d+\.)\s+(.*)/))) {
      fp(); const k = /\d/.test(m[1]) ? 'ol' : 'ul'
      if (L !== k) { fl(); o += `<${k}>`; L = k }
      o += '<li>' + inl(m[2]) + '</li>'
    } else if ((m = ln.match(/^#{1,4}\s+(.*)/))) { fp(); fl(); o += '<h3>' + inl(m[1]) + '</h3>' }
    else if (!ln.trim()) { fp(); fl() }
    else { fl(); p.push(ln) }
  }
  fp(); fl(); return o
}

export function md(s) {
  return s.split('```').map((x, i) => {
    if (i % 2) { const n = x.indexOf('\n'); return '<pre><code>' + esc((n > -1 ? x.slice(n + 1) : x).replace(/\n$/, '')) + '</code></pre>' }
    return block(x)
  }).join('')
}
