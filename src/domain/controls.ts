import type { Field, Scenario } from '../core/types'
import { DEFAULT_PATTERN_RODS } from '../core/pattern'

export const controls: Field[] = [
  {key: 'mismatchBudget', label: '最多允许的错位', unit: '投', type: 'number', min: 0, max: 4, step: 1},
  {key: 'allowMissing', label: '缺投追查', type: 'select', options: ['尝试定位单个缺投', '只检查原长样带']},
]
export const defaultPattern = DEFAULT_PATTERN_RODS
export const scenarios: Scenario[] = [
  {name: '试样校位', description: '容许抄录有一投不同，尝试定位唯一的单缺投。', values: {mismatchBudget: 1, allowMissing: '尝试定位单个缺投'}},
  {name: '成品验收', description: '杆位须逐投一致，缺投仍可追查并转交补织。', values: {mismatchBudget: 0, allowMissing: '尝试定位单个缺投'}},
  {name: '整段验花', description: '只在实录段长等于计划投数时辨认循环起点。', values: {mismatchBudget: 1, allowMissing: '只检查原长样带'}},
]
