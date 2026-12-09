import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('container-shell', className)} {...props} />
}

export function Section({ className, children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn('section-space', className)} {...props}>
      <Container>{children}</Container>
    </section>
  )
}

export function SectionHeading({ id, label, title, children }: {
  id: string
  label?: string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="section-heading">
      {label && <p className="eyebrow">{label}</p>}
      <h2 id={id}>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  )
}
