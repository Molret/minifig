import type { Point } from "../types";

const EPSILON = 1e-6;

export type CornerRadii = {
  topLeft: number;
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
};

export type CornerRadiiInput =
  | number
  | Partial<CornerRadii>
  | readonly [number, number, number, number];

export type StrokeAlignment = "inside" | "center" | "outside";

export type StrokeAlignmentMetadata = {
  alignment: StrokeAlignment;
  inset: number;
  outset: number;
  exportStrategy: "native" | "clip" | "mask";
};

export type DashPresetName =
  | "solid"
  | "dotted"
  | "short"
  | "dashed"
  | "long"
  | "dash-dot";

export type DashPreset = {
  name: DashPresetName;
  label: string;
  units: readonly number[];
  linecap: "butt" | "round";
};

export type ShadowEffect = {
  type: "drop-shadow" | "inner-shadow";
  enabled: boolean;
  color: string;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  opacity: number;
};

export type BlurEffect = {
  type: "layer-blur" | "background-blur";
  enabled: boolean;
  radius: number;
};

export type NoiseEffect = {
  type: "noise";
  enabled: boolean;
  amount: number;
  scale: number;
  seed: number;
  monochrome: boolean;
  blendMode: NoiseBlendMode;
  opacity: number;
};

export type ColorEffect = {
  type: "color-adjust";
  enabled: boolean;
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
};

export type ShapeEffect =
  | ShadowEffect
  | BlurEffect
  | NoiseEffect
  | ColorEffect;

export type NoiseBlendMode =
  | "normal"
  | "overlay"
  | "soft-light"
  | "multiply"
  | "screen";

export const DASH_PRESETS: Readonly<Record<DashPresetName, DashPreset>> = {
  solid: { name: "solid", label: "Solid", units: [], linecap: "butt" },
  dotted: { name: "dotted", label: "Dotted", units: [0, 2], linecap: "round" },
  short: { name: "short", label: "Short dash", units: [3, 3], linecap: "butt" },
  dashed: { name: "dashed", label: "Dashed", units: [6, 4], linecap: "butt" },
  long: { name: "long", label: "Long dash", units: [10, 5], linecap: "butt" },
  "dash-dot": {
    name: "dash-dot",
    label: "Dash dot",
    units: [8, 4, 0, 4],
    linecap: "round",
  },
};

