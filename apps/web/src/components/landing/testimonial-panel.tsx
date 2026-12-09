import { EmptyState } from '@/components/ui/primitives'

export function TestimonialPanel({ quotes = [] }: {
  quotes?: readonly { text: string; attribution: string }[]
}) {
  if (!quotes.length) {
    return <EmptyState title="No testimonials yet">Passenger stories will appear here when genuine testimonials are available.</EmptyState>
  }

  return (
    <div className="testimonial-grid">
      {quotes.map(({ text, attribution }) => (
        <figure key={attribution + text}>
          <blockquote><p>{text}</p></blockquote>
          <figcaption>{attribution}</figcaption>
        </figure>
      ))}
    </div>
  )
}
