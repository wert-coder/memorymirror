import { SFACE_REFERENCE_POINTS } from '@/lib/constants'
import type { Point } from '@/types'

export interface SimilarityTransform {
  a: number
  b: number
  tx: number
  ty: number
}

/**
 * Solve the 2D similarity transform
 *   x' = a·x − b·y + tx
 *   y' = b·x + a·y + ty
 * from source points to the SFace 112×112 reference template.
 *
 * This is an unweighted least-squares fit, which is exactly what face
 * alignment needs: uniform scale, rotation, and translation.
 */
export function estimateSimilarityTransform(
  src: Point[],
  dst: readonly (readonly [number, number])[] = SFACE_REFERENCE_POINTS,
): SimilarityTransform | null {
  if (src.length < 3 || src.length !== dst.length) return null

  // Normal equations for the 4 unknowns [a, b, tx, ty].
  const ata = Array.from({ length: 4 }, () => [0, 0, 0, 0])
  const atb = [0, 0, 0, 0]

  for (let i = 0; i < src.length; i++) {
    const { x, y } = src[i]
    const [u, v] = dst[i]
    const rows = [
      { row: [x, -y, 1, 0], value: u },
      { row: [y, x, 0, 1], value: v },
    ]
    for (const { row, value } of rows) {
      for (let r = 0; r < 4; r++) {
        atb[r] += row[r] * value
        for (let c = 0; c < 4; c++) {
          ata[r][c] += row[r] * row[c]
        }
      }
    }
  }

  const solution = solve4x4(ata, atb)
  if (!solution) return null
  const [a, b, tx, ty] = solution
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.hypot(a, b) < 1e-4) {
    return null
  }
  return { a, b, tx, ty }
}

function solve4x4(matrix: number[][], vector: number[]): number[] | null {
  const m = matrix.map((row, i) => [...row, vector[i]])

  for (let col = 0; col < 4; col++) {
    let pivot = col
    for (let row = col + 1; row < 4; row++) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row
    }
    if (Math.abs(m[pivot][col]) < 1e-10) return null
    if (pivot !== col) {
      const tmp = m[pivot]
      m[pivot] = m[col]
      m[col] = tmp
    }

    const divisor = m[col][col]
    for (let c = col; c <= 4; c++) m[col][c] /= divisor

    for (let row = 0; row < 4; row++) {
      if (row === col) continue
      const factor = m[row][col]
      if (factor === 0) continue
      for (let c = col; c <= 4; c++) m[row][c] -= factor * m[col][c]
    }
  }

  return [m[0][4], m[1][4], m[2][4], m[3][4]]
}

export interface AlignedFace {
  imageData: ImageData
  thumbnail: string
}

/**
 * Warps the source video around the detected face into SFace's canonical
 * 112×112 frame. Alignment is what makes recognition reliable across poses.
 */
export function extractAlignedFace(
  video: HTMLVideoElement,
  points: Point[],
  size: number,
): AlignedFace | null {
  const transform = estimateSimilarityTransform(points)
  if (!transform) return null

  try {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.setTransform(
      transform.a,
      transform.b,
      -transform.b,
      transform.a,
      transform.tx,
      transform.ty,
    )
    ctx.drawImage(video, 0, 0)

    // Reset so getImageData and toDataURL use the normal coordinate space.
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const imageData = ctx.getImageData(0, 0, size, size)
    const thumbnail = canvas.toDataURL('image/jpeg', 0.82)
    return { imageData, thumbnail }
  } catch (error) {
    console.warn('[face] alignment failed', error)
    return null
  }
}
