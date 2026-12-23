import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Flag, Send, Trash2 } from 'lucide-react'
import { supabase, useProfile } from '@/auth'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

type Room = { id: string; type: 'private' | 'announcement' | 'class'; title: string }
type Msg = { id: string; room_id: string; sender_id: string; body: string; deleted_at: string | null; created_at: string; profiles: { display_name: string; role: string } | null }
type Student = { id: string; display_name: string; username: string }
type Report = { id: string; reason: string; created_at: string; messages: { body: string } | null; profiles: { display_name: string } | null }

const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'

export default function Messages() {
  const profile = useProfile()
  const isAdmin = profile?.role === 'admin'
  const [rooms, setRooms] = useState<Room[]>([])
  const [active, setActive] = useState<Room | null>(null)
  const [mobileChat, setMobileChat] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const loadRooms = async () => {
    const { data, error } = await supabase!.from('chat_rooms').select('id, type, title').order('created_at')
    if (error) return setStatus('Xonalar yuklanmadi.')
    const list = data as Room[]
    setRooms(list)
    if (!active && list.length) setActive(list[0]!)
  }

  const loadMessages = async (roomId: string) => {
    const { data, error } = await supabase!
      .from('messages')
      .select('id, room_id, sender_id, body, deleted_at, created_at, profiles(display_name, role)')
      .eq('room_id', roomId)
      .order('created_at')
    if (!error) {
      setMsgs(data as unknown as Msg[])
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    }
  }

  useEffect(() => {
    loadRooms()
    if (isAdmin) {
      supabase!.from('profiles').select('id, display_name, username').eq('role', 'student').eq('is_active', true).order('display_name').then(({ data }) => {
        if (data) setStudents(data as Student[])
      })
      supabase!.from('message_reports').select('id, reason, created_at, messages(body), profiles(display_name)').order('created_at', { ascending: false }).then(({ data }) => {
        if (data) setReports(data as unknown as Report[])
      })
    }
  }, [isAdmin])

  useEffect(() => {
    if (!active) return
    loadMessages(active.id)
    const ch = supabase!
      .channel(`msg:${active.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `room_id=eq.${active.id}` }, () => loadMessages(active.id))
      .subscribe()
    return () => { supabase!.removeChannel(ch) }
  }, [active?.id])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!active || !text.trim()) return
    setBusy(true)
    setStatus('')
    const { error } = await supabase!.rpc('send_chat_message', { p_room: active.id, p_body: text })
    setBusy(false)
    if (error) return setStatus('Xabar yuborilmadi.')
    setText('')
    loadMessages(active.id)
  }

  const openTeacherChat = async (studentId?: string) => {
    setStatus('')
    const { data, error } = await supabase!.rpc('open_teacher_chat', studentId ? { p_student: studentId } : {})
    if (error) return setStatus('Suhbat ochilmadi.')
    await loadRooms()
    const { data: room } = await supabase!.from('chat_rooms').select('id, type, title').eq('id', data).single()
    if (room) { setActive(room as Room); setMobileChat(true) }
  }

  const deleteMsg = async (id: string) => {
    await supabase!.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', id)
    if (active) loadMessages(active.id)
  }

  const reportMsg = async (id: string) => {
    const { error } = await supabase!.from('message_reports').insert({ message_id: id, reporter_id: profile!.id })
    setStatus(error ? 'Bu xabar allaqachon shikoyat qilingan.' : 'Shikoyat yuborildi.')
  }

  const canSend = active && (isAdmin || (active.type !== 'announcement' && profile?.chat_enabled))

  return (
    <section className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">💬 Xabarlar</h1>
        {!isAdmin && (
          <Button variant="outline" onClick={() => openTeacherChat()}>Oʻqituvchiga yozish</Button>
        )}
      </div>

      {status && <p role="status" className="font-bold">{status}</p>}

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <div className={cn('space-y-3', mobileChat && 'hidden md:block')}>
          <div className="space-y-1.5">
            {rooms.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={() => { setActive(r); setMobileChat(true) }}
                className={cn('min-h-12 w-full rounded-2xl border-2 border-line px-3.5 py-2.5 text-left font-bold', active?.id === r.id && 'border-primary bg-primary text-on')}
              >
                {r.type === 'announcement' ? '📢 ' : r.type === 'class' ? '🏫 ' : '👤 '}{r.title}
              </button>
            ))}
          </div>

          {isAdmin && students.length > 0 && (
            <label className="block text-sm font-bold">
              Oʻquvchi bilan suhbat
              <select className={input} defaultValue="" onChange={(e) => { if (e.target.value) openTeacherChat(e.target.value); e.target.value = '' }}>
                <option value="">Tanlang…</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.display_name} ({s.username})</option>)}
              </select>
            </label>
          )}
        </div>

        <div className={cn('flex min-h-[65dvh] md:min-h-[450px] flex-col rounded-3xl border-2 border-line bg-card p-3.5 sm:p-4', !mobileChat && 'hidden md:flex')}>
          {!active ? <p className="m-auto opacity-75">Xona tanlang.</p> : (
            <>
              <div className="flex items-center gap-2 border-b border-line pb-2.5">
                <button type="button" aria-label="Xonalarga qaytish" onClick={() => setMobileChat(false)} className="grid size-10 shrink-0 place-content-center rounded-xl border border-line md:hidden">
                  <ArrowLeft className="size-5" />
                </button>
                <h2 className="truncate text-lg font-extrabold sm:text-xl">{active.title}</h2>
              </div>
              <div className="my-3 flex-1 space-y-2 overflow-y-auto max-h-[50dvh] pr-1">
                {!msgs.length ? <p className="opacity-70">Hali xabarlar yoʻq.</p> : msgs.map((m) => {
                  const mine = m.sender_id === profile?.id
                  return (
                    <div key={m.id} className={cn('flex flex-col rounded-2xl p-3 max-w-[85%]', mine ? 'ml-auto bg-primary text-on' : 'border border-line bg-bg', m.deleted_at && 'opacity-50')}>
                      <div className="flex items-center justify-between gap-2 text-xs opacity-80">
                        <span className="font-bold">{m.profiles?.display_name ?? 'Foydalanuvchi'}</span>
                        <div className="flex gap-1">
                          {isAdmin && !m.deleted_at && (
                            <button type="button" aria-label="Xabarni oʻchirish" onClick={() => deleteMsg(m.id)}><Trash2 className="size-4" /></button>
                          )}
                          {!isAdmin && !mine && (
                            <button type="button" aria-label="Shikoyat qilish" onClick={() => reportMsg(m.id)}><Flag className="size-4" /></button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 break-words">{m.deleted_at ? 'Xabar oʻchirilgan' : m.body}</p>
                    </div>
                  )
                })}
                <div ref={endRef} />
              </div>

              {canSend ? (
                <form onSubmit={send} className="flex gap-2">
                  <input className={input} placeholder="Xabar yozing…" aria-label="Xabar matni" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
                  <Button type="submit" disabled={busy} aria-label="Yuborish"><Send /></Button>
                </form>
              ) : (
                <p className="text-sm font-bold opacity-75">
                  {active.type === 'announcement' ? 'Eʼlonlar kanaliga faqat oʻqituvchi yozadi.' : 'Siz uchun chat oʻchirilgan.'}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {isAdmin && reports.length > 0 && (
        <div className="space-y-2 rounded-3xl border-2 border-line p-4">
          <h2 className="text-xl font-extrabold">🚩 Shikoyatlar ({reports.length})</h2>
          <ul className="space-y-1 text-sm">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-2">
                <strong>{r.profiles?.display_name}:</strong> {r.messages?.body ?? 'Oʻchirilgan xabar'} ({r.reason})
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
