import type { ElementNode, Point } from "../types";

export type GroupDefinition = {
  id: string;
  name?: string;
  parentId?: string;
};

export type ElementTreeNode = {
  kind: "element";
  id: string;
  element: ElementNode;
};

export type GroupTreeNode = {
  kind: "group";
  id: string;
  name: string;
  group: GroupDefinition;
  children: LayerTreeNode[];
};

export type LayerTreeNode = ElementTreeNode | GroupTreeNode;
export type Bounds = { x: number; y: number; width: number; height: number };
export type VisibleTreeRow = { node: LayerTreeNode; depth: number };
export type GroupTransform = {
  origin?: Point;
  translate?: Point;
  scale?: Point;
  rotation?: number;
};

function createsCycle(
  groupId: string,
  parentId: string,
  groups: ReadonlyMap<string, GroupDefinition>,
) {
  const visited = new Set([groupId]);
  let current: string | undefined = parentId;
  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    current = groups.get(current)?.parentId;
  }
  return false;
}

export function buildGroupTree(
  elements: readonly ElementNode[],
  definitions: readonly GroupDefinition[] = [],
): LayerTreeNode[] {
  const uniqueGroups = new Map<string, GroupDefinition>();
  for (const definition of definitions) {
    if (definition.id && !uniqueGroups.has(definition.id))
      uniqueGroups.set(definition.id, { ...definition });
  }
  if (definitions.length === 0) {
    for (const element of elements) {
      if (element.groupId && !uniqueGroups.has(element.groupId))
        uniqueGroups.set(element.groupId, {
          id: element.groupId,
          name: element.groupId,
        });
    }
  }

  const nodes = new Map<string, GroupTreeNode>();
  for (const group of uniqueGroups.values()) {
    nodes.set(group.id, {
      kind: "group",
      id: group.id,
      name: group.name ?? "Group",
      group,
      children: [],
    });
  }

  const roots: LayerTreeNode[] = [];
  for (const group of uniqueGroups.values()) {
    const parent =
      group.parentId &&
      group.parentId !== group.id &&
      !createsCycle(group.id, group.parentId, uniqueGroups)
        ? nodes.get(group.parentId)
        : undefined;
    const node = nodes.get(group.id)!;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  for (const element of elements) {
    const node: ElementTreeNode = { kind: "element", id: element.id, element };
    const parent = element.groupId ? nodes.get(element.groupId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

function collectElementIds(node: LayerTreeNode, target: Set<string>) {
  if (node.kind === "element") {
    target.add(node.id);
    return;
  }
  for (const child of node.children) collectElementIds(child, target);
}

export function getDescendantElementIds(
  nodeIds: Iterable<string>,
  tree: readonly LayerTreeNode[],
): string[] {
  const requested = new Set(nodeIds);
  const selected = new Set<string>();
  const visit = (node: LayerTreeNode) => {
    if (requested.has(node.id)) collectElementIds(node, selected);
    if (node.kind === "group") node.children.forEach(visit);
  };
  tree.forEach(visit);
  return [...selected];
}

export function getVisibleTreeRows(
  tree: readonly LayerTreeNode[],
  collapsedGroupIds: ReadonlySet<string>,
): VisibleTreeRow[] {
  const rows: VisibleTreeRow[] = [];
  const visit = (node: LayerTreeNode, depth: number) => {
    rows.push({ node, depth });
    if (node.kind === "group" && !collapsedGroupIds.has(node.id))
      node.children.forEach((child) => visit(child, depth + 1));
  };
  tree.forEach((node) => visit(node, 0));
  return rows;
}

function rotatedBox(element: ElementNode): Bounds {
  if (
    (element.type === "line" || element.type === "path") &&
    element.points.length > 0
  ) {
    const xs = element.points.map(({ x }) => x);
    const ys = element.points.map(({ y }) => y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {
      x,
      y,
      width: Math.max(...xs) - x,
      height: Math.max(...ys) - y,
    };
  }
  const center = {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  };
  const radians = (element.rotation * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const corners = [
    { x: element.x, y: element.y },
    { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height },
    { x: element.x, y: element.y + element.height },
  ].map((point) => ({
    x:
      center.x +
      (point.x - center.x) * cosine -
      (point.y - center.y) * sine,
    y:
      center.y +
      (point.x - center.x) * sine +
      (point.y - center.y) * cosine,
  }));
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(...xs) - x,
    height: Math.max(...ys) - y,
  };
}

export function getGroupBounds(
  groupId: string,
  elements: readonly ElementNode[],
  definitions: readonly GroupDefinition[] = [],
  options: { includeHidden?: boolean } = {},
): Bounds | null {
  const tree = buildGroupTree(elements, definitions);
  const ids = new Set(getDescendantElementIds([groupId], tree));
  const members = elements.filter(
    (element) =>
      ids.has(element.id) && (options.includeHidden || element.visible),
  );
  if (members.length === 0) return null;
  const boxes = members.map(rotatedBox);
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

export function reorderElements(
  elements: readonly ElementNode[],
  movingIds: Iterable<string>,
  targetId: string,
  placement: "before" | "after" = "before",
): readonly ElementNode[] {
  const moving = new Set(movingIds);
  const knownIds = new Set(elements.map(({ id }) => id));
  if (
    moving.size === 0 ||
    moving.has(targetId) ||
    !knownIds.has(targetId) ||
    [...moving].some((id) => !knownIds.has(id))
  )
    return elements;

  const selected = elements.filter(({ id }) => moving.has(id));
  const remaining = elements.filter(({ id }) => !moving.has(id));
  const targetIndex = remaining.findIndex(({ id }) => id === targetId);
  const insertionIndex = targetIndex + (placement === "after" ? 1 : 0);
  return [
    ...remaining.slice(0, insertionIndex),
    ...selected,
    ...remaining.slice(insertionIndex),
  ];
}

function transformPoint(
  point: Point,
  origin: Point,
  scale: Point,
  rotation: number,
  translate: Point,
): Point {
  const scaled = {
    x: (point.x - origin.x) * scale.x,
    y: (point.y - origin.y) * scale.y,
  };
  const radians = (rotation * Math.PI) / 180;
  return {
    x:
      origin.x +
      scaled.x * Math.cos(radians) -
      scaled.y * Math.sin(radians) +
      translate.x,
    y:
      origin.y +
      scaled.x * Math.sin(radians) +
      scaled.y * Math.cos(radians) +
      translate.y,
  };
}

export function transformElements(
  elements: readonly ElementNode[],
  elementIds: Iterable<string>,
  transform: GroupTransform,
): ElementNode[] {
  const selected = new Set(elementIds);
  const members = elements.filter(({ id }) => selected.has(id));
  if (members.length === 0) return elements.map((element) => ({ ...element }));
  const memberBoxes = members.map(rotatedBox);
  const defaultOrigin = {
    x:
      (Math.min(...memberBoxes.map(({ x }) => x)) +
        Math.max(...memberBoxes.map(({ x, width }) => x + width))) /
      2,
    y:
      (Math.min(...memberBoxes.map(({ y }) => y)) +
        Math.max(...memberBoxes.map(({ y, height }) => y + height))) /
      2,
  };
  const origin = transform.origin ?? defaultOrigin;
  const scale = transform.scale ?? { x: 1, y: 1 };
  const translate = transform.translate ?? { x: 0, y: 0 };
  const rotation = transform.rotation ?? 0;

  return elements.map((element) => {
    if (!selected.has(element.id)) return { ...element };
    if (element.type === "line" || element.type === "path") {
      const points = element.points.map((point) =>
        transformPoint(point, origin, scale, rotation, translate),
      );
      const xs = points.map(({ x }) => x);
      const ys = points.map(({ y }) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        ...element,
        points,
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
        rotation: 0,
      };
    }

    const center = transformPoint(
      {
        x: element.x + element.width / 2,
        y: element.y + element.height / 2,
      },
      origin,
      scale,
      rotation,
      translate,
    );
    const width = Math.abs(element.width * scale.x);
    const height = Math.abs(element.height * scale.y);
    const next = {
      ...element,
      x: center.x - width / 2,
      y: center.y - height / 2,
      width,
      height,
      rotation:
        element.rotation +
        rotation +
        (scale.x * scale.y < 0 ? 180 : 0),
    };
    if (next.type === "connector" && next.control)
      next.control = transformPoint(
        next.control,
        origin,
        scale,
        rotation,
        translate,
      );
    return next;
  });
}

export function transformGroup(
  elements: readonly ElementNode[],
  groupId: string,
  definitions: readonly GroupDefinition[],
  transform: GroupTransform,
): ElementNode[] {
  const tree = buildGroupTree(elements, definitions);
  const descendantIds = getDescendantElementIds([groupId], tree);
  return transformElements(elements, descendantIds, transform);
}
