import type { Paint } from '../types'

export function PaintDefinition({ id, paint }: { id: string; paint: Paint }) {
  if (paint.kind === 'solid') return null
  const stops = paint.stops || []
  if (paint.kind === 'radial') return <radialGradient id={id} cx={paint.centerX ?? .5} cy={paint.centerY ?? .5} r="72%">{stops.map((stop, index) => <stop key={`${stop.offset}-${index}`} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity ?? 1}/>)}</radialGradient>
  const radians = ((paint.angle ?? 90) - 90) * Math.PI / 180; const x = Math.cos(radians); const y = Math.sin(radians)
  return <linearGradient id={id} x1={`${50 - x * 50}%`} y1={`${50 - y * 50}%`} x2={`${50 + x * 50}%`} y2={`${50 + y * 50}%`}>{stops.map((stop, index) => <stop key={`${stop.offset}-${index}`} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity ?? 1}/>)}</linearGradient>
}

export const paintValue = (paint: Paint, id: string) => paint.kind === 'solid' ? paint.color || 'transparent' : `url(#${id})`
