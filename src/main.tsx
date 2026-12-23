import { StrictMode, lazy, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, BookOpen, Calculator, Car, FileQuestion, Gauge, House, ListChecks, MessageCircle, Settings, Trophy, User, Users } from 'lucide-react'
import '@fontsource-variable/nunito'
import './index.css'
import { AuthProvider, Guard, Login } from './auth'
import { AppLayout, type NavItem } from './layouts/AppLayout'
const StudentHome = lazy(() => import('./pages/StudentHome'))
const Trainer = lazy(() => import('./pages/Trainer'))
const Students = lazy(() => import('./pages/Students'))
const Leaders = lazy(() => import('./pages/Leaders'))
const Tasks = lazy(() => import('./pages/Tasks'))
const AdminTasks = lazy(() => import('./pages/AdminTasks'))
const Race = lazy(() => import('./pages/Race'))
const Messages = lazy(() => import('./pages/Messages'))
const Profile = lazy(() => import('./pages/Profile'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const AdminQuestions = lazy(() => import('./pages/AdminQuestions'))
const AdminResults = lazy(() => import('./pages/AdminResults'))
const AdminTrainer = lazy(() => import('./pages/AdminTrainer'))
const AdminRace = lazy(() => import('./pages/AdminRace'))
const AdminSettings = lazy(() => import('./pages/AdminSettings'))
const n = (to: string, label: string, icon: NavItem['icon']): NavItem => ({ to, label, icon })
const student = [n('/student','Bosh sahifa',House), n('/student/tasks','Topshiriqlar',BookOpen), n('/student/trainer','Trenajor',Calculator), n('/student/race','Poyga',Car), n('/student/leaders','Liderlar',Trophy), n('/student/messages','Xabarlar',MessageCircle), n('/student/profile','Profil',User)]
const admin = [n('/admin','Dashboard',Gauge), n('/admin/students','Oʻquvchilar',Users), n('/admin/tasks','Topshiriqlar',BookOpen), n('/admin/questions','Test savollari',FileQuestion), n('/admin/results','Natijalar',ListChecks), n('/admin/trainer','Trenajor statistikasi',BarChart3), n('/admin/race','Poyga statistikasi',Car), n('/admin/leaders','Liderlar',Trophy), n('/admin/messages','Xabarlar',MessageCircle), n('/admin/settings','Sozlamalar',Settings)]
const pages: Record<string, ReactElement> = {
  '/student': <StudentHome />,
  '/student/tasks': <Tasks />,
  '/student/trainer': <Trainer />,
  '/student/race': <Race />,
  '/student/leaders': <Leaders />,
  '/student/messages': <Messages />,
  '/student/profile': <Profile />,
  '/admin': <AdminDashboard />,
  '/admin/students': <Students />,
  '/admin/tasks': <AdminTasks />,
  '/admin/questions': <AdminQuestions />,
  '/admin/results': <AdminResults />,
  '/admin/trainer': <AdminTrainer />,
  '/admin/race': <AdminRace />,
  '/admin/leaders': <Leaders />,
  '/admin/messages': <Messages />,
  '/admin/settings': <AdminSettings />,
}
const area = (role: 'admin' | 'student', items: NavItem[], title: string) => (
  <Route element={<Guard role={role}><AppLayout items={items} title={title} /></Guard>}>
    {items.map((i) => <Route key={i.to} path={i.to} element={pages[i.to]} />)}
  </Route>
)
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AuthProvider><Routes>
    <Route path="/login" element={<Login />} />
    {area('student', student, 'Bilim poygasi')}
    {area('admin', admin, 'Oʻqituvchi paneli')}
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes></AuthProvider></BrowserRouter></StrictMode>,
)
