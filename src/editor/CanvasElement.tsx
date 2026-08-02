import type { ElementNode, MinifigDocument, Point } from '../types'
import { smoothPath } from '../elements'
import { buildBrowserScene } from './browser-utils'
import { buildTerminalScene } from './terminal-utils'
import { paintValue } from './PaintDefs'
import { routeConnector } from './connectors'
import { serializeImageFilters } from './image-utils'
import { processStroke } from './brush'

export function CanvasElement({ element, document, selected, onPointerDown }: { element: ElementNode; document: MinifigDocument; selected: boolean; onPointerDown: (event: React.PointerEvent<SVGElement>, element: ElementNode) => void }) {
  if (!element.visible) return null
  const stroke = element.stroke; const common = { opacity: element.opacity, 'data-element-id': element.id, onPointerDown: (event: React.PointerEvent<SVGElement>) => onPointerDown(event, element), className: selected ? 'canvas-element selected' : 'canvas-element' }
  const fillValue = element.fillEnabled === false ? 'none' : paintValue(element.fill, `fill-${element.id}`)
  if (element.type === 'connector') {
    const source = document.elements.find((item) => item.id === element.source.elementId)
    const target = document.elements.find((item) => item.id === element.target.elementId)
    if (!source || !target) return null
    const route = routeConnector({
      source: { element: source, anchor: element.source },
      target: { element: target, anchor: element.target },
      mode: element.mode,
      controlPoints: element.control ? [element.control] : undefined,
      obstacles: document.elements.filter((item) => item.type !== 'connector'),
    })
    return <g {...common}><path d={route.path} fill="none" stroke="#000000" strokeOpacity=".001" strokeWidth={Math.max(16, (stroke?.width || 1) + 12)} vectorEffect="non-scaling-stroke" pointerEvents="stroke"/><path d={route.path} fill="none" stroke={stroke?.color} strokeWidth={stroke?.width} strokeDasharray={element.dashed ? stroke?.dash || '8 8' : undefined} strokeLinecap={stroke?.linecap} markerEnd={element.arrowEnd ? 'url(#arrow)' : undefined} pointerEvents="none"/></g>
  }
  if (element.type === 'line' || element.type === 'path') {
    if (element.brush) {
      const processed = processStroke(element.points, element.brush)
      return <g {...common}><path d={processed.path} fill={stroke?.color || '#8de9c0'} pointerEvents="all"/></g>
    }
    const d = smoothPath(element.points, element.smoothing); return <g {...common}><path d={d} fill="none" stroke="#000000" strokeOpacity=".001" strokeWidth={Math.max(16, (stroke?.width || 1) + 12)} vectorEffect="non-scaling-stroke" pointerEvents="stroke"/><path d={d} fill="none" stroke={stroke?.color} strokeWidth={stroke?.width} strokeDasharray={element.dashed ? stroke?.dash || '8 8' : undefined} strokeLinecap={stroke?.linecap || 'round'} strokeLinejoin="round" markerStart={element.arrowStart ? 'url(#arrow-start)' : undefined} markerEnd={element.arrowEnd ? 'url(#arrow)' : undefined} pointerEvents="none"/></g>
  }
  const transform = `rotate(${element.rotation} ${element.x + element.width / 2} ${element.y + element.height / 2})`
  if (element.type === 'text') return <text {...common} transform={transform} x={element.align === 'center' ? element.x + element.width / 2 : element.align === 'right' ? element.x + element.width : element.x} y={element.y + element.fontSize} fill={fillValue} fontFamily={element.fontFamily} fontSize={element.fontSize} fontWeight={element.fontWeight} letterSpacing={element.letterSpacing} textAnchor={element.align === 'center' ? 'middle' : element.align === 'right' ? 'end' : 'start'}>{element.text}</text>
  if (element.type === 'image' || element.type === 'svg') {
    const preserveAspectRatio = element.fitMode === 'stretch' ? 'none' : element.fitMode === 'fill' ? 'xMidYMid slice' : 'xMidYMid meet'
    const imageFilter = element.filters ? serializeImageFilters(element.filters).cssFilter : undefined
    return <g transform={transform}><defs><clipPath id={`clip-${element.id}`}><rect x={element.x} y={element.y} width={element.width} height={element.height} rx={element.radius}/></clipPath></defs><image {...common} href={element.assetId} x={element.x} y={element.y} width={element.width} height={element.height} preserveAspectRatio={preserveAspectRatio} clipPath={`url(#clip-${element.id})`} filter={element.blur ? `url(#blur-${element.id})` : undefined} style={{ filter: imageFilter }}/>{stroke && <rect x={element.x} y={element.y} width={element.width} height={element.height} rx={element.radius} fill="none" stroke={stroke.color} strokeWidth={stroke.width} opacity={element.opacity} pointerEvents="none"/>}</g>
  }
  if (element.type === 'ellipse' || element.type === 'blur') return <ellipse {...common} transform={transform} cx={element.x + element.width / 2} cy={element.y + element.height / 2} rx={element.width / 2} ry={element.height / 2} fill={fillValue} stroke={stroke?.color} strokeWidth={stroke?.width} filter={element.blur ? `url(#blur-${element.id})` : undefined}/>
  if (element.type === 'triangle') { const points = `${element.x + element.width / 2},${element.y} ${element.x + element.width},${element.y + element.height} ${element.x},${element.y + element.height}`; return <polygon {...common} transform={transform} points={points} fill={fillValue} stroke={stroke?.color} strokeWidth={stroke?.width} filter={element.blur ? `url(#blur-${element.id})` : undefined}/> }
  if (element.type === 'browser') {
    const scene = buildBrowserScene(element)
    const clipId = `browser-clip-${element.id}`
    const urlClipId = `browser-url-${element.id}`
    const tabClipId = `browser-tab-${element.id}`
    const localTransform = `translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.width / 2} ${element.height / 2})`
    return <g {...common} transform={localTransform}>
      <defs>
        <clipPath id={clipId}><rect width={element.width} height={element.height} rx={element.radius}/></clipPath>
        {scene.url && <clipPath id={urlClipId}><rect x={scene.url.textX - 4} y={scene.url.rect.y} width={Math.max(0, scene.url.rect.x + scene.url.rect.width - scene.url.textX - 10)} height={scene.url.rect.height}/></clipPath>}
        {scene.tab && <clipPath id={tabClipId}><rect x={scene.tab.textX - 2} y={scene.tab.rect.y} width={scene.tab.textClipWidth} height={scene.tab.rect.height}/></clipPath>}
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width={element.width} height={element.height} fill={fillValue}/>
        <rect x={scene.chrome.x} y={scene.chrome.y} width={scene.chrome.width} height={scene.chrome.height} fill={scene.chromeFill}/>
        {scene.tab && <>
          <rect x={scene.tab.rect.x} y={scene.tab.rect.y} width={scene.tab.rect.width} height={scene.tab.rect.height} rx={scene.tab.rect.height / 2} fill={scene.tab.fill}/>
          <text clipPath={`url(#${tabClipId})`} x={scene.tab.textX} y={scene.tab.textY} fontFamily="Manrope" fontSize={scene.tab.fontSize} fill={scene.textColor}>{element.tabTitle}</text>
        </>}
        {scene.controls.map((dot, index) => <circle key={index} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.color}/>)}
        {scene.url && <>
          <rect x={scene.url.rect.x} y={scene.url.rect.y} width={scene.url.rect.width} height={scene.url.rect.height} rx={scene.url.rect.height / 2} fill={scene.url.fill} stroke={scene.url.borderColor} strokeWidth="1"/>
          <path d={`M ${scene.url.lockX - 4} ${scene.url.lockY - 1}v-2a4 4 0 018 0v2M ${scene.url.lockX - 5} ${scene.url.lockY - 1}h10v7h-10z`} fill="none" stroke={scene.mutedColor} strokeWidth="1.1" strokeLinejoin="round"/>
          {scene.url.favicon && <image href={element.favicon} x={scene.url.favicon.x} y={scene.url.favicon.y} width={scene.url.favicon.width} height={scene.url.favicon.height}/>}
          <text clipPath={`url(#${urlClipId})`} x={scene.url.textX} y={scene.url.textY} fontFamily="DM Mono" fontSize={scene.url.fontSize} fill={scene.mutedColor}>{element.url}</text>
        </>}
        <path d={`M0 ${scene.chrome.y + scene.chrome.height}H${element.width}`} stroke={scene.dividerColor}/>
      </g>
      <rect width={element.width} height={element.height} rx={element.radius} fill="none" stroke={stroke?.color || scene.borderColor} strokeWidth={stroke?.width || scene.borderWidth}/>
    </g>
  }
  if (element.type === 'terminal') {
    const scene = buildTerminalScene(element)
    const clipId = `terminal-clip-${element.id}`
    const localTransform = `translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.width / 2} ${element.height / 2})`
    return <g {...common} transform={localTransform}>
      <defs><clipPath id={clipId}><rect width={element.width} height={element.height} rx={element.radius}/></clipPath></defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width={element.width} height={element.height} fill={fillValue}/>
        <rect width={element.width} height={scene.chromeHeight} fill={scene.palette.chrome}/>
        {scene.controls.map((dot, index) => <circle key={index} cx={dot.cx} cy={dot.cy} r={dot.r} fill={dot.color}/>)}
        <text x={scene.titleX} y={scene.titleY} textAnchor="middle" fontFamily="DM Mono" fontSize={scene.titleFontSize} fill={scene.palette.mutedText}>{element.title}</text>
        <path d={`M0 ${scene.chromeHeight}H${element.width}`} stroke={scene.palette.border}/>
        {scene.lines.map((line, index) => <text key={index} x={scene.bodyX} y={line.y} fontFamily="DM Mono" fontSize={scene.fontSize} fill={scene.palette.text}>{line.promptText && <tspan fill={scene.palette.accent}>{line.promptText} </tspan>}{line.text}</text>)}
        {element.variant === 'code' && element.showLineNumbers !== false && scene.lines.length > 0 && <path d={`M${scene.gutterEnd} ${scene.chromeHeight}V${element.height}`} stroke={scene.palette.border}/>}
        {element.variant === 'code' && element.showLineNumbers !== false && scene.lines.map((line, index) => <text key={index} x={scene.gutterEnd - 8} y={line.y} textAnchor="end" fontFamily="DM Mono" fontSize={scene.fontSize} fill={scene.palette.mutedText}>{line.numberText}</text>)}
      </g>
      <rect width={element.width} height={element.height} rx={element.radius} fill="none" stroke={stroke?.color || scene.palette.border} strokeWidth={stroke?.width || 1}/>
    </g>
  }
  return <rect {...common} transform={transform} x={element.x} y={element.y} width={element.width} height={element.height} rx={element.radius} fill={fillValue} stroke={stroke?.color} strokeWidth={stroke?.width} filter={element.blur ? `url(#blur-${element.id})` : undefined}/>
}
