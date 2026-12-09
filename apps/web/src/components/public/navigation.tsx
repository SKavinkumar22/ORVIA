import { Menu } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'
import { IconButton } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

export function NavigationLink({ className, ...props }: LinkProps) {
  return <Link className={cn('navigation-link', className)} {...props} />
}

export function MobileNavigation({ children }: {
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)')
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false)
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  return (
    <div className="mobile-navigation">
      <IconButton label="Open navigation" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Menu aria-hidden="true" />
      </IconButton>
      <Dialog open={open} onClose={close} title="Navigation">
        <nav aria-label="Mobile navigation" className="mobile-links">{children(close)}</nav>
      </Dialog>
    </div>
  )
}
