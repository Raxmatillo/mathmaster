import * as XLSX from 'xlsx'

export function exportToExcel(filename: string, sheetName: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([headers, ...rows.map((r) => r.map((v) => v ?? ''))]), sheetName)
  XLSX.writeFile(book, filename)
}

export function downloadTemplate() {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Question', 'A', 'B', 'C', 'D', 'CorrectAnswer', 'Points', 'ImageURL'],
    ['2 + 3 = ?', 4, 5, 6, 7, 'B', 10, ''],
  ]), 'Savollar')
  XLSX.writeFile(book, 'savollar-namuna.xlsx')
}

export async function readQuestions(file: File) {
  const book = XLSX.read(await file.arrayBuffer())
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]!]!, { defval: '', blankrows: true })
  const errors: string[] = []
  const questions = rows.flatMap((row) => {
    if (Object.values(row).every((v) => String(v).trim() === '')) return []
    const line = (row as { __rowNum__: number }).__rowNum__ + 1
    const get = (k: string) => String(row[k] ?? '').trim()
    const options = ['A', 'B', 'C', 'D'].map(get)
    const correct = ['A', 'B', 'C', 'D'].indexOf(get('CorrectAnswer').toUpperCase())
    const points = Number(get('Points'))
    const image_url = get('ImageURL')
    const bad = [
      !get('Question') && 'Question boʻsh',
      options.some((o) => !o) && 'A–D javoblardan biri boʻsh',
      correct < 0 && 'CorrectAnswer A, B, C yoki D boʻlsin',
      !(Number.isInteger(points) && points >= 1 && points <= 100) && 'Points 1–100 boʻlsin',
      image_url && !/^https?:\/\//.test(image_url) && 'ImageURL notoʻgʻri',
    ].filter(Boolean)
    if (bad.length) errors.push(`${line}-qator: ${bad.join(', ')}`)
    return [{ body: get('Question'), image_url, options, correct, points: Number.isFinite(points) ? points : 0 }]
  })
  return { questions, errors }
}

export function downloadStudentTemplate() {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Name', 'Username', 'Password'],
    ['Ali Valiyev', 'ali_4a', '123456'],
  ]), 'Oquvchilar')
  XLSX.writeFile(book, 'oquvchilar-namuna.xlsx')
}

export async function readStudents(file: File) {
  const book = XLSX.read(await file.arrayBuffer())
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]!]!, { defval: '', blankrows: true })
  const errors: string[] = []
  const students: { name: string; username: string; password: string }[] = []
  for (const row of rows) {
    if (Object.values(row).every((v) => String(v).trim() === '')) continue
    const line = (row as { __rowNum__: number }).__rowNum__ + 1
    const get = (k: string) => String(row[k] ?? '').trim()
    const name = get('Name')
    const username = get('Username').toLowerCase()
    const password = get('Password')
    const bad = [
      (!name || name.length > 60) && 'Name 1–60 belgi boʻlsin',
      !/^[a-z0-9_]{3,30}$/.test(username) && 'Username 3–30 ta lotin harfi, raqam yoki _ boʻlsin',
      password.length < 6 && 'Password kamida 6 belgi boʻlsin',
    ].filter(Boolean)
    if (bad.length) errors.push(`${line}-qator: ${bad.join(', ')}`)
    else students.push({ name, username, password })
  }
  return { students, errors }
}
