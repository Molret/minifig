import { smoothPath } from "./elements";
import { buildBrowserScene } from "./editor/browser-utils";
import { buildTerminalScene } from "./editor/terminal-utils";
import { routeConnector } from "./editor/connectors";
import { serializeImageFilters } from "./editor/image-utils";
import { processStroke } from "./editor/brush";
import type { ExportPlan } from "./export-options";
import type {
  ConnectorElement,
  ElementNode,
  MinifigDocument,
  Paint,
} from "./types";

const escapeXml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[character]!,
  );
const paintValue = (paint: Paint, id: string) =>
  paint.kind === "solid" ? paint.color || "transparent" : `url(#${id})`;
const stops = (paint: Paint) =>
  (paint.stops || [])
    .map(
      (stop) =>
        `<stop offset="${stop.offset * 100}%" stop-color="${stop.color}" stop-opacity="${stop.opacity ?? 1}"/>`,
    )
    .join("");
const paintDefinition = (paint: Paint, id: string) => {
  if (paint.kind === "solid") return "";
  if (paint.kind === "radial")
    return `<radialGradient id="${id}" cx="${paint.centerX ?? 0.5}" cy="${paint.centerY ?? 0.5}" r="72%">${stops(paint)}</radialGradient>`;
  const radians = (((paint.angle ?? 90) - 90) * Math.PI) / 180;
  const x = Math.cos(radians);
  const y = Math.sin(radians);
  return `<linearGradient id="${id}" x1="${50 - x * 50}%" y1="${50 - y * 50}%" x2="${50 + x * 50}%" y2="${50 + y * 50}%">${stops(paint)}</linearGradient>`;
};
const strokeAttrs = (element: ElementNode) =>
  element.stroke
    ? `stroke="${element.stroke.color}" stroke-width="${element.stroke.width}" stroke-linecap="${element.stroke.linecap || "round"}" ${element.stroke.dash ? `stroke-dasharray="${element.stroke.dash}"` : ""}`
    : "";
const transform = (element: ElementNode) =>
  `rotate(${element.rotation} ${element.x + element.width / 2} ${element.y + element.height / 2})`;

export type ExportBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function getExportBounds(document: MinifigDocument): ExportBounds {
  const visible = document.elements.filter((element) => element.visible);
  const bounds = visible.map((element) => {
    const padding =
      Math.max(element.stroke?.width || 0, element.blur || 0) + 2;
    if (element.type === "line" || element.type === "path") {
      const xs = element.points.map((point) => point.x);
      const ys = element.points.map((point) => point.y);
      return {
        left: Math.min(...xs) - padding,
        top: Math.min(...ys) - padding,
        right: Math.max(...xs) + padding,
        bottom: Math.max(...ys) + padding,
      };
    }
    const radians = (element.rotation * Math.PI) / 180;
    const rotatedWidth =
      Math.abs(element.width * Math.cos(radians)) +
      Math.abs(element.height * Math.sin(radians));
    const rotatedHeight =
      Math.abs(element.width * Math.sin(radians)) +
      Math.abs(element.height * Math.cos(radians));
    const centerX = element.x + element.width / 2;
    const centerY = element.y + element.height / 2;
    return {
      left: centerX - rotatedWidth / 2 - padding,
      top: centerY - rotatedHeight / 2 - padding,
      right: centerX + rotatedWidth / 2 + padding,
      bottom: centerY + rotatedHeight / 2 + padding,
    };
  });
  const x = Math.min(0, ...bounds.map((bound) => bound.left));
  const y = Math.min(0, ...bounds.map((bound) => bound.top));
  const right = Math.max(
    document.canvas.width,
    ...bounds.map((bound) => bound.right),
  );
  const bottom = Math.max(
    document.canvas.height,
    ...bounds.map((bound) => bound.bottom),
  );
  return { x, y, width: right - x, height: bottom - y };
}

