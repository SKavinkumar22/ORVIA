import { ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { ButtonLink } from '@/components/ui/button'
import { Container } from '@/components/ui/layout'
import { MobileNavigation, NavigationLink } from './navigation'
import { SpaceBackground } from './space-background'

const landingLinks = [
  ['Home', '/'],
  ['About', '/#about'],
  ['Destinations', '/#destinations'],
  ['Experiences', '/#experiences'],
  ['Services', '/#services'],
  ['Reviews', '/#reviews'],
] as const

const sectionNavigation = [
  { id: 'landing-title', nav: '/' },
  { id: 'about', nav: '/#about' },
  { id: 'vision', nav: '/#about' },
  { id: 'why-orvia', nav: '/#about' },
  { id: 'destinations', nav: '/#destinations' },
  { id: 'experiences', nav: '/#experiences' },
  { id: 'travel-classes', nav: '/#experiences' },
  { id: 'services', nav: '/#services' },
  { id: 'passenger-journey', nav: '/#services' },
  { id: 'reviews', nav: '/#reviews' },
  { id: 'faq', nav: '' },
  { id: 'next-horizon', nav: '' },
] as const

const previewLinks = [
  ['Home', '/'],
  ['Foundations', '/design-system#foundations'],
  ['Components', '/design-system#components'],
  ['Patterns', '/design-system#patterns'],
] as const

const footerGroups = [
  {
    title: 'Discover',
    links: [
      ['Destinations', '/#destinations'],
      ['Space experiences', '/#experiences'],
      ['Travel classes', '/#travel-classes'],
      ['ORVIA ecosystem', '/#services'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About ORVIA', '/#about'],
      ['Vision & mission', '/#vision'],
      ['Why ORVIA', '/#why-orvia'],
      ['Reviews', '/#reviews'],
    ],
  },
  {
    title: 'Passenger services',
    links: [
      ['How it works', '/#passenger-journey'],
      ['Create account', '/signup'],
      ['Passenger login', '/login'],
      ['FAQ', '/#faq'],
    ],
  },
  {
    title: 'Legal & policies',
    links: [
      ['Privacy policy', '/privacy'],
      ['Terms & conditions', '/terms'],
      ['Cancellations & refunds', '/cancellations'],
    ],
  },
]

export function PublicLayout() {
  const { pathname, hash, key } = useLocation()
  const previousKey = useRef<string | undefined>(undefined)
  const [activeSection, setActiveSection] = useState<string>('/')
  const preview = import.meta.env.DEV && pathname === '/design-system'
  const links = preview ? previewLinks : landingLinks

  // Preserve hash navigation and focus management.
  useEffect(() => {
    const previous = previousKey.current
    previousKey.current = key

    if (hash) {
      const focusTarget = () => {
        const target = document.getElementById(hash.slice(1))
        target?.focus({ preventScroll: true })
        target?.scrollIntoView({
    behavior: window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches ? 'instant' : 'smooth',
    block: 'start',
})
        return Boolean(target)
      }

      if (focusTarget()) return
      const main = document.getElementById('main-content')
      if (!main) return

      const observer = new MutationObserver(() => {
        if (focusTarget()) observer.disconnect()
      })
      observer.observe(main, { childList: true, subtree: true })
      return () => observer.disconnect()
    }

    if (previous && previous !== key) {
      window.scrollTo({
    top: 0,
    left: 0,
    behavior: window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches || pathname !== '/'
        ? 'instant'
        : 'smooth',
})
      document.getElementById('main-content')?.focus({ preventScroll: true })
    }
  }, [pathname, hash, key])

  // Track the visible landing frame without changing the URL or scrolling.
  useEffect(() => {
    if (pathname !== '/') return

    let frame = 0
    const updateActiveSection = () => {
      frame = 0
      const readingLine = window.innerHeight * 0.4
      let currentSection = '/'

      for (const section of sectionNavigation) {
        const element = document.getElementById(section.id)
        if (element && element.getBoundingClientRect().top <= readingLine) {
          currentSection = section.nav
        }
      }

      setActiveSection(currentSection)
    }

    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(updateActiveSection)
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate)

    const main = document.getElementById('main-content')
    const mutationObserver = new MutationObserver(scheduleUpdate)
    const resizeObserver = new ResizeObserver(scheduleUpdate)

    if (main) {
      mutationObserver.observe(main, { childList: true, subtree: true })
      resizeObserver.observe(main)
    }

    scheduleUpdate()

    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      mutationObserver.disconnect()
      resizeObserver.disconnect()
    }
  }, [pathname, hash, key])

  const sectionLinks = (onNavigate?: () => void) =>
    links.map(([label, to]) => {
      const isActive = pathname === '/'
        ? activeSection === to
        : pathname + hash === to

      return (
        <NavigationLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={isActive ? 'navigation-active' : undefined}
          aria-current={isActive ? (to === '/' ? 'page' : 'location') : undefined}
        >
          {label}
        </NavigationLink>
      )
    })

  return (
    <div className="public-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header landing-header">
        <Container className="header-content">
          <Link to="/" className="wordmark" aria-label="ORVIA home">
            ORVIA<span>.</span>
          </Link>
          <nav className="desktop-navigation" aria-label="Primary navigation">
            {sectionLinks()}
          </nav>
          <div className="desktop-actions">
            <NavigationLink to="/login">Login</NavigationLink>
            <ButtonLink to="/signup" variant="secondary">
              Create Account <ArrowUpRight aria-hidden="true" />
            </ButtonLink>
          </div>
          <MobileNavigation>
            {(close) => (
              <>
                {sectionLinks(close)}
                <NavigationLink to="/login" onClick={close}>Login</NavigationLink>
                <ButtonLink to="/signup" onClick={close}>
                  Create Account <ArrowUpRight aria-hidden="true" />
                </ButtonLink>
              </>
            )}
          </MobileNavigation>
        </Container>
      </header>

      {/* Retain the approved static cinematic background. */}
      <SpaceBackground cinematic={pathname === '/'} />

      <main id="main-content" tabIndex={-1}><Outlet /></main>

      <footer className="site-footer landing-footer">
        <Container>
          <div className="footer-grid">
            <div>
              <Link to="/" className="wordmark" aria-label="ORVIA home">
                ORVIA<span>.</span>
              </Link>
              <p>Interplanetary Travel, Commerce &amp; Passenger Experience Ecosystem.</p>
              <p>Reimagining human exploration through intelligent technology, immersive experiences and personalized luxury.</p>
            </div>
            {footerGroups.map(({ title, links }) => (
              <nav key={title} aria-label={title}>
                <h2>{title}</h2>
                {links.map(([label, to]) => (
                  <NavigationLink key={to} to={to}>{label}</NavigationLink>
                ))}
              </nav>
            ))}
          </div>
          <div className="footer-bottom">
            <small>© {new Date().getFullYear()} ORVIA. A conceptual space tourism simulation. No actual spaceflight reservations, commercial missions or real payments are offered.</small>
            {import.meta.env.DEV && (
              <NavigationLink to="/design-system">Design system</NavigationLink>
            )}
          </div>
        </Container>
      </footer>
    </div>
  )
}
