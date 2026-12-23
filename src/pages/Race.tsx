import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'

type State = { status: 'waiting' | 'playing' | 'finished'; seq: number; mine: number; theirs: number; rival: string | null; wait: number; wait_ms?: number; answered: boolean; question: { text: string; options: number[] } | null }
type OnlinePlayer = { id: string; display_name: string; avatar_url: string | null }
const big = 'min-h-16 sm:min-h-20 w-full rounded-3xl bg-[#2563eb] text-2xl sm:text-3xl font-extrabold text-white shadow-[0_6px_0_#1a44a8] active:translate-y-1 active:shadow-none disabled:opacity-40'

const Lane = ({ name, score }: { name: string; score: number }) => (
  <div>
    <p className="flex justify-between font-extrabold"><span>{name}</span><span>{score} / 15</span></p>
    <div className="rounded-2xl bg-[#26324d] px-2 py-1">
      <div className="relative mr-10 h-10 border-b-4 border-dashed border-sun">
        <span className="absolute bottom-1 text-3xl transition-all duration-700" style={{ left: `${(score / 15) * 100}%` }}><span className="inline-block -scale-x-100">🏎️</span></span>
        <span className="absolute -right-9 bottom-1 text-2xl">🏁</span>
      </div>
    </div>
  </div>
)

