export const APP_NAME = 'MemoryMirror'
export const APP_VERSION = __APP_VERSION__
export const BUILD_ID = __BUILD_ID__
export const APP_TAGLINE = 'Keep the people you love close.'

export const DB_NAME = 'memorymirror'
export const DB_VERSION = 1

export const NAV_TABS = [
  { id: 'mirror', label: 'Mirror' },
  { id: 'timeline', label: 'Moments' },
  { id: 'people', label: 'People' },
  { id: 'settings', label: 'Settings' },
] as const

export const DEFAULT_SETTINGS = {
  onboarded: false,
  recognitionThreshold: 0.5,
} as const

/**
 * Bump whenever SFace preprocessing or the model changes. Existing face
 * samples are re-embedded from their stored aligned thumbnails on next use.
 */
export const FACE_EMBEDDING_VERSION = 2

export const FACE_MODELS = {
  /** MediaPipe FaceLandmarker — 478 landmarks + face detection. Served locally. */
  LANDMARKER_URL: '/models/face_landmarker.task',
  MEDIAPIPE_WASM:
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm',
  /** OpenCV SFace (MobileFaceNet backbone, 128-d embeddings). Served locally. */
  SFACE_URL: '/models/sface.onnx',
  ORT_WASM_PATH: '/wasm/',
  INPUT_SIZE: 112,
  MAX_FACES: 4,
  DETECT_FPS: 12,
  RECOGNIZE_INTERVAL_MS: 1600,
  /** Unknown faces must be visible this long before we offer to enroll them. */
  ENROLL_STABLE_MS: 1800,
  ENROLL_MIN_FACE_WIDTH: 96,
  ENROLL_MIN_SCORE: 0.6,
  /** Avoid updating a person's last-seen time more than once per window. */
  LAST_SEEN_THROTTLE_MS: 5 * 60 * 1000,
  /** If the best two people are this close, treat the match as uncertain. */
  MIN_MARGIN: 0.035,
} as const

/** Reference 5-point template for SFace alignment (112×112, image coordinates). */
export const SFACE_REFERENCE_POINTS = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
] as const

export const RELATIONSHIPS = [
  'Family',
  'Partner',
  'Friend',
  'Neighbour',
  'Carer',
  'Doctor',
  'Colleague',
  'Other',
] as const

export const STT = {
  MAX_DURATION_MS: 5 * 60 * 1000,
  MODELS: {
    WHISPER: '@cf/openai/whisper-large-v3-turbo',
    LLAMA: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  },
} as const

export const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError:
    'Camera access was blocked. Allow it in your browser settings, then try again.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is already being used by another app.',
  OverconstrainedError: "This camera can't provide the requested video size.",
  SecurityError: 'Camera access needs HTTPS. Open the app on a secure connection.',
  AbortError: 'Camera access was interrupted. Please try again.',
}

export const MIC_ERRORS: Record<string, string> = {
  NotAllowedError:
    'Microphone access was blocked. Allow it in your browser settings, then try again.',
  NotFoundError: 'No microphone was found on this device.',
  NotReadableError: 'The microphone is already being used by another app.',
  SecurityError: 'Microphone access needs HTTPS.',
}

export const MEMORY_TYPE_LABELS = {
  conversation: 'Conversation',
  note: 'Note',
  observation: 'Moment',
} as const
