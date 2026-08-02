import { describe, expect, it } from "vitest";
import {
  EXPORT_PRESETS,
  addExportPadding,
  createExportPlan,
  fitBoundsToAspectRatio,
  getExportContentBounds,
  normalizePadding,
  resolveExportBackground,
  resolveExportScale,
} from "./export-options";
import type { ElementNode, MinifigDocument } from "./types";

const rect = (
  id: string,
  patch: Partial<ElementNode> = {},
): ElementNode =>
  ({
    id,
    type: "rect",
    name: id,
    x: 100,
    y: 80,
    width: 200,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: { kind: "solid", color: "#fff" },
    radius: 0,
    ...patch,
  }) as ElementNode;

const documentFixture = (
  elements: ElementNode[] = [],
): MinifigDocument => ({
  version: 1,
  metadata: {
    name: "Export fixture",
    createdAt: "2026-07-23T00:00:00.000Z",
    updatedAt: "2026-07-23T00:00:00.000Z",
  },
  canvas: {
    width: 800,
    height: 600,
    background: {
      kind: "linear",
      angle: 45,
      stops: [
        { color: "#111111", offset: 0 },
        { color: "#eeeeee", offset: 1 },
      ],
    },
  },
  elements,
  assets: [],
});

describe("padding", () => {
  it("normalizes uniform and per-side padding defensively", () => {
    expect(normalizePadding(12)).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 12,
    });
    expect(
      normalizePadding({ top: -4, right: 8, bottom: Number.NaN, left: 3 }),
    ).toEqual({ top: 0, right: 8, bottom: 0, left: 3 });
  });

  it("adds asymmetric padding without moving the content center incorrectly", () => {
    const result = addExportPadding(
      {
        x: 10,
        y: 20,
        width: 100,
        height: 50,
        left: 10,
        top: 20,
        right: 110,
        bottom: 70,
        centerX: 60,
        centerY: 45,
      },
      { top: 1, right: 2, bottom: 3, left: 4 },
    );
    expect(result).toMatchObject({
      x: 6,
      y: 19,
      width: 106,
      height: 54,
      right: 112,
      bottom: 73,
    });
  });
});

describe("targets and bounds", () => {
  it("exports the complete canvas and includes visible overflow", () => {
    const document = documentFixture([
      rect("overflow", { x: -40, y: 550, width: 100, height: 100 }),
      rect("hidden", { x: 900, visible: false }),
    ]);
    const result = getExportContentBounds(document, { mode: "scene" });
    expect(result.bounds).toMatchObject({
      left: -40,
      top: 0,
      right: 800,
      bottom: 650,
    });
    expect(result.elementIds).toEqual(["overflow"]);
  });

  it("exports only selected visible elements and preserves document order", () => {
    const document = documentFixture([
      rect("first", { x: 10, y: 20 }),
      rect("hidden", { visible: false }),
      rect("last", { x: 500, y: 300, width: 50, height: 60 }),
    ]);
    const result = getExportContentBounds(document, {
      mode: "selection",
      elementIds: ["last", "first", "missing"],
    });
    expect(result.elementIds).toEqual(["first", "last"]);
    expect(result.bounds).toMatchObject({
      left: 10,
      top: 20,
      right: 550,
      bottom: 360,
    });
  });

  it("rejects an empty or entirely hidden selection", () => {
    const document = documentFixture([rect("hidden", { visible: false })]);
    expect(() =>
      getExportContentBounds(document, {
        mode: "selection",
        elementIds: ["hidden"],
      }),
    ).toThrow(/visible element/i);
  });

  it("includes stroke and blur in selection bounds when requested", () => {
    const document = documentFixture([
      rect("effect", { stroke: { color: "#000", width: 8 }, blur: 12 }),
    ]);
    expect(
      getExportContentBounds(
        document,
        { mode: "selection", elementIds: ["effect"] },
        true,
      ).bounds,
    ).toMatchObject({ left: 88, top: 68, right: 312, bottom: 192 });
    expect(
      getExportContentBounds(
        document,
        { mode: "selection", elementIds: ["effect"] },
        false,
      ).bounds,
    ).toMatchObject({ left: 100, top: 80, right: 300, bottom: 180 });
  });

  it("uses connector anchors and its control point for rendered bounds", () => {
    const connector: ElementNode = {
      ...rect("connector"),
      type: "connector",
      source: { elementId: "a", side: "right" },
      target: { elementId: "b", side: "left" },
      mode: "bezier",
      dashed: false,
      arrowEnd: false,
      control: { x: 300, y: 20 },
    };
    const document = documentFixture([
      rect("a", { x: 0, y: 100, width: 100, height: 100 }),
      rect("b", { x: 500, y: 300, width: 100, height: 100 }),
      connector,
    ]);
    const result = getExportContentBounds(
      document,
      { mode: "selection", elementIds: ["connector"] },
      false,
    );
    expect(result.bounds).toMatchObject({
      left: 100,
      top: 20,
      right: 500,
      bottom: 350,
    });
  });

  it("includes the routed detour of an orthogonal connector", () => {
    const connector: ElementNode = {
      ...rect("connector"),
      type: "connector",
      source: { elementId: "a", side: "right" },
      target: { elementId: "b", side: "left" },
      mode: "orthogonal",
      dashed: false,
      arrowEnd: false,
    };
    const document = documentFixture([
      rect("a", { x: 0, y: 200, width: 100, height: 100 }),
      rect("obstacle", { x: 250, y: 200, width: 100, height: 100 }),
      rect("b", { x: 500, y: 200, width: 100, height: 100 }),
      connector,
    ]);
    const result = getExportContentBounds(
      document,
      { mode: "selection", elementIds: ["connector"] },
      false,
    );
    expect(result.bounds).toMatchObject({
      left: 100,
      top: 184,
      right: 500,
      bottom: 250,
    });
  });
});

