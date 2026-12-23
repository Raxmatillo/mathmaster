import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, useProfile } from '@/auth'
import { Button } from '@/components/ui/button'

type Invite = {
  id: string
  from_id: string
  sender_name: string
  sender_avatar: string | null
}

export function RaceInviteBanner() {
  const profile = useProfile()
  const navigate = useNavigate()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!profile || profile.role !== 'student') return
    let live = true

    const ping = () => { supabase!.rpc('ping_online').then(() => {}) }
    const checkInvites = async () => {
      const { data, error } = await supabase!.rpc('my_pending_invite')
      if (!live || error) return
      const rows = (data ?? []) as Invite[]
      setInvite(rows[0] ?? null)
    }

    ping()
    checkInvites()
    const pingTimer = setInterval(ping, 20_000)
    const pollTimer = setInterval(checkInvites, 3_000)
    const ch = supabase!
      .channel(`invites:${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'race_invites', filter: `to_id=eq.${profile.id}` }, checkInvites)
      .subscribe()

    return () => {
      live = false
      clearInterval(pingTimer)
      clearInterval(pollTimer)
      supabase!.removeChannel(ch)
    }
  }, [profile?.id, profile?.role])

  if (!invite) return null

  const respond = async (accept: boolean) => {
    setBusy(true)
    const { data, error } = await supabase!.rpc('respond_race_invite', { p_invite: invite.id, p_accept: accept })
    setBusy(false)
    setInvite(null)
    if (!error && accept && data) navigate(`/student/race?room=${data}`)
  }

  return (
    <div role="alert" className="fixed inset-x-3 top-16 z-40 mx-auto max-w-md rounded-3xl border-4 border-sun bg-card p-4 shadow-2xl md:top-6">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-content-center rounded-2xl bg-sun/25 text-3xl">
          {invite.sender_avatar || '🏎️'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold leading-tight">
            {invite.sender_name || 'Oʻyinchi'} seni poygaga taklif qildi!
          </p>
          <p className="text-sm opacity-75">Jonli matematik poyga</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button disabled={busy} onClick={() => respond(true)}>🏁 Oʻynash</Button>
        <Button variant="outline" disabled={busy} onClick={() => respond(false)}>Bekor qilish</Button>
      </div>
    </div>
  )
}
