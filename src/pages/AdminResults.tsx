import { useEffect, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'
import { ReviewList, type Review } from './Tasks'

type Student = { id: string; display_name: string; username: string; is_active: boolean }
type ScoreRow = { student_id: string; source: 'quiz' | 'trainer' | 'race'; points: number; created_at: string }
type AttemptRow = {
  id: string
  student_id: string
  score: number | null
  max_score: number | null
  started_at: string
  submitted_at: string | null
  assignments: { title: string } | null
}

const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'

const dayKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function AdminResults() {
  const [students, setStudents] = useState<Student[] | null>(null)
  const [scores, setScores] = useState<ScoreRow[]>([])
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [search, setSearch] = useState('')
  const [date, setDate] = useState(() => dayKey(new Date().toISOString()))
  const [review, setReview] = useState<{ id: string; rows: Review[] } | null>(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    setError('')
    const [s, sc, att] = await Promise.all([
      supabase!.from('profiles').select('id, display_name, username, is_active').eq('role', 'student').order('display_name'),
      supabase!.from('leaderboard_scores').select('student_id, source, points, created_at'),
      supabase!.from('test_attempts').select('id, student_id, score, max_score, started_at, submitted_at, assignments(title)').order('started_at', { ascending: false }),
    ])
    if (s.error || sc.error || att.error) return setError('Natijalar yuklanmadi.')
    setStudents(s.data as Student[])
    setScores(sc.data as ScoreRow[])
    setAttempts(att.data as unknown as AttemptRow[])
  }

  useEffect(() => { load() }, [])

  const filteredStudents = students?.filter((s) =>
    `${s.display_name} ${s.username}`.toLowerCase().includes(search.toLowerCase()),
  )

  const statsFor = (studentId: string) => {
    const myScores = scores.filter((x) => x.student_id === studentId && (!date || dayKey(x.created_at) === date))
    const quiz = myScores.filter((x) => x.source === 'quiz').reduce((a, b) => a + b.points, 0)
    const trainer = myScores.filter((x) => x.source === 'trainer').reduce((a, b) => a + b.points, 0)
    const race = myScores.filter((x) => x.source === 'race').reduce((a, b) => a + b.points, 0)
    const myAttempts = attempts.filter((a) => a.student_id === studentId && (!date || dayKey(a.submitted_at ?? a.started_at) === date))
    return { quiz, trainer, race, total: quiz + trainer + race, attempts: myAttempts }
  }

  const resetAttempt = async (studentName: string, a: AttemptRow) => {
    if (!confirm(`${studentName}ning "${a.assignments?.title ?? 'Topshiriq'}" natijasini reset qilasizmi?`)) return
    setMsg(''); setError('')
    const { error } = await supabase!.rpc('admin_reset_attempt', { p_attempt: a.id })
    if (error) return setError('Natija reset qilinmadi.')
    if (review?.id === a.id) setReview(null)
    setMsg('Natija reset qilindi. Oʻquvchi testni qayta topshirishi mumkin.')
    load()
  }

  const downloadExcel = async () => {
    if (!filteredStudents?.length) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      date ? `natijalar-${date}.xlsx` : 'natijalar.xlsx',
      'Natijalar',
      ['Oʻquvchi', 'Login', 'Test ball', 'Trenajor ball', 'Poyga ball', 'Jami ball', 'Test urinishlari'],
      filteredStudents.map((s) => {
        const st = statsFor(s.id)
        return [s.display_name, s.username, st.quiz, st.trainer, st.race, st.total, st.attempts.length]
      }),
    )
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">Natijalar</h1>
        <Button variant="outline" onClick={downloadExcel} disabled={!filteredStudents?.length}>
          <Download className="size-5" /> Excel yuklab olish
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input className={input} placeholder="Oʻquvchi boʻyicha qidirish…" aria-label="Qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input className={input} type="date" aria-label="Kun boʻyicha filtr" value={date} onChange={(e) => setDate(e.target.value)} />
        {date && <Button variant="outline" onClick={() => setDate('')}>Barcha kunlar</Button>}
      </div>

      {msg && <p role="status" className="font-bold">{msg}</p>}
      {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}

      {!filteredStudents ? !error && <p role="status">Yuklanmoqda…</p> : !filteredStudents.length ? <p>Oʻquvchilar topilmadi.</p> : (
        <ul className="space-y-3">
          {filteredStudents.map((s) => {
            const st = statsFor(s.id)
            return (
              <li key={s.id} className="space-y-3 rounded-3xl border-2 border-line bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-lg font-extrabold">{s.display_name} <span className="text-sm font-normal opacity-75">({s.username}){s.is_active ? '' : ', oʻchirilgan'}</span></p>
                    <p className="text-sm opacity-80">Test: {st.quiz} · Trenajor: {st.trainer} · Poyga: {st.race}</p>
                  </div>
                  <span className="rounded-2xl bg-sun/30 px-3 py-1.5 text-lg font-extrabold">{st.total} ⭐</span>
                </div>

                {st.attempts.length > 0 && (
                  <div className="space-y-2 border-t border-line pt-2">
                    {st.attempts.map((a) => (
                      <div key={a.id} className="space-y-2 rounded-2xl border border-line bg-bg p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold">{a.assignments?.title ?? 'Topshiriq'}</p>
                            <p className="text-xs opacity-75">
                              {new Date(a.submitted_at ?? a.started_at).toLocaleString('uz-UZ')} · {a.submitted_at ? `${a.score ?? 0} / ${a.max_score ?? 0}` : 'Ishlamoqda'}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {a.submitted_at && (
                              <Button
                                variant="outline"
                                onClick={async () => {
                                  if (review?.id === a.id) return setReview(null)
                                  const { data, error } = await supabase!.rpc('quiz_review', { p_attempt: a.id })
                                  if (error) setError('Javoblar yuklanmadi.')
                                  else setReview({ id: a.id, rows: data as Review[] })
                                }}
                              >
                                {review?.id === a.id ? 'Yopish' : 'Javoblar'}
                              </Button>
                            )}
                            <Button variant="outline" onClick={() => resetAttempt(s.display_name, a)} aria-label="Natijani reset qilish">
                              <RotateCcw className="size-4" /> Reset
                            </Button>
                          </div>
                        </div>
                        {review?.id === a.id && <ReviewList rows={review.rows} />}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