describe("sizing", () => {
  it.each([1, 2, 4] as const)("supports the %sx scale preset", (scale) => {
    const plan = createExportPlan(documentFixture(), {
      target: { mode: "scene" },
      sizing: { mode: "scale", scale },
      background: { mode: "transparent" },
      padding: 0,
    });
    expect(plan.scale).toBe(scale);
    expect(plan.pixelWidth).toBe(800 * scale);
    expect(plan.pixelHeight).toBe(600 * scale);
  });

  it("supports positive custom scales and rejects invalid values", () => {
    expect(resolveExportScale({ mode: "custom", scale: 1.5 })).toBe(1.5);
    expect(() =>
      resolveExportScale({ mode: "custom", scale: 0 }),
    ).toThrow(/greater than zero/i);
    expect(() =>
      resolveExportScale({ mode: "custom", scale: Number.NaN }),
    ).toThrow(/greater than zero/i);
  });

  it("rounds scaled pixel dimensions up to avoid clipping fractional pixels", () => {
    const plan = createExportPlan(
      documentFixture([rect("fractional", { x: 0.25, y: 0.25, width: 10.1, height: 9.1 })]),
      {
        target: { mode: "selection", elementIds: ["fractional"] },
        sizing: { mode: "custom", scale: 1.5 },
        background: { mode: "transparent" },
        includeEffects: false,
      },
    );
    expect(plan.pixelWidth).toBe(16);
    expect(plan.pixelHeight).toBe(14);
  });

  it("fits bounds to an aspect ratio without cropping", () => {
    const wide = fitBoundsToAspectRatio(
      {
        x: 0,
        y: 0,
        width: 200,
        height: 50,
        left: 0,
        top: 0,
        right: 200,
        bottom: 50,
        centerX: 100,
        centerY: 25,
      },
      2,
    );
    expect(wide).toMatchObject({ width: 200, height: 100, top: -25 });
    expect(() => fitBoundsToAspectRatio(wide, 0)).toThrow(/aspect ratio/i);
  });

  it.each(["hero", "card", "og"] as const)(
    "creates fixed-size %s preset plans",
    (presetId) => {
      const preset = EXPORT_PRESETS[presetId];
      const plan = createExportPlan(documentFixture([rect("selected")]), {
        target: { mode: "selection", elementIds: ["selected"] },
        sizing: { mode: "preset", preset: presetId },
        background: { mode: "document" },
      });
      expect(plan.preset).toEqual(preset);
      expect(plan.pixelWidth).toBe(preset.width);
      expect(plan.pixelHeight).toBe(preset.height);
      expect(plan.bounds.width / plan.bounds.height).toBeCloseTo(
        preset.width / preset.height,
      );
      expect(plan.bounds.left).toBeLessThanOrEqual(plan.contentBounds.left);
      expect(plan.bounds.right).toBeGreaterThanOrEqual(plan.contentBounds.right);
    },
  );
});

describe("backgrounds", () => {
  it("resolves transparent, solid and document backgrounds", () => {
    const document = documentFixture();
    expect(resolveExportBackground(document, { mode: "transparent" })).toBeNull();
    expect(
      resolveExportBackground(document, {
        mode: "solid",
        color: "#ff00aa",
        opacity: 1.5,
      }),
    ).toEqual({ kind: "solid", color: "#ff00aa", opacity: 1 });

    const resolved = resolveExportBackground(document, { mode: "document" });
    expect(resolved).toEqual(document.canvas.background);
    expect(resolved).not.toBe(document.canvas.background);
    expect(resolved?.stops).not.toBe(document.canvas.background.stops);
  });
});

describe("purity", () => {
  it("does not mutate the document or its selected elements", () => {
    const document = documentFixture([rect("selected")]);
    const before = structuredClone(document);
    createExportPlan(document, {
      target: { mode: "selection", elementIds: ["selected"] },
      sizing: { mode: "custom", scale: 2.5 },
      background: { mode: "document" },
      padding: 24,
    });
    expect(document).toEqual(before);
  });
});
