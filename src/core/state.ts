import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { DEFAULT_PATTERN_RODS, normalizeRods, reviseRods } from './pattern'
import { batchKey } from './vouchers'
import type { Handoff, Item, Parameters, PatternVersion, Role, Snapshot, State, VoucherDecision } from './types'

function seedRuns(base: State): { runs: Snapshot[]; handoffs: Handoff[] } {
  const parameters: Parameters = { pattern: base.pattern.rods, mismatchBudget: 1, allowMissing: '尝试定位单个缺投' }
  const pick = (ids: string[]) => base.items.filter(item => ids.includes(item.id))
  const run = (id: string, ids: string[]): Snapshot => ({
    id, at: '2026-12-07T00:50:00.000Z', scenario: '试样校位', parameters: { ...parameters },
    inputs: pick(ids).map(item => item.name + ' · ' + item.id),
    result: evaluate(pick(ids), parameters), version: base.pattern.version, voided: false,
  })
  return {
    runs: [run('S1', ['W1', 'W3']), run('S2', ['W2', 'W4', 'W5'])],
    handoffs: [{
      id: 'H1', runId: 'S1', at: '2026-12-07T01:10:00.000Z',
      note: '两段已下机；砂金·短一投的补投落在原稿第 4 投，应补 3 号杆。',
      version: base.pattern.version, pattern: base.pattern.rods,
      items: ['W1', 'W3'], pending: [], decision: 'pending',
    }],
  }
}

function initialState(): State {
  const base: State = {
    items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator',
    pattern: { version: 1, rods: DEFAULT_PATTERN_RODS, at: new Date().toISOString(), note: '初始花稿' },
    patternHistory: [],
  }
  return { ...base, ...seedRuns(base) }
}

function heldIds(findings: { kind?: string; id: string }[]) {
  return findings.filter(finding => finding.kind !== 'ok').map(finding => finding.id)
}

function patternPosition(phase: number, step: number, length: number) {
  return ((step - 1 + phase) % length) + 1
}

/** 补投位置是否就是本次改版的投位：只有这种旧凭证需要自动停下返样台。 */
function supplementAtPick(handoff: Handoff, runs: Snapshot[], pick: number) {
  const run = runs.find(row => row.id === handoff.runId)
  const pattern = normalizeRods(handoff.pattern)
  if (!run || !pattern) return false
  return run.result.findings.some(finding =>
    handoff.items.includes(finding.id)
    && finding.phase !== undefined
    && finding.missingStep !== undefined
    && patternPosition(finding.phase, finding.missingStep, pattern.length) === pick)
}

export function createWorkspace() {
  let current: State = readState() ?? initialState()
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },

    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },

    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },

    revise(pick: number, rod: number, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后改版花稿。'
      if (!note.trim()) return '请填写改版说明。'
      const revised = reviseRods(current.pattern.rods, pick, rod)
      if (revised.error) return revised.error
      if (normalizeRods(revised.rods)?.join(' ') === normalizeRods(current.pattern.rods)?.join(' ')) {
        return '花稿没有变化，无需改版。'
      }
      const at = new Date().toISOString()
      const pattern: PatternVersion = { version: current.pattern.version + 1, rods: revised.rods, at, note: note.trim() }
      const runs = current.runs.map(run => run.version === current.pattern.version && !run.voided ? { ...run, voided: true } : run)
      const handoffs = current.handoffs.map(handoff => {
        if (handoff.version !== current.pattern.version) return handoff
        const stop = supplementAtPick(handoff, runs, pick)
        return { ...handoff, affected: true, decision: stop ? 'stop' as VoucherDecision : handoff.decision, decisionAt: stop ? at : handoff.decisionAt }
      })
      return commit({
        ...current,
        pattern,
        patternHistory: [...current.patternHistory, current.pattern],
        runs,
        handoffs,
      })
    },

    decide(runId: string, decision: 'continue' | 'stop') {
      if (current.role !== 'reviewer') return '请切换到复核员后再定夺旧凭证。'
      const target = current.handoffs.find(handoff => handoff.runId === runId)
      if (!target) return '这份凭证已经不存在。'
      if (!target.affected) return '这份凭证不涉及当前改版，无需重新定夺。'
      return commit({
        ...current,
        handoffs: current.handoffs.map(handoff =>
          handoff.runId === runId ? { ...handoff, decision, decisionAt: new Date().toISOString() } : handoff),
      })
    },

    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters, pattern: current.pattern.rods },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, { ...parameters, pattern: current.pattern.rods }),
          version: current.pattern.version,
          voided: false,
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },

    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (run.voided || run.version !== current.pattern.version) {
        return '这份演算依据旧稿，判定已作废；请按当前新稿重新演算。'
      }
      const signable = run.result.findings.filter(finding => finding.kind === 'ok')
      if (!signable.length) return '本轮没有可签发的样带，全部停在待复查。'
      const key = batchKey(run.version, String(run.parameters.pattern ?? current.pattern.rods), run.inputs, signable.map(finding => finding.id))
      const existing = current.handoffs.find(handoff => handoff.batchKey === key)
      if (existing) return `第 ${run.version} 版花稿的这批样带已经签发，沿用原凭证即可。`
      const handoff: Handoff = {
        id: crypto.randomUUID(),
        runId,
        at: new Date().toISOString(),
        note: note.trim(),
        version: run.version,
        pattern: String(run.parameters.pattern ?? current.pattern.rods),
        items: signable.map(finding => finding.id),
        pending: heldIds(run.result.findings),
        decision: 'pending',
        batchKey: key,
      }
      return commit({ ...current, handoffs: [handoff, ...current.handoffs] })
    },
  }
}

export const workspace = createWorkspace()