function elementSvg(element: ElementNode, document: MinifigDocument) {
  const fill =
    element.fillEnabled === false
      ? "none"
      : paintValue(element.fill, `fill-${element.id}`);
  const stroke = strokeAttrs(element);
  const opacity = `opacity="${element.opacity}"`;
  const filter = element.blur ? `filter="url(#blur-${element.id})"` : "";
  if (element.type === "connector") {
    const source = document.elements.find(
      (item) => item.id === element.source.elementId,
    );
    const target = document.elements.find(
      (item) => item.id === element.target.elementId,
    );
    if (!source || !target) return "";
    const route = routeConnector({
      source: { element: source, anchor: element.source },
      target: { element: target, anchor: element.target },
      mode: element.mode,
      controlPoints: element.control ? [element.control] : undefined,
      obstacles: document.elements.filter((item) => item.type !== "connector"),
    });
    return `<path d="${route.path}" fill="none" ${stroke} ${opacity} ${element.arrowEnd ? 'marker-end="url(#arrow)"' : ""}/>`;
  }
  if (
    (element.type === "line" || element.type === "path") &&
    element.brush
  )
    return `<path d="${processStroke(element.points, element.brush).path}" fill="${element.stroke?.color || "#8de9c0"}" ${opacity}/>`;
  if (element.type === "line" || element.type === "path")
    return `<path d="${smoothPath(element.points, element.smoothing)}" fill="none" ${stroke} ${opacity} ${element.arrowStart ? 'marker-start="url(#arrow-start)"' : ""} ${element.arrowEnd ? 'marker-end="url(#arrow)"' : ""}/>`;
  if (element.type === "text")
    return `<text transform="${transform(element)}" x="${element.align === "center" ? element.x + element.width / 2 : element.align === "right" ? element.x + element.width : element.x}" y="${element.y + element.fontSize}" fill="${fill}" font-family="${escapeXml(element.fontFamily)}" font-size="${element.fontSize}" font-weight="${element.fontWeight}" letter-spacing="${element.letterSpacing || 0}" text-anchor="${element.align === "center" ? "middle" : element.align === "right" ? "end" : "start"}" ${opacity}>${escapeXml(element.text)}</text>`;
  if (element.type === "image" || element.type === "svg")
    return `<defs><clipPath id="clip-${element.id}"><rect x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}"/></clipPath></defs><g transform="${transform(element)}" ${opacity}><image href="${element.assetId}" x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" preserveAspectRatio="${element.fitMode === "stretch" ? "none" : element.fitMode === "fill" ? "xMidYMid slice" : "xMidYMid meet"}" clip-path="url(#clip-${element.id})" ${filter} ${element.filters ? `style="filter:${serializeImageFilters(element.filters).cssFilter}"` : ""}/>${element.stroke ? `<rect x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}" fill="none" ${stroke}/>` : ""}</g>`;
  if (element.type === "ellipse" || element.type === "blur")
    return `<ellipse transform="${transform(element)}" cx="${element.x + element.width / 2}" cy="${element.y + element.height / 2}" rx="${element.width / 2}" ry="${element.height / 2}" fill="${fill}" ${stroke} ${opacity} ${filter}/>`;
  if (element.type === "triangle")
    return `<polygon transform="${transform(element)}" points="${element.x + element.width / 2},${element.y} ${element.x + element.width},${element.y + element.height} ${element.x},${element.y + element.height}" fill="${fill}" ${stroke} ${opacity} ${filter}/>`;
  if (element.type === "browser") {
    const scene = buildBrowserScene(element);
    const clipId = `browser-clip-${element.id}`;
    const urlClipId = `browser-url-${element.id}`;
    const tabClipId = `browser-tab-${element.id}`;
    const localTransform = `translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.width / 2} ${element.height / 2})`;
    const tabSvg = scene.tab
      ? `<rect x="${scene.tab.rect.x}" y="${scene.tab.rect.y}" width="${scene.tab.rect.width}" height="${scene.tab.rect.height}" rx="${scene.tab.rect.height / 2}" fill="${scene.tab.fill}"/><text clip-path="url(#${tabClipId})" x="${scene.tab.textX}" y="${scene.tab.textY}" font-family="Manrope" font-size="${scene.tab.fontSize}" fill="${scene.textColor}">${escapeXml(element.tabTitle)}</text>`
      : "";
    const controlsSvg = scene.controls
      .map((dot) => `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${dot.color}"/>`)
      .join("");
    const urlSvg = scene.url
      ? `<rect x="${scene.url.rect.x}" y="${scene.url.rect.y}" width="${scene.url.rect.width}" height="${scene.url.rect.height}" rx="${scene.url.rect.height / 2}" fill="${scene.url.fill}" stroke="${scene.url.borderColor}" stroke-width="1"/><path d="M ${scene.url.lockX - 4} ${scene.url.lockY - 1}v-2a4 4 0 018 0v2M ${scene.url.lockX - 5} ${scene.url.lockY - 1}h10v7h-10z" fill="none" stroke="${scene.mutedColor}" stroke-width="1.1" stroke-linejoin="round"/>${scene.url.favicon ? `<image href="${escapeXml(element.favicon || "")}" x="${scene.url.favicon.x}" y="${scene.url.favicon.y}" width="${scene.url.favicon.width}" height="${scene.url.favicon.height}"/>` : ""}<text clip-path="url(#${urlClipId})" x="${scene.url.textX}" y="${scene.url.textY}" font-family="DM Mono" font-size="${scene.url.fontSize}" fill="${scene.mutedColor}">${escapeXml(element.url)}</text>`
      : "";
    const urlClipDef = scene.url
      ? `<clipPath id="${urlClipId}"><rect x="${scene.url.textX - 4}" y="${scene.url.rect.y}" width="${Math.max(0, scene.url.rect.x + scene.url.rect.width - scene.url.textX - 10)}" height="${scene.url.rect.height}"/></clipPath>`
      : "";
    const tabClipDef = scene.tab
      ? `<clipPath id="${tabClipId}"><rect x="${scene.tab.textX - 2}" y="${scene.tab.rect.y}" width="${scene.tab.textClipWidth}" height="${scene.tab.rect.height}"/></clipPath>`
      : "";
    return `<g transform="${localTransform}" ${opacity}><defs><clipPath id="${clipId}"><rect width="${element.width}" height="${element.height}" rx="${element.radius}"/></clipPath>${urlClipDef}${tabClipDef}</defs><g clip-path="url(#${clipId})"><rect width="${element.width}" height="${element.height}" fill="${fill}"/><rect x="${scene.chrome.x}" y="${scene.chrome.y}" width="${scene.chrome.width}" height="${scene.chrome.height}" fill="${scene.chromeFill}"/>${tabSvg}${controlsSvg}${urlSvg}<path d="M0 ${scene.chrome.y + scene.chrome.height}H${element.width}" stroke="${scene.dividerColor}"/></g><rect width="${element.width}" height="${element.height}" rx="${element.radius}" fill="none" stroke="${element.stroke?.color || scene.borderColor}" stroke-width="${element.stroke?.width || scene.borderWidth}"/></g>`;
  }
  if (element.type === "terminal") {
    const scene = buildTerminalScene(element);
    const clipId = `terminal-clip-${element.id}`;
    const localTransform = `translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.width / 2} ${element.height / 2})`;
    const controlsSvg = scene.controls
      .map((dot) => `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${dot.color}"/>`)
      .join("");
    const linesSvg = scene.lines
      .map(
        (line) =>
          `<text x="${scene.bodyX}" y="${line.y}" font-family="DM Mono" font-size="${scene.fontSize}" fill="${scene.palette.text}">${line.promptText ? `<tspan fill="${scene.palette.accent}">${escapeXml(line.promptText)} </tspan>` : ""}${escapeXml(line.text)}</text>`,
      )
      .join("");
    const showNumbers = element.variant === "code" && element.showLineNumbers !== false && scene.lines.length > 0;
    const numbersSvg = showNumbers
      ? scene.lines
          .map(
            (line) =>
              `<text x="${scene.gutterEnd - 8}" y="${line.y}" text-anchor="end" font-family="DM Mono" font-size="${scene.fontSize}" fill="${scene.palette.mutedText}">${line.numberText}</text>`,
          )
          .join("")
      : "";
    const gutterDivider = showNumbers
      ? `<path d="M${scene.gutterEnd} ${scene.chromeHeight}V${element.height}" stroke="${scene.palette.border}"/>`
      : "";
    return `<g transform="${localTransform}" ${opacity}><defs><clipPath id="${clipId}"><rect width="${element.width}" height="${element.height}" rx="${element.radius}"/></clipPath></defs><g clip-path="url(#${clipId})"><rect width="${element.width}" height="${element.height}" fill="${fill}"/><rect width="${element.width}" height="${scene.chromeHeight}" fill="${scene.palette.chrome}"/>${controlsSvg}<text x="${scene.titleX}" y="${scene.titleY}" text-anchor="middle" font-family="DM Mono" font-size="${scene.titleFontSize}" fill="${scene.palette.mutedText}">${escapeXml(element.title)}</text><path d="M0 ${scene.chromeHeight}H${element.width}" stroke="${scene.palette.border}"/>${linesSvg}${gutterDivider}${numbersSvg}</g><rect width="${element.width}" height="${element.height}" rx="${element.radius}" fill="none" stroke="${element.stroke?.color || scene.palette.border}" stroke-width="${element.stroke?.width || 1}"/></g>`;
  }
  return `<rect transform="${transform(element)}" x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" rx="${element.radius}" fill="${fill}" ${stroke} ${opacity} ${filter}/>`;
}

