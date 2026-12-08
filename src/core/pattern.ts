export const DEFAULT_PATTERN_RODS = '1 2 4 3 2 4'

export function normalizeRods(raw: string | number | undefined, max = 12): number[] | undefined {
  const tokens = String(raw ?? '').trim().split(/[\s,，、]+/).filter(Boolean)
  if (!tokens.length) return undefined
  if (!tokens.every(rod => /^[1-8]$/.test(rod))) return undefined
  const rods = tokens.map(Number)
  if (rods.length < 2 || rods.length > max) return undefined
  if (new Set(rods).size < 2) return undefined
  return rods
}

export function patternOf(raw: string | number | undefined): number[] {
  return normalizeRods(raw) ?? []
}

export function patternPosition(phase: number, step: number, length: number): number {
  return ((step - 1 + phase) % length) + 1
}

export function reviseRods(current: string, pick: number, rod: number): { rods: string; error: string } {
  const rods = normalizeRods(current)
  if (!rods) return { rods: '', error: '当前花稿循环无效，无法改版。' }
  if (!Number.isInteger(pick) || pick < 1 || pick > rods.length) {
    return { rods: '', error: `改版投位应在 1 至 ${rods.length} 投之间。` }
  }
  if (!Number.isInteger(rod) || rod < 1 || rod > 8) return { rods: '', error: '新杆位应为 1 至 8 号杆。' }
  if (rods[pick - 1] === rod) return { rods: '', error: `第 ${pick} 投原本就是 ${rod} 号杆，改版内容没有变化。` }
  const next = rods.slice()
  next[pick - 1] = rod
  if (new Set(next).size < 2) return { rods: '', error: '改版后花稿仍需包含至少两个不同杆位。' }
  return { rods: next.join(' '), error: '' }
}
