import { useEffect, useState } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { cn } from '@/utils/cn'
import { supabase } from '@/auth'

type Op = '+' | '−' | '×' | '÷'
type Level = 'easy' | 'medium' | 'hard'
type Question = { id: string; text: string; options: number[]; answer?: number }
type Result = { answer: number; points: number; streak: number; best: number; next: Question | null }
const opName = { '+': 'add', '−': 'sub', '×': 'mul', '÷': 'div' }

const cheers = ['Barakalla!', 'Ajoyib!', 'Sen uddalading!', 'Juda yaxshi!', 'Zoʻr natija!', 'Davom et!']
const start = { total: 0, correct: 0, streak: 0, best: 0, points: 0, ms: 0 }
type Choice<T> = [T, string][]
const push = 'rounded-3xl font-extrabold text-white transition-transform active:translate-y-1 active:shadow-none'
const blue = 'bg-[#2563eb] shadow-[0_6px_0_#1a44a8]'
const violet = 'bg-[#7c3aed] shadow-[0_6px_0_#53209f]'
const pink = 'bg-[#db2777] shadow-[0_6px_0_#93174f]'
const green = 'bg-[#0b8043] shadow-[0_6px_0_#05512a]'
const orange = 'bg-[#c2500a] shadow-[0_6px_0_#833504]'
const ops: [Op, string, string][] = [['+', 'Qoʻshish', blue], ['−', 'Ayirish', pink], ['×', 'Koʻpaytirish', violet], ['÷', 'Boʻlish', green]]

function Pick<T extends string | number>({ label, list, value, set }: { label: string; list: Choice<T>; value: T; set: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 font-extrabold">{label}</legend>
      <div className="flex gap-1 rounded-full bg-[#eef2ff] p-1 dark:bg-card">
        {list.map(([v, name]) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}
            className={cn('min-h-12 flex-1 rounded-full px-1 text-base font-extrabold', v === value && 'bg-sun text-[#3b2a00] shadow-[0_3px_0_#d99a00]')}>{name}</button>
        ))}
      </div>
    </fieldset>
  )
}

