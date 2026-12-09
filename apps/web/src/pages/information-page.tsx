import { ArrowLeft } from 'lucide-react'
import { ButtonLink } from '@/components/ui/button'
import { Container } from '@/components/ui/layout'

const information = {
  privacy: {
    title: 'Privacy',
    text: 'The public preview does not ask for account credentials, payment details or passenger records. A privacy notice for account features will be provided when those features become available.',
  },
  terms: {
    title: 'Terms',
    text: 'ORVIA is a fictional travel simulation and portfolio project. Destinations, cabins and services are concepts for exploration. This preview offers no travel contract or reservation.',
  },
  cancellations: {
    title: 'Cancellations & refunds',
    text: 'There are no active reservations or payments in this preview. Cancellation, rescheduling and refund workflows are planned for the simulation.',
  },
}

export default function InformationPage({ topic }: { topic: keyof typeof information }) {
  const { title, text } = information[topic]
  return (
    <Container className="account-preview">
      <div className="card">
        <h1>{title}</h1>
        <p>{text}</p>
        <ButtonLink variant="secondary" to="/"><ArrowLeft aria-hidden="true" /> Home</ButtonLink>
      </div>
    </Container>
  )
}
