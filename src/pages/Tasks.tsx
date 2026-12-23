import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

type Task = { id: string; title: string; duration_min: number; test_attempts: { score: number | null; max_score: number | null }[] }
type Quiz = { id: string; done: boolean; seconds: number; answers: Record<string, number>; questions: { id: string; body: string; image_url: string | null; options: string[] }[] }
export type Review = { body: string; options: string[]; chosen: number | null; correct: number }

export const ReviewList = ({ rows }: { rows: Review[] }) => (
  <ol className="space-y-3">{rows.map((r, i) => (
    <li key={i} className="rounded-2xl border-2 border-line p-3">
      <p className="font-extrabold">{r.chosen === r.correct ? '✅' : '❌'} {r.body}</p>
      <p>Javob: {r.chosen === null ? 'belgilanmagan' : r.options[r.chosen]}</p>
      <p>Toʻgʻri javob: {r.options[r.correct]}</p>
    </li>
  ))}</ol>
)

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [review, setReview] = useState<Review[] | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [index, setIndex] = useState(0)
  const [left, setLeft] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const end = useRef(0)
  const latest = useRef(answers)
  latest.current = answers
  const fail = () => setError('Ulanishda xato. Qayta urinib koʻr.')

  const load = async () => {
    const { data, error } = await supabase!.from('assignments').select('id, title, duration_min, test_attempts(score, max_score)').order('created_at', { ascending: false })
    if (error) return fail()
    setTasks(data as Task[])
  }
  useEffect(() => { load() }, [])

  const showReview = async (id: string) => {
    const { data, error } = await supabase!.rpc('quiz_review', { p_attempt: id })
    if (error) return fail()
    setQuiz(null)
    setReview(data as Review[])
  }
  const open = async (id: string) => {
    setError('')
    const { data, error } = await supabase!.rpc('quiz_start', { p_assignment: id })
    if (error) return fail()
    const q = data as Quiz
    if (q.done) return showReview(q.id)
    end.current = Date.now() + q.seconds * 1000
    setLeft(q.seconds); setAnswers(q.answers); setIndex(0); setConfirm(false); setQuiz(q)
  }
  const save = async (next: Record<string, number>, submit: boolean) => {
    const { error } = await supabase!.rpc('quiz_save', { p_attempt: quiz!.id, p_answers: next, p_submit: submit })
    if (error) { fail(); return false }
    setError('')
    return true
  }
  const submit = async () => { if (await save(latest.current, true)) await showReview(quiz!.id) }

  useEffect(() => {
    if (!quiz) return
    let sending = false
    const t = setInterval(async () => {
      const s = Math.max(0, Math.ceil((end.current - Date.now()) / 1000))
      setLeft(s)
      if (!s && !sending) { sending = true; await submit(); sending = false }
    }, 1000)
    return () => clearInterval(t)
  }, [quiz])

  const alert = error && <p role="alert" className="font-bold">{error}</p>

  if (quiz) {
    const q = quiz.questions[index]!
    return (
      <section className="mx-auto max-w-md space-y-4">
        <div className="flex justify-between font-extrabold"><span>{index + 1} / {quiz.questions.length}</span><span>⏱️ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span></div>
        {q.image_url && <img src={q.image_url} alt="Savol rasmi" className="mx-auto max-h-64 max-w-full rounded-2xl object-contain" />}
        <h1 className="text-center text-3xl font-extrabold">{q.body}</h1>
        {q.options.map((o, i) => (
          <button type="button" key={i} aria-pressed={answers[q.id] === i} onClick={() => { const next = { ...answers, [q.id]: i }; setAnswers(next); save(next, false) }}
            className={cn('min-h-16 w-full rounded-3xl border-4 border-line px-4 text-2xl font-extrabold', answers[q.id] === i && 'border-primary bg-primary text-on')}>{o}</button>
        ))}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" disabled={!index} onClick={() => setIndex(index - 1)}>Oldingi</Button>
          <Button variant="outline" disabled={index === quiz.questions.length - 1} onClick={() => setIndex(index + 1)}>Keyingi</Button>
        </div>
        <Button className="w-full" onClick={() => (confirm ? submit() : setConfirm(true))}>{confirm ? 'Ha, topshiraman' : 'Testni topshirish'}</Button>
        {alert}
      </section>
    )
  }

  if (review) {
    const right = review.filter((r) => r.chosen === r.correct).length
    return (
      <section className="mx-auto max-w-md space-y-4">
        <h1 className="text-3xl font-extrabold">Natija: {right} / {review.length} ({Math.round((right / review.length) * 100)}%)</h1>
        <ReviewList rows={review} />
        <Button className="w-full" onClick={() => { setReview(null); load() }}>Topshiriqlarga qaytish</Button>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-3xl font-extrabold">Topshiriqlar</h1>
      {alert}
      {!tasks ? <p>Yuklanmoqda…</p> : !tasks.length ? <p>Hozircha topshiriq yoʻq.</p> : tasks.map((t) => {
        const a = t.test_attempts[0]
        return (
          <div key={t.id} className="space-y-2 rounded-3xl border-2 border-line p-4">
            <h2 className="text-2xl font-extrabold">{t.title}</h2>
            <p>{a?.score != null ? `Ball: ${a.score} / ${a.max_score}` : `Vaqt: ${t.duration_min} daqiqa`}</p>
            <Button className="w-full" onClick={() => open(t.id)}>{a?.score != null ? 'Natijani koʻrish' : a ? 'Davom etish' : 'Boshlash'}</Button>
          </div>
        )
      })}
    </section>
  )
}
