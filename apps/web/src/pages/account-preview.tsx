import { ArrowLeft } from 'lucide-react'
import { ButtonLink } from '@/components/ui/button'
import { Container } from '@/components/ui/layout'

const titles = { login: 'Log in', signup: 'Create an account', missing: 'Page unavailable' }

export default function AccountPreview({ mode }: { mode: keyof typeof titles }) {
  return (
    <Container className="account-preview">
      <div className="card">
        <h1>{titles[mode]}</h1>
        <p>{mode === 'missing'
          ? 'Return to ORVIA to continue exploring.'
          : 'Account access will be available when authentication is implemented.'}</p>
        <ButtonLink variant="secondary" to="/"><ArrowLeft aria-hidden="true" /> Home</ButtonLink>
      </div>
    </Container>
  )
}