export default function Trainer() {
  const [op, setOp] = useState<Op>('+')
  const [digits, setDigits] = useState(1)
  const [level, setLevel] = useState<Level>('easy')
  const [count, setCount] = useState(10)
  const [q, setQ] = useState<Question | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [stats, setStats] = useState(start)
  const [done, setDone] = useState(false)
  const [shownAt, setShownAt] = useState(0)
  const [cheer, setCheer] = useState('')
  const [upcoming, setUpcoming] = useState<Question | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const show = (n: Question) => { setQ(n); setPicked(null); setShownAt(Date.now()) }
  const begin = async () => {
    setBusy(true)
    setError('')
    const { data, error } = await supabase!.rpc('trainer_start', { p_op: opName[op], p_digits: digits, p_level: level, p_count: count })
    setBusy(false)
    if (error) return setError('Oʻyin boshlanmadi. Internetni tekshirib, qayta urinib koʻr.')
    setStats(start)
    setDone(false)
    show(data as Question)
  }

  useEffect(() => {
    if (q?.answer === undefined) return
    const t = setTimeout(() => (upcoming ? show(upcoming) : setDone(true)), 1500)
    return () => clearTimeout(t)
  }, [q?.answer])

  const answer = async (v: number) => {
    if (!q || picked !== null) return
    const spent = Date.now() - shownAt
    setPicked(v)
    setError('')
    const { data, error } = await supabase!.rpc('trainer_answer', { p_question: q.id, p_value: v })
    if (error) {
      setPicked(null)
      return setError('Javob yuborilmadi. Qayta bos yoki ✕ orqali chiqib, yangidan boshla.')
    }
    const r = data as Result
    const ok = v === r.answer
    setUpcoming(r.next)
    setCheer(ok ? cheers[Math.floor(Math.random() * cheers.length)]! : `Toʻgʻri javob: ${r.answer}`)
    setStats((s) => ({ total: s.total + 1, correct: s.correct + +ok, streak: r.streak, best: r.best, points: r.points, ms: s.ms + spent }))
    setQ({ ...q, answer: r.answer })
  }

  const percent = Math.round((stats.correct / (stats.total || 1)) * 100)

  if (!q) return (
    <section className="mx-auto max-w-md space-y-5">
      <h1 className="text-3xl font-extrabold">Qaysi oʻyinni oʻynaymiz?</h1>
      <div className="grid grid-cols-2 gap-4">
        {ops.map(([v, name, color]) => (
          <button type="button" key={v} aria-pressed={op === v} onClick={() => setOp(v)}
            className={cn(push, color, 'relative flex min-h-28 flex-col items-center justify-center', op === v && 'ring-4 ring-sun ring-offset-2 ring-offset-bg')}>
            <span aria-hidden className="text-6xl leading-none">{v}</span>
            <span className="text-base">{name}</span>
            {op === v && <span aria-hidden className="absolute right-2 top-2 text-2xl">⭐</span>}
          </button>
        ))}
      </div>
      <Pick label="Sonlar" value={digits} set={setDigits} list={[[1, '1 xonali'], [2, '2 xonali'], [3, '3 xonali']]} />
      <Pick label="Daraja" value={level} set={setLevel} list={[['easy', '🐢 Oson'], ['medium', '🐇 Oʻrta'], ['hard', '🚀 Qiyin']]} />
      <Pick label="Savollar soni" value={count} set={setCount} list={[[10, '10'], [20, '20'], [50, '50'], [0, '∞']]} />
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={begin} className={cn(push, orange, 'min-h-16 w-full text-2xl')}>🏁 Boshlash</button>
    </section>
  )

  if (done) return (
    <section className="mx-auto max-w-md space-y-5 text-center">
      <div className="rounded-3xl bg-[#7c3aed] p-6 text-white">
        <p aria-hidden className="text-7xl">🏆</p>
        <h1 className="text-3xl font-extrabold">{percent >= 80 ? 'Ajoyib natija!' : 'Yaxshi harakat!'}</h1>
        <p className="text-6xl font-extrabold">{stats.points}</p>
        <p>ball toʻplading</p>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {[['✅ Toʻgʻri', stats.correct], ['❌ Notoʻgʻri', stats.total - stats.correct], ['🎯 Aniqlik', `${percent}%`], ['🔥 Eng uzun seriya', stats.best], ['📝 Savollar', stats.total], ['⏱️ Oʻrtacha vaqt', `${(stats.ms / (stats.total || 1) / 1000).toFixed(1)} s`]].map(([k, v]) => (
          <div key={k} className="rounded-3xl bg-[#eef2ff] p-3 dark:bg-card"><dt className="text-base">{k}</dt><dd className="text-2xl font-extrabold">{v}</dd></div>
        ))}
      </dl>
      <button type="button" onClick={() => setQ(null)} className={cn(push, orange, 'min-h-16 w-full text-2xl')}>Yana oʻynash</button>
    </section>
  )

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto max-w-md space-y-4 text-center">
        <div className="flex items-center justify-between font-extrabold">
          <button type="button" aria-label="Oʻyinni tugatish" onClick={() => (stats.total ? setDone(true) : setQ(null))} className="size-12 rounded-full bg-[#eef2ff] text-xl dark:bg-card">✕</button>
          <span className="rounded-full bg-sun px-4 py-2 text-[#3b2a00]">⭐ {stats.points}</span>
          <span className="rounded-full bg-[#ffe4d1] px-4 py-2 text-[#8a3300]">🔥 {stats.streak}</span>
        </div>
        <h1 className="flex min-h-44 items-center justify-center text-[clamp(2.5rem,12vw,4.5rem)] font-extrabold">{q.text}</h1>
        <div className="grid grid-cols-2 gap-4">
          {q.options.map((v) => {
            const right = picked !== null && v === q.answer
            const wrong = q.answer !== undefined && picked === v && v !== q.answer
            return (
              <motion.button type="button" key={`${stats.total}-${v}`} disabled={picked !== null} onClick={() => answer(v)}
                animate={wrong ? { x: [0, -8, 8, -4, 0] } : right ? { scale: [1, 1.1, 1] } : {}}
                className={cn(push, blue, 'min-h-24 text-4xl', right && green, wrong && 'bg-[#b91c1c] shadow-none', picked !== null && !right && !wrong && 'opacity-40')}>
                {v}{right ? ' ✓' : wrong ? ' ✗' : ''}
              </motion.button>
            )
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <div role="status" className="min-h-10 text-2xl font-extrabold">
          {q.answer !== undefined && <motion.p initial={{ scale: 0.3 }} animate={{ scale: 1 }}>{picked === q.answer ? '🎉 ' : '💪 '}{cheer}</motion.p>}
        </div>
      </section>
    </MotionConfig>
  )
}
