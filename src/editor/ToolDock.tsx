import { Circle, Cursor, Hand, ImageSquare, LineSegment, PaintBrush, Rectangle, TextT, Triangle } from '@phosphor-icons/react'
import type { Tool } from '../store'

const tools: { id: Tool; label: string; icon: React.ReactNode; shortcut?: string }[] = [
  { id: 'select', label: 'Select', icon: <Cursor size={18}/>, shortcut: 'V' },
  { id: 'hand', label: 'Hand', icon: <Hand size={18}/>, shortcut: 'H' },
  { id: 'square', label: 'Square', icon: <span className="dock-square-icon"/>, shortcut: 'S' },
  { id: 'rect', label: 'Rectangle', icon: <Rectangle size={18}/>, shortcut: 'R' },
  { id: 'ellipse', label: 'Ellipse', icon: <Circle size={18}/>, shortcut: 'O' },
  { id: 'triangle', label: 'Triangle', icon: <Triangle size={18}/>, shortcut: 'T' },
  { id: 'line', label: 'Line', icon: <LineSegment size={18}/>, shortcut: 'L' },
  { id: 'brush', label: 'Brush', icon: <PaintBrush size={18}/>, shortcut: 'B' },
  { id: 'text', label: 'Text', icon: <TextT size={18}/> },
  { id: 'image', label: 'Image', icon: <ImageSquare size={18}/> },
]

export function ToolDock({ active, onChange, onImage }: { active: Tool; onChange: (tool: Tool) => void; onImage: () => void }) {
  return <nav className="tool-dock" aria-label="Canvas tools">{tools.map((tool) => <button key={tool.id} className={active === tool.id ? 'dock-tool active' : 'dock-tool'} onClick={() => tool.id === 'image' ? onImage() : onChange(tool.id)} aria-label={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`} title={`${tool.label}${tool.shortcut ? ` · ${tool.shortcut}` : ''}`}>{tool.icon}</button>)}</nav>
}
