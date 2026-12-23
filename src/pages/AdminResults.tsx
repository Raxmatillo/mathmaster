import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { ReviewList, type Review } from './Tasks'

type AttemptRow = {
  id: string
  score: number | null
  max_score: number | null
  submitted_at: string | null
  profiles: { display_name: string; username: string } | null
  assignments: { title: string } | null
}

const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4'

export default function AdminResults() {
  const [rows, setRows] = useState<AttemptRow[] | null>(null)
  const [search, setSearch] = useState('')
  const [review, setReview] = useState<{ id: string; rows: Review[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase!
      .from('test_attempts')
      .select('id, score, max_score, submitted_at, profiles(display_name, username), assignments(title)')
      .order('started_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError('Natijalar yuklanmadi.')
        else setRows(data as unknown as AttemptRow[])
      })
  }, [])

  const filtered = rows?.filter((r) =>
    `${r.profiles?.display_name ?? ''} ${r.profiles?.username ?? ''} ${r.assignments?.title ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  const downloadExcel = async () => {
    if (!filtered) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      'test-natijalari.xlsx',
      'Natijalar',
      ['Oʻquvchi', 'Login', 'Topshiriq', 'Ball', 'Maksimal', 'Foiz', 'Holat'],
      filtered.map((r) => {
        const pct = r.score != null && r.max_score ? Math.round((r.score / r.max_score) * 100) : ''
        return [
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

      <input className={input} placeholder="Oʻquvchi yoki topshiriq boʻyicha qidirish…" aria-label="Qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
      {error && <p role="alert" className="font-bold">{error}</p>}

      {!filtered ? !error && <p role="status">Yuklanmoqda…</p> : !filtered.length ? <p>Natijalar topilmadi.</p> : (
        <ul className="space-y-2">
          {filtered.map((r) => (
            <li key={r.id} className="space-y-2 rounded-3xl border-2 border-line bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold">{r.profiles?.display_name ?? 'Nomaʼlum'} — {r.assignments?.title ?? 'Topshiriq'}</p>
                  <p className="text-sm opacity-75">
                    {r.submitted_at ? `Ball: ${r.score ?? 0} / ${r.max_score ?? 0}` : 'Hali ishlamoqda'}
                  </p>
                </div>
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
                    {review?.id === r.id ? 'Yopish' : 'Javoblarni koʻrish'}
                  </Button>
                )}
              </div>
              {review?.id === r.id && <ReviewList rows={review.rows} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