export function documentToSvg(
  document: MinifigDocument,
  plan?: ExportPlan,
) {
  const exportBounds = plan?.bounds || getExportBounds(document);
  const definitions =
    paintDefinition(document.canvas.background, "canvas-fill") +
    (plan?.background
      ? paintDefinition(plan.background, "export-fill")
      : "") +
    document.elements
      .map((element) => paintDefinition(element.fill, `fill-${element.id}`))
      .join("") +
    document.elements
      .filter((element) => element.blur)
      .map(
        (element) =>
          `<filter id="blur-${element.id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${element.blur}"/></filter>`,
      )
      .join("");
  const markers = `<marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto"><path d="M0 0L0 6L7 3Z" fill="context-stroke"/></marker><marker id="arrow-start" markerWidth="9" markerHeight="9" refX="1" refY="3" orient="auto-start-reverse"><path d="M7 0L7 6L0 3Z" fill="context-stroke"/></marker>`;
  const background = plan
    ? plan.background
      ? `<rect x="${exportBounds.x}" y="${exportBounds.y}" width="${exportBounds.width}" height="${exportBounds.height}" fill="${paintValue(plan.background, "export-fill")}" fill-opacity="${plan.background.opacity ?? 1}"/>`
      : ""
    : `<rect x="0" y="0" width="${document.canvas.width}" height="${document.canvas.height}" rx="${document.canvas.radius || 0}" fill="${paintValue(document.canvas.background, "canvas-fill")}" fill-opacity="${document.canvas.glass ? (document.canvas.glassOpacity ?? 0.9) : 1}"/>`;
  const includedIds = plan ? new Set(plan.elementIds) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${plan?.pixelWidth ?? exportBounds.width}" height="${plan?.pixelHeight ?? exportBounds.height}" viewBox="${exportBounds.x} ${exportBounds.y} ${exportBounds.width} ${exportBounds.height}" overflow="visible"><defs>${definitions}${markers}</defs>${background}${document.elements
    .filter(
      (element) =>
        element.visible && (!includedIds || includedIds.has(element.id)),
    )
    .map((element) => elementSvg(element, document))
    .join("")}</svg>`;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
