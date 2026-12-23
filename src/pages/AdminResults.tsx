import { useEffect, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { ReviewList, type Review } from './Tasks'

type AttemptRow = {
  id: string
  score: number | null
  max_score: number | null
  started_at: string
  submitted_at: string | null
  profiles: { display_name: string; username: string } | null
  assignments: { title: string } | null
}

const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'

const dayKey = (iso: string) => {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const dayLabel = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function AdminResults() {
  const [rows, setRows] = useState<AttemptRow[] | null>(null)
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [review, setReview] = useState<{ id: string; rows: Review[] } | null>(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = () => {
    supabase!
      .from('test_attempts')
      .select('id, score, max_score, started_at, submitted_at, profiles(display_name, username), assignments(title)')
      .order('started_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError('Natijalar yuklanmadi.')
        else setRows(data as unknown as AttemptRow[])
      })
  }

  useEffect(() => { load() }, [])

  const filtered = rows?.filter((r) => {
    const matchText = `${r.profiles?.display_name ?? ''} ${r.profiles?.username ?? ''} ${r.assignments?.title ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
    const key = dayKey(r.submitted_at ?? r.started_at)
    const matchDate = !date || key === date
    return matchText && matchDate
  })

  const grouped = filtered?.reduce<Record<string, AttemptRow[]>>((acc, r) => {
    const k = dayKey(r.submitted_at ?? r.started_at)
    ;(acc[k] ??= []).push(r)
    return acc
  }, {})

  const resetAttempt = async (r: AttemptRow) => {
    if (!confirm(`${r.profiles?.display_name ?? 'Oʻquvchi'}ning "${r.assignments?.title ?? 'Topshiriq'}" natijasini reset qilasizmi?`)) return
    setMsg(''); setError('')
    const { error } = await supabase!.rpc('admin_reset_attempt', { p_attempt: r.id })
    if (error) return setError('Natija reset qilinmadi.')
    if (review?.id === r.id) setReview(null)
    setMsg('Natija reset qilindi. Oʻquvchi testni qayta topshirishi mumkin.')
    load()
  }

  const downloadExcel = async () => {
    if (!filtered) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      'test-natijalari.xlsx',
      'Natijalar',
      ['Sana', 'Oʻquvchi', 'Login', 'Topshiriq', 'Ball', 'Maksimal', 'Foiz', 'Holat'],
      filtered.map((r) => {
        const pct = r.score != null && r.max_score ? Math.round((r.score / r.max_score) * 100) : ''
        return [
          new Date(r.submitted_at ?? r.started_at).toLocaleString('uz-UZ'),
          r.profiles?.display_name,
          r.profiles?.username,
          r.assignments?.title,
          r.score ?? '',
          r.max_score ?? '',
          pct !== '' ? `${pct}%` : '',
          r.submitted_at ? 'Topshirilgan' : 'Ishlamoqda',
        ]
      }),
    )
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">Natijalar</h1>
        <Button variant="outline" onClick={downloadExcel} disabled={!filtered?.length}>
          <Download className="size-5" /> Excel yuklab olish
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input className={input} placeholder="Oʻquvchi yoki topshiriq boʻyicha qidirish…" aria-label="Qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input className={input} type="date" aria-label="Kun boʻyicha filtr" value={date} onChange={(e) => setDate(e.target.value)} />
        {date && <Button variant="outline" onClick={() => setDate('')}>Barchasi</Button>}
      </div>

      {msg && <p role="status" className="font-bold">{msg}</p>}
      {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}

      {!grouped ? !error && <p role="status">Yuklanmoqda…</p> : !Object.keys(grouped).length ? <p>Natijalar topilmadi.</p> : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([day, list]) => (
            <div key={day} className="space-y-2">
              <h2 className="text-lg font-extrabold opacity-80">📅 {dayLabel(day)} ({list.length} ta)</h2>
              <ul className="space-y-2">
                {list.map((r) => (
                  <li key={r.id} className="space-y-2 rounded-3xl border-2 border-line bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-extrabold">{r.profiles?.display_name ?? 'Nomaʼlum'} — {r.assignments?.title ?? 'Topshiriq'}</p>
                        <p className="text-sm opacity-75">
                          {new Date(r.submitted_at ?? r.started_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} · {r.submitted_at ? `Ball: ${r.score ?? 0} / ${r.max_score ?? 0}` : 'Hali ishlamoqda'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.submitted_at && (
                          <Button
                            variant="outline"
                            onClick={async () => {
                              if (review?.id === r.id) return setReview(null)
                              const { data, error } = await supabase!.rpc('quiz_review', { p_attempt: r.id })
                              if (error) setError('Javoblar yuklanmadi.')
                              else setReview({ id: r.id, rows: data as Review[] })
                            }}
                          >
                            {review?.id === r.id ? 'Yopish' : 'Javoblar'}
                          </Button>
                        )}
                        <Button variant="outline" onClick={() => resetAttempt(r)} aria-label="Natijani reset qilish">
                          <RotateCcw className="size-4" /> Reset
                        </Button>
                      </div>
                    </div>
                    {review?.id === r.id && <ReviewList rows={review.rows} />}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
