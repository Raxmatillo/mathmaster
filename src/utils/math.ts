export type Op = '+' | '−' | '×' | '÷'
export type Level = 'easy' | 'medium' | 'hard'
export type Question = { text: string; answer: number; options: number[] }
const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const shuffle = <T,>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) { const j = rand(0, i); [a[i], a[j]] = [a[j]!, a[i]!] }
  return a
}
export function makeQuestion(op: Op, digits: number, level: Level): Question {
  const big = () => rand(digits === 1 ? 2 : 10 ** (digits - 1), 10 ** digits - 1)
  const small = () => level === 'easy' ? rand(2, 5) : level === 'medium' ? rand(2, 9) : big()
  let a = big(), b = small()
  if (op === '−' && b > a) [a, b] = [b, a]
  if (op === '÷') a *= b
  const answer = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b
  const options = new Set([answer])
  while (options.size < 4) {
    const near = answer + rand(1, 10) * (Math.random() < 0.5 ? -1 : 1)
    if (near >= 0) options.add(near)
  }
  return { text: `${a} ${op} ${b} = ?`, answer, options: shuffle([...options]) }
}
