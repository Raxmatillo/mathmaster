import type { ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'
const variants = cva('inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-bold disabled:opacity-50', {
  variants: { variant: { primary: 'bg-primary text-on', outline: 'border-2 border-line bg-card' } },
  defaultVariants: { variant: 'primary' },
})
export function Button({ className, variant, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants>) {
  return <button type="button" className={cn(variants({ variant }), className)} {...p} />
}
