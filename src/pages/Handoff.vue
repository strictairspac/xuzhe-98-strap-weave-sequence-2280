<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { batchKey } from '../core/vouchers'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const currentKey = computed(() => {
  if (!run.value) return ''
  const signable = run.value.result.findings.filter(finding => finding.kind === 'ok').map(finding => finding.id)
  return batchKey(run.value.version, run.value.parameters.pattern, run.value.inputs, signable)
})
const voucher = computed(() => signed.value ?? app.state.handoffs.find(item => item.batchKey === currentKey.value))
const affected = computed(() => app.state.handoffs.filter(item => item.affected))
const stopped = computed(() => Boolean(voucher.value?.affected && voucher.value.decision === 'stop'))
const pendingBrief = computed(() => affected.value.filter(item => item.decision === 'pending').length)
const signableCount = computed(() => run.value?.result.findings.filter(finding => finding.kind === 'ok').length ?? 0)
const heldFindings = computed(() => run.value?.result.findings.filter(finding => finding.kind !== 'ok') ?? [])
const pendingItems = computed(() => {
  if (!run.value || !voucher.value) return []
  const signable = new Set(voucher.value.items)
  return run.value.result.findings.filter(finding => !signable.has(finding.id))
})
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function decide(id: string, decision: 'continue' | 'stop') {
  error.value = workspace.decide(id, decision)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <section v-if="affected.length" class="panel affected-panel">
      <div class="actions"><h2>改版影响的旧凭证</h2><StatusPill :tone="pendingBrief ? 'warn' : 'neutral'">{{ pendingBrief }} 份待定夺 / {{ affected.length }} 份受影响</StatusPill></div>
      <p>旧凭证保留原稿依据。正在补投的返样台已自动停下；其余由复核员决定是否续用。</p>
      <ul class="voucher-list">
        <li v-for="item in affected" :key="item.id">
          <div><strong>第 {{ item.version }} 版 · {{ item.pattern }}</strong>
            <p>{{ item.note }}</p><small>{{ rowTime(item.at) }}</small></div>
          <div class="actions">
            <StatusPill :tone="item.decision === 'continue' ? 'good' : item.decision === 'stop' ? 'warn' : 'neutral'">
              {{ item.decision === 'continue' ? '续用' : item.decision === 'stop' ? '已停' : '待定夺' }}
            </StatusPill>
            <AppButton class="small-button" :disabled="app.state.role !== 'reviewer' || item.decision === 'continue'" @click="decide(item.runId, 'continue')">续用旧凭证</AppButton>
            <AppButton class="small-button" :disabled="app.state.role !== 'reviewer' || item.decision === 'stop'" @click="decide(item.runId, 'stop')">停用返样台</AppButton>
            <AppButton class="small-button" :disabled="app.state.role === 'reader'" @click="exportHandoff(app.state.runs.find(row => row.id === item.runId), item)">导出</AppButton>
          </div>
        </li>
      </ul>
    </section>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
            <StatusPill :tone="row.voided ? 'warn' : 'neutral'">{{ row.voided ? '旧稿作废' : '第 ' + row.version + ' 版' }}</StatusPill>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="voucher ? 'good' : 'neutral'">{{ voucher ? (stopped ? '改版已停' : '已签发') : '待签发' }}</StatusPill>
            <StatusPill v-if="voucher" tone="neutral">第 {{ voucher.version }} 版花稿</StatusPill></div>
          <p v-if="voucher" class="signed-note">{{ voucher.note }}<br /><small>{{ rowTime(voucher.at) }} · {{ voucher.pattern }}</small></p>
          <p v-if="!signed && voucher" class="hint">这批样带已在 {{ rowTime(voucher.at) }} 签发，沿用原凭证，不重复出单。</p>
          <p v-if="stopped" class="feedback" role="alert">改版落在补投位，这份旧凭证对应的返样台已停。要续用请在上方「改版影响的旧凭证」中定夺，或按新稿复核后另签发。</p>
          <label v-if="!voucher && !run.voided" class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!voucher && !run.voided" primary :disabled="app.state.role !== 'reviewer' || !signableCount" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!voucher || app.state.role === 'reader'" @click="exportHandoff(run, voucher)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="run.voided" class="feedback" role="alert">这份演算依据旧稿，判定已作废，不能签发。</p>
          <p v-if="voucher && voucher.affected" class="hint">这份凭证沿用原稿依据，是否续用由复核员在上方定夺。</p>
          <p v-if="!voucher && !run.voided && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
          <p v-if="!voucher && !run.voided && !signableCount" class="feedback">本轮没有可签发的样带，全部停在待复查，请复核后再签发。</p>
          <p v-if="!voucher && !run.voided && heldFindings.length" class="hint">停在待复查、不进入凭证的样带：{{ heldFindings.map(item => item.title + ' · ' + item.value).join('；') }}</p>
          <p v-if="voucher && pendingItems.length" class="hint">停在待复查的样带（不进入凭证）：{{ pendingItems.map(item => item.title + ' · ' + item.value).join('；') }}</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
