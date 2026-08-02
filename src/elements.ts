import type { ElementNode, Paint, Point } from "./types";

export type InsertKind =
  | "square"
  | "rect"
  | "ellipse"
  | "triangle"
  | "line"
  | "dashed-line"
  | "path"
  | "text"
  | "blur"
  | "browser"
  | "terminal";

export const id = (prefix: string) =>
  `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
export const solid = (color: string, opacity = 1): Paint => ({
  kind: "solid",
  color,
  opacity,
});

const base = (
  type: ElementNode["type"],
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): Omit<ElementNode, "type"> =>
  ({
    id: id(type),
    name,
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: solid("#f5f7f6"),
    fillEnabled: true,
    stroke: undefined,
    radius: 12,
  }) as Omit<ElementNode, "type">;

export function createElement(
  kind: InsertKind,
  x: number,
  y: number,
): ElementNode {
  if (kind === "square")
    return {
      ...base("rect", "Square", x - 74, y - 70, 148, 140),
      type: "rect",
      radius: 10,
    };
  if (kind === "ellipse")
    return {
      ...base("ellipse", "Ellipse", x - 70, y - 70, 140, 140),
      type: "ellipse",
      radius: 70,
    };
  if (kind === "triangle")
    return {
      ...base("triangle", "Triangle", x - 75, y - 65, 150, 130),
      type: "triangle",
      radius: 0,
    };
  if (kind === "text")
    return {
      ...base("text", "Text", x, y, 220, 34),
      type: "text",
      text: "Type something",
      fontSize: 24,
      fontFamily: "Manrope, sans-serif",
      fontWeight: 600,
      letterSpacing: -0.4,
      align: "left",
      fill: solid("#edf3f0"),
      stroke: undefined,
      radius: 0,
    };
  if (kind === "blur")
    return {
      ...base("blur", "Gradient blur", x - 120, y - 100, 240, 200),
      type: "blur",
      fill: {
        kind: "radial",
        centerX: 0.42,
        centerY: 0.4,
        stops: [
          { color: "#8de9c0", offset: 0, opacity: 0.85 },
          { color: "#2d7bff", offset: 0.48, opacity: 0.5 },
          { color: "#ff8fcb", offset: 1, opacity: 0 },
        ],
      },
      stroke: undefined,
      blur: 28,
      radius: 100,
    };
  if (kind === "browser")
    return {
      ...base("browser", "Browser mockup", x - 280, y - 175, 560, 350),
      type: "browser",
      fill: solid("#eef1f4"),
      url: "minifig.app/editor",
      tabTitle: "Minifig workspace",
      browserStyle: "chrome",
      browserTheme: "light",
      browserDevice: "desktop",
      radius: 20,
    };
  if (kind === "terminal")
    return {
      ...base("terminal", "Terminal", x - 260, y - 160, 520, 320),
      type: "terminal",
      variant: "terminal",
      title: "zsh — 80×24",
      content:
        "$ npm run dev\n\n  VITE  ready in 320 ms\n\n  ➜  Local:   http://localhost:5173/\n  ➜  press h + enter to show help",
      theme: "dark",
      fontSize: 13,
      showLineNumbers: false,
      fill: solid("#0d1117"),
      stroke: undefined,
      radius: 14,
    };
  if (kind === "line" || kind === "dashed-line")
    return {
      ...base(
        "line",
        kind === "line" ? "Line" : "Dashed line",
        x - 100,
        y,
        200,
        1,
      ),
      type: "line",
      points: [
        { x: x - 100, y },
        { x: x + 100, y },
      ],
      smoothing: 0,
      dashed: kind === "dashed-line",
      fill: solid("transparent", 0),
      stroke: {
        color: "#dbe7e2",
        width: 2,
        dash: kind === "dashed-line" ? "8 8" : undefined,
        linecap: "round",
      },
      radius: 0,
    };
  if (kind === "path") {
    const points: Point[] = [
      { x: x - 100, y: y + 35 },
      { x: x - 35, y: y - 35 },
      { x: x + 35, y: y + 35 },
      { x: x + 100, y: y - 25 },
    ];
    return {
      ...base("path", "Curved path", x - 100, y - 35, 200, 70),
      type: "path",
      points,
      smoothing: 0.72,
      dashed: false,
      fill: solid("transparent", 0),
      stroke: { color: "#8de9c0", width: 3, linecap: "round" },
      radius: 0,
    };
  }
  return {
    ...base("rect", "Rectangle", x - 90, y - 60, 180, 120),
    type: "rect",
  };
}

export const gradientPresets: { name: string; paint: Paint }[] = [
  {
    name: "Aurora",
    paint: {
      kind: "linear",
      angle: 135,
      stops: [
        { color: "#d8f8ec", offset: 0 },
        { color: "#79bdf8", offset: 0.35 },
        { color: "#eca5e4", offset: 0.72 },
        { color: "#f5d27a", offset: 1 },
      ],
    },
  },
  {
    name: "Citrus",
    paint: {
      kind: "radial",
      centerX: 0.34,
      centerY: 0.3,
      stops: [
        { color: "#eaffd6", offset: 0 },
        { color: "#53d87c", offset: 0.42 },
        { color: "#008f67", offset: 0.72 },
        { color: "#b8edf2", offset: 1 },
      ],
    },
  },
  {
    name: "Ember",
    paint: {
      kind: "linear",
      angle: 42,
      stops: [
        { color: "#d8f4e9", offset: 0 },
        { color: "#f6e6b6", offset: 0.34 },
        { color: "#ff8764", offset: 0.68 },
        { color: "#cb3f55", offset: 1 },
      ],
    },
  },
  {
    name: "Ice bloom",
    paint: {
      kind: "radial",
      centerX: 0.62,
      centerY: 0.18,
      stops: [
        { color: "#f6fbff", offset: 0 },
        { color: "#9bd3ff", offset: 0.4 },
        { color: "#b6a1ff", offset: 0.7 },
        { color: "#ff9fd6", offset: 1 },
      ],
    },
  },
  {
    name: "Lagoon",
    paint: {
      kind: "radial",
      centerX: 0.22,
      centerY: 0.2,
      stops: [
        { color: "#d9fff7", offset: 0 },
        { color: "#54d9d0", offset: 0.34 },
        { color: "#367cff", offset: 0.68 },
        { color: "#182a75", offset: 1 },
      ],
    },
  },
  {
    name: "Cherry glow",
    paint: {
      kind: "radial",
      centerX: 0.72,
      centerY: 0.3,
      stops: [
        { color: "#fff0ea", offset: 0 },
        { color: "#ff9b8d", offset: 0.34 },
        { color: "#f23878", offset: 0.66 },
        { color: "#621b67", offset: 1 },
      ],
    },
  },
  {
    name: "Electric violet",
    paint: {
      kind: "radial",
      centerX: 0.38,
      centerY: 0.28,
      stops: [
        { color: "#f7eaff", offset: 0 },
        { color: "#c685ff", offset: 0.35 },
        { color: "#6e59ff", offset: 0.66 },
        { color: "#22245f", offset: 1 },
      ],
    },
  },
  {
    name: "Solar",
    paint: {
      kind: "radial",
      centerX: 0.28,
      centerY: 0.25,
      stops: [
        { color: "#fffbd1", offset: 0 },
        { color: "#ffd451", offset: 0.38 },
        { color: "#ff7b45", offset: 0.7 },
        { color: "#9d315c", offset: 1 },
      ],
    },
  },
  {
    name: "Forest mist",
    paint: {
      kind: "radial",
      centerX: 0.68,
      centerY: 0.18,
      stops: [
        { color: "#e9ffe6", offset: 0 },
        { color: "#74d87d", offset: 0.38 },
        { color: "#11865e", offset: 0.7 },
        { color: "#123a3c", offset: 1 },
      ],
    },
  },
  {
    name: "Candy sky",
    paint: {
      kind: "radial",
      centerX: 0.32,
      centerY: 0.2,
      stops: [
        { color: "#eff7ff", offset: 0 },
        { color: "#81c5ff", offset: 0.34 },
        { color: "#f7a7e9", offset: 0.7 },
        { color: "#ffd89f", offset: 1 },
      ],
    },
  },
  {
    name: "Fade white",
    paint: {
      kind: "linear",
      angle: 90,
      stops: [
        { color: "#11161a", offset: 0 },
        { color: "#4e8e77", offset: 0.48, opacity: 0.7 },
        { color: "#ffffff", offset: 1 },
      ],
    },
  },
  {
    name: "Fade dark",
    paint: {
      kind: "linear",
      angle: 90,
      stops: [
        { color: "#e9fff6", offset: 0 },
        { color: "#5aa989", offset: 0.48, opacity: 0.72 },
        { color: "#11161a", offset: 1 },
      ],
    },
  },
  {
    name: "Ocean glass",
    paint: {
      kind: "radial",
      centerX: 0.18,
      centerY: 0.12,
      stops: [
        { color: "#dffff8", offset: 0 },
        { color: "#57d5d0", offset: 0.3 },
        { color: "#2968de", offset: 0.68 },
        { color: "#161b4f", offset: 1 },
      ],
    },
  },
  {
    name: "Peach frost",
    paint: {
      kind: "radial",
      centerX: 0.72,
      centerY: 0.18,
      stops: [
        { color: "#fff9e8", offset: 0 },
        { color: "#ffd2b4", offset: 0.36 },
        { color: "#ff91a8", offset: 0.7 },
        { color: "#b165c5", offset: 1 },
      ],
    },
  },
  {
    name: "Terminal",
    paint: {
      kind: "linear",
      angle: 145,
      stops: [
        { color: "#ddffe9", offset: 0 },
        { color: "#5de09d", offset: 0.38 },
        { color: "#14745a", offset: 0.7 },
        { color: "#0b1a19", offset: 1 },
      ],
    },
  },
  {
    name: "Infrared",
    paint: {
      kind: "linear",
      angle: 28,
      stops: [
        { color: "#35175c", offset: 0 },
        { color: "#a52b87", offset: 0.34 },
        { color: "#ff5b68", offset: 0.68 },
        { color: "#ffc568", offset: 1 },
      ],
    },
  },
];

export function smoothPath(points: Point[], smoothing = 0.65): string {
  if (points.length < 2) return "";
  if (!smoothing)
    return `M ${points.map((point) => `${point.x} ${point.y}`).join(" L ")}`;
  const line = (point: Point) => `${point.x} ${point.y}`;
  let path = `M ${line(points[0])}`;
  for (let index = 0; index < points.length - 1; index++) {
    const current = points[index];
    const next = points[index + 1];
    const before = points[index - 1] || current;
    const after = points[index + 2] || next;
    const cp1 = {
      x: current.x + ((next.x - before.x) * smoothing) / 6,
      y: current.y + ((next.y - before.y) * smoothing) / 6,
    };
    const cp2 = {
      x: next.x - ((after.x - current.x) * smoothing) / 6,
      y: next.y - ((after.y - current.y) * smoothing) / 6,
    };
    path += ` C ${line(cp1)}, ${line(cp2)}, ${line(next)}`;
  }
  return path;
}

export function pathBounds(points: Point[]) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}
