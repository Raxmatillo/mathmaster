import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'

type RaceRow = {
  id: string
  status: 'waiting' | 'playing' | 'finished'
  seq: number
  host_score: number
  guest_score: number
  created_at: string
  host_profile: { display_name: string } | null
  guest_profile: { display_name: string } | null
}

const statusLabel = { waiting: 'Kutilmoqda', playing: 'Ketmoqda', finished: 'Tugagan' }

export default function AdminRace() {
  const [rows, setRows] = useState<RaceRow[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    supabase!
      .from('race_rooms')
      .select('id, status, seq, host_score, guest_score, created_at, host_profile:profiles!race_rooms_host_fkey(display_name), guest_profile:profiles!race_rooms_guest_fkey(display_name)')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (error) setError(true)
        else setRows(data as unknown as RaceRow[])
      })
  }, [])

  const downloadExcel = async () => {
    if (!rows) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      'poyga-statistikasi.xlsx',
      'Poygalar',
      ['1-oʻyinchi', '1-ball', '2-oʻyinchi', '2-ball', 'Holat', 'Sana'],
      rows.map((r) => [
        r.host_profile?.display_name ?? '',
        r.host_score,
        r.guest_profile?.display_name ?? '',
        r.guest_score,
        statusLabel[r.status],
        new Date(r.created_at).toLocaleString('uz-UZ'),
      ]),
    )
  }

  const finished = rows?.filter((r) => r.status === 'finished').length ?? 0
  const active = rows?.filter((r) => r.status !== 'finished').length ?? 0

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">Poyga statistikasi</h1>
        <Button variant="outline" onClick={downloadExcel} disabled={!rows?.length}>
          <Download className="size-5" /> Excel yuklab olish
        </Button>
      </div>

      {rows && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Jami poyga</p><p className="text-2xl font-extrabold">{rows.length}</p></div>
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Tugagan</p><p className="text-2xl font-extrabold">{finished}</p></div>
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Faol</p><p className="text-2xl font-extrabold">{active}</p></div>
        </div>
      )}

      {error && <p role="alert" className="font-bold">Maʼlumot yuklanmadi.</p>}
      {!rows ? !error && <p role="status">Yuklanmoqda…</p> : !rows.length ? <p>Hali poygalar boʻlmagan.</p> : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const h = r.host_profile?.display_name ?? 'Nomaʼlum'
            const g = r.guest_profile?.display_name ?? 'Kutilmoqda…'
            const winner = r.status === 'finished'
              ? r.host_score > r.guest_score ? `🏆 ${h}` : r.guest_score > r.host_score ? `🏆 ${g}` : '🤝 Durang'
              : statusLabel[r.status]
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border-2 border-line bg-card p-4">
                <div>
                  <p className="font-extrabold">{h} ({r.host_score}) — ({r.guest_score}) {g}</p>
                  <p className="text-sm opacity-75">{new Date(r.created_at).toLocaleString('uz-UZ')}</p>
                </div>
                <span className="font-extrabold">{winner}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
