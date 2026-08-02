import { describe, expect, it } from "vitest";
import { createElement } from "../elements";
import {
  buildGroupTree,
  getDescendantElementIds,
  getGroupBounds,
  getVisibleTreeRows,
  reorderElements,
  transformGroup,
  transformElements,
  type GroupDefinition,
} from "./group-utils";

describe("group utilities", () => {
  it("derives a nested tree and keeps orphaned elements at the root", () => {
    const inside = createElement("square", 10, 20);
    inside.id = "inside";
    inside.groupId = "child";
    const orphan = createElement("ellipse", 50, 60);
    orphan.id = "orphan";
    orphan.groupId = "missing";
    const groups: GroupDefinition[] = [
      { id: "parent", name: "Parent" },
      { id: "child", name: "Child", parentId: "parent" },
    ];

    const tree = buildGroupTree([inside, orphan], groups);

    expect(tree.map((node) => node.id)).toEqual(["parent", "orphan"]);
    expect(tree[0].kind).toBe("group");
    if (tree[0].kind === "group") {
      expect(tree[0].children[0].id).toBe("child");
      expect(tree[0].children[0].kind).toBe("group");
      if (tree[0].children[0].kind === "group")
        expect(tree[0].children[0].children[0].id).toBe("inside");
    }
  });

  it("breaks invalid parent cycles without losing groups or elements", () => {
    const element = createElement("square", 0, 0);
    element.id = "element";
    element.groupId = "a";

    const tree = buildGroupTree(
      [element],
      [
        { id: "a", parentId: "b" },
        { id: "b", parentId: "a" },
      ],
    );

    const serialized = JSON.stringify(tree);
    expect(serialized.match(/"kind":"group"/g)).toHaveLength(2);
    expect(serialized).toContain('"id":"element"');
  });

  it("calculates nested group bounds including rotated corners", () => {
    const element = createElement("rect", 0, 0);
    Object.assign(element, {
      id: "rotated",
      groupId: "child",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      rotation: 90,
    });
    const groups: GroupDefinition[] = [
      { id: "parent" },
      { id: "child", parentId: "parent" },
    ];

    expect(getGroupBounds("parent", [element], groups)).toEqual({
      x: 25,
      y: -25,
      width: 50,
      height: 100,
    });
    expect(getGroupBounds("unknown", [element], groups)).toBeNull();
  });

  it("selects descendants and exposes collapsed rows without storing UI state", () => {
    const first = createElement("square", 0, 0);
    first.id = "first";
    first.groupId = "child";
    const second = createElement("square", 200, 0);
    second.id = "second";
    second.groupId = "parent";
    const tree = buildGroupTree(
      [first, second],
      [
        { id: "parent" },
        { id: "child", parentId: "parent" },
      ],
    );

    expect(getDescendantElementIds(["parent"], tree)).toEqual([
      "first",
      "second",
    ]);
    expect(
      getVisibleTreeRows(tree, new Set(["parent"])).map(
        ({ node, depth }) => `${depth}:${node.id}`,
      ),
    ).toEqual(["0:parent"]);
    expect(getVisibleTreeRows(tree, new Set()).map(({ node }) => node.id)).toEqual(
      ["parent", "child", "first", "second"],
    );
  });

  it("reorders multiple elements safely while preserving their relative order", () => {
    const elements = ["a", "b", "c", "d"].map((id, index) => {
      const element = createElement("square", index * 100, 0);
      element.id = id;
      return element;
    });

    const reordered = reorderElements(elements, ["b", "d"], "a", "before");

    expect(reordered.map(({ id }) => id)).toEqual(["b", "d", "a", "c"]);
    expect(elements.map(({ id }) => id)).toEqual(["a", "b", "c", "d"]);
    expect(reorderElements(elements, ["a"], "missing")).toBe(elements);
    expect(reorderElements(elements, ["a"], "a")).toBe(elements);
  });

  it("transforms a group without mutating elements and includes path points", () => {
    const square = createElement("square", 0, 0);
    Object.assign(square, {
      id: "square",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });
    const line = createElement("line", 0, 0);
    Object.assign(line, {
      id: "line",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      x: 0,
      y: 0,
      width: 100,
      height: 0,
    });
    const original = structuredClone([square, line]);

    const transformed = transformElements(
      [square, line],
      ["square", "line"],
      {
        origin: { x: 0, y: 0 },
        translate: { x: 10, y: 20 },
        scale: { x: 2, y: 2 },
        rotation: 90,
      },
    );

    expect([square, line]).toEqual(original);
    expect(transformed[0]).toMatchObject({
      x: -190,
      y: 20,
      width: 200,
      height: 200,
      rotation: 90,
    });
    if (transformed[1].type === "line") {
      expect(transformed[1].points[0]).toEqual({ x: 10, y: 20 });
      expect(transformed[1].points[1].x).toBeCloseTo(10);
      expect(transformed[1].points[1].y).toBeCloseTo(220);
    }
  });

  it("transforms every nested descendant through the group interface", () => {
    const child = createElement("square", 50, 50);
    child.id = "child-element";
    child.groupId = "child";
    const unrelated = createElement("square", 300, 300);
    unrelated.id = "unrelated";
    const groups: GroupDefinition[] = [
      { id: "parent" },
      { id: "child", parentId: "parent" },
    ];

    const transformed = transformGroup(
      [child, unrelated],
      "parent",
      groups,
      { translate: { x: 25, y: -10 } },
    );

    expect(transformed[0].x).toBe(child.x + 25);
    expect(transformed[0].y).toBe(child.y - 10);
    expect(transformed[1]).toEqual(unrelated);
    expect(transformed[1]).not.toBe(unrelated);
  });
});
