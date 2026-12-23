import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu, Moon, Sun, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RaceInviteBanner } from '@/components/RaceInviteBanner'
import { signOut } from '@/auth'
import { cn } from '@/utils/cn'
export type NavItem = { to: string; label: string; icon: LucideIcon }
export function AppLayout({ items, title }: { items: NavItem[]; title: string }) {
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('theme') === 'dark' } catch { return false }
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch { /* storage blocked */ }
  }, [dark])
  const toggle = (
    <div className="flex shrink-0 gap-1">
    <Button variant="outline" className="px-3" aria-label="Chiqish" onClick={signOut}><LogOut /></Button>
    <Button variant="outline" className="px-3" aria-label="Mavzuni almashtirish" onClick={() => setDark(!dark)}>
      {dark ? <Sun /> : <Moon />}
    </Button>
    </div>
  )
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  const link = ({ isActive }: { isActive: boolean }) =>
    cn('flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center text-xs font-bold md:flex-row md:justify-start md:gap-3 md:px-4 md:text-base', isActive && 'bg-primary text-on')
  const item = ({ to, label, icon: Icon }: NavItem, extra = '') => (
    <NavLink key={to} to={to} end onClick={() => setOpen(false)} className={(s) => cn(link(s), extra)}>
      <Icon aria-hidden className="shrink-0" /><span className="max-w-full truncate">{label}</span>
    </NavLink>
  )
  return (
    <div className="min-h-dvh md:flex">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-card/95 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.5rem)] backdrop-blur-md md:hidden">
        <strong className="truncate text-xl font-extrabold">{title}</strong>
        {toggle}
      </header>
      <aside className="hidden w-64 shrink-0 border-r border-line p-3 md:block">
        <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-xl">{title}</strong>{toggle}</div>
        <nav className="flex flex-col gap-1">{items.map((i) => item(i))}</nav>
      </aside>
      <main className="min-w-0 flex-1 p-3.5 pb-24 md:p-8 md:pb-8">
        <RaceInviteBanner />
        <Suspense fallback={<p role="status">Yuklanmoqda…</p>}><Outlet /></Suspense>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.35rem)] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-md md:hidden">
        {open && <div className="mb-1.5 grid max-h-[60dvh] grid-cols-3 gap-1.5 overflow-y-auto border-b border-line pb-2.5">{items.slice(4).map((i) => item(i, 'bg-bg border border-line'))}</div>}
        <div className="grid grid-cols-5 gap-1">
          {items.slice(0, 4).map((i) => item(i))}
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={link({ isActive: open || items.slice(4).some((i) => i.to === pathname) })}>
            <Menu aria-hidden /><span>Yana</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
