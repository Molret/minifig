import type { ElementNode, MinifigDocument, Point } from "../types";

const EPSILON = 1e-9;

export type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
};

export type CoordinateSpace = Pick<
  MinifigDocument["canvas"],
  "width" | "height"
> & {
  /** Screen-space point used as the Cartesian origin. Defaults to canvas center. */
  origin?: Point;
};

export type ElementDistance = {
  /** Signed difference between visual centers. */
  centerDelta: Point;
  /** Empty space on each axis. Zero means the visual bounds overlap on that axis. */
  horizontalGap: number;
  verticalGap: number;
  /** Shortest distance between the two axis-aligned visual bounding boxes. */
  edgeDistance: number;
  /** Distance between visual centers. */
  centerDistance: number;
};

export type DistributionAxis = "horizontal" | "vertical";
export type DistributionMode = "gaps" | "centers";

function finite(value: number | undefined, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fallback;
}

function normalizeBounds(left: number, top: number, right: number, bottom: number): Bounds {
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

export function boundsFromPoints(points: readonly Point[]): Bounds {
  if (!points.length) return normalizeBounds(0, 0, 0, 0);
  const xs = points.map((point) => finite(point.x));
  const ys = points.map((point) => finite(point.y));
  return normalizeBounds(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
}

export function rotatePoint(point: Point, center: Point, degrees: number): Point {
  const radians = (finite(degrees) * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const dx = finite(point.x) - finite(center.x);
  const dy = finite(point.y) - finite(center.y);
  return {
    x: center.x + dx * cosine - dy * sine,
    y: center.y + dx * sine + dy * cosine,
  };
}

/**
 * Returns the four rendered corners of an element. Line/path points are used as
 * their geometry source; all other element types use their rectangular frame.
 */
export function getRotatedCorners(element: ElementNode): Point[] {
  // Lines and paths store their rendered geometry directly in `points`.
  // The editor bakes rotation into those points, so applying `rotation` again
  // here would double-rotate their visual/export bounds.
  if (element.type === "line" || element.type === "path")
    return element.points.map((point) => ({
      x: finite(point.x),
      y: finite(point.y),
    }));

  const center = {
    x: finite(element.x) + Math.max(0, finite(element.width)) / 2,
    y: finite(element.y) + Math.max(0, finite(element.height)) / 2,
  };
  const source = [
    { x: element.x, y: element.y },
    { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height },
    { x: element.x, y: element.y + element.height },
  ];
  return source.map((point) => rotatePoint(point, center, element.rotation));
}

/** Axis-aligned visual bounds after rotation, optionally including effects. */
export function getRotatedBounds(
  element: ElementNode,
  options: { includeEffects?: boolean } = {},
): Bounds {
  const bounds = boundsFromPoints(getRotatedCorners(element));
  if (!options.includeEffects) return bounds;
  const padding = Math.max(
    0,
    finite(element.stroke?.width) / 2,
    finite(element.blur),
  );
  return normalizeBounds(
    bounds.left - padding,
    bounds.top - padding,
    bounds.right + padding,
    bounds.bottom + padding,
  );
}

export function getElementsBounds(
  elements: readonly ElementNode[],
  options: { includeEffects?: boolean } = {},
): Bounds {
  if (!elements.length) return normalizeBounds(0, 0, 0, 0);
  const bounds = elements.map((element) => getRotatedBounds(element, options));
  return normalizeBounds(
    Math.min(...bounds.map((item) => item.left)),
    Math.min(...bounds.map((item) => item.top)),
    Math.max(...bounds.map((item) => item.right)),
    Math.max(...bounds.map((item) => item.bottom)),
  );
}

export function screenToCartesian(point: Point, space: CoordinateSpace): Point {
  const origin = space.origin ?? {
    x: finite(space.width) / 2,
    y: finite(space.height) / 2,
  };
  return {
    x: finite(point.x) - origin.x,
    y: origin.y - finite(point.y),
  };
}

export function cartesianToScreen(point: Point, space: CoordinateSpace): Point {
  const origin = space.origin ?? {
    x: finite(space.width) / 2,
    y: finite(space.height) / 2,
  };
  return {
    x: origin.x + finite(point.x),
    y: origin.y - finite(point.y),
  };
}

export function flipPointHorizontal(point: Point, axisX: number): Point {
  return { x: 2 * finite(axisX) - finite(point.x), y: finite(point.y) };
}

export function flipPointVertical(point: Point, axisY: number): Point {
  return { x: finite(point.x), y: 2 * finite(axisY) - finite(point.y) };
}

function translateElement(element: ElementNode, dx: number, dy: number): ElementNode {
  const translated = {
    ...element,
    x: element.x + dx,
    y: element.y + dy,
  };
  if (element.type === "line" || element.type === "path") {
    return {
      ...translated,
      points: element.points.map((point) => ({
        x: point.x + dx,
        y: point.y + dy,
      })),
    } as ElementNode;
  }
  if (element.type === "connector" && element.control) {
    return {
      ...translated,
      control: {
        x: element.control.x + dx,
        y: element.control.y + dy,
      },
    } as ElementNode;
  }
  return translated as ElementNode;
}

/**
 * Mirrors one element around a screen-space vertical axis. This is a pure
 * operation and preserves IDs and connection references.
 */
export function flipElementHorizontal(element: ElementNode, axisX?: number): ElementNode {
  const bounds = getRotatedBounds(element);
  const axis = axisX ?? bounds.centerX;
  const mirroredCenterX = 2 * axis - bounds.centerX;
  let result = translateElement(element, mirroredCenterX - bounds.centerX, 0);
  if (result.type === "line" || result.type === "path") {
    result = {
      ...result,
      points: result.points.map((point) => flipPointHorizontal(point, axis)),
    };
  } else if (result.type === "connector" && result.control) {
    result = { ...result, control: flipPointHorizontal(result.control, axis) };
  }
  return { ...result, rotation: -finite(element.rotation) } as ElementNode;
}

/**
 * Mirrors one element around a screen-space horizontal axis. This is a pure
 * operation and preserves IDs and connection references.
 */
export function flipElementVertical(element: ElementNode, axisY?: number): ElementNode {
  const bounds = getRotatedBounds(element);
  const axis = axisY ?? bounds.centerY;
  const mirroredCenterY = 2 * axis - bounds.centerY;
  let result = translateElement(element, 0, mirroredCenterY - bounds.centerY);
  if (result.type === "line" || result.type === "path") {
    result = {
      ...result,
      points: result.points.map((point) => flipPointVertical(point, axis)),
    };
  } else if (result.type === "connector" && result.control) {
    result = { ...result, control: flipPointVertical(result.control, axis) };
  }
  return { ...result, rotation: -finite(element.rotation) } as ElementNode;
}

/**
 * Distributes elements while preserving the first and last visual positions.
 * Locked elements can be excluded by the caller before invoking this function.
 */
export function distributeElements(
  elements: readonly ElementNode[],
  axis: DistributionAxis,
  mode: DistributionMode = "gaps",
): ElementNode[] {
  if (elements.length < 3) return [...elements];
  const horizontal = axis === "horizontal";
  const ordered = [...elements].sort((a, b) => {
    const aBounds = getRotatedBounds(a);
    const bBounds = getRotatedBounds(b);
    return horizontal
      ? aBounds.centerX - bBounds.centerX
      : aBounds.centerY - bBounds.centerY;
  });
  const visual = ordered.map((element) => getRotatedBounds(element));
  const first = visual[0];
  const last = visual[visual.length - 1];

  return ordered.map((element, index) => {
    if (index === 0 || index === ordered.length - 1) return element;
    const bounds = visual[index];
    let delta: number;
    if (mode === "centers") {
      const start = horizontal ? first.centerX : first.centerY;
      const end = horizontal ? last.centerX : last.centerY;
      const target = start + ((end - start) * index) / (ordered.length - 1);
      delta = target - (horizontal ? bounds.centerX : bounds.centerY);
    } else {
      const outerStart = horizontal ? first.left : first.top;
      const outerEnd = horizontal ? last.right : last.bottom;
      const totalSize = visual.reduce(
        (sum, item) => sum + (horizontal ? item.width : item.height),
        0,
      );
      const gap = (outerEnd - outerStart - totalSize) / (ordered.length - 1);
      let targetStart = outerStart;
      for (let cursor = 0; cursor < index; cursor += 1) {
        targetStart += (horizontal ? visual[cursor].width : visual[cursor].height) + gap;
      }
      delta = targetStart - (horizontal ? bounds.left : bounds.top);
    }
    return translateElement(element, horizontal ? delta : 0, horizontal ? 0 : delta);
  });
}

export function measureElementDistance(
  first: ElementNode,
  second: ElementNode,
): ElementDistance {
  const a = getRotatedBounds(first);
  const b = getRotatedBounds(second);
  const horizontalGap = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
  const verticalGap = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
  const centerDelta = { x: b.centerX - a.centerX, y: b.centerY - a.centerY };
  return {
    centerDelta,
    horizontalGap,
    verticalGap,
    edgeDistance: Math.hypot(horizontalGap, verticalGap),
    centerDistance: Math.hypot(centerDelta.x, centerDelta.y),
  };
}

/** Useful for comparisons involving floating-point rotation and distribution. */
export function nearlyEqual(a: number, b: number, epsilon = EPSILON): boolean {
  return Math.abs(a - b) <= Math.max(0, epsilon);
}
