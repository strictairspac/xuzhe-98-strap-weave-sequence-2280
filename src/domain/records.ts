import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key: 'planned', label: '样带计划投数', type: 'number', unit: '投', min: 2, max: 24, step: 1},
  {key: 'observed', label: '逐投杆位（以空格隔开）', type: 'text'},
]
export const seedRecords: Item[] = [
  {id: 'W1', name: '青脊·原位带', group: '青脊窄带', values: {planned: 9, observed: '1 2 4 3 2 4 1 2 4'}, note: '从起花稿第一投开始。'},
  {id: 'W2', name: '青脊·重上机', group: '青脊窄带', values: {planned: 9, observed: '4 3 2 4 1 2 4 3 2'}, note: '重上机后首段看着向左移。'},
  {id: 'W3', name: '砂金·短一投', group: '砂金饰带', values: {planned: 9, observed: '1 2 4 2 4 1 2 4'}, note: '量段长度少一投，仍可看清边纹。'},
  {id: 'W4', name: '砂金·第三段', group: '砂金饰带', values: {planned: 8, observed: '2 4 1 2 4 3 2 4'}, note: '来自同一稿的续织区。'},
  {id: 'W5', name: '青脊·边线突柄', group: '青脊窄带', values: {planned: 8, observed: '1 2 4 4 2 4 1 2'}, note: '第四投边缘异常粗，暂按实物抄录。'},
  {id: 'W6', name: '砂金·角料', group: '砂金饰带', values: {planned: 2, observed: '2 4'}, note: '只留到两个可辨杆位。'},
  {id: 'W7', name: '青脊·断续样', group: '青脊窄带', values: {planned: 9, observed: '1 2 4 1 2 4 1'}, note: '长度疑少两投，先登记现场读数。'},
]
