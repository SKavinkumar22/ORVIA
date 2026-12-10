import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  Earth,
  Footprints,
  MessageSquareQuote,
  MoveUpRight,
  Orbit,
} from 'lucide-react'

import {
  domAnimation,
  LazyMotion,
  useReducedMotion,
} from 'motion/react'

import * as m from 'motion/react-m'

import { ButtonLink } from '@/components/ui/button'

import {
  Container,
  Section,
  SectionHeading,
} from '@/components/ui/layout'

import {
  Accordion,
  EmptyState,
} from '@/components/ui/primitives'

import {
  classes,
  destinations,
  experiences,
  journey,
  questions,
  reasons,
  services,
} from './content'

import { TestimonialPanel } from './testimonial-panel'

const experienceIcons: Record<string, typeof Orbit> = {
  'Zero gravity': MoveUpRight,
  'Spacewalk simulations': Footprints,
  'Earth observation': Earth,
  'Orbital stays': BedDouble,
  'Planetary exploration': Orbit,
}


/* ========================================
   ORVIA DESTINATION IMAGE CONFIGURATION
======================================== */

const destinationImages: Record<string, string> = {
  'Earth Orbit': '/media/destinations/Earth.webp',
  'The Moon': '/media/destinations/Moon.webp',
  'Mars': '/media/destinations/Mars.webp',
  'Europa': '/media/destinations/Europa.webp',
  'Saturn Orbit': '/media/destinations/Saturn.webp',
}


/* ========================================
   REUSABLE LANDING SECTION
======================================== */

function LandingSection({
  id,
  label,
  title,
  description,
  variant,
  children,
}: {
  id: string
  label?: string
  title: string
  description?: string
  variant?: string
  children: ReactNode
}) {
  const reducedMotion = useReducedMotion()

  return (
    <Section
      id={id}
      tabIndex={-1}
      aria-labelledby={id + '-title'}
      className={[
        'landing-section',
        variant,
      ].filter(Boolean).join(' ')}
    >
      <m.div
        initial={
          reducedMotion ? false : { y: 8 }
        }
        whileInView={{ y: 0 }}
        viewport={{ once: true }}
        transition={{
          duration: reducedMotion ? 0 : 0.35,
          ease: 'easeOut',
        }}
      >
        <SectionHeading
          id={id + '-title'}
          label={label}
          title={title}
        >
          {description}
        </SectionHeading>

        {children}
      </m.div>
    </Section>
  )
}


/* ========================================
   CONCEPT VISUAL
======================================== */

function ConceptVisual({
  kind,
}: {
  kind: string
}) {
  return (
    <div
      className={'concept-visual concept-' + kind}
      aria-hidden="true"
    >
      <span />
    </div>
  )
}


/* ========================================
   DESTINATION IMAGE COMPONENT
======================================== */

function DestinationVisual({
  name,
  kind,
}: {
  name: string
  kind: string
}) {
  const image =
    destinationImages[name] ??
    Object.entries(destinationImages).find(
      ([key]) =>
        key.toLowerCase() === name.toLowerCase()
    )?.[1]

  if (!image) {
    return <ConceptVisual kind={kind} />
  }

  return (
    <div className="destination-image-wrapper">
      <img
        src={image}
        alt={`Cinematic illustration of ${name}`}
        className="destination-image"
        loading="lazy"
        decoding="async"
        width={1600}
        height={900}
      />
    </div>
  )
}


/* ========================================
   HERO SECTION
======================================== */

function DestinationCarousel() {
  const trackRef = useRef<HTMLUListElement>(null)

  const [canScrollLeft, setCanScrollLeft] =
    useState(false)

  const [canScrollRight, setCanScrollRight] =
    useState(false)

  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const track = trackRef.current

    if (!track) return

    const updateArrows = () => {
      setCanScrollLeft(track.scrollLeft > 2)

      setCanScrollRight(
        track.scrollLeft + track.clientWidth <
        track.scrollWidth - 2
      )
    }

    updateArrows()

    track.addEventListener(
      'scroll',
      updateArrows,
      { passive: true }
    )

    const observer = new ResizeObserver(updateArrows)

    observer.observe(track)

    return () => {
      track.removeEventListener('scroll', updateArrows)
      observer.disconnect()
    }
  }, [])

  const scroll = (direction: number) => {
    const track = trackRef.current

    if (!track) return

    const card = track.querySelector('.destination-card')

    if (!card) return

    const gap =
      parseFloat(getComputedStyle(track).columnGap) || 0

    const distance =
      card.getBoundingClientRect().width + gap

    track.scrollBy({
      left: direction * distance,
      behavior: reducedMotion ? 'instant' : 'smooth',
    })
  }

  return (
    <div
      className="destination-carousel"
      role="region"
      aria-label="Destination carousel"
    >

      <ul
        ref={trackRef}
        className="destination-grid destination-carousel-track"
        tabIndex={0}
        aria-label="Explore destinations horizontally"
      >

        {destinations.map(
          ([name, region, description, visual]) => (

            <li
              key={name}
              className="destination-card"
            >

              <DestinationVisual
                name={name}
                kind={visual}
              />

              <div className="destination-copy">

                <p className="eyebrow">
                  {region}
                </p>

                <h3>{name}</h3>

                <p>{description}</p>

              </div>

            </li>
          )
        )}

      </ul>

      <button
        type="button"
        className="destination-arrow destination-arrow-left"
        aria-label="Previous destination"
        disabled={!canScrollLeft}
        onClick={() => scroll(-1)}
      >
        <ChevronLeft aria-hidden="true" />
      </button>

      <button
        type="button"
        className="destination-arrow destination-arrow-right"
        aria-label="Next destination"
        disabled={!canScrollRight}
        onClick={() => scroll(1)}
      >
        <ChevronRight aria-hidden="true" />
      </button>

    </div>
  )
}