const finite = (value: number | undefined, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const nonNegative = (value: number) => Math.max(0, finite(value));

const format = (value: number) => {
  const rounded = Math.abs(value) < EPSILON ? 0 : Number(value.toFixed(4));
  return String(rounded);
};

const pointText = (point: Point) => `${format(point.x)} ${format(point.y)}`;

const polarPoint = (
  centerX: number,
  centerY: number,
  radius: number,
  angleDegrees: number,
): Point => {
  const angle = (angleDegrees * Math.PI) / 180;
  return {
    x: centerX + Math.cos(angle) * radius,
    y: centerY + Math.sin(angle) * radius,
  };
};

function vertexPath(points: readonly Point[], cornerRadius: number) {
  if (points.length < 3) return "";
  const radius = nonNegative(cornerRadius);
  const corners = points.map((current, index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    const previousLength = Math.hypot(
      previous.x - current.x,
      previous.y - current.y,
    );
    const nextLength = Math.hypot(next.x - current.x, next.y - current.y);
    const distance = Math.min(radius, previousLength / 2, nextLength / 2);
    const toward = (target: Point, length: number): Point =>
      length < EPSILON
        ? current
        : {
            x: current.x + ((target.x - current.x) / length) * distance,
            y: current.y + ((target.y - current.y) / length) * distance,
          };
    return {
      entry: toward(previous, previousLength),
      vertex: current,
      exit: toward(next, nextLength),
    };
  });

  if (radius < EPSILON) {
    return `M ${pointText(points[0])} ${points
      .slice(1)
      .map((point) => `L ${pointText(point)}`)
      .join(" ")} Z`;
  }

  return `M ${pointText(corners[0].entry)} ${corners
    .map(
      ({ vertex, exit }, index) =>
        `Q ${pointText(vertex)} ${pointText(exit)} L ${pointText(
          corners[(index + 1) % corners.length].entry,
        )}`,
    )
    .join(" ")} Z`;
}

export function roundedPolygonPath(options: {
  centerX: number;
  centerY: number;
  radius: number;
  sides: number;
  cornerRadius?: number;
  rotation?: number;
}) {
  const sides = Math.max(3, Math.floor(finite(options.sides, 3)));
  const radius = nonNegative(options.radius);
  const rotation = finite(options.rotation, -90);
  const points = Array.from({ length: sides }, (_, index) =>
    polarPoint(
      finite(options.centerX),
      finite(options.centerY),
      radius,
      rotation + (index * 360) / sides,
    ),
  );
  return vertexPath(points, options.cornerRadius ?? 0);
}

export function roundedStarPath(options: {
  centerX: number;
  centerY: number;
  outerRadius: number;
  innerRadius: number;
  points: number;
  cornerRadius?: number;
  rotation?: number;
}) {
  const count = Math.max(2, Math.floor(finite(options.points, 5)));
  const outerRadius = nonNegative(options.outerRadius);
  const innerRadius = Math.min(nonNegative(options.innerRadius), outerRadius);
  const rotation = finite(options.rotation, -90);
  const vertices = Array.from({ length: count * 2 }, (_, index) =>
    polarPoint(
      finite(options.centerX),
      finite(options.centerY),
      index % 2 === 0 ? outerRadius : innerRadius,
      rotation + (index * 180) / count,
    ),
  );
  return vertexPath(vertices, options.cornerRadius ?? 0);
}

export function normalizeCornerRadii(
  input: CornerRadiiInput,
  width: number,
  height: number,
): CornerRadii {
  const isTuple = (
    value: CornerRadiiInput,
  ): value is readonly [number, number, number, number] =>
    Array.isArray(value);
  const source =
    typeof input === "number"
      ? [input, input, input, input]
      : isTuple(input)
        ? input
        : [
            input.topLeft ?? 0,
            input.topRight ?? 0,
            input.bottomRight ?? 0,
            input.bottomLeft ?? 0,
          ];
  const radii = source.map(nonNegative) as [
    number,
    number,
    number,
    number,
  ];
  const safeWidth = nonNegative(width);
  const safeHeight = nonNegative(height);
  const ratios = [
    safeWidth / (radii[0] + radii[1] || 1),
    safeHeight / (radii[1] + radii[2] || 1),
    safeWidth / (radii[2] + radii[3] || 1),
    safeHeight / (radii[3] + radii[0] || 1),
  ];
  const scale = Math.min(1, ...ratios);
  return {
    topLeft: radii[0] * scale,
    topRight: radii[1] * scale,
    bottomRight: radii[2] * scale,
    bottomLeft: radii[3] * scale,
  };
}

export function roundedRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radii: CornerRadiiInput,
) {
  const safeWidth = nonNegative(width);
  const safeHeight = nonNegative(height);
  const r = normalizeCornerRadii(radii, safeWidth, safeHeight);
  const right = finite(x) + safeWidth;
  const bottom = finite(y) + safeHeight;
  return [
    `M ${format(finite(x) + r.topLeft)} ${format(finite(y))}`,
    `H ${format(right - r.topRight)}`,
    `Q ${format(right)} ${format(finite(y))} ${format(right)} ${format(finite(y) + r.topRight)}`,
    `V ${format(bottom - r.bottomRight)}`,
    `Q ${format(right)} ${format(bottom)} ${format(right - r.bottomRight)} ${format(bottom)}`,
    `H ${format(finite(x) + r.bottomLeft)}`,
    `Q ${format(finite(x))} ${format(bottom)} ${format(finite(x))} ${format(bottom - r.bottomLeft)}`,
    `V ${format(finite(y) + r.topLeft)}`,
    `Q ${format(finite(x))} ${format(finite(y))} ${format(finite(x) + r.topLeft)} ${format(finite(y))}`,
    "Z",
  ].join(" ");
}

