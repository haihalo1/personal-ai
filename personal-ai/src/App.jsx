import { useState, useEffect, useRef, useCallback } from 'react'
import { md } from './markdown.js'

const ls = {
  get(k, d) { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, v); return true } catch { return false } }
}
const CTX = 12
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const TEXT_EXTENSIONS = /\.(txt|md|csv|json|xml|js|jsx|ts|tsx|py|html|css)$/i
const MAX_IMAGE_EDGE = 1568
const MAX_TEXT_ATTACHMENT_CHARS = 40000
const makeChat = () => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: 'Percakapan baru', messages: [], updatedAt: Date.now() })
const loadHistory = () => {
  try {
    const saved = JSON.parse(ls.get('history', 'null'))
    if (Array.isArray(saved) && saved.length) return saved
    const legacy = JSON.parse(ls.get('msgs', '[]'))
    if (Array.isArray(legacy) && legacy.length) return [{ ...makeChat(), messages: legacy }]
  } catch { /* gunakan percakapan baru jika data lama tidak valid */ }
  return [makeChat()]
}
const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error(`Gagal membaca ${file.name || 'gambar'}.`))
  reader.readAsDataURL(file)
})
const prepareImage = async (file) => {
  if (file.type === 'image/gif' || typeof createImageBitmap !== 'function')
    return { dataUrl: await readAsDataUrl(file), size: file.size, type: file.type }

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1) return { dataUrl: await readAsDataUrl(file), size: file.size, type: file.type }

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error(`Gagal mengecilkan ${file.name}.`)), file.type, 0.82)
    })
    const prepared = blob.size < file.size ? blob : file
    return { dataUrl: await readAsDataUrl(prepared), size: prepared.size, type: prepared.type }
  } finally {
    bitmap.close()
  }
}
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
    chevron: <path d="m7 10 5 5 5-5" />,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
    plugin: <><path d="M12 8V4H8v4H4v4h4v4h4v-4h4V8z" /><path d="M16 8h4v4h-4M12 16v4h4v-4" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export default function App() {
  const [pw, setPw] = useState(() => ls.get('pw', ''))
  const [model, setModel] = useState(() => ls.get('model', ''))
  const [history, setHistory] = useState(loadHistory)
  const [activeId, setActiveId] = useState(() => ls.get('activeChat', ''))
  const [plugins, setPlugins] = useState(() => { try { const saved = JSON.parse(ls.get('plugins', '[]')); return Array.isArray(saved) ? saved : [] } catch { return [] } })
  const [activePluginId, setActivePluginId] = useState(() => ls.get('activePlugin', ''))
  const [models, setModels] = useState([])
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState([])
  const [notice, setNotice] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [askPw, setAskPw] = useState(false)
  const [pwInput, setPwInput] = useState('')
  const [pwErr, setPwErr] = useState('')
  const ctl = useRef(null), box = useRef(null), dlg = useRef(null), ta = useRef(null), fileInput = useRef(null), pluginInput = useRef(null)
  const activeChat = history.find((chat) => chat.id === activeId) || history[0]
  const msgs = activeChat ? activeChat.messages : []
  const activePlugin = plugins.find((plugin) => plugin.id === activePluginId)
  const setMsgs = (update) => {
    setHistory((previous) => previous.map((chat) => {
      if (chat.id !== activeChat?.id) return chat
      const next = typeof update === 'function' ? update(chat.messages) : update
      const firstUser = next.find((message) => message.role === 'user')
      return {
        ...chat,
        messages: next,
        title: chat.title === 'Percakapan baru' && firstUser ? firstUser.content.slice(0, 40) : chat.title,
        updatedAt: Date.now()
      }
    }))
  }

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
  useEffect(() => {
    if (!history.some((chat) => chat.id === activeId) && history[0]) setActiveId(history[0].id)
  }, [history, activeId])
  useEffect(() => {
    if (busy) return
    const saved = ls.set('history', JSON.stringify(history.slice(0, 20).map((chat) => ({ ...chat, messages: chat.messages.slice(-60) }))))
    if (!saved) setNotice('Penyimpanan browser penuh. Hapus beberapa percakapan lama agar riwayat dapat disimpan.')
    else ls.set('activeChat', activeId)
  }, [history, activeId, busy])
  useEffect(() => { if (!ls.set('plugins', JSON.stringify(plugins))) setNotice('Plugin tidak dapat disimpan. Penyimpanan browser mungkin penuh.') }, [plugins])
  useEffect(() => { if (activePluginId) ls.set('activePlugin', activePluginId); else ls.set('activePlugin', '') }, [activePluginId])
  useEffect(() => { if (activePluginId && !plugins.some((plugin) => plugin.id === activePluginId)) setActivePluginId('') }, [plugins, activePluginId])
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

  const send = async (raw, attached = attachments) => {
    const t = raw.trim()
    if (busy || (!t && !attached.length) || !model) return
    const userMessage = { role: 'user', content: t || 'Tolong analisis lampiran ini.', attachments: attached }
    if (msgs.some((message) => message.role === 'user' && message.attachments?.length))
      setNotice('Lampiran pesan lama tidak dikirim ulang untuk menghemat token. Lampirkan kembali jika perlu dianalisis lagi.')
    const ctx = [...msgs.filter((m) => !m.err), userMessage].slice(-CTX).map((message) => {
      if (message.role !== 'user' || !message.attachments?.length) return { role: message.role, content: message.content }
      if (message !== userMessage) {
        const note = '[Lampiran pesan sebelumnya tidak dikirim ulang untuk menghemat token. Lampirkan kembali jika perlu dianalisis lagi.]'
        return { role: message.role, content: `${message.content || ''}${message.content ? '\n\n' : ''}${note}` }
      }
      const content = [{ type: 'text', text: message.content || 'Tolong analisis lampiran ini.' }]
      message.attachments.forEach((file) => {
        if (file.dataUrl) content.push({ type: 'image_url', image_url: { url: file.dataUrl } })
        else if (file.textContent) content.push({ type: 'text', text: `\n\nFile ${file.name}:\n${file.textContent}` })
      })
      return { role: message.role, content }
    })
    if (activePlugin) ctx.unshift({ role: 'system', content: `Plugin aktif: ${activePlugin.name}\n${activePlugin.instructions}` })
    const requestBody = JSON.stringify({ model, messages: ctx })
    if (new Blob([requestBody]).size > 4 * 1024 * 1024) {
      setNotice('Lampiran terlalu besar untuk dikirim bersama riwayat chat. Mulai percakapan baru atau hapus sebagian lampiran.')
      return
    }
    setMsgs((p) => [...p, userMessage, { role: 'assistant', content: '' }])
    setAttachments([])
    const upd = (patch) => setMsgs((p) => { const c = p.slice(); c[c.length - 1] = { ...c[c.length - 1], ...patch }; return c })
    setBusy(true); ctl.current = new AbortController()
    let acc = '', billed
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-app-password': pw },
        body: requestBody,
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
    const v = text; setText(''); send(v, attachments)
  }
  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia('(pointer:coarse)').matches) { e.preventDefault(); onSubmit(e) }
  }
  const newChat = () => {
    if (ctl.current) ctl.current.abort()
    const chat = makeChat()
    setHistory((previous) => [chat, ...previous].slice(0, 20))
    setActiveId(chat.id)
    setAttachments([])
    setText('')
    setHistoryOpen(false)
  }
  const addFiles = async (selected) => {
    if (!selected.length) return
    if (attachments.length + selected.length > 4) { setNotice('Maksimal 4 lampiran per pesan.'); return }
    let totalSize = attachments.reduce((sum, file) => sum + file.size, 0)
    let totalTextChars = attachments.reduce((sum, file) => sum + (file.textContent?.length || 0), 0)
    const added = []
    for (const file of selected) {
      if (file.size > 2 * 1024 * 1024 || totalSize + file.size > 3 * 1024 * 1024) {
        setNotice('Ukuran maksimal 2 MB per file dan 3 MB total per pesan.')
        continue
      }
      if (IMAGE_TYPES.includes(file.type)) {
        try {
          const image = await prepareImage(file)
          added.push({ name: file.name, ...image })
          totalSize += image.size
        }
        catch (error) { setNotice(error.message) }
      } else if (TEXT_EXTENSIONS.test(file.name)) {
        try {
          const textContent = await file.text()
          if (textContent.length > MAX_TEXT_ATTACHMENT_CHARS - totalTextChars) {
            setNotice(`Lampiran teks maksimal ${MAX_TEXT_ATTACHMENT_CHARS.toLocaleString('id-ID')} karakter per pesan. Potong ${file.name} atau kirim bagian yang diperlukan.`)
            continue
          }
          added.push({ name: file.name, type: file.type || 'text/plain', size: file.size, textContent })
          totalSize += file.size
          totalTextChars += textContent.length
        } catch { setNotice(`Gagal membaca ${file.name}.`); }
      } else setNotice(`Format ${file.name} belum didukung. Pilih foto atau file teks seperti TXT, CSV, JSON, atau kode.`)
    }
    if (added.length) { setAttachments((previous) => [...previous, ...added]); setNotice('') }
  }
  const chooseFiles = (e) => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    addFiles(selected)
  }
  const pasteImages = (e) => {
    const pasted = Array.from(e.clipboardData?.items || [])
      .filter((item) => item.kind === 'file' && IMAGE_TYPES.includes(item.type))
      .map((item) => item.getAsFile())
      .filter(Boolean)
    if (!pasted.length) return
    e.preventDefault()
    const stamp = Date.now()
    addFiles(pasted.map((file, index) => new File([file], `clipboard-${stamp}-${index}.${file.type.split('/')[1] || 'png'}`, { type: file.type })))
  }
  const importPlugin = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 256 * 1024) {
      setNotice('Plugin harus berupa file JSON berukuran maksimal 256 KB.')
      return
    }
    try {
      const data = JSON.parse(await file.text())
      if (!data || typeof data.name !== 'string' || typeof data.instructions !== 'string' || !data.name.trim() || !data.instructions.trim() || data.instructions.length > 12000) {
        setNotice('Format plugin tidak valid. Isi JSON wajib: "name" dan "instructions" (maksimal 12.000 karakter).')
        return
      }
      const plugin = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: data.name.trim().slice(0, 60), instructions: data.instructions.trim() }
      setPlugins((previous) => [plugin, ...previous].slice(0, 20))
      setActivePluginId(plugin.id)
      setNotice(`Plugin "${plugin.name}" aktif. Instruksinya akan disertakan dalam chat, tanpa menjalankan kode.`)
    } catch { setNotice('File plugin tidak berisi JSON yang valid.') }
  }
  const removeChat = (id) => {
    if (!window.confirm('Hapus percakapan ini dari riwayat?')) return
    const remaining = history.filter((chat) => chat.id !== id)
    if (!remaining.length) remaining.push(makeChat())
    setHistory(remaining)
    if (activeId === id) setActiveId(remaining[0].id)
  }
  const removePlugin = (id) => {
    setPlugins((previous) => previous.filter((plugin) => plugin.id !== id))
    if (activePluginId === id) setActivePluginId('')
  }
  const openPw = () => { setPwInput(''); setPwErr(''); setAskPw(true) }
  const submitPw = (e) => { e.preventDefault(); setPw(pwInput); ls.set('pw', pwInput); setAskPw(false); loadModels(pwInput) }

  const cur = models.find((m) => m.id === model)
  const pricey = cur && cur.mult && cur.mult.base >= 20000

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/" aria-label="Dapin AI, beranda">
            <span className="brand-mark"><Icon name="sparkles" size={21} /></span>
            <span className="brand-name">Dapin AI</span>
          </a>
          <div className="topbar-actions">
            <button className="icon-button" type="button" onClick={() => setHistoryOpen(true)} aria-label="Buka riwayat" title="Riwayat percakapan">
              <Icon name="history" size={18} />
            </button>
            <input ref={pluginInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importPlugin} />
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
              <p className="eyebrow">RUANG BELAJAR DAPIN AI</p>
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
            ? <div key={i} className="message-row user-row"><div className="m user">{m.content}{m.attachments?.length ? <div className="message-attachments">{m.attachments.map((file, index) => file.dataUrl ? <img key={index} src={file.dataUrl} alt={file.name} /> : <span key={index} className="message-file"><Icon name="file" size={14} />{file.name}</span>)}</div> : null}</div></div>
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
            {attachments.length > 0 && <div className="attachment-list">{attachments.map((file, index) => <div key={`${file.name}-${index}`} className="attachment-item">{file.dataUrl ? <img src={file.dataUrl} alt="" /> : <Icon name="file" size={16} />}<span title={file.name}>{file.name}</span><button type="button" onClick={() => setAttachments((previous) => previous.filter((_, i) => i !== index))} aria-label={`Hapus ${file.name}`}><Icon name="close" size={14} /></button></div>)}</div>}
            <textarea ref={ta} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onPaste={pasteImages} placeholder="Tulis pesanmu di sini…" aria-label="Pesan" />
            <div className="composer-tools">
              <button className="attach-button" type="button" onClick={() => fileInput.current?.click()} aria-label="Tambahkan file atau foto"><Icon name="plus" size={17} /> File/foto</button>
              <input ref={fileInput} className="visually-hidden" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,.txt,.md,.csv,.json,.xml,.js,.jsx,.ts,.tsx,.py,.html,.css" onChange={chooseFiles} />
              {plugins.length > 0 && <div className="plugin-select-wrap"><Icon name="plugin" size={15} /><select aria-label="Plugin aktif" value={activePluginId} onChange={(e) => setActivePluginId(e.target.value)}><option value="">Tanpa plugin</option>{plugins.map((plugin) => <option key={plugin.id} value={plugin.id}>{plugin.name}</option>)}</select>{activePlugin && <button type="button" aria-label="Hapus plugin aktif" title="Hapus plugin" onClick={() => removePlugin(activePlugin.id)}><Icon name="close" size={13} /></button>}</div>}
            </div>
            <button className="go" type="submit" disabled={!busy && ((!text.trim() && !attachments.length) || !model)} aria-label={busy ? 'Hentikan jawaban' : 'Kirim pesan'}>
              <Icon name={busy ? 'stop' : 'send'} size={18} />
            </button>
          </form>
          <p className="composer-hint">{busy ? 'AI sedang menyusun jawaban…' : <>Enter untuk kirim <span>·</span> Shift + Enter untuk baris baru <span className="desktop-paste-hint">· Ctrl+V untuk tempel foto</span><span className="mobile-paste-hint">· Gunakan File/foto untuk memilih gambar</span></>}</p>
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
      {historyOpen && <div className="history-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) setHistoryOpen(false) }}>
        <aside className="history-panel" aria-label="Riwayat percakapan">
          <div className="history-heading"><div><h2>Riwayat</h2><p>Percakapan tersimpan di browser ini.</p></div><button className="icon-button" type="button" onClick={() => setHistoryOpen(false)} aria-label="Tutup riwayat"><Icon name="close" size={18} /></button></div>
          <button className="history-new" type="button" onClick={newChat}><Icon name="plus" size={16} /> Percakapan baru</button>
          <button className="plugin-upload" type="button" onClick={() => pluginInput.current?.click()}><Icon name="plugin" size={16} /> Upload plugin JSON</button>
          <div className="history-items">{history.slice().sort((a, b) => b.updatedAt - a.updatedAt).map((chat) => <div key={chat.id} className={'history-item' + (chat.id === activeId ? ' is-active' : '')}>
            <button type="button" onClick={() => { if (busy && ctl.current) ctl.current.abort(); setActiveId(chat.id); setAttachments([]); setHistoryOpen(false) }}><strong>{chat.title || 'Percakapan baru'}</strong><span>{new Date(chat.updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span></button>
            <button type="button" className="history-delete" onClick={() => removeChat(chat.id)} aria-label={`Hapus ${chat.title}`} title="Hapus percakapan"><Icon name="close" size={15} /></button>
          </div>)}</div>
          {plugins.length > 0 && <div className="plugin-library"><h3>Plugin tersimpan</h3>{plugins.map((plugin) => <div key={plugin.id}><button type="button" onClick={() => { setActivePluginId(plugin.id); setHistoryOpen(false) }} className={plugin.id === activePluginId ? 'is-active' : ''}><Icon name="plugin" size={15} />{plugin.name}</button><button type="button" onClick={() => removePlugin(plugin.id)} aria-label={`Hapus plugin ${plugin.name}`}><Icon name="close" size={14} /></button></div>)}</div>}
        </aside>
      </div>}
      <footer className="app-footer"><span>Dapin AI</span><span>Dibuat untuk belajar, satu pertanyaan setiap waktu.</span></footer>
    </div>
  )
}
