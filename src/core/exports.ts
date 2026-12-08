import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'

export function exportHandoff(run: Snapshot | undefined, handoff?: Handoff) {
  if (!handoff) return
  const text = JSON.stringify({
    workspace: meta.title,
    花稿版本: '第 ' + handoff.version + ' 版花稿',
    pattern: handoff.pattern,
    run: run ?? null,
    handoff,
  }, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-v' + handoff.version + '-' + handoff.runId.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
