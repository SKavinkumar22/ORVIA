import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Layers3, SlidersHorizontal, Sparkles } from 'lucide-react'
import { LazyMotion, domAnimation, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { Button, ButtonLink, IconButton } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Container, Section, SectionHeading } from '@/components/ui/layout'
import { Accordion, Badge, Card, EmptyState, ErrorState, Input, LoadingState } from '@/components/ui/primitives'

const palette = [
  { name: 'Void', value: '#000000', token: 'background' },
  { name: 'Base', value: '#08080C', token: 'secondary' },
  { name: 'Surface', value: '#121218', token: 'card' },
  { name: 'Violet', value: '#8B5CF6', token: 'primary' },
  { name: 'Light violet', value: '#A78BFA', token: 'accent' },
  { name: 'Primary text', value: '#FFFFFF', token: 'foreground' },
  { name: 'Secondary text', value: '#B8B8C5', token: 'secondary-foreground' },
  { name: 'Muted text', value: '#A1A1AA', token: 'muted-foreground' },
  { name: 'Border', value: '#252530', token: 'border' },
]

const questions = [
  {
    title: 'What is ORVIA?',
    content: 'ORVIA is a fictional interplanetary travel and passenger experience simulation created as a portfolio project.',
  },
  {
    title: 'When will account access be available?',
    content: 'Login and signup are preview destinations. Account access will open when authentication is implemented.',
  },
  {
    title: 'How does the space background work?',
    content: 'One background sits behind the public layout. The current version uses CSS and provides a fallback for a future approved scene.',
  },
]

export default function DesignPreview() {
  const reducedMotion = useReducedMotion()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [checkedEmail, setCheckedEmail] = useState(false)

  return (
    <>
      <section className="preview-hero" aria-labelledby="preview-title">
        <Container className="hero-layout">
          <div className="hero-copy">
            <p className="eyebrow hero-kicker"><span aria-hidden="true" /> ORVIA / DESIGN SYSTEM</p>
            <h1 id="preview-title">Designed for<br />the <em>beyond.</em></h1>
            <p className="hero-description">The visual language for ORVIA’s interplanetary passenger experience. Explore the foundations, components and patterns.</p>
            <div className="hero-actions">
              <ButtonLink to="/design-system#foundations">Explore foundations <ArrowDown aria-hidden="true" /></ButtonLink>
              <ButtonLink to="/design-system#components" variant="secondary">View components <ArrowUpRight aria-hidden="true" /></ButtonLink>
            </div>
          </div>
          <LazyMotion features={domAnimation}>
            <m.div
              className="orbit-study"
              aria-hidden="true"
              initial={reducedMotion ? false : { opacity: 0.7 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reducedMotion ? 0 : 0.35 }}
            >
              <div className="orbit-field">
                <i className="orbit-horizon" />
                <i className="orbit-ring" />
                <i className="orbit-ring orbit-ring-middle" />
                <i className="orbit-ring orbit-ring-outer" />
                <i className="orbit-satellite" />
              </div>
            </m.div>
          </LazyMotion>
        </Container>
      </section>

      <Section id="foundations" tabIndex={-1} aria-labelledby="foundations-title" className="preview-section foundations">
        <SectionHeading id="foundations-title" label="Foundations" title="Colour & typography" />
        <div className="swatch-grid">
          {palette.map(({ name, value, token }) => (
            <div key={token} className="swatch">
              <div className="swatch-colour" style={{ backgroundColor: 'var(--' + token + ')' }} aria-hidden="true" />
              <div className="swatch-caption"><span>{name}</span><code>{value}</code></div>
            </div>
          ))}
        </div>
        <div className="preview-grid foundation-grid">
          <Card className="sample-card">
            <h3>Typography</h3>
            <div className="type-specimen">
              <span className="display-sample">Orbit</span><span className="eyebrow">Display</span>
            </div>
            <div className="type-specimen">
              <span className="heading-sample">Passenger experience</span><span className="eyebrow">Heading</span>
            </div>
            <div className="type-specimen">
              <span>The next chapter in travel.</span><span className="eyebrow">Body</span>
            </div>
          </Card>
          <Card className="sample-card">
            <h3>Spacing & containers</h3>
            <dl className="spacing-scale">
              <div><dt>Mobile section</dt><dd><span style={{ width: '53%' }} />64 px</dd></div>
              <div><dt>Tablet section</dt><dd><span style={{ width: '73%' }} />88 px</dd></div>
              <div><dt>Desktop section</dt><dd><span style={{ width: '100%' }} />120 px</dd></div>
            </dl>
            <p className="muted">This grid uses the shared fluid container and collapses to one column on small screens.</p>
          </Card>
        </div>
      </Section>

      <Section id="components" tabIndex={-1} aria-labelledby="components-title" className="preview-section">
        <SectionHeading id="components-title" label="Components" title="Interaction essentials" />
        <div className="preview-grid">
          <Card className="sample-card">
            <Layers3 aria-hidden="true" className="sample-icon" />
            <h3>Buttons & badges</h3>
            <div className="button-samples">
              <Button onClick={() => setDialogOpen(true)}>Open dialog <ArrowUpRight aria-hidden="true" /></Button>
              <ButtonLink to="/design-system#patterns" variant="secondary">View patterns <ArrowRight aria-hidden="true" /></ButtonLink>
              <IconButton label="Open component information" onClick={() => setDialogOpen(true)}><SlidersHorizontal aria-hidden="true" /></IconButton>
              <Button disabled>Disabled</Button>
            </div>
            <div className="badge-samples">
              <Badge>Neutral</Badge>
              <Badge tone="success">Success</Badge>
              <Badge tone="warning">Warning</Badge>
              <Badge tone="error">Error</Badge>
            </div>
          </Card>
          <Card className="sample-card">
            <Sparkles aria-hidden="true" className="sample-icon" />
            <h3>Form elements</h3>
            <form className="form-sample" onSubmit={(event) => { event.preventDefault(); setCheckedEmail(true) }}>
              <Input label="Email address" type="email" autoComplete="off" required placeholder="name@example.com" onChange={() => setCheckedEmail(false)} />
              <div><Button type="submit" variant="secondary">Check format</Button></div>
              <p className="form-feedback" role="status">{checkedEmail ? 'Email format is valid. Nothing was submitted.' : ''}</p>
            </form>
            <Input label="Passenger reference" defaultValue="0001" error="Use the ORVIA-0001 format." />
          </Card>
        </div>
        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="Component information">
          <p>This dialog demonstrates keyboard focus trapping, Escape dismissal and focus return.</p>
        </Dialog>
      </Section>

      <Section id="patterns" tabIndex={-1} aria-labelledby="patterns-title" className="preview-section">
        <SectionHeading id="patterns-title" label="Patterns" title="Disclosure & feedback" />
        <div className="preview-grid">
          <Card className="sample-card">
            <h3>Frequently asked questions</h3>
            <Accordion items={questions} />
          </Card>
          <Card className="sample-card">
            <h3>Interface states</h3>
            <LoadingState>Loading example</LoadingState>
            <ErrorState>Content could not be loaded.</ErrorState>
          </Card>
        </div>
        <Card className="sample-card reviews">
          <h3>Reviews & testimonials</h3>
          <EmptyState title="No reviews yet">Genuine feedback will appear here when available.</EmptyState>
        </Card>
        <div className="account-link"><ButtonLink to="/signup">Create account <ArrowUpRight aria-hidden="true" /></ButtonLink></div>
      </Section>
    </>
  )
}