export default function Race() {
  const [params, setParams] = useSearchParams()
  const [room, setRoom] = useState(() => params.get('room') ?? '')
  const [picking, setPicking] = useState(false)
  const [online, setOnline] = useState<OnlinePlayer[]>([])
  const [sent, setSent] = useState<{ id: string; name: string } | null>(null)
  const [s, setS] = useState<State | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const prevRef = useRef<{ seq: number; mine: number } | null>(null)

  useEffect(() => {
    const r = params.get('room')
    if (r) { setRoom(r); setPicking(false); setSent(null) }
  }, [params])

  const leave = () => {
    setRoom('')
    setS(null)
    setPicking(false)
    setSent(null)
    setFeedback('')
    prevRef.current = null
    if (params.has('room')) setParams({}, { replace: true })
  }

  const joinRandom = async () => {
    setError('')
    const { data, error } = await supabase!.rpc('race_join')
    if (error) setError('Poygaga ulanib boʻlmadi. Qayta urinib koʻr.')
    else { setPicking(false); setRoom(data as string) }
  }

  // Load online players while picking
  useEffect(() => {
    if (!picking || room || sent) return
    let live = true
    const loadOnline = async () => {
      await supabase!.rpc('ping_online')
      const { data } = await supabase!.rpc('online_students')
      if (live && data) setOnline(data as OnlinePlayer[])
    }
    loadOnline()
    const t = setInterval(loadOnline, 4000)
    return () => { live = false; clearInterval(t) }
  }, [picking, room, sent])

  // Wait for invite response
  useEffect(() => {
    if (!sent) return
    let live = true
    const check = async () => {
      const { data } = await supabase!.from('race_invites').select('status, room_id').eq('id', sent.id).maybeSingle()
      if (!live || !data) return
      if (data.status === 'accepted' && data.room_id) {
        setSent(null)
        setPicking(false)
        setRoom(data.room_id)
      } else if (data.status === 'declined') {
        setError(`${sent.name} taklifni rad etdi.`)
        setSent(null)
      } else if (data.status === 'cancelled') {
        setSent(null)
      }
    }
    const t = setInterval(check, 2000)
    const ch = supabase!.channel(`sent-${sent.id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'race_invites', filter: `id=eq.${sent.id}` }, check).subscribe()
    return () => { live = false; clearInterval(t); supabase!.removeChannel(ch) }
  }, [sent?.id])

  const invitePlayer = async (p: OnlinePlayer) => {
    setError('')
    const { data, error } = await supabase!.rpc('send_race_invite', { p_to: p.id })
    if (error) return setError('Taklif yuborilmadi.')
    setSent({ id: data as string, name: p.display_name })
  }

  const cancelInvite = async () => {
    if (!sent) return
    await supabase!.rpc('cancel_race_invite', { p_invite: sent.id })
    setSent(null)
  }

  // Active race loop
  useEffect(() => {
    if (!room) return
    let live = true
    let syncTimer: ReturnType<typeof setTimeout> | undefined
    const since = Date.now()
    const load = async () => {
      const { data, error } = await supabase!.rpc('race_state', { p_room: room })
      if (!live) return
      if (error) return setError('Aloqa uzildi, qayta ulanmoqda…')
      const next = data as State
      setError('')
      if (next.status === 'waiting' && Date.now() - since > 60000) { leave(); setError('Raqib topilmadi. Keyinroq urinib koʻr.'); return }

      const prev = prevRef.current
      if (prev && next.seq > prev.seq) {
        if (next.mine > prev.mine) setFeedback('✅ Toʻgʻri! Mashina oldinga yurdi!')
        else setFeedback('❌ Xato yoki vaqt tugadi — mashina yurmadi!')
      }
      prevRef.current = { seq: next.seq, mine: next.mine }
      setS(next)

      if (next.status === 'playing' && !next.question && (next.wait_ms ?? 0) > 0) {
        clearTimeout(syncTimer)
        syncTimer = setTimeout(load, Math.min(next.wait_ms! + 30, 1200))
      }
    }
    load()
    const timer = setInterval(load, 1000)
    const channel = supabase!.channel(`race-${room}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'race_rooms', filter: `id=eq.${room}` }, load).subscribe()
    return () => { live = false; clearTimeout(syncTimer); clearInterval(timer); supabase!.removeChannel(channel) }
  }, [room])

  const answer = async (v: number) => {
    setFeedback('')
    setS({ ...s!, answered: true })
    const { error } = await supabase!.rpc('race_answer', { p_room: room, p_seq: s!.seq, p_value: v })
    if (error) setError('Javob yuborilmadi.')
  }

  return (
    <section className="mx-auto max-w-md space-y-4 text-center">
      {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}
      {!room ? (
        sent ? (
          <div className="space-y-4 rounded-3xl border-2 border-line bg-card p-6">
            <p aria-hidden className="animate-bounce text-6xl">📨</p>
            <p role="status" className="text-xl font-extrabold">{sent.name} javobi kutilmoqda…</p>
            <Button variant="outline" className="w-full" onClick={cancelInvite}>Bekor qilish</Button>
          </div>
        ) : !picking ? (
          <>
            <p aria-hidden className="text-8xl">🏁</p>
            <h1 className="text-3xl font-extrabold">Matematik poyga</h1>
            <p>Kim tezroq va toʻgʻri topsa, mashinasi oldinga yuradi. Xato yoki kechikishda mashina yurmaydi.</p>
            <button type="button" className={big} onClick={() => { setError(''); setPicking(true) }}>Raqib topish</button>
          </>
        ) : (
          <div className="space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-extrabold">Online oʻyinchilar</h1>
              <Button variant="outline" onClick={() => setPicking(false)}>Orqaga</Button>
            </div>
            {!online.length ? (
              <p className="rounded-3xl border-2 border-line bg-card p-4 text-center opacity-80">Hozircha boshqa online oʻyinchi yoʻq.</p>
            ) : (
              <ul className="space-y-2">
                {online.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-3xl border-2 border-line bg-card p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span aria-hidden className="grid size-11 shrink-0 place-content-center rounded-2xl bg-primary/15 text-2xl">{p.avatar_url || '🦁'}</span>
                      <span className="truncate font-extrabold">{p.display_name}</span>
                    </div>
                    <Button onClick={() => invitePlayer(p)}>Taklif yuborish</Button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className={big} onClick={joinRandom}>🎲 Tasodifiy raqib</button>
          </div>
        )
      ) : !s || s.status === 'waiting' ? (
        <>
          <p aria-hidden className="animate-bounce text-7xl">🏎️</p>
          <p role="status" className="text-2xl font-extrabold">Raqib kutilmoqda…</p>
          <Button variant="outline" onClick={leave}>Bekor qilish</Button>
        </>
      ) : (
        <>
          <Lane name="Sen" score={s.mine} />
          <Lane name={s.rival ?? 'Raqib'} score={s.theirs} />
          {s.status === 'finished' ? (
            <>
              <h1 className="text-4xl font-extrabold">{s.mine > s.theirs ? '🏆 Sen gʻolibsan!' : s.mine < s.theirs ? '💪 Yaxshi poyga! Yana urin.' : '🤝 Durrang!'}</h1>
              <button type="button" className={big} onClick={leave}>Yana oʻynash</button>
            </>
          ) : !s.question ? (
            s.seq === 1 ? (
              <div className="py-8 space-y-2">
                <p className="font-extrabold opacity-75">Boshlanmoqda…</p>
                <p className="text-7xl font-extrabold">{s.wait}</p>
              </div>
            ) : (
              <div className="py-10 space-y-2">
                <p role="status" className="text-2xl font-extrabold">{feedback || 'Keyingi savol…'}</p>
              </div>
            )
          ) : (
            <>
              {feedback && <p role="status" className="font-extrabold">{feedback}</p>}
              <h1 className="py-4 text-5xl font-extrabold sm:py-5 sm:text-6xl">{s.question.text}</h1>
              <div className="grid grid-cols-2 gap-4">
                {s.question.options.map((v) => <button type="button" key={`${s.seq}-${v}`} className={big} disabled={s.answered} onClick={() => answer(v)}>{v}</button>)}
              </div>
              <p role="status" className="min-h-8 font-bold">{s.answered && 'Javobing qabul qilindi…'}</p>
            </>
          )}
        </>
      )}
    </section>
  )
}
