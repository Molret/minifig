import type {
  Anchor,
  BaseElement,
  ConnectorElement,
  Point,
} from "../types";

export type ConnectorEndpoint = {
  element: BaseElement;
  anchor: Anchor;
};

export type ConnectorObstacle = Pick<
  BaseElement,
  "id" | "x" | "y" | "width" | "height" | "visible"
>;

export type ConnectorRouteOptions = {
  source: ConnectorEndpoint;
  target: ConnectorEndpoint;
  mode: ConnectorElement["mode"];
  controlPoints?: Point[];
  obstacles?: ConnectorObstacle[];
  clearance?: number;
};

export type ConnectorRoute = {
  path: string;
  points: Point[];
  controls?: Point[];
};

type Rect = { x: number; y: number; width: number; height: number };

const EPSILON = 1e-6;
const DEFAULT_CLEARANCE = 16;

const same = (a: number, b: number) => Math.abs(a - b) < EPSILON;
const samePoint = (a: Point, b: Point) => same(a.x, b.x) && same(a.y, b.y);

function round(value: number) {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatPoint(point: Point) {
  return `${round(point.x)} ${round(point.y)}`;
}

function rotatePoint(point: Point, center: Point, degrees: number): Point {
  if (!degrees) return point;
  const radians = (degrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const x = point.x - center.x;
  const y = point.y - center.y;
  return {
    x: center.x + x * cosine - y * sine,
    y: center.y + x * sine + y * cosine,
  };
}

/**
 * Resolves an anchor against the visual bounds of its element. Rotation is
 * applied around the element centre so connectors remain attached to rotated
 * nodes.
 */
export function getAnchorPoint(element: BaseElement, anchor: Anchor): Point {
  const center = {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  };
  const point =
    anchor.side === "top"
      ? { x: center.x, y: element.y }
      : anchor.side === "right"
        ? { x: element.x + element.width, y: center.y }
        : anchor.side === "bottom"
          ? { x: center.x, y: element.y + element.height }
          : { x: element.x, y: center.y };
  return rotatePoint(point, center, element.rotation);
}

export function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${formatPoint(point)}`)
    .join(" ");
}

function simplify(points: Point[]): Point[] {
  const unique = points.filter(
    (point, index) => index === 0 || !samePoint(point, points[index - 1]),
  );
  if (unique.length < 3) return unique;

  return unique.filter((point, index) => {
    if (index === 0 || index === unique.length - 1) return true;
    const previous = unique[index - 1];
    const next = unique[index + 1];
    return !(
      (same(previous.x, point.x) && same(point.x, next.x)) ||
      (same(previous.y, point.y) && same(point.y, next.y))
    );
  });
}

function sideIsHorizontal(side: Anchor["side"]) {
  return side === "left" || side === "right";
}

function automaticBezierControls(
  source: Point,
  target: Point,
  sourceSide: Anchor["side"],
  targetSide: Anchor["side"],
): [Point, Point] {
  const distance = Math.max(
    40,
    sideIsHorizontal(sourceSide)
      ? Math.abs(target.x - source.x) / 2
      : Math.abs(target.y - source.y) / 2,
  );
  const offset = (point: Point, side: Anchor["side"], amount: number): Point => {
    if (side === "left") return { x: point.x - amount, y: point.y };
    if (side === "right") return { x: point.x + amount, y: point.y };
    if (side === "top") return { x: point.x, y: point.y - amount };
    return { x: point.x, y: point.y + amount };
  };
  return [
    offset(source, sourceSide, distance),
    offset(target, targetSide, distance),
  ];
}

function normalizeOrthogonal(points: Point[]): Point[] {
  if (points.length < 2) return points;
  const normalized: Point[] = [{ ...points[0] }];

  for (let index = 1; index < points.length; index += 1) {
    const previous = normalized[normalized.length - 1];
    const next = points[index];
    if (!same(previous.x, next.x) && !same(previous.y, next.y)) {
      const beforePrevious = normalized[normalized.length - 2];
      const previousWasHorizontal =
        beforePrevious && same(beforePrevious.y, previous.y);
      normalized.push(
        previousWasHorizontal
          ? { x: previous.x, y: next.y }
          : { x: next.x, y: previous.y },
      );
    }
    normalized.push({ ...next });
  }
  return simplify(normalized);
}

function automaticOrthogonal(
  source: Point,
  target: Point,
  sourceSide: Anchor["side"],
): Point[] {
  if (same(source.x, target.x) || same(source.y, target.y))
    return simplify([source, target]);

  if (sideIsHorizontal(sourceSide)) {
    const middleX = (source.x + target.x) / 2;
    return simplify([
      source,
      { x: middleX, y: source.y },
      { x: middleX, y: target.y },
      target,
    ]);
  }
  const middleY = (source.y + target.y) / 2;
  return simplify([
    source,
    { x: source.x, y: middleY },
    { x: target.x, y: middleY },
    target,
  ]);
}

/**
 * Reports whether an axis-aligned segment crosses a rectangle's interior.
 * Merely touching its edge is allowed, which keeps routes stable at clearance
 * boundaries.
 */
export function segmentIntersectsRect(
  start: Point,
  end: Point,
  rect: Rect,
): boolean {
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;

  if (same(start.y, end.y)) {
    const y = start.y;
    const segmentLeft = Math.min(start.x, end.x);
    const segmentRight = Math.max(start.x, end.x);
    return (
      y > top + EPSILON &&
      y < bottom - EPSILON &&
      segmentRight > left + EPSILON &&
      segmentLeft < right - EPSILON
    );
  }
  if (same(start.x, end.x)) {
    const x = start.x;
    const segmentTop = Math.min(start.y, end.y);
    const segmentBottom = Math.max(start.y, end.y);
    return (
      x > left + EPSILON &&
      x < right - EPSILON &&
      segmentBottom > top + EPSILON &&
      segmentTop < bottom - EPSILON
    );
  }
  return false;
}

function routeIntersects(points: Point[], obstacles: Rect[]) {
  return points.slice(0, -1).some((point, index) =>
    obstacles.some((obstacle) =>
      segmentIntersectsRect(point, points[index + 1], obstacle),
    ),
  );
}

function routeLength(points: Point[]) {
  return points.slice(0, -1).reduce((total, point, index) => {
    const next = points[index + 1];
    return total + Math.abs(next.x - point.x) + Math.abs(next.y - point.y);
  }, 0);
}

function avoidObstacles(
  source: Point,
  target: Point,
  initial: Point[],
  obstacles: Rect[],
  clearance: number,
): Point[] {
  if (obstacles.length === 0 || !routeIntersects(initial, obstacles))
    return initial;

  const left = Math.min(...obstacles.map((rect) => rect.x)) - clearance;
  const right = Math.max(...obstacles.map((rect) => rect.x + rect.width)) + clearance;
  const top = Math.min(...obstacles.map((rect) => rect.y)) - clearance;
  const bottom =
    Math.max(...obstacles.map((rect) => rect.y + rect.height)) + clearance;

  const candidates = [
    simplify([source, { x: source.x, y: top }, { x: target.x, y: top }, target]),
    simplify([
      source,
      { x: source.x, y: bottom },
      { x: target.x, y: bottom },
      target,
    ]),
    simplify([source, { x: left, y: source.y }, { x: left, y: target.y }, target]),
    simplify([
      source,
      { x: right, y: source.y },
      { x: right, y: target.y },
      target,
    ]),
  ].filter((candidate) => !routeIntersects(candidate, obstacles));

  return candidates.sort((a, b) => routeLength(a) - routeLength(b))[0] ?? initial;
}

export function routeConnector(options: ConnectorRouteOptions): ConnectorRoute {
  const source = getAnchorPoint(options.source.element, options.source.anchor);
  const target = getAnchorPoint(options.target.element, options.target.anchor);

  if (options.mode === "straight") {
    const points = [source, target];
    return { points, path: pointsToSvgPath(points) };
  }

  if (options.mode === "bezier") {
    const supplied = options.controlPoints?.slice(0, 2) ?? [];
    if (supplied.length === 1) {
      const control = supplied[0];
      return {
        points: [source, target],
        controls: [control],
        path: `M ${formatPoint(source)} Q ${formatPoint(control)} ${formatPoint(target)}`,
      };
    }
    const controls =
      supplied.length === 2
        ? ([supplied[0], supplied[1]] as [Point, Point])
        : automaticBezierControls(
            source,
            target,
            options.source.anchor.side,
            options.target.anchor.side,
          );
    return {
      points: [source, target],
      controls,
      path: `M ${formatPoint(source)} C ${formatPoint(controls[0])} ${formatPoint(controls[1])} ${formatPoint(target)}`,
    };
  }

  let points =
    options.controlPoints && options.controlPoints.length > 0
      ? normalizeOrthogonal([source, ...options.controlPoints, target])
      : automaticOrthogonal(source, target, options.source.anchor.side);

  if (!options.controlPoints?.length) {
    const ignoredIds = new Set([
      options.source.element.id,
      options.target.element.id,
    ]);
    const obstacles = (options.obstacles ?? [])
      .filter((element) => element.visible !== false && !ignoredIds.has(element.id))
      .map(({ x, y, width, height }) => ({ x, y, width, height }));
    points = avoidObstacles(
      source,
      target,
      points,
      obstacles,
      options.clearance ?? DEFAULT_CLEARANCE,
    );
  }

  return { points, path: pointsToSvgPath(points) };
}

/**
 * Moves an orthogonal segment along its perpendicular axis. Adjacent segment
 * endpoints are repaired in place, while unrelated points remain untouched.
 */
export function moveOrthogonalSegment(
  points: Point[],
  segmentIndex: number,
  position: Point,
): Point[] {
  if (segmentIndex < 0 || segmentIndex >= points.length - 1)
    throw new RangeError("Orthogonal segment index is out of bounds");

  const moved = points.map((point) => ({ ...point }));
  const start = moved[segmentIndex];
  const end = moved[segmentIndex + 1];
  const horizontal = same(start.y, end.y);
  const vertical = same(start.x, end.x);
  if (!horizontal && !vertical)
    throw new Error("Only axis-aligned segments can be moved");

  if (horizontal) {
    start.y = position.y;
    end.y = position.y;
    if (segmentIndex > 0) moved[segmentIndex - 1].x = start.x;
    if (segmentIndex + 2 < moved.length) moved[segmentIndex + 2].x = end.x;
  } else {
    start.x = position.x;
    end.x = position.x;
    if (segmentIndex > 0) moved[segmentIndex - 1].y = start.y;
    if (segmentIndex + 2 < moved.length) moved[segmentIndex + 2].y = end.y;
  }

  return moved;
}
