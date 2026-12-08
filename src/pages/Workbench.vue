<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const run = computed(() => app.state.runs[0])
const pattern = computed(() => app.state.pattern)
const patternLength = computed(() => pattern.value.rods.split(/\s+/).filter(Boolean).length)
const revisePick = ref<number | string>(4)
const reviseRod = ref<string>('3')
const reviseNote = ref('')
const reviseError = ref('')
const reviseDone = ref('')
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
function revise() {
  reviseDone.value = ''
  reviseError.value = workspace.revise(Number(revisePick.value), Number(reviseRod.value), reviseNote.value)
  if (!reviseError.value) {
    reviseDone.value = `已切换到第 ${app.state.pattern.version} 版花稿，旧稿判定作废，请按新稿重新复核。`
    reviseNote.value = ''
  }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。">
      <StatusPill tone="neutral">第 {{ pattern.version }} 版花稿 · {{ pattern.rods }}</StatusPill>
    </SectionHead>
    <div class="work-grid">
      <div class="result-stack">
        <section class="panel revision-panel">
          <div class="actions"><h2>花稿改版</h2><StatusPill tone="neutral">第 {{ pattern.version }} 版</StatusPill></div>
          <p>当前循环 {{ pattern.rods }}<small v-if="pattern.note"> · {{ pattern.note }}</small></p>
          <div class="form-grid compact">
            <label class="field"><span>改版投位</span>
              <input v-model="revisePick" type="number" min="1" :max="patternLength" step="1" :disabled="app.state.role !== 'reviewer'" />
            </label>
            <label class="field"><span>新杆位</span>
              <select v-model="reviseRod" :disabled="app.state.role !== 'reviewer'">
                <option v-for="rod in 8" :key="rod" :value="String(rod)">{{ rod }} 号杆</option>
              </select>
            </label>
          </div>
          <label class="field"><span>改版说明</span>
            <input v-model="reviseNote" :disabled="app.state.role !== 'reviewer'" placeholder="例如：第 4 投由 3 号杆改为 2 号杆" />
          </label>
          <div class="actions action-row">
            <AppButton primary :disabled="app.state.role !== 'reviewer'" @click="revise">切换花稿版本</AppButton>
          </div>
          <p v-if="app.state.role !== 'reviewer'" class="feedback">请切换到复核员改版花稿。</p>
          <p v-if="reviseError" class="feedback" role="alert">{{ reviseError }}</p>
          <p v-if="reviseDone" class="feedback success" role="status">{{ reviseDone }}</p>
          <details v-if="app.state.patternHistory.length" class="revision-history">
            <summary>旧版花稿（{{ app.state.patternHistory.length }}）</summary>
            <ul class="inline-list">
              <li v-for="old in app.state.patternHistory" :key="old.version">
                第 {{ old.version }} 版 · {{ old.rods }} · {{ old.note }}<small>（{{ rowTime(old.at) }}）</small>
              </li>
            </ul>
          </details>
        </section>
        <form class="panel" novalidate @submit.prevent="submit">
          <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
          <div class="form-grid compact">
            <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
              @change="values[field.key] = $event" />
          </div>
          <fieldset class="checklist"><legend>输入记录</legend>
            <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
          </fieldset>
          <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
            <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
            <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </form>
      </div>
      <div class="result-stack">
        <section v-if="run?.voided" class="panel stale-panel">
          <div class="actions"><h2>旧稿演算已作废</h2><StatusPill tone="warn">第 {{ run.version }} 版</StatusPill></div>
          <p>这份结果依据第 {{ run.version }} 版花稿。改版后判定作废，仅作留档查看，不能签发。请按第 {{ pattern.version }} 版新稿重新复核。</p>
        </section>
        <ResultPanel v-if="run" :result="run.result" />
        <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
      </div>
    </div>
  </main>
</template>
