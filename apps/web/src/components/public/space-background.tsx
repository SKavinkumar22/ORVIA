import { Component, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Pause, Play } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { IconButton } from '@/components/ui/button'

export type SceneProps = { paused: boolean; maxDpr: number }

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function OptionalScene({ scene: Scene, paused }: { scene: ComponentType<SceneProps>; paused: boolean }) {
  const [supported] = useState(() => typeof window.WebGL2RenderingContext !== 'undefined')
  const [lost, setLost] = useState(false)
  const slot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = slot.current
    const loseContext = () => setLost(true)
    element?.addEventListener('webglcontextlost', loseContext, true)
    return () => element?.removeEventListener('webglcontextlost', loseContext, true)
  }, [])

  if (!supported || lost) return null

  return (
    <div className="scene-slot" ref={slot}>
      <SceneBoundary><Suspense fallback={null}><Scene paused={paused} maxDpr={1.5} /></Suspense></SceneBoundary>
    </div>
  )
}

export function SpaceBackground({ cinematic = false, scene }: {
  cinematic?: boolean
  scene?: ComponentType<SceneProps>
}) {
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
        {cinematic && scene && <OptionalScene scene={scene} paused={paused} />}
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
