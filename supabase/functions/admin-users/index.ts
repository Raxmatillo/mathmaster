import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const { data: auth } = await db.auth.getUser(token)
  if (!auth.user) return reply(401, { error: 'Qayta kiring.' })
  const { data: me } = await db.from('profiles').select('role, is_active').eq('id', auth.user.id).single()
  if (me?.role !== 'admin' || !me.is_active) return reply(403, { error: 'Ruxsat yoʻq.' })

  const body = await req.json().catch(() => ({}))
  const password = String(body.password ?? '')
  if (body.action !== 'active' && password.length < 6) return reply(400, { error: 'Parol kamida 6 belgi boʻlsin.' })

  if (body.action === 'create') {
    const username = String(body.username ?? '').trim().toLowerCase()
    const display_name = String(body.name ?? '').trim()
    if (!/^[a-z0-9_]{3,30}$/.test(username) || !display_name || display_name.length > 60)
      return reply(400, { error: 'Login 3–30 ta lotin harfi, raqam yoki _ boʻlsin, ism esa boʻsh boʻlmasin.' })
    const { data, error } = await db.auth.admin.createUser({ email: `${username}@students.invalid`, password, email_confirm: true })
    if (error) return reply(400, { error: 'Yaratilmadi. Bu login band boʻlishi mumkin.' })
    const { error: failed } = await db.from('profiles').insert({ id: data.user.id, username, display_name })
    if (failed) {
      await db.auth.admin.deleteUser(data.user.id)
      return reply(400, { error: 'Profil yaratilmadi.' })
    }
    return reply(200, { ok: true })
  }

  const { data: target } = await db.from('profiles').select('role').eq('id', body.id).single()
  if (target?.role !== 'student') return reply(404, { error: 'Oʻquvchi topilmadi.' })

  if (body.action === 'password') {
    const { error } = await db.auth.admin.updateUserById(body.id, { password })
    return error ? reply(400, { error: 'Parol almashtirilmadi.' }) : reply(200, { ok: true })
  }
  if (body.action === 'active') {
    const active = body.active === true
    const { error } = await db.auth.admin.updateUserById(body.id, { ban_duration: active ? 'none' : '876000h' })
    if (error) return reply(400, { error: 'Holat oʻzgarmadi.' })
    const { error: failed } = await db.from('profiles').update({ is_active: active }).eq('id', body.id)
    return failed ? reply(400, { error: 'Holat saqlanmadi.' }) : reply(200, { ok: true })
  }
  return reply(400, { error: 'Nomaʼlum amal.' })
})
