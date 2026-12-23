import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { ReviewList, type Review } from './Tasks'

type Task = { id: string; title: string; duration_min: number; published: boolean; test_attempts: { id: string; score: number | null; max_score: number | null; profiles: { display_name: string } }[] }
const blank = () => ({ body: '', image_url: '', options: ['', '', '', ''], correct: 0, points: 10 })
const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'

export default function AdminTasks() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState(15)
  const [questions, setQuestions] = useState([blank()])
  const [review, setReview] = useState<{ id: string; rows: Review[] } | null>(null)
  const [editingTask, setEditingTask] = useState<{ id: string; title: string; duration_min: number } | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  const importFile = async (file: File) => {
    setErrors([])
    setMessage('')
    try {
      const { readQuestions } = await import('@/utils/excel')
      const result = await readQuestions(file)
      if (!result.questions.length) return setMessage('Faylda savol topilmadi.')
      setQuestions((old) => [...old.filter((q) => q.body || q.options.some(Boolean)), ...result.questions])
      setErrors(result.errors)
      setMessage(`${result.questions.length} ta savol yuklandi. Tekshirib, keyin saqlang.`)
    } catch {
      setMessage('Fayl oʻqilmadi. .xlsx fayl tanlang.')
    }
  }

  const load = async () => {
    const { data, error } = await supabase!.from('assignments').select('id, title, duration_min, published, test_attempts(id, score, max_score, profiles(display_name))').order('created_at', { ascending: false })
    if (error) setMessage('Roʻyxat yuklanmadi.')
    else setTasks(data as unknown as Task[])
  }
  useEffect(() => { load() }, [])
  const change = (i: number, patch: object) => setQuestions(questions.map((q, j) => (i === j ? { ...q, ...patch } : q)))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase!.rpc('save_assignment', { p_title: title, p_minutes: minutes, p_questions: questions })
    setBusy(false)
    if (error) return setMessage('Saqlanmadi. Maydonlarni tekshiring.')
    setTitle(''); setErrors([]); setQuestions([blank()]); setMessage('Saqlandi. Oʻquvchilar koʻrishi uchun eʼlon qiling.'); load()
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-extrabold">Topshiriqlar</h1>
      <form onSubmit={save} className="space-y-3">
        <input className={input} required placeholder="Topshiriq nomi" aria-label="Topshiriq nomi" value={title} onChange={(e) => setTitle(e.target.value)} />
        <label className="block font-bold">Vaqt (daqiqa)<input className={input} type="number" min={1} max={180} value={minutes} onChange={(e) => setMinutes(+e.target.value)} /></label>
        <Button variant="outline" className="w-full" onClick={async () => (await import('@/utils/excel')).downloadTemplate()}>Excel namunasini yuklab olish</Button>
        <label className="block font-bold">Exceldan savol yuklash<input className={`${input} py-2`} type="file" accept=".xlsx,.xls" onChange={(e) => { const file = e.target.files?.[0]; if (file) importFile(file); e.target.value = '' }} /></label>
        <p role="status" className="font-bold">{message}</p>
        {errors.length > 0 && <ul role="alert" className="rounded-2xl border-2 border-red-700 p-3">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
        {questions.map((q, i) => (
          <fieldset key={i} className="space-y-2 rounded-2xl border-2 border-line p-3">
            <legend className="font-extrabold">{i + 1}-savol</legend>
            <input className={input} required placeholder="Savol matni" aria-label="Savol matni" value={q.body} onChange={(e) => change(i, { body: e.target.value })} />
            <input className={input} type="url" placeholder="Rasm havolasi (ixtiyoriy)" aria-label="Rasm havolasi" value={q.image_url} onChange={(e) => change(i, { image_url: e.target.value })} />
            {q.options.map((o, k) => (
              <div key={k} className="flex items-center gap-2">
                <input type="radio" required className="size-6" name={`q${i}`} aria-label={`${k + 1}-javob toʻgʻri`} checked={q.correct === k} onChange={() => change(i, { correct: k })} />
                <input className={input} required placeholder={`${k + 1}-javob`} aria-label={`${k + 1}-javob`} value={o} onChange={(e) => change(i, { options: q.options.map((x, m) => (m === k ? e.target.value : x)) })} />
              </div>
            ))}
            <label className="block">Ball<input className={input} type="number" min={1} max={100} value={q.points} onChange={(e) => change(i, { points: +e.target.value })} /></label>
            {questions.length > 1 && <Button variant="outline" onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>Savolni olib tashlash</Button>}
          </fieldset>
        ))}
        <Button variant="outline" className="w-full" onClick={() => setQuestions([...questions, blank()])}>Savol qoʻshish</Button>
        <button disabled={busy} className="min-h-12 w-full rounded-2xl bg-primary font-bold text-on disabled:opacity-50">Topshiriqni saqlash</button>
      </form>
      <p role="status" className="font-bold">{message}</p>
      {tasks.map((t) => (
        <div key={t.id} className="space-y-2 rounded-3xl border-2 border-line bg-card p-4">
          {editingTask?.id === t.id ? (
            <div className="space-y-2">
              <input className={input} value={editingTask.title} onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })} aria-label="Topshiriq nomi" />
              <div className="flex flex-wrap items-center gap-2">
                <input className={`${input} max-w-32`} type="number" min={1} max={180} value={editingTask.duration_min} onChange={(e) => setEditingTask({ ...editingTask, duration_min: +e.target.value })} aria-label="Daqiqa" />
                <Button onClick={async () => { const { error } = await supabase!.from('assignments').update({ title: editingTask.title, duration_min: editingTask.duration_min }).eq('id', t.id); if (error) setMessage('Saqlanmadi.'); else { setEditingTask(null); setMessage('Topshiriq yangilandi.'); load() } }}>Saqlash</Button>
                <Button variant="outline" onClick={() => setEditingTask(null)}>Bekor qilish</Button>
              </div>
            </div>
          ) : (
            <h2 className="text-xl font-extrabold">{t.title} <span className="text-sm font-normal opacity-75">({t.duration_min} daqiqa)</span></h2>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={async () => { const { error } = await supabase!.from('assignments').update({ published: !t.published }).eq('id', t.id); if (error) setMessage('Oʻzgarmadi.'); load() }}>{t.published ? 'Yashirish' : 'Eʼlon qilish'}</Button>
            <Button variant="outline" onClick={() => setEditingTask({ id: t.id, title: t.title, duration_min: t.duration_min })}>Tahrirlash</Button>
            <Button variant="outline" onClick={async () => { if (!confirm(`"${t.title}" topshirigʻini oʻchirasizmi?`)) return; const { error } = await supabase!.from('assignments').delete().eq('id', t.id); if (error) setMessage('Oʻchirilmadi.'); else { setMessage('Topshiriq oʻchirildi.'); load() } }}>Oʻchirish</Button>
          </div>
          {t.test_attempts.map((a) => (
            <div key={a.id}>
              <button type="button" className="min-h-12 underline" onClick={async () => { const { data, error } = await supabase!.rpc('quiz_review', { p_attempt: a.id }); if (error) setMessage('Natija yuklanmadi.'); else setReview({ id: a.id, rows: data as Review[] }) }}>
                {a.profiles.display_name}: {a.score === null ? 'ishlamoqda' : `${a.score} / ${a.max_score}`}
              </button>
              {review?.id === a.id && <ReviewList rows={review.rows} />}
            </div>
          ))}
        </div>
      ))}
    </section>
  )
}
