import { describe, expect, it } from "vitest";
import type { Anchor, BaseElement, Point } from "../types";
import {
  getAnchorPoint,
  moveOrthogonalSegment,
  pointsToSvgPath,
  routeConnector,
  segmentIntersectsRect,
} from "./connectors";

const node = (
  id: string,
  x: number,
  y: number,
  width = 100,
  height = 80,
): BaseElement => ({
  id,
  name: id,
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  fill: { kind: "solid", color: "#fff" },
  radius: 0,
});

describe("connector routing", () => {
  it("resolves each anchor on the corresponding edge", () => {
    const element = node("a", 10, 20, 100, 60);
    const anchor = (side: Anchor["side"]) =>
      getAnchorPoint(element, { elementId: element.id, side });

    expect(anchor("top")).toEqual({ x: 60, y: 20 });
    expect(anchor("right")).toEqual({ x: 110, y: 50 });
    expect(anchor("bottom")).toEqual({ x: 60, y: 80 });
    expect(anchor("left")).toEqual({ x: 10, y: 50 });
  });

  it("keeps anchors attached when their element is rotated", () => {
    const element = { ...node("a", 0, 0, 100, 60), rotation: 90 };
    const point = getAnchorPoint(element, {
      elementId: element.id,
      side: "right",
    });
    expect(point.x).toBeCloseTo(50);
    expect(point.y).toBeCloseTo(80);
  });

  it("routes a straight connector and emits a compact SVG path", () => {
    const source = node("source", 0, 0);
    const target = node("target", 300, 100);
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "straight",
    });

    expect(route.points).toEqual([
      { x: 100, y: 40 },
      { x: 300, y: 140 },
    ]);
    expect(route.path).toBe("M 100 40 L 300 140");
  });

  it("routes a bezier connector with automatic controls aligned to its anchors", () => {
    const source = node("source", 0, 0);
    const target = node("target", 300, 100);
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "bezier",
    });

    expect(route.controls).toEqual([
      { x: 200, y: 40 },
      { x: 200, y: 140 },
    ]);
    expect(route.path).toBe("M 100 40 C 200 40 200 140 300 140");
  });

  it("honors one or two manually supplied bezier control points", () => {
    const source = node("source", 0, 0);
    const target = node("target", 300, 100);
    const endpoint = {
      source: { element: source, anchor: { elementId: source.id, side: "right" as const } },
      target: { element: target, anchor: { elementId: target.id, side: "left" as const } },
      mode: "bezier" as const,
    };

    expect(routeConnector({ ...endpoint, controlPoints: [{ x: 160, y: 5 }] }).path)
      .toBe("M 100 40 Q 160 5 300 140");
    expect(
      routeConnector({
        ...endpoint,
        controlPoints: [
          { x: 140, y: 10 },
          { x: 250, y: 180 },
        ],
      }).path,
    ).toBe("M 100 40 C 140 10 250 180 300 140");
  });

  it("creates a minimal orthogonal route for horizontal and vertical peers", () => {
    const left = node("left", 0, 0);
    const right = node("right", 300, 0);
    const horizontal = routeConnector({
      source: { element: left, anchor: { elementId: left.id, side: "right" } },
      target: { element: right, anchor: { elementId: right.id, side: "left" } },
      mode: "orthogonal",
    });
    expect(horizontal.points).toEqual([
      { x: 100, y: 40 },
      { x: 300, y: 40 },
    ]);

    const bottom = node("bottom", 0, 260);
    const vertical = routeConnector({
      source: { element: left, anchor: { elementId: left.id, side: "bottom" } },
      target: { element: bottom, anchor: { elementId: bottom.id, side: "top" } },
      mode: "orthogonal",
    });
    expect(vertical.points).toEqual([
      { x: 50, y: 80 },
      { x: 50, y: 260 },
    ]);
  });

  it("routes orthogonally with perpendicular segments and no duplicate points", () => {
    const source = node("source", 0, 0);
    const target = node("target", 300, 180);
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "orthogonal",
    });

    expect(route.points).toEqual([
      { x: 100, y: 40 },
      { x: 200, y: 40 },
      { x: 200, y: 220 },
      { x: 300, y: 220 },
    ]);
    expect(route.path).toBe("M 100 40 L 200 40 L 200 220 L 300 220");
  });

  it("preserves explicit orthogonal waypoints while normalizing them", () => {
    const source = node("source", 0, 0);
    const target = node("target", 300, 180);
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "orthogonal",
      controlPoints: [
        { x: 160, y: 40 },
        { x: 160, y: 120 },
        { x: 260, y: 120 },
      ],
    });

    expect(route.points).toEqual([
      { x: 100, y: 40 },
      { x: 160, y: 40 },
      { x: 160, y: 120 },
      { x: 260, y: 120 },
      { x: 260, y: 220 },
      { x: 300, y: 220 },
    ]);
  });
});

