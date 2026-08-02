import { describe, expect, it } from "vitest";
import {
  DASH_PRESETS,
  arcPath,
  capsulePath,
  createNoiseEffect,
  dashArray,
  normalizeCornerRadii,
  normalizeEffect,
  normalizeEffects,
  roundedPolygonPath,
  roundedRectPath,
  roundedStarPath,
  strokeAlignmentMetadata,
  type ShapeEffect,
} from "./shape-utils";

describe("shape paths", () => {
  it("creates closed polygon paths with optional rounded corners", () => {
    const sharp = roundedPolygonPath({
      centerX: 50,
      centerY: 50,
      radius: 40,
      sides: 4,
      rotation: -45,
    });
    const rounded = roundedPolygonPath({
      centerX: 50,
      centerY: 50,
      radius: 40,
      sides: 4,
      cornerRadius: 8,
      rotation: -45,
    });

    expect(sharp).toMatch(/^M .+ Z$/);
    expect(sharp).not.toContain("Q ");
    expect(rounded).toContain("Q ");
    expect(rounded).not.toContain("NaN");
  });

  it("creates a rounded star with alternating inner and outer vertices", () => {
    const path = roundedStarPath({
      centerX: 0,
      centerY: 0,
      outerRadius: 100,
      innerRadius: 45,
      points: 5,
      cornerRadius: 6,
    });

    expect(path.match(/Q /g)).toHaveLength(10);
    expect(path).toMatch(/Z$/);
  });

  it("creates horizontal and vertical capsules", () => {
    expect(capsulePath(0, 0, 120, 40)).toContain("Q 120 0 120 20");
    expect(capsulePath(0, 0, 40, 120)).toContain("Q 40 0 40 20");
  });

  it("creates open arcs, pie slices, and ring segments", () => {
    const open = arcPath({
      centerX: 50,
      centerY: 50,
      radius: 40,
      startAngle: 0,
      endAngle: 90,
    });
    const pie = arcPath({
      centerX: 50,
      centerY: 50,
      radius: 40,
      startAngle: 0,
      endAngle: 270,
      closed: true,
    });
    const ring = arcPath({
      centerX: 50,
      centerY: 50,
      radius: 40,
      innerRadius: 24,
      startAngle: 0,
      endAngle: 180,
    });

    expect(open).toContain("A 40 40 0 0 1");
    expect(open).not.toMatch(/Z$/);
    expect(pie).toContain("A 40 40 0 1 1");
    expect(pie).toMatch(/L 50 50 Z$/);
    expect(ring.match(/ A /g)).toHaveLength(2);
    expect(ring).toMatch(/Z$/);
  });
});

describe("corner radii", () => {
  it("normalizes independent radii proportionally like CSS", () => {
    expect(
      normalizeCornerRadii(
        { topLeft: 80, topRight: 80, bottomRight: 20, bottomLeft: 20 },
        100,
        60,
      ),
    ).toEqual({
      topLeft: 48,
      topRight: 48,
      bottomRight: 12,
      bottomLeft: 12,
    });
  });

  it("sanitizes negative and invalid values", () => {
    expect(
      normalizeCornerRadii([10, -4, Number.NaN, 8], 100, 40),
    ).toEqual({
      topLeft: 10,
      topRight: 0,
      bottomRight: 0,
      bottomLeft: 8,
    });
  });

  it("uses all four normalized radii in a rounded rectangle path", () => {
    const path = roundedRectPath(10, 20, 100, 60, [4, 8, 12, 16]);
    expect(path).toContain("M 14 20");
    expect(path).toContain("H 102");
    expect(path).toContain("Q 110 80 98 80");
    expect(path).toContain("Q 10 20 14 20");
  });
});

describe("stroke metadata", () => {
  it("exposes serializable dash presets scaled by stroke width", () => {
    expect(Object.keys(DASH_PRESETS)).toEqual([
      "solid",
      "dotted",
      "short",
      "dashed",
      "long",
      "dash-dot",
    ]);
    expect(dashArray("solid", 2)).toBeUndefined();
    expect(dashArray("dashed", 2)).toBe("12 8");
    expect(dashArray("dash-dot", 1.5)).toBe("12 6 0 6");
    expect(JSON.parse(JSON.stringify(DASH_PRESETS.dotted))).toEqual(
      DASH_PRESETS.dotted,
    );
  });

  it("describes center, inside, and outside stroke rendering", () => {
    expect(strokeAlignmentMetadata("center", 8)).toEqual({
      alignment: "center",
      inset: 4,
      outset: 4,
      exportStrategy: "native",
    });
    expect(strokeAlignmentMetadata("inside", 8)).toEqual({
      alignment: "inside",
      inset: 8,
      outset: 0,
      exportStrategy: "clip",
    });
    expect(strokeAlignmentMetadata("outside", 8)).toEqual({
      alignment: "outside",
      inset: 0,
      outset: 8,
      exportStrategy: "mask",
    });
  });
});

describe("serializable effects", () => {
  it("creates deterministic noise descriptors without runtime objects", () => {
    const noise = createNoiseEffect({ seed: 42, blendMode: "overlay" });
    expect(noise).toMatchObject({
      type: "noise",
      seed: 42,
      blendMode: "overlay",
      monochrome: true,
    });
    expect(JSON.parse(JSON.stringify(noise))).toEqual(noise);
  });

  it("normalizes unsafe effect values without mutating the source", () => {
    const effects: ShapeEffect[] = [
      createNoiseEffect({ amount: 4, opacity: -1, scale: 0, seed: 2.6 }),
      { type: "layer-blur", enabled: true, radius: -12 },
      {
        type: "color-adjust",
        enabled: true,
        brightness: 3,
        contrast: -3,
        saturation: 0.5,
        hue: -30,
      },
      {
        type: "drop-shadow",
        enabled: true,
        color: "#000000",
        offsetX: 0,
        offsetY: 8,
        blur: -4,
        spread: -2,
        opacity: 2,
      },
    ];
    const normalized = normalizeEffects(effects);

    expect(normalized[0]).toMatchObject({
      amount: 1,
      opacity: 0,
      scale: 0.01,
      seed: 3,
    });
    expect(normalized[1]).toMatchObject({ radius: 0 });
    expect(normalized[2]).toMatchObject({
      brightness: 1,
      contrast: -1,
      saturation: 0.5,
      hue: 330,
    });
    expect(normalized[3]).toMatchObject({ blur: 0, spread: -2, opacity: 1 });
    expect(effects[0]).not.toEqual(normalized[0]);
    expect(normalizeEffect(normalized[0])).toEqual(normalized[0]);
  });
});
