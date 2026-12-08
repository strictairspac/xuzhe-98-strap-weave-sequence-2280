import { normalizeRods } from './pattern'

/** 同一版本、同一花稿、同一批输入且可签发样带相同时，视为同一批样带的重跑。 */
export function batchKey(version: number, pattern: string | number | undefined, inputs: string[], signableIds: string[]) {
  const inputIds = inputs.map(value => value.split(' · ')[1] || value).sort()
  return [version, normalizeRods(pattern)?.join(' ') ?? String(pattern ?? ''), inputIds.join(','), [...signableIds].sort().join(',')].join('|')
}
