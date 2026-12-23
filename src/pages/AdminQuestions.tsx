import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'

type Assignment = { id: string; title: string }
type Question = {
  id: string
  assignment_id: string
  position: number
  body: string
  image_url: string | null
  options: string[]
  points: number
  correct: number
}

const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4'
const blank = () => ({ id: '' as string, body: '', image_url: '', options: ['', '', '', ''], correct: 0, points: 10 })

export default function AdminQuestions() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [selected, setSelected] = useState('')
  const [questions, setQuestions] = useState<Question[]>([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(blank())
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const loadQuestions = async (aid: string) => {
    const { data, error } = await supabase!.rpc('admin_list_questions', { p_assignment: aid || null })
    if (error) return setMsg('Savollar yuklanmadi.')
    setQuestions(data as Question[])
  }

  useEffect(() => {
    supabase!.from('assignments').select('id, title').order('created_at', { ascending: false }).then(({ data }) => {
      if (data) {
        const list = data as Assignment[]
        setAssignments(list)
        if (list.length) {
          setSelected(list[0]!.id)
          loadQuestions(list[0]!.id)
        }
      }
    })
  }, [])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!selected) return setMsg('Avval topshiriq tanlang.')
    setBusy(true)
    setMsg('')
    const { error } = await supabase!.rpc('admin_save_question', {
      p_id: form.id || null,
      p_assignment: selected,
      p_body: form.body,
      p_image_url: form.image_url,
      p_options: form.options,
      p_correct: form.correct,
      p_points: form.points,
    })
    setBusy(false)
    if (error) return setMsg('Savol saqlanmadi. Maydonlarni tekshiring.')
    setMsg(form.id ? 'Savol yangilandi.' : 'Savol qoʻshildi.')
    setForm(blank())
    loadQuestions(selected)
  }

  const remove = async (id: string) => {
    const { error } = await supabase!.rpc('admin_delete_question', { p_id: id })
    if (error) return setMsg('Oʻchirilmadi.')
    setMsg('Savol oʻchirildi.')
    if (form.id === id) setForm(blank())
    loadQuestions(selected)
  }

  const filtered = questions.filter((q) => q.body.toLowerCase().includes(search.toLowerCase()))

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-extrabold">Test savollari</h1>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="font-bold">
          Topshiriq
          <select className={input} value={selected} onChange={(e) => { setSelected(e.target.value); setForm(blank()); loadQuestions(e.target.value) }}>
            <option value="">Barchasi</option>
            {assignments.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        </label>
        <label className="font-bold">
          Qidirish
          <input className={input} placeholder="Savol matni boʻyicha…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      {selected && (
        <form onSubmit={save} className="space-y-3 rounded-3xl border-2 border-line bg-card p-4">
          <h2 className="text-xl font-extrabold">{form.id ? 'Savolni tahrirlash' : 'Yangi savol qoʻshish'}</h2>
          <input className={input} required placeholder="Savol matni" aria-label="Savol matni" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <input className={input} type="url" placeholder="Rasm havolasi (ixtiyoriy)" aria-label="Rasm havolasi" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} />
          <div className="grid gap-2 sm:grid-cols-2">
            {form.options.map((o, k) => (
              <div key={k} className="flex items-center gap-2">
                <input type="radio" className="size-6" name="correct" aria-label={`${k + 1}-javob toʻgʻri`} checked={form.correct === k} onChange={() => setForm({ ...form, correct: k })} />
                <input className={input} required placeholder={`${k + 1}-javob`} aria-label={`${k + 1}-javob`} value={o} onChange={(e) => setForm({ ...form, options: form.options.map((x, i) => (i === k ? e.target.value : x)) })} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="font-bold">Ball<input className={input} type="number" min={1} max={100} value={form.points} onChange={(e) => setForm({ ...form, points: +e.target.value })} /></label>
            <Button type="submit" disabled={busy}>{form.id ? 'Yangilash' : 'Qoʻshish'}</Button>
            {form.id && <Button variant="outline" onClick={() => setForm(blank())}>Bekor qilish</Button>}
          </div>
        </form>
      )}

      {msg && <p role="status" className="font-bold">{msg}</p>}

      {!filtered.length ? <p className="opacity-75">Savollar topilmadi.</p> : (
        <ul className="space-y-3">
          {filtered.map((q) => (
            <li key={q.id} className="space-y-2 rounded-3xl border-2 border-line bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-extrabold">{q.position}. {q.body} <span className="text-sm font-normal opacity-75">({q.points} ball)</span></p>
                <div className="flex shrink-0 gap-2">
                  <Button variant="outline" onClick={() => { setSelected(q.assignment_id); setForm({ id: q.id, body: q.body, image_url: q.image_url ?? '', options: [...q.options], correct: q.correct, points: q.points }) }}>Tahrirlash</Button>
                  <Button variant="outline" onClick={() => remove(q.id)}>Oʻchirish</Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">
                {q.options.map((o, i) => (
                  <span key={i} className={`rounded-xl border px-2 py-1 ${q.correct === i ? 'border-primary font-extrabold' : 'border-line'}`}>
                    {['A', 'B', 'C', 'D'][i]}) {o}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
