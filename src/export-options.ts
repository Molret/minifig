import { boundsFromPoints, getRotatedBounds, type Bounds } from "./editor/geometry";
import { routeConnector } from "./editor/connectors";
import type { ElementNode, MinifigDocument, Paint, Point } from "./types";

export type ExportTarget =
  | { mode: "scene" }
  | { mode: "selection"; elementIds: readonly string[] };

export type ExportPadding =
  | number
  | { top: number; right: number; bottom: number; left: number };

export type ExportBackground =
  | { mode: "transparent" }
  | { mode: "document" }
  | { mode: "solid"; color: string; opacity?: number };

export type ExportSizing =
  | { mode: "scale"; scale: 1 | 2 | 4 }
  | { mode: "custom"; scale: number }
  | { mode: "preset"; preset: ExportPresetId };

export type ExportPresetId = "hero" | "card" | "og";

export type ExportPreset = {
  id: ExportPresetId;
  label: string;
  width: number;
  height: number;
  defaultPadding: number;
};

export const EXPORT_PRESETS: Readonly<Record<ExportPresetId, ExportPreset>> = {
  hero: {
    id: "hero",
    label: "Hero",
    width: 1440,
    height: 900,
    defaultPadding: 64,
  },
  card: {
    id: "card",
    label: "Card",
    width: 1200,
    height: 900,
    defaultPadding: 48,
  },
  og: {
    id: "og",
    label: "Open Graph",
    width: 1200,
    height: 630,
    defaultPadding: 48,
  },
};

export type ExportOptions = {
  target: ExportTarget;
  sizing: ExportSizing;
  background: ExportBackground;
  /** Uses the preset's default when omitted in preset mode, otherwise zero. */
  padding?: ExportPadding;
  includeEffects?: boolean;
};

export type ExportPlan = {
  target: ExportTarget["mode"];
  elementIds: string[];
  /** Bounds occupied by the requested scene or selection before padding. */
  contentBounds: Bounds;
  /** SVG viewBox bounds after padding and optional preset aspect fitting. */
  bounds: Bounds;
  scale: number;
  pixelWidth: number;
  pixelHeight: number;
  background: Paint | null;
  preset?: ExportPreset;
};

const finite = (value: number | undefined, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function makeBounds(left: number, top: number, right: number, bottom: number): Bounds {
  const safeLeft = Math.min(finite(left), finite(right));
  const safeRight = Math.max(finite(left), finite(right));
  const safeTop = Math.min(finite(top), finite(bottom));
  const safeBottom = Math.max(finite(top), finite(bottom));
  const width = safeRight - safeLeft;
  const height = safeBottom - safeTop;
  return {
    x: safeLeft,
    y: safeTop,
    width,
    height,
    left: safeLeft,
    top: safeTop,
    right: safeRight,
    bottom: safeBottom,
    centerX: safeLeft + width / 2,
    centerY: safeTop + height / 2,
  };
}

function unionBounds(items: readonly Bounds[]): Bounds {
  if (!items.length) return makeBounds(0, 0, 0, 0);
  return makeBounds(
    Math.min(...items.map((item) => item.left)),
    Math.min(...items.map((item) => item.top)),
    Math.max(...items.map((item) => item.right)),
    Math.max(...items.map((item) => item.bottom)),
  );
}

function elementBounds(
  document: MinifigDocument,
  element: ElementNode,
  includeEffects: boolean,
): Bounds {
  let bounds: Bounds;
  if (element.type === "connector") {
    const source = document.elements.find(
      (candidate) => candidate.id === element.source.elementId,
    );
    const target = document.elements.find(
      (candidate) => candidate.id === element.target.elementId,
    );
    if (!source || !target) {
      bounds = getRotatedBounds(element, { includeEffects: false });
    } else {
      const route = routeConnector({
        source: { element: source, anchor: element.source },
        target: { element: target, anchor: element.target },
        mode: element.mode,
        controlPoints: element.control ? [element.control] : undefined,
        obstacles: document.elements.filter(
          (candidate) => candidate.type !== "connector",
        ),
      });
      bounds = boundsFromPoints([
        ...route.points,
        ...(route.controls ?? []),
      ]);
    }
  } else {
    bounds = getRotatedBounds(element, { includeEffects: false });
  }

  if (!includeEffects) return bounds;
  const effectPadding = Math.max(
    0,
    finite(element.stroke?.width) / 2,
    finite(element.blur),
  );
  return makeBounds(
    bounds.left - effectPadding,
    bounds.top - effectPadding,
    bounds.right + effectPadding,
    bounds.bottom + effectPadding,
  );
}

export function normalizePadding(padding: ExportPadding = 0) {
  if (typeof padding === "number") {
    const value = Math.max(0, finite(padding));
    return { top: value, right: value, bottom: value, left: value };
  }
  return {
    top: Math.max(0, finite(padding.top)),
    right: Math.max(0, finite(padding.right)),
    bottom: Math.max(0, finite(padding.bottom)),
    left: Math.max(0, finite(padding.left)),
  };
}

export function addExportPadding(bounds: Bounds, padding: ExportPadding): Bounds {
  const inset = normalizePadding(padding);
  return makeBounds(
    bounds.left - inset.left,
    bounds.top - inset.top,
    bounds.right + inset.right,
    bounds.bottom + inset.bottom,
  );
}

export function fitBoundsToAspectRatio(bounds: Bounds, aspectRatio: number): Bounds {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0)
    throw new RangeError("Export aspect ratio must be greater than zero.");
  if (bounds.width === 0 && bounds.height === 0) return bounds;

  const currentRatio = bounds.height === 0 ? Number.POSITIVE_INFINITY : bounds.width / bounds.height;
  if (currentRatio > aspectRatio) {
    const height = bounds.width / aspectRatio;
    return makeBounds(
      bounds.left,
      bounds.centerY - height / 2,
      bounds.right,
      bounds.centerY + height / 2,
    );
  }
  const width = bounds.height * aspectRatio;
  return makeBounds(
    bounds.centerX - width / 2,
    bounds.top,
    bounds.centerX + width / 2,
    bounds.bottom,
  );
}