describe("orthogonal collision avoidance", () => {
  it("detects axis-aligned segments crossing a rectangle", () => {
    const obstacle = { x: 40, y: 40, width: 80, height: 80 };
    expect(segmentIntersectsRect({ x: 0, y: 80 }, { x: 200, y: 80 }, obstacle)).toBe(true);
    expect(segmentIntersectsRect({ x: 80, y: 0 }, { x: 80, y: 200 }, obstacle)).toBe(true);
    expect(segmentIntersectsRect({ x: 0, y: 20 }, { x: 200, y: 20 }, obstacle)).toBe(false);
  });

  it("does not treat touching an obstacle edge as crossing its interior", () => {
    const obstacle = { x: 40, y: 40, width: 80, height: 80 };
    expect(segmentIntersectsRect({ x: 0, y: 40 }, { x: 200, y: 40 }, obstacle)).toBe(false);
  });

  it("detours around an obstacle with configurable clearance", () => {
    const source = node("source", 0, 60, 80, 80);
    const target = node("target", 420, 60, 80, 80);
    const obstacle = node("obstacle", 190, 40, 100, 120);
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "orthogonal",
      obstacles: [source, obstacle, target],
      clearance: 12,
    });

    expect(route.points).toEqual([
      { x: 80, y: 100 },
      { x: 80, y: 28 },
      { x: 420, y: 28 },
      { x: 420, y: 100 },
    ]);
    expect(
      route.points.slice(0, -1).some((point, index) =>
        segmentIntersectsRect(point, route.points[index + 1], obstacle),
      ),
    ).toBe(false);
  });

  it("ignores hidden obstacles and the connector endpoint elements", () => {
    const source = node("source", 0, 60, 80, 80);
    const target = node("target", 420, 60, 80, 80);
    const hidden = { ...node("hidden", 190, 40, 100, 120), visible: false };
    const route = routeConnector({
      source: { element: source, anchor: { elementId: source.id, side: "right" } },
      target: { element: target, anchor: { elementId: target.id, side: "left" } },
      mode: "orthogonal",
      obstacles: [source, hidden, target],
    });

    expect(route.points).toEqual([
      { x: 80, y: 100 },
      { x: 420, y: 100 },
    ]);
  });
});

describe("orthogonal segment editing", () => {
  const route: Point[] = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 200, y: 100 },
  ];

  it("moves a horizontal segment only on the y axis and repairs neighbors", () => {
    expect(moveOrthogonalSegment(route, 0, { x: 999, y: 30 })).toEqual([
      { x: 0, y: 30 },
      { x: 100, y: 30 },
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ]);
  });

  it("moves a vertical segment only on the x axis and repairs neighbors", () => {
    expect(moveOrthogonalSegment(route, 1, { x: 140, y: 999 })).toEqual([
      { x: 0, y: 0 },
      { x: 140, y: 0 },
      { x: 140, y: 100 },
      { x: 200, y: 100 },
    ]);
  });

  it("keeps endpoints anchored when moving an internal segment", () => {
    const longer: Point[] = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 60 },
      { x: 160, y: 60 },
      { x: 160, y: 100 },
      { x: 200, y: 100 },
    ];
    const moved = moveOrthogonalSegment(longer, 2, { x: 0, y: 80 });
    expect(moved[0]).toEqual(longer[0]);
    expect(moved[moved.length - 1]).toEqual(longer[longer.length - 1]);
    expect(moved[2].y).toBe(80);
    expect(moved[3].y).toBe(80);
  });

  it("does not mutate the route supplied by the caller", () => {
    const original = route.map((point) => ({ ...point }));
    moveOrthogonalSegment(route, 1, { x: 140, y: 50 });
    expect(route).toEqual(original);
  });

  it("rejects invalid indices and diagonal segments", () => {
    expect(() => moveOrthogonalSegment(route, -1, { x: 0, y: 0 })).toThrow();
    expect(() =>
      moveOrthogonalSegment(
        [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
        0,
        { x: 2, y: 2 },
      ),
    ).toThrow();
  });
});

describe("SVG path formatting", () => {
  it("rounds floating point noise without losing useful precision", () => {
    expect(
      pointsToSvgPath([
        { x: 0.0000001, y: 2.34567 },
        { x: 10.5, y: 20 },
      ]),
    ).toBe("M 0 2.346 L 10.5 20");
  });

  it("returns an empty path for no points", () => {
    expect(pointsToSvgPath([])).toBe("");
  });
});
