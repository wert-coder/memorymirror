import { useCallback, useEffect, useRef, useState } from 'react'
import { CAMERA_ERRORS } from '@/lib/constants'

export type CameraPermission = 'idle' | 'requesting' | 'granted' | 'denied' | 'error'

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>
  videoElement: HTMLVideoElement | null
  setVideoElement: (element: HTMLVideoElement | null) => void
  stream: MediaStream | null
  error: string | null
  permission: CameraPermission
  facingMode: 'user' | 'environment'
  hasMultipleCameras: boolean
  start: () => Promise<void>
  stop: () => void
  retry: () => Promise<void>
  switchCamera: () => Promise<void>
}

export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [videoElement, setVideoElementState] = useState<HTMLVideoElement | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [permission, setPermission] = useState<CameraPermission>('idle')
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user')
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false)
  const startingRef = useRef(false)
  const autoStartedRef = useRef(false)

  const setVideoElement = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element
    setVideoElementState(element)
    if (element && streamRef.current && element.srcObject !== streamRef.current) {
      element.srcObject = streamRef.current
      element.muted = true
      element.playsInline = true
      void element.play().catch(() => undefined)
    }
  }, [])

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStream(null)
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startWith = useCallback(
    async (mode: 'user' | 'environment') => {
      if (startingRef.current) return
      startingRef.current = true
      setPermission('requesting')
      setError(null)
      stop()

      if (!navigator.mediaDevices?.getUserMedia) {
        setPermission('error')
        setError('This browser does not support camera access.')
        startingRef.current = false
        return
      }

      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
        })
        streamRef.current = media
        setStream(media)
        setPermission('granted')

        const video = videoRef.current
        if (video) {
          video.srcObject = media
          video.muted = true
          video.playsInline = true
          await video.play().catch(() => {
            // Autoplay can be blocked until the user taps; the stream is still live.
          })
        }

        try {
          const devices = await navigator.mediaDevices.enumerateDevices()
          setHasMultipleCameras(devices.filter((d) => d.kind === 'videoinput').length > 1)
        } catch {
          setHasMultipleCameras(false)
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : ''
        setPermission(name === 'NotAllowedError' ? 'denied' : 'error')
        setError(CAMERA_ERRORS[name] ?? 'Could not start the camera. Please try again.')
      } finally {
        startingRef.current = false
      }
    },
    [stop],
  )

  const start = useCallback(async () => startWith(facingMode), [facingMode, startWith])
  const retry = useCallback(async () => startWith(facingMode), [facingMode, startWith])

  const switchCamera = useCallback(async () => {
    const next = facingMode === 'user' ? 'environment' : 'user'
    setFacingMode(next)
    await startWith(next)
  }, [facingMode, startWith])

  // If permission was already granted, start silently once on mount.
  useEffect(() => {
    if (autoStartedRef.current) return
    autoStartedRef.current = true
    navigator.permissions
      ?.query({ name: 'camera' as PermissionName })
      .then((result) => {
        if (result.state === 'granted') void startWith('user')
      })
      .catch(() => undefined)
  }, [startWith])

  useEffect(() => stop, [stop])

  return {
    videoRef,
    videoElement,
    setVideoElement,
    stream,
    error,
    permission,
    facingMode,
    hasMultipleCameras,
    start,
    stop,
    retry,
    switchCamera,
  }
}
