import type { Rect } from '@/types'

export function iou(a: Rect, b: Rect): number {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.width, b.x + b.width)
  const y2 = Math.min(a.y + a.height, b.y + b.height)
  const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  if (intersection === 0) return 0
  const union = a.width * a.height + b.width * b.height - intersection
  return union > 0 ? intersection / union : 0
}

export function centerDistance(a: Rect, b: Rect): number {
  const ax = a.x + a.width / 2
  const ay = a.y + a.height / 2
  const bx = b.x + b.width / 2
  const by = b.y + b.height / 2
  return Math.hypot(ax - bx, ay - by)
}

/** Same face if boxes overlap or their centers are very close between frames. */
export function isSameFace(a: Rect, b: Rect): boolean {
  if (iou(a, b) > 0.25) return true
  const scale = Math.max(a.width, a.height, b.width, b.height)
  return centerDistance(a, b) < scale * 0.35
}
