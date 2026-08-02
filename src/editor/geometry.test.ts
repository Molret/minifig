import { describe, expect, it } from "vitest";
import { createElement } from "../elements";
import type { ElementNode, LineElement } from "../types";
import {
  boundsFromPoints,
  cartesianToScreen,
  distributeElements,
  flipElementHorizontal,
  flipElementVertical,
  getElementsBounds,
  getRotatedBounds,
  measureElementDistance,
  nearlyEqual,
  screenToCartesian,
} from "./geometry";

function rectangle(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): ElementNode {
  return {
    ...createElement("rect", x, y),
    id,
    x,
    y,
    width,
    height,
  };
}

describe("geometry bounds", () => {
  it("normalizes empty and unordered point collections", () => {
    expect(boundsFromPoints([])).toMatchObject({ x: 0, y: 0, width: 0, height: 0 });
    expect(boundsFromPoints([{ x: 8, y: 12 }, { x: -2, y: 3 }])).toMatchObject({
      x: -2,
      y: 3,
      width: 10,
      height: 9,
    });
  });

  it("calculates the visual box of a rotated rectangle", () => {
    const element = { ...rectangle("rotated", 10, 20, 100, 40), rotation: 90 };
    const bounds = getRotatedBounds(element);
    expect(bounds.centerX).toBeCloseTo(60);
    expect(bounds.centerY).toBeCloseTo(40);
    expect(bounds.width).toBeCloseTo(40);
    expect(bounds.height).toBeCloseTo(100);
  });

  it("does not rotate line points a second time", () => {
    const line = {
      ...createElement("line", 0, 0),
      rotation: 90,
      x: 0,
      y: 0,
      width: 0,
      height: 100,
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
      ],
    } as LineElement;
    expect(getRotatedBounds(line)).toMatchObject({
      left: 0,
      top: 0,
      right: 0,
      bottom: 100,
    });
  });

  it("includes strokes and blur only when requested", () => {
    const element = {
      ...rectangle("effects", 0, 0, 100, 50),
      stroke: { color: "#fff", width: 10 },
      blur: 8,
    };
    expect(getRotatedBounds(element).width).toBe(100);
    expect(getRotatedBounds(element, { includeEffects: true })).toMatchObject({
      x: -8,
      y: -8,
      width: 116,
      height: 66,
    });
  });

  it("unions multiple rotated element bounds", () => {
    const first = rectangle("a", -20, 10, 20, 20);
    const second = rectangle("b", 30, 40, 10, 10);
    expect(getElementsBounds([first, second])).toMatchObject({
      x: -20,
      y: 10,
      width: 60,
      height: 40,
    });
  });
});

describe("coordinate conversion", () => {
  it("round-trips points around the default centered Cartesian origin", () => {
    const space = { width: 1000, height: 600 };
    const screen = { x: 650, y: 200 };
    expect(screenToCartesian(screen, space)).toEqual({ x: 150, y: 100 });
    expect(cartesianToScreen(screenToCartesian(screen, space), space)).toEqual(screen);
  });

  it("supports a custom origin", () => {
    const space = { width: 1000, height: 600, origin: { x: 100, y: 500 } };
    expect(screenToCartesian({ x: 125, y: 480 }, space)).toEqual({ x: 25, y: 20 });
  });
});

describe("flipping", () => {
  it("mirrors a rotated element around an external vertical axis", () => {
    const source = { ...rectangle("shape", 10, 20, 40, 20), rotation: 30 };
    const flipped = flipElementHorizontal(source, 100);
    expect(flipped).not.toBe(source);
    expect(flipped.rotation).toBe(-30);
    expect(getRotatedBounds(flipped).centerX).toBeCloseTo(
      200 - getRotatedBounds(source).centerX,
    );
    expect(source.x).toBe(10);
  });

  it("mirrors line points and keeps their identity", () => {
    const line = {
      ...createElement("line", 10, 20),
      id: "line",
      x: 10,
      y: 20,
      width: 30,
      height: 20,
      points: [{ x: 10, y: 20 }, { x: 40, y: 40 }],
    } as LineElement;
    const horizontal = flipElementHorizontal(line, 25) as LineElement;
    const vertical = flipElementVertical(line, 30) as LineElement;
    expect(horizontal.id).toBe(line.id);
    expect(horizontal.points).toEqual([{ x: 40, y: 20 }, { x: 10, y: 40 }]);
    expect(vertical.points).toEqual([{ x: 10, y: 40 }, { x: 40, y: 20 }]);
  });
});

describe("distribution and measurement", () => {
  it("creates equal visual gaps for differently sized elements", () => {
    const elements = [
      rectangle("left", 0, 0, 20, 20),
      rectangle("middle", 40, 0, 40, 20),
      rectangle("right", 140, 0, 20, 20),
    ];
    const distributed = distributeElements(elements, "horizontal", "gaps");
    const [left, middle, right] = distributed.map((item) => getRotatedBounds(item));
    expect(middle.left - left.right).toBeCloseTo(right.left - middle.right);
    expect(distributed[0]).toBe(elements[0]);
    expect(distributed[2]).toBe(elements[2]);
  });

  it("creates equal center spacing vertically", () => {
    const elements = [
      rectangle("top", 0, 0, 20, 20),
      rectangle("middle", 0, 70, 20, 40),
      rectangle("bottom", 0, 180, 20, 20),
    ];
    const distributed = distributeElements(elements, "vertical", "centers");
    const centers = distributed.map((item) => getRotatedBounds(item).centerY);
    expect(centers[1] - centers[0]).toBeCloseTo(centers[2] - centers[1]);
  });

  it("measures overlapping and diagonal element distances", () => {
    const first = rectangle("a", 0, 0, 20, 20);
    const second = rectangle("b", 50, 60, 20, 20);
    const distance = measureElementDistance(first, second);
    expect(distance.centerDelta).toEqual({ x: 50, y: 60 });
    expect(distance.horizontalGap).toBe(30);
    expect(distance.verticalGap).toBe(40);
    expect(distance.edgeDistance).toBe(50);
    expect(distance.centerDistance).toBeCloseTo(Math.hypot(50, 60));

    const overlapping = measureElementDistance(first, rectangle("c", 10, 10, 20, 20));
    expect(overlapping.edgeDistance).toBe(0);
    expect(nearlyEqual(overlapping.horizontalGap, 0)).toBe(true);
  });
});