export function getExportContentBounds(
  document: MinifigDocument,
  target: ExportTarget,
  includeEffects = true,
): { bounds: Bounds; elementIds: string[] } {
  const visible = document.elements.filter((element) => element.visible);
  if (target.mode === "scene") {
    const canvas = makeBounds(0, 0, document.canvas.width, document.canvas.height);
    return {
      bounds: unionBounds([
        canvas,
        ...visible.map((element) => elementBounds(document, element, includeEffects)),
      ]),
      elementIds: visible.map((element) => element.id),
    };
  }

  const requested = new Set(target.elementIds);
  const selected = visible.filter((element) => requested.has(element.id));
  if (!selected.length)
    throw new RangeError("Export selection must contain at least one visible element.");
  return {
    bounds: unionBounds(
      selected.map((element) => elementBounds(document, element, includeEffects)),
    ),
    elementIds: selected.map((element) => element.id),
  };
}

export function resolveExportBackground(
  document: MinifigDocument,
  background: ExportBackground,
): Paint | null {
  if (background.mode === "transparent") return null;
  if (background.mode === "solid")
    return {
      kind: "solid",
      color: background.color || "#ffffff",
      opacity: Math.min(1, Math.max(0, finite(background.opacity, 1))),
    };
  return {
    ...document.canvas.background,
    stops: document.canvas.background.stops?.map((stop) => ({ ...stop })),
  };
}

export function resolveExportScale(sizing: Exclude<ExportSizing, { mode: "preset" }>) {
  const scale = finite(sizing.scale);
  if (scale <= 0) throw new RangeError("Export scale must be greater than zero.");
  return scale;
}

export function createExportPlan(
  document: MinifigDocument,
  options: ExportOptions,
): ExportPlan {
  const source = getExportContentBounds(
    document,
    options.target,
    options.includeEffects ?? true,
  );
  const preset =
    options.sizing.mode === "preset"
      ? EXPORT_PRESETS[options.sizing.preset]
      : undefined;
  const padding = options.padding ?? preset?.defaultPadding ?? 0;
  const padded = addExportPadding(source.bounds, padding);
  const bounds = preset
    ? fitBoundsToAspectRatio(padded, preset.width / preset.height)
    : padded;
  const scale =
    options.sizing.mode === "preset"
      ? EXPORT_PRESETS[options.sizing.preset].width /
        Math.max(bounds.width, Number.EPSILON)
      : resolveExportScale(options.sizing);
  const pixelWidth = preset
    ? preset.width
    : Math.max(1, Math.ceil(bounds.width * scale));
  const pixelHeight = preset
    ? preset.height
    : Math.max(1, Math.ceil(bounds.height * scale));

  return {
    target: options.target.mode,
    elementIds: source.elementIds,
    contentBounds: source.bounds,
    bounds,
    scale,
    pixelWidth,
    pixelHeight,
    background: resolveExportBackground(document, options.background),
    preset,
  };
}
