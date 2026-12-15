import { useEffect, useRef, useState } from 'react'

type CameraProps = {
  onDecoded: (reference: string) => void
  onClose: () => void
  onError: (message: string) => void
}

const boardingPattern = /^ORV-BP-[A-F0-9]{24}$/

export function BoardingCamera({
  onDecoded,
  onClose,
  onError,
}: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState(
    'Waiting for camera permission...',
  )

  useEffect(() => {
    let active = true
    let stream: MediaStream | undefined
    let frame = 0
    let lastScan = 0

    const video = videoRef.current

    function stop() {
      active = false
      window.cancelAnimationFrame(frame)

      stream?.getTracks().forEach(track => track.stop())

      if (video) {
        video.pause()
        video.srcObject = null
      }
    }

    function fail(message: string) {
      if (!active) return
      stop()
      onError(message)
    }

    function closeWhenHidden() {
      if (document.visibilityState === 'hidden') {
        stop()
        onClose()
      }
    }

    function closeOnPageHide() {
      stop()
      onClose()
    }

    document.addEventListener(
      'visibilitychange',
      closeWhenHidden,
    )

    window.addEventListener('pagehide', closeOnPageHide)

    async function start() {
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        !video
      ) {
        fail(
          'Camera access is unavailable. Use HTTPS or localhost, or upload a QR image.',
        )
        return
      }

      try {
        const { default: jsQR } = await import('jsqr')

        if (!active) return

        const acquired =
          await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          })

        if (!active) {
          acquired.getTracks().forEach(track => track.stop())
          return
        }

        stream = acquired

        stream.getVideoTracks().forEach(track => {
          track.addEventListener('ended', () => {
            fail('Camera disconnected. Try again or upload an image.')
          })
        })

        video.srcObject = stream
        await video.play()

        if (!active) return

        const canvas = document.createElement('canvas')

        const context = canvas.getContext('2d', {
          willReadFrequently: true,
        })

        if (!context) {
          fail('Camera image processing is unavailable.')
          return
        }

        setStatus('Position the ORVIA QR code inside the camera view.')

        function scan(time: number) {
          if (!active || !video || !context) return

          try {
            if (
              time - lastScan >= 200 &&
              video.readyState >= 2 &&
              video.videoWidth > 0 &&
              video.videoHeight > 0
            ) {
              lastScan = time

              const scale = Math.min(
                1,
                960 / Math.max(
                  video.videoWidth,
                  video.videoHeight,
                ),
              )

              canvas.width = Math.max(
                1,
                Math.round(video.videoWidth * scale),
              )

              canvas.height = Math.max(
                1,
                Math.round(video.videoHeight * scale),
              )

              context.drawImage(
                video,
                0,
                0,
                canvas.width,
                canvas.height,
              )

              const pixels = context.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              )

              const result = jsQR(
                pixels.data,
                pixels.width,
                pixels.height,
                { inversionAttempts: 'attemptBoth' },
              )

              if (result && boardingPattern.test(result.data)) {
                stop()
                onDecoded(result.data)
                return
              }

              if (result) {
                setStatus(
                  'Not an ORVIA boarding QR. Scan a valid credential.',
                )
              }
            }

            frame = window.requestAnimationFrame(scan)
          } catch {
            fail('Camera scanning failed. Try uploading the QR image.')
          }
        }

        frame = window.requestAnimationFrame(scan)
      } catch (error) {
        if (!active) return

        const denied =
          error instanceof DOMException &&
          error.name === 'NotAllowedError'

        fail(
          denied
            ? 'Camera permission denied. Allow access or upload a QR image.'
            : 'Unable to open the camera. Check device availability or upload an image.',
        )
      }
    }

    void start()

    return () => {
      document.removeEventListener(
        'visibilitychange',
        closeWhenHidden,
      )

      window.removeEventListener(
        'pagehide',
        closeOnPageHide,
      )

      stop()
    }
  }, [onDecoded, onClose, onError])

  return (
    <section
      className="dp-camera"
      aria-label="Live boarding QR scanner"
    >
      <div className="dp-camera-preview">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Live camera preview"
        />
        <span
          className="dp-camera-guide"
          aria-hidden="true"
        />
      </div>

      <p role="status">{status}</p>

      <small>
        Camera frames are processed locally.
        Detection does not record boarding.
      </small>

      <button type="button" onClick={onClose}>
        Stop camera
      </button>
    </section>
  )
}