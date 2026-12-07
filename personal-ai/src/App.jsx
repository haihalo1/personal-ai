import { useState, useEffect, useRef, useCallback } from 'react'
import { md } from './markdown.js'

const ls = {
  get(k, d) { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { /* abaikan */ } }
}
const CTX = 12
const STARTERS = [
  { icon: 'sparkles', title: 'Jelaskan konsep', text: 'Jelaskan rekursi dengan analogi sehari-hari' },
  { icon: 'book', title: 'Belajar SQL', text: 'Buat 5 soal latihan SQL JOIN beserta jawabannya' },
  { icon: 'code', title: 'Review kode', text: 'Periksa kode C saya dan jelaskan bug-nya' }
]

function Icon({ name, size = 18 }) {
  const paths = {
    sparkles: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /><path d="m5 3 .7 1.8L7.5 5.5l-1.8.7L5 8l-.7-1.8-1.8-.7 1.8-.7L5 3Z" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>,
    code: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" /></>,
    stop: <><rect x="6" y="6" width="12" height="12" rx="2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m7 10 5 5 5-5" />
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export default function App() {
  const [pw, setPw] = useState(() => ls.get('pw', ''))
  const [model, setModel] = useState(() => ls.get('model', ''))
  const [msgs, setMsgs] = useState(() => { try { return JSON.parse(ls.get('msgs', '[]')) } catch { return [] } })
  const [models, setModels] = useState([])
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  const [askPw, setAskPw] = useState(false)
  const [pwInput, setPwInput] = useState('')
  const [pwErr, setPwErr] = useState('')
  const ctl = useRef(null), box = useRef(null), dlg = useRef(null), ta = useRef(null)

  const loadModels = useCallback(async (pass) => {
    let r
    try { r = await fetch('/api/models', { headers: { 'x-app-password': pass } }) }
    catch { setNotice('Tidak bisa terhubung ke server.'); return }
    const j = await r.json().catch(() => ({}))
    if (r.status === 401) { setPwErr(pass ? 'Password salah.' : ''); setAskPw(true); return }
    if (!r.ok || !Array.isArray(j.models)) { setNotice(j.error || 'API tidak ditemukan. Buka versi yang sudah di-deploy ke Vercel.'); return }
    setNotice(''); setModels(j.models)
    setModel((cur) => j.models.some((m) => m.id === cur) ? cur : (j.models.find((m) => m.id === 'bw-swift') || j.models[0] || {}).id || '')
  }, [])

  useEffect(() => { loadModels(pw) }, []) // eslint-disable-line
  useEffect(() => { if (model) ls.set('model', model) }, [model])
  useEffect(() => { if (!busy) ls.set('msgs', JSON.stringify(msgs.slice(-60))) }, [msgs, busy])
  useEffect(() => { if (busy && box.current) box.current.scrollTop = box.current.scrollHeight }, [msgs, busy])
  useEffect(() => {
    const d = dlg.current; if (!d) return
    if (askPw && !d.open) d.showModal()
    if (!askPw && d.open) d.close()
  }, [askPw])
  useEffect(() => {
    const t = ta.current; if (!t) return
    t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, window.innerHeight * 0.4) + 'px'
  }, [text])

  const send = async (raw) => {
    const t = raw.trim()
    if (busy || !t || !model) return
    const ctx = [...msgs.filter((m) => !m.err), { role: 'user', content: t }].slice(-CTX).map(({ role, content }) => ({ role, content }))
    setMsgs((p) => [...p, { role: 'user', content: t }, { role: 'assistant', content: '' }])
    const upd = (patch) => setMsgs((p) => { const c = p.slice(); c[c.length - 1] = { ...c[c.length - 1], ...patch }; return c })
    setBusy(true); ctl.current = new AbortController()
    let acc = '', billed
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-app-password': pw },
        body: JSON.stringify({ model, messages: ctx }),
        signal: ctl.current.signal
      })
      const ct = r.headers.get('content-type') || ''
      if (r.status === 401) { upd({ err: true, content: 'Password salah.' }); setPwErr('Password salah.'); setAskPw(true) }
      else if (!r.ok) { const j = await r.json().catch(() => ({})); upd({ err: true, content: j.error || 'Error ' + r.status }) }
      else if (ct.includes('application/json')) {
        const j = await r.json(); const u = j.usage || {}
        upd({ content: j.choices?.[0]?.message?.content || '(kosong)', billed: u.billed_tokens || u.total_tokens })
      } else {
        const rd = r.body.getReader(), dec = new TextDecoder(); let buf = ''
        for (;;) {
          const { done, value } = await rd.read(); if (done) break
          buf += dec.decode(value, { stream: true })
          const lines = buf.split('\n'); buf = lines.pop()
          for (const l of lines) {
            if (!l.startsWith('data:')) continue
            const d = l.slice(5).trim(); if (d === '[DONE]') continue
            try {
              const j = JSON.parse(d); const c = j.choices?.[0]?.delta?.content
              if (c) acc += c
              if (j.usage) billed = j.usage.billed_tokens || j.usage.total_tokens
            } catch { /* potongan belum lengkap */ }
          }
          upd({ content: acc })
        }
        upd(acc ? { content: acc, billed } : { err: true, content: 'Tidak ada jawaban. Coba ganti model.' })
      }
    } catch (e) {
      if (e.name !== 'AbortError') upd({ err: true, content: 'Koneksi gagal: ' + e.message })
      else if (!acc) setMsgs((p) => p.slice(0, -1))
    }
    setBusy(false); ctl.current = null
  }

  const onSubmit = (e) => {
    e.preventDefault()
    if (busy) { ctl.current && ctl.current.abort(); return }
    const v = text; setText(''); send(v)
  }
  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia('(pointer:coarse)').matches) { e.preventDefault(); onSubmit(e) }
  }
  const newChat = () => { if (ctl.current) ctl.current.abort(); setMsgs([]) }
  const openPw = () => { setPwInput(''); setPwErr(''); setAskPw(true) }
  const submitPw = (e) => { e.preventDefault(); setPw(pwInput); ls.set('pw', pwInput); setAskPw(false); loadModels(pwInput) }

  const cur = models.find((m) => m.id === model)
  const pricey = cur && cur.mult && cur.mult.base >= 20000

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/" aria-label="Personal AI, beranda">
            <span className="brand-mark"><Icon name="sparkles" size={21} /></span>
            <span className="brand-name">Personal AI</span>
          </a>
          <div className="topbar-actions">
            <div className="model-control">
              <span className="model-label">MODEL</span>
              <div className="select-wrap">
                <select value={model} onChange={(e) => setModel(e.target.value)} disabled={!models.length} aria-label="Model">
                  {models.length ? models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.mult ? ` (×${m.mult.output})` : ''}</option>) : <option value="">Memuat model…</option>}
                </select>
                <Icon name="chevron" size={15} />
              </div>
            </div>
            <span className={'connection-status' + (models.length ? ' is-ready' : '')}>
              <span className="status-dot" />{models.length ? 'Siap' : 'Menghubungkan'}
            </span>
            <button className="icon-button" type="button" onClick={newChat} aria-label="Mulai percakapan baru" title="Percakapan baru">
              <Icon name="plus" size={19} />
            </button>
            <button className="icon-button" type="button" onClick={openPw} aria-label="Ganti password" title="Ganti password">
              <Icon name="lock" size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="chat-layout">
        {cur && cur.mult && (
          <div className={'model-info' + (pricey ? ' pricey' : '')}>
            Pengali token: input ×{cur.mult.input} · output ×{cur.mult.output} · dasar {Number(cur.mult.base).toLocaleString('id-ID')} per permintaan
            {pricey ? ' · Model ini menggunakan token lebih banyak.' : ''}
          </div>
        )}
        {notice && <div className="notice" role="alert">{notice}</div>}
        <section className="msgs" ref={box} aria-live="polite" aria-label="Percakapan">
          {!msgs.length ? (
            <div className="empty">
              <div className="welcome-icon"><Icon name="sparkles" size={25} /></div>
              <p className="eyebrow">RUANG BELAJAR PRIBADIMU</p>
              <h1>Ada yang bisa<br className="mobile-break" /> aku bantu?</h1>
              <p className="welcome-copy">Tanya apa saja, cari ide, atau pelajari hal baru.<br className="desktop-break" /> Mulai dari salah satu saran ini.</p>
              <div className="chips">
                {STARTERS.map((s) => (
                  <button key={s.text} className="starter-card" type="button" onClick={() => send(s.text)} disabled={!model || busy}>
                    <span className="starter-icon"><Icon name={s.icon} size={19} /></span>
                    <span className="starter-text"><strong>{s.title}</strong><span>{s.text}</span></span>
                    <span className="starter-arrow"><Icon name="send" size={15} /></span>
                  </button>
                ))}
              </div>
              <p className="privacy-note"><Icon name="lock" size={14} /> Percakapanmu hanya untukmu</p>
            </div>
          ) : msgs.map((m, i) => m.role === 'user'
            ? <div key={i} className="message-row user-row"><div className="m user">{m.content}</div></div>
            : (
              <div key={i} className="message-row assistant-row">
                <div className="assistant-mark"><Icon name="sparkles" size={17} /></div>
                <div className={'m bot' + (m.err ? ' err' : '')}>
                  {m.err ? m.content : <div dangerouslySetInnerHTML={{ __html: md(m.content || '…') }} />}
                  {m.billed ? <div className="meta">Ditagih {Number(m.billed).toLocaleString('id-ID')} token</div> : null}
                </div>
              </div>
            ))}
        </section>

        <div className="composer-area">
          <form className="composer" onSubmit={onSubmit}>
            <textarea ref={ta} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder="Tulis pesanmu di sini…" aria-label="Pesan" />
            <button className="go" type="submit" disabled={!busy && (!text.trim() || !model)} aria-label={busy ? 'Hentikan jawaban' : 'Kirim pesan'}>
              <Icon name={busy ? 'stop' : 'send'} size={18} />
            </button>
          </form>
          <p className="composer-hint">{busy ? 'AI sedang menyusun jawaban…' : <>Enter untuk kirim <span>·</span> Shift + Enter untuk baris baru</>}</p>
        </div>
      </main>

      <dialog ref={dlg} onClose={() => setAskPw(false)}>
        <form className="password-form" onSubmit={submitPw}>
          <div className="dialog-icon"><Icon name="lock" size={21} /></div>
          <h2>Selamat datang kembali</h2>
          <p>Masukkan password aplikasi untuk mulai ngobrol.</p>
          <label htmlFor="app-password">Password aplikasi</label>
          <input id="app-password" type="password" value={pwInput} onChange={(e) => setPwInput(e.target.value)} autoComplete="current-password" aria-label="Password aplikasi" required autoFocus />
          <div className="perr" role="alert">{pwErr}</div>
          <button className="login-button" type="submit">Masuk <Icon name="send" size={16} /></button>
        </form>
      </dialog>
      <footer className="app-footer"><span>Personal AI</span><span>Dibuat untuk belajar, satu pertanyaan setiap waktu.</span></footer>
    </div>
  )
}
