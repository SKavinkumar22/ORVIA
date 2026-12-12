import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { IconButton } from '@/components/ui/button'

export function SpaceBackground({ cinematic = false }: { cinematic?: boolean }) {
  const [userPaused, setUserPaused] = useState(false)
  const [hidden, setHidden] = useState(() => document.hidden)
  const reducedMotion = useReducedMotion()
  const paused = userPaused || hidden || Boolean(reducedMotion)

  useEffect(() => {
    const update = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  return (
    <>
      <div className="space-background" data-paused={paused} aria-hidden="true" inert>
        {cinematic && <div className="space-stars" />}
      </div>
      {cinematic && !reducedMotion && (
        <div className="background-control">
          <IconButton label={userPaused ? 'Resume background motion' : 'Pause background motion'}
            onClick={() => setUserPaused((current) => !current)}>
            {userPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </IconButton>
        </div>
      )}
    </>
  )
}