export function capsulePath(
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const radius = Math.min(nonNegative(width), nonNegative(height)) / 2;
  return roundedRectPath(x, y, width, height, radius);
}

export function arcPath(options: {
  centerX: number;
  centerY: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  innerRadius?: number;
  closed?: boolean;
}) {
  const centerX = finite(options.centerX);
  const centerY = finite(options.centerY);
  const radius = nonNegative(options.radius);
  const innerRadius = Math.min(nonNegative(options.innerRadius ?? 0), radius);
  const startAngle = finite(options.startAngle);
  let sweep = finite(options.endAngle) - startAngle;
  if (Math.abs(sweep) >= 360) sweep = Math.sign(sweep || 1) * 359.9999;
  const endAngle = startAngle + sweep;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  const start = polarPoint(centerX, centerY, radius, startAngle);
  const end = polarPoint(centerX, centerY, radius, endAngle);
  const outer = `M ${pointText(start)} A ${format(radius)} ${format(radius)} 0 ${largeArc} ${sweepFlag} ${pointText(end)}`;

  if (innerRadius > EPSILON) {
    const innerEnd = polarPoint(centerX, centerY, innerRadius, endAngle);
    const innerStart = polarPoint(centerX, centerY, innerRadius, startAngle);
    return `${outer} L ${pointText(innerEnd)} A ${format(innerRadius)} ${format(innerRadius)} 0 ${largeArc} ${sweepFlag ? 0 : 1} ${pointText(innerStart)} Z`;
  }
  return options.closed
    ? `${outer} L ${format(centerX)} ${format(centerY)} Z`
    : outer;
}

export function dashArray(
  preset: DashPresetName,
  strokeWidth = 1,
): string | undefined {
  const units = DASH_PRESETS[preset].units;
  if (!units.length) return undefined;
  const width = Math.max(EPSILON, nonNegative(strokeWidth));
  return units.map((unit) => format(unit * width)).join(" ");
}

export function strokeAlignmentMetadata(
  alignment: StrokeAlignment,
  strokeWidth: number,
): StrokeAlignmentMetadata {
  const width = nonNegative(strokeWidth);
  if (alignment === "inside")
    return { alignment, inset: width, outset: 0, exportStrategy: "clip" };
  if (alignment === "outside")
    return { alignment, inset: 0, outset: width, exportStrategy: "mask" };
  return {
    alignment,
    inset: width / 2,
    outset: width / 2,
    exportStrategy: "native",
  };
}

export function createNoiseEffect(
  overrides: Partial<Omit<NoiseEffect, "type">> = {},
): NoiseEffect {
  return {
    type: "noise",
    enabled: true,
    amount: 0.18,
    scale: 1,
    seed: 1,
    monochrome: true,
    blendMode: "soft-light",
    opacity: 0.35,
    ...overrides,
  };
}

export function normalizeEffect(effect: ShapeEffect): ShapeEffect {
  if (effect.type === "noise")
    return {
      ...effect,
      amount: Math.min(1, nonNegative(effect.amount)),
      scale: Math.max(0.01, finite(effect.scale, 1)),
      seed: Math.round(finite(effect.seed, 1)),
      opacity: Math.min(1, nonNegative(effect.opacity)),
    };
  if (effect.type === "layer-blur" || effect.type === "background-blur")
    return { ...effect, radius: nonNegative(effect.radius) };
  if (effect.type === "color-adjust")
    return {
      ...effect,
      brightness: Math.max(-1, Math.min(1, finite(effect.brightness))),
      contrast: Math.max(-1, Math.min(1, finite(effect.contrast))),
      saturation: Math.max(-1, Math.min(1, finite(effect.saturation))),
      hue: ((finite(effect.hue) % 360) + 360) % 360,
    };
  if ("blur" in effect)
    return {
    ...effect,
    blur: nonNegative(effect.blur),
    spread: finite(effect.spread),
    opacity: Math.min(1, nonNegative(effect.opacity)),
    };
  return effect;
}

export function normalizeEffects(effects: readonly ShapeEffect[]) {
  return effects.map(normalizeEffect);
}