function Hero() {
  return (
    <section
      className="landing-hero"
      aria-labelledby="landing-title"
    >
      <Container className="landing-hero-inner">

        <div
          className="hero-world"
          aria-hidden="true"
        >
          <div className="hero-world-disc" />
        </div>

        <div className="landing-hero-copy">

          <p className="eyebrow">
            Interplanetary travel
          </p>

          <h1 id="landing-title">
            Explore beyond <em>Earth</em>
          </h1>

          <p className="landing-support">
            Discover a new perspective on travel,
            beyond the boundaries of our world.
          </p>

          <div className="hero-actions">

            <ButtonLink to="/signup">
              Create Account
              <ArrowUpRight aria-hidden="true" />
            </ButtonLink>

            <ButtonLink
              to="/#about"
              variant="secondary"
            >
              Discover ORVIA
              <ArrowDown aria-hidden="true" />
            </ButtonLink>

          </div>

          <p className="simulation-note">
            A simulated future space travel platform.
          </p>

        </div>
      </Container>
    </section>
  )
}


/* ========================================
   COMPLETE LANDING PAGE
======================================== */

export function LandingSections() {
  return (
    <LazyMotion features={domAnimation}>
      <Hero />

      <LandingSection
  id="about"
  title="About ORVIA"
  variant="about-section"
>
  <div className="about-orvia-block">

    <div className="about-orvia-left">
      <p className="about-orvia-kicker">
        ABOUT ORVIA
      </p>

      <h2 className="about-orvia-title">
        BEYOND EARTH.
        <br />
        BEYOND
        <br />
        <span>EXPECTATIONS.</span>
      </h2>

      <p className="about-orvia-tagline">
        THE FUTURE OF HUMAN EXPLORATION
      </p>
    </div>

    <div className="about-orvia-right">

      <h3 className="about-orvia-identity">
        OUR IDENTITY
      </h3>

      <p className="about-orvia-description">
        ORVIA is an interplanetary travel, commerce
        and passenger experience ecosystem.
      </p>

      <p className="about-orvia-description">
        Connecting destination discovery, intelligent
        mission planning, passenger preparation
        and premium hospitality into one unified
        digital simulation experience.
      </p>

      <ButtonLink to="/#vision" variant="secondary">
        Discover Our Vision
        <ArrowUpRight aria-hidden="true" />
      </ButtonLink>

    </div>

    <div className="about-orvia-highlights">

      <div className="about-highlight-card">
        <span className="about-highlight-value">05</span>
        <h3>Destinations</h3>
        <p>Across the solar system</p>
      </div>

      <div className="about-highlight-card">
        <span className="about-highlight-value">03</span>
        <h3>Travel Classes</h3>
        <p>Personalized luxury</p>
      </div>

      <div className="about-highlight-card">
        <span className="about-highlight-value">12</span>
        <h3>Core Services</h3>
        <p>Connected ecosystem</p>
      </div>

      <div className="about-highlight-card">
        <span className="about-highlight-value">01</span>
        <h3>Unified Platform</h3>
        <p>End-to-end experience</p>
      </div>

    </div>

  </div>
</LandingSection>

      <LandingSection
        id="vision"
        label="Vision & mission"
        title="A future beyond boundaries."
        variant="quiet-section"
      >
        <div className="landing-pair editorial-pair">

          <article>
            <h3>Our vision</h3>
            <p>
              To envision a future where interplanetary travel becomes an
              accessible, intelligently managed and extraordinary human
              experience, connecting people with destinations beyond Earth.
            </p>
          </article>

          <article>
            <h3>Our mission</h3>
            <p>
              To develop a unified digital ecosystem combining space exploration,
              passenger readiness, personalized hospitality, intelligent automation
              and immersive technology to simulate the complete travel experience.
            </p>
          </article>

        </div>
      </LandingSection>

      <LandingSection
        id="why-orvia"
        label="Why ORVIA"
        title="Designed around the passenger."
        variant="quiet-section"
      >
        <div className="reason-grid">

          {reasons.map(
            ([name, description]) => (
              <article key={name}>
                <h3>{name}</h3>
                <p>{description}</p>
              </article>
            )
          )}

        </div>
      </LandingSection>

      <LandingSection
        id="destinations"
        label="Simulated destinations"
        title="Explore destinations"
        description="Five perspectives on the solar system, from the edge of Earth’s atmosphere to Saturn’s rings."
      >
        <DestinationCarousel />
      </LandingSection>

      <LandingSection
        id="experiences"
        label="Space experiences"
        title="See space from a different perspective."
        description="Five immersive experience concepts inspired by space exploration and life beyond Earth."
      >
        <div className="landing-pair experience-layout">
          <div className="experience-image-wrapper">
            <img
              src="/media/experiences/space-experience.webp"
              alt="Interior view of the spacecraft cabin"
              className="experience-image"
              loading="lazy"
              decoding="async"
            />
          </div>

          <dl className="experience-list">
            {experiences.map(([name, description]) => {
              const Icon = experienceIcons[name]

              return (
                <div key={name} className="experience-item">
                  <dt>
                    <span className="experience-symbol" aria-hidden="true">
                      <Icon strokeWidth={1.5} />
                    </span>
                    {name}
                  </dt>
                  <dd>{description}</dd>
                </div>
              )
            })}
          </dl>
        </div>
      </LandingSection>

      <LandingSection
        id="travel-classes"
        label="Premium travel classes"
        title="Space to make the journey yours."
        variant="quiet-section"
        description="Three cabin concepts designed around privacy, comfort and personal hospitality."
      >
        <div className="class-grid">

          {classes.map(
            ([name, description], index) => (

              <article
                key={name}
                className="class-card"
              >

                <div className="cabin-image-wrapper">
  <img
    src={[
      '/media/interiors/orbital-suite.webp',
      '/media/interiors/celestial-residence.webp',
      '/media/interiors/private-charter.webp',
    ][index]}
    alt={`${name} spacecraft cabin concept`}
    className={`cabin-image cabin-image-${index}`}
    loading="lazy"
    decoding="async"
  />
</div>

                <h3>{name}</h3>
                <p>{description}</p>

              </article>
            )
          )}

        </div>
      </LandingSection>

      <LandingSection
        id="services"
        label="The ORVIA ecosystem"
        title="One ecosystem. Every stage of your journey."
        variant="quiet-section"
        description="A connected suite of planned services, from mission discovery and passenger preparation to onboard hospitality and return travel."
      >
        <ul className="service-grid">

          {services.map(
            ({ name, detail, Icon }) => (
              <li key={name}>

                <Icon aria-hidden="true" />

                <h3>{name}</h3>

                <p>{detail}</p>

              </li>
            )
          )}

        </ul>
      </LandingSection>

      <LandingSection
        id="passenger-journey"
        label="How ORVIA works"
        title="From curiosity to return."
        description="Explore the planned passenger lifecycle, from creating an account to completing a simulated return journey."
      >
        <ol
          className="journey-grid"
          role="list"
        >

          {journey.map(
            ([name, description], index) => (
              <li key={name}>

                <span aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <h3>{name}</h3>

                <p>{description}</p>

              </li>
            )
          )}

        </ol>
      </LandingSection>

      <LandingSection
        id="reviews"
        label="Passenger voices"
        title="Every extraordinary journey deserves a story."
        description="This space is reserved for authentic feedback from people exploring ORVIA."
      >
        <div className="reviews-grid landing-pair">

          <div>
            <EmptyState title="Be among the first to share your experience">
              No published reviews yet. Genuine participant feedback will
              appear here as the platform evolves.
            </EmptyState>
          </div>

          <section
            id="testimonials"
            tabIndex={-1}
            aria-labelledby="testimonials-title"
            className="testimonial-panel"
          >
            <h2 id="testimonials-title">
              <MessageSquareQuote aria-hidden="true" />
              Testimonials
            </h2>

            <TestimonialPanel />

          </section>

        </div>
      </LandingSection>

      <LandingSection
        id="faq"
        title="Frequently asked questions"
        variant="quiet-section faq-section"
      >
        <Accordion items={questions} />
      </LandingSection>

      <LandingSection
        id="next-horizon"
        title="Your next horizon awaits"
        variant="closing-section"
        description="Explore the future of interplanetary travel, premium hospitality and intelligent passenger experiences with ORVIA."
      >
        <ButtonLink to="/signup">
          Create Your Account
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      </LandingSection>
    </LazyMotion>
  )
}
