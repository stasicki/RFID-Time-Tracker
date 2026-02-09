export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return ''

  const sec = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60

  const parts = []
  if (h > 0) parts.push(`${h}h`)
  if (m > 0 || h > 0) parts.push(`${m}m`)
  parts.push(`${s}s`)

  return parts.join(' ')
}

export default formatDuration
