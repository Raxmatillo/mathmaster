import { useEffect, useState, type FormEvent } from 'react'
import { supabase, useProfile, useRefreshProfile } from '@/auth'
import { Button } from '@/components/ui/button'

type ClassRow = { id: string; name: string; class_students: { student_id: string }[] }
type Student = { id: string; display_name: string; username: string }
type Rule = { source: 'quiz' | 'trainer' | 'race'; points_per_correct: number; bonus: number; daily_cap: number }

const ruleLabel = { quiz: 'Topshiriqlar', trainer: 'Trenajor', race: 'Poyga' }
const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4'

export default function AdminSettings() {
  const profile = useProfile()
  const refresh = useRefreshProfile()
  const [name, setName] = useState(profile?.display_name ?? '')
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [rules, setRules] = useState<Rule[]>([])
  const [className, setClassName] = useState('')
  const [msg, setMsg] = useState('')

  const load = async () => {
    const [c, s, r] = await Promise.all([
      supabase!.from('classes').select('id, name, class_students(student_id)').order('name'),
      supabase!.from('profiles').select('id, display_name, username').eq('role', 'student').eq('is_active', true).order('display_name'),
      supabase!.from('scoring_rules').select('source, points_per_correct, bonus, daily_cap').order('source'),
    ])
    if (c.data) setClasses(c.data as ClassRow[])
    if (s.data) setStudents(s.data as Student[])
    if (r.data) setRules(r.data as Rule[])
  }

  useEffect(() => { load() }, [])
  useEffect(() => { if (profile) setName(profile.display_name) }, [profile])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const { error } = await supabase!.rpc('update_my_profile', { p_display_name: name, p_avatar_url: profile?.avatar_url ?? '' })
    if (error) return setMsg('Ism saqlanmadi.')
    setMsg('Profil yangilandi.')
    refresh()
  }

  const addClass = async (e: FormEvent) => {
    e.preventDefault()
    if (!className.trim() || !profile) return
    const { error } = await supabase!.from('classes').insert({ name: className.trim(), teacher_id: profile.id })
    if (error) return setMsg('Sinf qoʻshilmadi.')
    setClassName('')
    setMsg('Sinf qoʻshildi.')
    load()
  }

  const toggleStudent = async (classId: string, studentId: string, present: boolean) => {
    if (present) {
      await supabase!.from('class_students').delete().eq('class_id', classId).eq('student_id', studentId)
    } else {
      await supabase!.from('class_students').insert({ class_id: classId, student_id: studentId })
    }
    load()
  }

  const saveRule = async (r: Rule) => {
    const { error } = await supabase!.from('scoring_rules').update({
      points_per_correct: r.points_per_correct,
      bonus: r.bonus,
      daily_cap: r.daily_cap,
    }).eq('source', r.source)
    setMsg(error ? 'Qoida saqlanmadi.' : `${ruleLabel[r.source]} qoidasi saqlandi.`)
  }

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-extrabold">Sozlamalar</h1>
      {msg && <p role="status" className="font-bold">{msg}</p>}

      <form onSubmit={saveProfile} className="space-y-3 rounded-3xl border-2 border-line bg-card p-4">
        <h2 className="text-xl font-extrabold">Shaxsiy maʼlumot</h2>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} flex-1`} required value={name} onChange={(e) => setName(e.target.value)} aria-label="Ism" />
          <Button type="submit">Saqlash</Button>
        </div>
      </form>

      <div className="space-y-3 rounded-3xl border-2 border-line bg-card p-4">
        <h2 className="text-xl font-extrabold">Sinflar</h2>
        <form onSubmit={addClass} className="flex gap-2">
          <input className={input} placeholder="Yangi sinf nomi (masalan: 4-A)" aria-label="Yangi sinf nomi" value={className} onChange={(e) => setClassName(e.target.value)} />
          <Button type="submit">Qoʻshish</Button>
        </form>
        {classes.map((c) => (
          <div key={c.id} className="space-y-2 rounded-2xl border border-line p-3">
            <div className="flex items-center justify-between">
              <strong className="text-lg">{c.name} ({c.class_students.length} oʻquvchi)</strong>
              <div className="flex gap-2">
                <Button variant="outline" onClick={async () => { const { error } = await supabase!.rpc('create_class_chat', { p_class: c.id }); setMsg(error ? 'Sinf chati ochilmadi.' : 'Sinf chati yangilandi.') }}>Sinf chati</Button>
                <Button variant="outline" onClick={async () => { await supabase!.from('classes').delete().eq('id', c.id); load() }}>Oʻchirish</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {students.map((s) => {
                const present = c.class_students.some((m) => m.student_id === s.id)
                return (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => toggleStudent(c.id, s.id, present)}
                    className={`rounded-xl border px-3 py-1 text-sm font-bold ${present ? 'border-primary bg-primary text-on' : 'border-line'}`}
                  >
                    {present ? '✓ ' : '+ '}{s.display_name}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-3xl border-2 border-line bg-card p-4">
        <h2 className="text-xl font-extrabold">Ball qoidalari</h2>
        {rules.map((r) => (
          <div key={r.source} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-4">
            <p className="font-extrabold sm:col-span-4">{ruleLabel[r.source]}</p>
            <label className="text-sm font-bold">Toʻgʻri javob<input className={input} type="number" min={0} max={500} value={r.points_per_correct} onChange={(e) => setRules(rules.map((x) => x.source === r.source ? { ...x, points_per_correct: +e.target.value } : x))} /></label>
            <label className="text-sm font-bold">Bonus<input className={input} type="number" min={0} max={500} value={r.bonus} onChange={(e) => setRules(rules.map((x) => x.source === r.source ? { ...x, bonus: +e.target.value } : x))} /></label>
            <label className="text-sm font-bold">Kunlik limit<input className={input} type="number" min={0} max={10000} value={r.daily_cap} onChange={(e) => setRules(rules.map((x) => x.source === r.source ? { ...x, daily_cap: +e.target.value } : x))} /></label>
            <Button onClick={() => saveRule(r)}>Saqlash</Button>
          </div>
        ))}
      </div>
    </section>
  )
}
