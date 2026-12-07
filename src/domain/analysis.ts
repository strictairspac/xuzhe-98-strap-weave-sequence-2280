import type { Finding, Item, Mark, Parameters, Result } from '../core/types'
import { defaultPattern } from './controls'

type Match = {phase: number; missing: number; skippedRod?: number; differences: {step: number; rod: number}[]}
function readRods(value: string | number | undefined) {
  const tokens = String(value ?? '').trim().split(/[\s,，、]+/)
  return tokens.every(rod => /^[1-8]$/.test(rod)) ? tokens.map(Number) : []
}

function compareSequence(pattern: number[], observed: number[], planned: number, short: boolean) {
  const trials: Match[] = []
  for (let phase = 0; phase < pattern.length; phase += 1) {
    const reference = Array.from({length: planned}, (_, index) => pattern[(index + phase) % pattern.length])
    const skips = short ? reference.map((_, index) => index) : [-1]
    for (const missing of skips) {
      const tapped = reference.map((rod, index) => ({rod, step: index + 1})).filter((_, index) => index !== missing)
      trials.push({
        phase, missing, skippedRod: reference[missing],
        differences: tapped.filter((expected, index) => observed[index] !== expected.rod),
      })
    }
  }
  const minErrors = Math.min(...trials.map(trial => trial.differences.length))
  return {minErrors, winners: trials.filter(trial => trial.differences.length === minErrors)}
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const pattern = readRods(parameters.pattern ?? defaultPattern)
  const usablePattern = pattern.length >= 2 && pattern.length <= 12 && new Set(pattern).size >= 2
  const askedBudget = Number(parameters.mismatchBudget)
  const errorBudget = Number.isFinite(askedBudget) ? Math.min(4, Math.max(0, Math.floor(askedBudget))) : 1
  const allowMissing = parameters.allowMissing !== '只检查原长样带'
  const marks: Mark[] = []
  let aligned = 0
  let shifted = 0
  let missing = 0
  let tied = 0

  const findings: Finding[] = items.map(item => {
    const warn = (value: string, detail: string): Finding => ({id: item.id, title: item.name, value, detail, tone: 'warn'})
    if (!usablePattern) return warn('复核花稿', '花稿需填 2 至 12 个介于 1 与 8 的杆号，并包含至少两个不同杆位。')
    const planned = Number(item.values.planned)
    const observed = readRods(item.values.observed)
    if (!Number.isInteger(planned) || planned < 2 || planned > 24 || !observed.length) {
      return warn('复核抄录', '投数须为 2 至 24 的整数，实录逐投填写 1 至 8 的杆号。')
    }
    const difference = planned - observed.length
    if (difference !== 0 && (difference !== 1 || !allowMissing)) {
      return warn('复核样段长度', `计划 ${planned} 投，实录 ${observed.length} 投，超出本轮可定位的段长差。`)
    }
    const {minErrors, winners} = compareSequence(pattern, observed, planned, difference === 1)
    marks.push({label: item.name, value: minErrors, limit: errorBudget, group: difference ? '有缺投' : '足长'})
    if (minErrors > errorBudget) return warn('错位超限', `即使按最接近的起点，仍有 ${minErrors} 投错位，超过本轮允许的 ${errorBudget} 投。`)
    if (winners.length > 1) {
      tied += 1
      const possible = [...new Set(winners.map(choice => choice.phase + 1))]
      return warn('相位或缺投点并列', `${winners.length} 种解释同为 ${minErrors} 投错位，起点候选为原稿第 ${possible.join('、')} 投。延长取样再对照。`)
    }

    const match = winners[0]
    aligned += 1
    if (match.phase) shifted += 1
    if (match.missing >= 0) missing += 1
    const next = (match.phase + planned) % pattern.length + 1
    const issues = match.differences.map(({step, rod}) => `样段第 ${step} 投应走 ${rod} 号杆`)
    const repair = match.missing >= 0 ? `缺投在计划第 ${match.missing + 1} 投，应补 ${match.skippedRod} 号杆。` : ''
    const restart = `样段从原稿第 ${match.phase + 1} 投开始，续织从原稿第 ${next} 投接入。`
    return {id: item.id, title: item.name,
      value: match.missing >= 0 ? '已定位缺投' : match.phase ? '已定位相移' : minErrors ? '已定位错投' : '原位合稿',
      detail: restart + repair + (issues.length ? issues.join('、') + '。' : ''), tone: minErrors || repair ? 'warn' : 'good'}
  })
  return {
    headline: items.length ? `${aligned} 段可定位，${items.length - aligned} 段需复查` : '请先登记样带计划投数和杆位',
    summary: usablePattern ? `循环稿使用 ${pattern.join(' · ')}。图中显示每段样带对齐后最少的错位数与本轮上限。` : '花稿杆位需要复查，当前无法对齐。',
    metrics: [
      {label: '起点偏移', value: `${shifted} 段`, detail: '已经判定且起点在花稿第二投或之后'},
      {label: '单缺投已定位', value: `${missing} 段`, detail: '计划投位和应补杆号均唯一'},
      {label: '候选并列', value: `${tied} 段`, detail: '样段较短或不同缺投点同样匹配'},
    ],
    findings,
    plot: {title: '对齐后最少错位', unit: '投', variant: 'bars', marks},
  }
}
