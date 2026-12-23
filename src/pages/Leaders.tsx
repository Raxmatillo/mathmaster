import { useEffect, useState } from 'react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

type Row = { name: string; points: number; me: boolean }
const periods = [['day', 'Bugun'], ['week', 'Hafta'], ['month', 'Oy'], ['all', 'Jami']] as const

export default function Leaders() {
  const [period, setPeriod] = useState<string>('week')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let live = true
    setRows(null)
    const load = () => supabase!.rpc('leaderboard', { p_period: period }).then(({ data, error }) => {
      if (!live) return
      setError(!!error)
      if (!error) setRows(data as Row[])
    })
    load()
    const timer = setInterval(load, 15000)
    return () => { live = false; clearInterval(timer) }
  }, [period])
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-3xl font-extrabold">🏆 Liderlar</h1>
      <div className="grid grid-cols-4 gap-1">
        {periods.map(([v, label]) => <Button key={v} className="px-1" variant={v === period ? 'primary' : 'outline'} onClick={() => setPeriod(v)}>{label}</Button>)}
      </div>
      {error && <p role="alert">Jadval yuklanmadi. Internetni tekshiring.</p>}
      {!rows ? !error && <p>Yuklanmoqda…</p> : !rows.length ? <p>Hali ball yoʻq. Trenajorda birinchi ballni toʻpla!</p> : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className={cn('flex items-center gap-3 rounded-3xl border-2 border-line p-4 font-extrabold', i === 0 && 'border-sun bg-sun text-[#3b2a00]', r.me && 'ring-4 ring-primary')}>
              <span className="w-10 text-center text-2xl">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{r.name}{r.me && ' (sen)'}</span>
              <span>{r.points} ⭐</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
