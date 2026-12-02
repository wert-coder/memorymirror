/** Core domain types for MemoryMirror. */

export type MemoryType = 'conversation' | 'note' | 'observation'

export interface Person {
  id: string
  name: string
  relationship: string
  notes: string
  /** Gentle conversation starters, shown when this face is recognized. */
  prompts?: string[]
  /** When the person agreed that their face may be remembered here. */
  consentAt?: number
  /** Optional avatar data URL. Face enrollment thumbnails are stored separately. */
  avatar?: string
  lastSeenAt: number
  encounterCount: number
  createdAt: number
  updatedAt: number
  /** Included in the optional demo library so it can be cleared again. */
  isDemo?: boolean
}

/** One enrolled view of a person's face. People can have several. */
export interface FaceSample {
  id: string
  personId: string
  /** SFace embedding, stored as number[] for IndexedDB friendliness. */
  embedding: number[]
  /** Preprocessing version used to build the embedding. Older samples are refreshed from the thumbnail. */
  embeddingVersion?: number
  /** 112×112 JPEG data URL of the aligned crop. */
  thumbnail: string
  createdAt: number
}

export interface MemoryHighlight {
  text: string
}

export interface Memory {
  id: string
  /** Everyone who was part of this moment. */
  personIds: string[]
  /** The primary person, kept for older records and single-person views. */
  personId?: string
  type: MemoryType
  title: string
  summary: string
  /** Full transcript for conversation memories. */
  transcript?: string
  highlights: string[]
  followUps: string[]
  tags: string[]
  createdAt: number
  updatedAt: number
  /** Included in the optional demo library so it can be cleared again. */
  isDemo?: boolean
}

export interface AppSettings {
  id: 'app'
  onboarded: boolean
  recognitionThreshold: number
  createdAt: number
  updatedAt: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export type TrackStatus = 'unknown' | 'recognized' | 'enrolling'

/** A face being followed across video frames. */
export interface FaceTrack {
  id: number
  bbox: Rect
  score: number
  /** 5 alignment points in video pixel coordinates. */
  alignment: Point[]
  status: TrackStatus
  personId?: string
  personName?: string
  relationship?: string
  confidence?: number
  thumbnail?: string
  firstSeenAt: number
  lastSeenAt: number
  /** How long this face has been continuously visible. */
  stableMs: number
  dismissed: boolean
}

export interface FaceEngineStatus {
  detector: 'loading' | 'ready' | 'error'
  recognizer: 'loading' | 'ready' | 'error'
  detectorError?: string
  recognizerError?: string
  fps: number
}

export interface ExtractedMemory {
  title: string
  summary: string
  highlights: string[]
  followUps: string[]
  tags: string[]
}

export interface HealthResponse {
  ok: boolean
  ai: boolean
  sttModel: string
  llmModel: string
}

export type TabId = 'mirror' | 'timeline' | 'people' | 'settings'
