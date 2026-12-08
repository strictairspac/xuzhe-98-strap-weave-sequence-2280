import type { Handoff, Snapshot, State } from './types'
import { DEFAULT_PATTERN_RODS, normalizeRods } from './pattern'
import { meta } from './workspace'

const key = meta.slug + ':workspace:v1'

function stamp() {
  return new Date().toISOString()
}

function normalizeRuns(runs: Snapshot[], version: number): Snapshot[] {
  return runs.map(run => ({
    ...run,
    version: Number.isInteger(run.version) && run.version > 0 ? run.version : version,
    voided: Boolean(run.voided),
  }))
}

function normalizeHandoffs(handoffs: Handoff[], runs: Snapshot[], version: number, current: string): Handoff[] {
  return handoffs.flatMap(handoff => {
    const run = runs.find(row => row.id === handoff.runId)
    if (!run) return []
    return [{
      id: handoff.id || handoff.runId,
      runId: handoff.runId,
      at: handoff.at,
      note: handoff.note,
      version: Number.isInteger(handoff.version) && handoff.version > 0 ? handoff.version : run.version,
      pattern: handoff.pattern || String(run.parameters.pattern ?? current),
      items: Array.isArray(handoff.items) && handoff.items.length ? handoff.items : run.inputs.map(value => value.split(' · ')[1] || value),
      pending: Array.isArray(handoff.pending) ? handoff.pending : [],
      decision: handoff.decision === 'continue' || handoff.decision === 'stop' ? handoff.decision : 'pending',
      decisionAt: handoff.decisionAt,
      affected: Boolean(handoff.affected),
      batchKey: handoff.batchKey,
    } satisfies Handoff]
  })
}

export function readState(): State | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!raw || !Array.isArray(raw.items) || !Array.isArray(raw.runs) || !Array.isArray(raw.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(raw.role)) return
    const data = raw as State
    const storedRods = normalizeRods(data.pattern?.rods) ? String(data.pattern.rods) : undefined
    const runRods = normalizeRods(data.runs[0]?.parameters?.pattern) ? String(data.runs[0].parameters.pattern) : undefined
    const patternRods = storedRods ?? runRods ?? DEFAULT_PATTERN_RODS
    const version = Number.isInteger(data.pattern?.version) && data.pattern.version > 0 ? data.pattern.version : 1
    const runs = normalizeRuns(data.runs, version)
    return {
      ...data,
      pattern: { version, rods: patternRods, at: data.pattern?.at ?? stamp(), note: data.pattern?.note ?? '初始花稿' },
      patternHistory: Array.isArray(data.patternHistory) && data.patternHistory.length ? data.patternHistory : [],
      runs,
      handoffs: normalizeHandoffs(data.handoffs, runs, version, patternRods),
    }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
