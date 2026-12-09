import type { ComponentProps, ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

const button = cva('button', {
  variants: { variant: { primary: 'button-primary', secondary: 'button-secondary', icon: 'button-icon' } },
  defaultVariants: { variant: 'primary' },
})

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button>

export function Button({ className, variant, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(button({ variant }), className)} {...props} />
}

export function IconButton({ label, children, ...props }: Omit<ButtonProps, 'variant' | 'aria-label'> & {
  label: string
  children: ReactNode
}) {
  return <Button {...props} variant="icon" aria-label={label}>{children}</Button>
}

export function ButtonLink({ className, variant, ...props }: ComponentProps<typeof Link> & VariantProps<typeof button>) {
  return <Link className={cn(button({ variant }), className)} {...props} />
}
