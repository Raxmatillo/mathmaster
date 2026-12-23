import { useEffect, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'

type Student = { id: string; username: string; display_name: string; is_active: boolean; chat_enabled: boolean }
const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'
const empty = { name: '', username: '', password: '' }

export default function Students() {
  const [list, setList] = useState<Student[] | null>(null)
  const [form, setForm] = useState(empty)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = async () => {
    const { data, error } = await supabase!.from('profiles').select('id, username, display_name, is_active, chat_enabled').eq('role', 'student').order('display_name')
    if (error) setMessage('Roʻyxat yuklanmadi. Sahifani yangilang.')
    else setList(data as Student[])
  }
  useEffect(() => { load() }, [])

  const run = async (body: object, ok: string) => {
    setBusy(true)
    setMessage('')
    const { error } = await supabase!.functions.invoke('admin-users', { body })
    if (error) {
      const info = await error.context?.json?.().catch(() => null)
      setMessage(info?.error ?? 'Server funksiyasiga ulanib boʻlmadi.')
    } else { setMessage(ok); await load() }
    setBusy(false)
    return !error
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (await run({ action: 'create', ...form }, `${form.name} qoʻshildi.`)) setForm(empty)
  }
  const importFile = async (file: File) => {
    setErrors([]); setMessage(''); setBusy(true)
    try {
      const { readStudents } = await import('@/utils/excel')
      const res = await readStudents(file)
      const errs = [...res.errors]
      let ok = 0
      for (const s of res.students) {
        const { error } = await supabase!.functions.invoke('admin-users', { body: { action: 'create', ...s } })
        if (error) {
          const info = await error.context?.json?.().catch(() => null)
          errs.push(`${s.username}: ${info?.error ?? 'qoʻshilmadi'}`)
        } else ok++
      }
      setErrors(errs)
      setMessage(`${ok} ta oʻquvchi qoʻshildi.`)
      await load()
    } catch {
      setMessage('Fayl oʻqilmadi. .xlsx fayl tanlang.')
    }
    setBusy(false)
  }
  const toggleChat = async (s: Student) => {
    const { error } = await supabase!.from('profiles').update({ chat_enabled: !s.chat_enabled }).eq('id', s.id)
    if (error) setMessage('Chat holati oʻzgarmadi.')
    else load()
  }
  const shown = list?.filter((s) => `${s.display_name} ${s.username}`.toLowerCase().includes(search.toLowerCase()))

  const exportExcel = async () => {
    if (!shown?.length) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      'oquvchilar.xlsx',
      'Oquvchilar',
      ['Ismi', 'Login', 'Holat', 'Chat'],
      shown.map((s) => [s.display_name, s.username, s.is_active ? 'Faol' : 'Oʻchirilgan', s.chat_enabled ? 'Ochiq' : 'Yopiq']),
    )
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">Oʻquvchilar</h1>
        <Button variant="outline" onClick={exportExcel} disabled={!shown?.length}>
          <Download className="size-5" /> Excel eksport
        </Button>
      </div>
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-3">
        {([['name', 'Ismi'], ['username', 'Login'], ['password', 'Parol']] as const).map(([k, label]) => (
          <label key={k} className="font-bold">{label}<input className={input} required autoCapitalize="none" autoComplete="off" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>
        ))}
        <button disabled={busy} className="min-h-12 rounded-2xl bg-primary font-bold text-on disabled:opacity-50 sm:col-span-3">Oʻquvchi qoʻshish</button>
      </form>
      <div className="space-y-2 rounded-3xl border-2 border-line bg-card p-4">
        <p className="font-extrabold">Exceldan ommaviy yuklash</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" onClick={async () => (await import('@/utils/excel')).downloadStudentTemplate()}>Namuna yuklab olish</Button>
          <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border-2 border-line bg-bg px-4 font-bold">
            <span>.xlsx fayl tanlash</span>
            <input type="file" accept=".xlsx,.xls" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
          </label>
        </div>
      </div>
      <p role="status" className="font-bold">{message}</p>
      {errors.length > 0 && <ul role="alert" className="rounded-2xl border-2 border-red-700 p-3 text-sm">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
      <input className={input} aria-label="Qidirish" placeholder="Ism yoki login boʻyicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
      {!shown ? <p>Yuklanmoqda…</p> : !shown.length ? <p>Oʻquvchi topilmadi.</p> : (
        <ul className="space-y-3">
          {shown.map((s) => (
            <li key={s.id} className="space-y-2 rounded-2xl border-2 border-line bg-card p-3">
              <p className="font-extrabold">{s.display_name} <span className="font-normal">({s.username}){s.is_active ? '' : ', oʻchirilgan'}{s.chat_enabled ? '' : ', chat yopiq'}</span></p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => { setEditing(editing === s.id ? '' : s.id); setPassword('') }}>Parol</Button>
                <Button variant="outline" disabled={busy} onClick={() => run({ action: 'active', id: s.id, active: !s.is_active }, 'Saqlandi.')}>{s.is_active ? 'Oʻchirish' : 'Yoqish'}</Button>
                <Button variant="outline" disabled={busy} onClick={() => toggleChat(s)}>{s.chat_enabled ? 'Chatni yopish' : 'Chatni ochish'}</Button>
              </div>
              {editing === s.id && (
                <div className="flex gap-2">
                  <input className={input} aria-label="Yangi parol" placeholder="Yangi parol" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <Button disabled={busy} onClick={async () => { if (await run({ action: 'password', id: s.id, password }, 'Parol almashtirildi.')) setEditing('') }}>Saqlash</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
