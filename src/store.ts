import { create } from "zustand";
import {
  createElement,
  id,
  pathBounds,
  solid,
  type InsertKind,
} from "./elements";
import type {
  Asset,
  ConnectorElement,
  ElementNode,
  MinifigDocument,
  Paint,
} from "./types";

const now = () => new Date().toISOString();
const applyElementPatch = (
  element: ElementNode,
  patch: Partial<ElementNode>,
): ElementNode => {
  if (
    (element.type === "line" || element.type === "path") &&
    patch.rotation !== undefined &&
    patch.rotation !== element.rotation
  ) {
    const center = {
      x: element.x + element.width / 2,
      y: element.y + element.height / 2,
    };
    const radians =
      ((patch.rotation - element.rotation) * Math.PI) / 180;
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    const points = element.points.map((point) => {
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      return {
        x: center.x + dx * cosine - dy * sine,
        y: center.y + dx * sine + dy * cosine,
      };
    });
    return {
      ...element,
      ...patch,
      points,
      ...pathBounds(points),
    } as ElementNode;
  }
  if (
    (element.type === "line" || element.type === "path") &&
    !("points" in patch) &&
    ("x" in patch || "y" in patch || "width" in patch || "height" in patch)
  ) {
    const nextX = patch.x ?? element.x;
    const nextY = patch.y ?? element.y;
    const nextWidth = patch.width ?? element.width;
    const nextHeight = patch.height ?? element.height;
    const scaleX = element.width ? nextWidth / element.width : 1;
    const scaleY = element.height ? nextHeight / element.height : 1;
    return {
      ...element,
      ...patch,
      points: element.points.map((point) => ({
        x: nextX + (point.x - element.x) * scaleX,
        y: nextY + (point.y - element.y) * scaleY,
      })),
    } as ElementNode;
  }
  return { ...element, ...patch } as ElementNode;
};
export type Tool =
  | "select"
  | "hand"
  | "square"
  | "rect"
  | "ellipse"
  | "triangle"
  | "line"
  | "dashed-line"
  | "path"
  | "brush"
  | "blur"
  | "text"
  | "image"
  | "browser";
export type Alignment =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distribute-horizontal"
  | "distribute-vertical";

const cloneElements = (elements: ElementNode[], offset = 20) => {
  const copiedGroups = new Map<string, string>();
  const copiedIds = new Map(
    elements.map((element) => [element.id, id(element.type)]),
  );
  return elements.map((element) => {
    if (element.groupId && !copiedGroups.has(element.groupId))
      copiedGroups.set(element.groupId, id("group"));
    const copy = {
      ...structuredClone(element),
      id: copiedIds.get(element.id)!,
      name: `${element.name} copy`,
      x: element.x + offset,
      y: element.y + offset,
      groupId: element.groupId
        ? copiedGroups.get(element.groupId)
        : undefined,
    };
    if (copy.type === "line" || copy.type === "path")
      copy.points = copy.points.map((point) => ({
        x: point.x + offset,
        y: point.y + offset,
      }));
    if (copy.type === "connector") {
      copy.source = {
        ...copy.source,
        elementId:
          copiedIds.get(copy.source.elementId) || copy.source.elementId,
      };
      copy.target = {
        ...copy.target,
        elementId:
          copiedIds.get(copy.target.elementId) || copy.target.elementId,
      };
    }
    return copy;
  });
};

export const emptyDocument = (): MinifigDocument => ({
  version: 1,
  metadata: { name: "Untitled canvas", createdAt: now(), updatedAt: now() },
  canvas: {
    width: 1200,
    height: 760,
    background: solid("#151a1e"),
    radius: 0,
    glass: false,
    glassBlur: 18,
    glassOpacity: 0.9,
    coordinateMode: "screen",
  },
  elements: [],
  assets: [],
});

export const normalizeDocument = (
  document: MinifigDocument,
): MinifigDocument => ({
  ...document,
  canvas: {
    ...emptyDocument().canvas,
    ...document.canvas,
  },
  elements: (document.elements || []).map((element) => {
    if (element.type === "browser")
      return {
        ...element,
        fillEnabled: element.fillEnabled !== false,
        url: element.url || "minifig.app/editor",
        tabTitle: element.tabTitle || "Minifig workspace",
        browserStyle: element.browserStyle || "chrome",
        browserTheme: element.browserTheme || "light",
        browserDevice: element.browserDevice || "desktop",
        showControls: element.showControls !== false,
        showTab: element.showTab !== false,
        showUrl: element.showUrl !== false,
      };
    if (element.type === "image" || element.type === "svg")
      return {
        ...element,
        fillEnabled: element.fillEnabled !== false,
        fitMode: element.fitMode || "fit",
      };
    if (element.type === "terminal")
      return {
        ...element,
        fillEnabled: element.fillEnabled !== false,
        variant: element.variant || "terminal",
        title: element.title || "zsh — 80×24",
        content: element.content ?? "",
        theme: element.theme || "dark",
        fontSize: element.fontSize || 13,
        showLineNumbers: Boolean(element.showLineNumbers),
        showControls: element.showControls !== false,
      };
    if (element.type !== "line" && element.type !== "path")
      return { ...element, fillEnabled: element.fillEnabled !== false };
    const points = (element.points || [])
      .filter(
        (point) =>
          Number.isFinite(point?.x) && Number.isFinite(point?.y),
      )
      .map((point) => ({ x: Number(point.x), y: Number(point.y) }));
    const recovered =
      points.length >= 2
        ? points
        : [
            { x: element.x, y: element.y + element.height / 2 },
            {
              x: element.x + Math.max(120, element.width),
              y: element.y + element.height / 2,
            },
          ];
    return {
      ...element,
      fillEnabled: element.fillEnabled !== false,
      points: recovered,
      ...pathBounds(recovered),
    };
  }),
  assets: document.assets || [],
});

export const templateDocument = (
  kind: "pipeline" | "integrations" | "hero" = "integrations",
): MinifigDocument => {
  const document = emptyDocument();
  document.metadata.name =
    kind === "pipeline"
      ? "Pipeline map"
      : kind === "hero"
        ? "Browser hero"
        : "Integration map";
  if (kind === "hero")
    document.elements = [
      createElement("browser", 600, 380),
      createElement("blur", 800, 470),
      createElement("text", 310, 255),
    ];
  else {
    const left = createElement("rect", 310, 380);
    left.name = kind === "pipeline" ? "Production" : "Source";
    left.width = 190;
    left.height = 72;
    const right = createElement("rect", 860, 300);
    right.name = kind === "pipeline" ? "Preview branch" : "Destination";
    right.width = 210;
    right.height = 72;
    const connector: ConnectorElement = {
      id: id("connector"),
      name: "Smart connector",
      type: "connector",
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fill: solid("transparent", 0),
      radius: 0,
      stroke: { color: "#68d6aa", width: 2, linecap: "round" },
      source: { elementId: left.id, side: "right" },
      target: { elementId: right.id, side: "left" },
      mode: "bezier",
      dashed: kind === "pipeline",
      arrowEnd: true,
    };
    document.elements = [
      createElement("blur", 600, 360),
      left,
      right,
      connector,
    ];
  }
  return document;
};

type History = { past: MinifigDocument[]; future: MinifigDocument[] };
type Store = History & {
  document: MinifigDocument;
  selectedIds: string[];
  activeTool: Tool;
  zoom: number;
  pan: { x: number; y: number };
  dirty: boolean;
  interactionStart?: MinifigDocument;
  interactionChanged: boolean;
  clipboard: ElementNode[];
  setDocument: (document: MinifigDocument) => void;
  markSaved: () => void;
  setTool: (tool: Tool) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  select: (ids: string[], additive?: boolean) => void;
  selectAll: () => void;
  addElement: (element: ElementNode) => void;
  insert: (kind: InsertKind, x?: number, y?: number) => void;
  addAsset: (asset: Asset) => void;
  updateElement: (id: string, patch: Partial<ElementNode>) => void;
  updateMany: (patches: { id: string; patch: Partial<ElementNode> }[]) => void;
  beginInteraction: () => void;
  updateElementTransient: (id: string, patch: Partial<ElementNode>) => void;
  updateManyTransient: (
    patches: { id: string; patch: Partial<ElementNode> }[],
  ) => void;
  commitInteraction: () => void;
  updateCanvas: (patch: Partial<MinifigDocument["canvas"]>) => void;
  renameDocument: (name: string) => void;
  removeSelected: () => void;
  removeAll: () => void;
  duplicateSelected: () => void;
  copySelected: () => void;
  pasteCopied: () => void;
  reorderElements: (sourceId: string, targetId: string) => void;
  alignSelected: (alignment: Alignment) => void;
  linkSelected: (lock?: boolean) => void;
  unlinkSelected: () => void;
  setSelectedLocked: (locked: boolean) => void;
  undo: () => void;
  redo: () => void;
};

export const useEditorStore = create<Store>((set) => {
  const history = (state: Store): History & { dirty: true } => ({
    past: [...state.past, state.document].slice(-60),
    future: [],
    dirty: true,
  });
  const touch = (document: MinifigDocument) => ({
    ...document,
    metadata: { ...document.metadata, updatedAt: now() },
  });
  return {
    document: emptyDocument(),
    selectedIds: [],
    activeTool: "select",
    zoom: 0.82,
    pan: { x: 0, y: 0 },
    dirty: false,
    interactionStart: undefined,
    interactionChanged: false,
    clipboard: [],
    past: [],
    future: [],
    setDocument: (document) =>
      set({
        document: normalizeDocument(document),
        selectedIds: [],
        activeTool: "select",
        past: [],
        future: [],
        dirty: false,
        interactionStart: undefined,
        interactionChanged: false,
        clipboard: [],
        pan: { x: 0, y: 0 },
        zoom: 0.82,
      }),
    markSaved: () => set({ dirty: false }),
    setTool: (activeTool) => set({ activeTool }),
    setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(3.5, zoom)) }),
    setPan: (pan) => set({ pan }),
    select: (ids, additive = false) =>
      set((state) => {
        const requested = new Set(ids);
        const groupIds = new Set(
          state.document.elements
            .filter((element) => requested.has(element.id) && element.groupId)
            .map((element) => element.groupId!),
        );
        const expanded = state.document.elements
          .filter(
            (element) =>
              requested.has(element.id) ||
              (element.groupId && groupIds.has(element.groupId)),
          )
          .map((element) => element.id);
        if (!additive) return { selectedIds: expanded };
        const next = [...state.selectedIds];
        const removing = expanded.every((item) => next.includes(item));
        expanded.forEach((item) => {
          const index = next.indexOf(item);
          if (removing && index >= 0) next.splice(index, 1);
          if (!removing && index < 0) next.push(item);
        });
        return { selectedIds: next };
      }),
    selectAll: () =>
      set((state) => ({
        selectedIds: state.document.elements
          .filter((element) => !element.locked)
          .map((element) => element.id),
      })),
    addElement: (element) =>
      set((state) => ({
        document: touch({
          ...state.document,
          elements: [...state.document.elements, element],
        }),
        selectedIds: [element.id],
        ...history(state),
      })),
    insert: (kind, x = 600, y = 380) =>
      set((state) => {
        const element = createElement(kind, x, y);
        return {
          document: touch({
            ...state.document,
            elements: [...state.document.elements, element],
          }),
          selectedIds: [element.id],
          activeTool: "select",
          ...history(state),
        };
      }),
    addAsset: (asset) =>
      set((state) => ({
        document: touch({
          ...state.document,
          assets: [...state.document.assets, asset],
        }),
        ...history(state),
      })),
    updateElement: (elementId, patch) =>
      set((state) => ({
        document: touch({
          ...state.document,
          elements: state.document.elements.map((element) =>
            element.id === elementId
              ? applyElementPatch(element, patch)
              : element,
          ),
        }),
        ...history(state),
      })),
    updateMany: (patches) =>
      set((state) => {
        const byId = new Map(patches.map((item) => [item.id, item.patch]));
        return {
          document: touch({
          ...state.document,
          elements: state.document.elements.map((element) =>
            byId.has(element.id)
                ? applyElementPatch(element, byId.get(element.id)!)
                : element,
            ),
          }),
          ...history(state),
        };
      }),
    beginInteraction: () =>
      set((state) => ({
        interactionStart: state.document,
        interactionChanged: false,
      })),
    updateElementTransient: (elementId, patch) =>
      set((state) => ({
        document: touch({
          ...state.document,
          elements: state.document.elements.map((element) =>
            element.id === elementId
              ? applyElementPatch(element, patch)
              : element,
          ),
        }),
        dirty: true,
        interactionChanged: true,
      })),
    updateManyTransient: (patches) =>
      set((state) => {
        const byId = new Map(patches.map((item) => [item.id, item.patch]));
        return {
          document: touch({
            ...state.document,
            elements: state.document.elements.map((element) =>
              byId.has(element.id)
                ? applyElementPatch(element, byId.get(element.id)!)
                : element,
            ),
          }),
          dirty: true,
          interactionChanged: true,
        };
      }),
    commitInteraction: () =>
      set((state) => {
        if (!state.interactionStart || !state.interactionChanged)
          return {
            interactionStart: undefined,
            interactionChanged: false,
          };
        return {
          past: [...state.past, state.interactionStart].slice(-60),
          future: [],
          dirty: true,
          interactionStart: undefined,
          interactionChanged: false,
        };
      }),
    updateCanvas: (patch) =>
      set((state) => ({
        document: touch({
          ...state.document,
          canvas: { ...state.document.canvas, ...patch },
        }),
        ...history(state),
      })),
    renameDocument: (name) =>
      set((state) => ({
        document: touch({
          ...state.document,
          metadata: { ...state.document.metadata, name },
        }),
        ...history(state),
      })),
    removeSelected: () =>
      set((state) => {
        const removedIds = new Set(
          state.document.elements
            .filter(
              (element) =>
                state.selectedIds.includes(element.id) && !element.locked,
            )
            .map((element) => element.id),
        );
        if (!removedIds.size) return state;
        return {
          document: touch({
            ...state.document,
            elements: state.document.elements.filter(
              (element) =>
                !removedIds.has(element.id) &&
                !(
                  element.type === "connector" &&
                  !element.locked &&
                  (removedIds.has(element.source.elementId) ||
                    removedIds.has(element.target.elementId))
                ),
            ),
          }),
          selectedIds: state.selectedIds.filter(
            (elementId) => !removedIds.has(elementId),
          ),
          ...history(state),
        };
      }),
    removeAll: () =>
      set((state) => ({
        document: touch({ ...state.document, elements: [], assets: [] }),
        selectedIds: [],
        ...history(state),
      })),
    duplicateSelected: () =>
      set((state) => {
        const selected = state.document.elements.filter(
          (element) =>
            state.selectedIds.includes(element.id) && !element.locked,
        );
        const copies = cloneElements(selected);
        return {
          document: touch({
            ...state.document,
            elements: [...state.document.elements, ...copies],
          }),
          selectedIds: copies.map((copy) => copy.id),
          ...history(state),
        };
      }),
    copySelected: () =>
      set((state) => ({
        clipboard: structuredClone(
          state.document.elements.filter((element) =>
            state.selectedIds.includes(element.id),
          ),
        ),
      })),
    pasteCopied: () =>
      set((state) => {
        if (!state.clipboard.length) return state;
        const copies = cloneElements(state.clipboard);
        return {
          document: touch({
            ...state.document,
            elements: [...state.document.elements, ...copies],
          }),
          selectedIds: copies.map((copy) => copy.id),
          clipboard: structuredClone(copies),
          ...history(state),
        };
      }),
    reorderElements: (sourceId, targetId) =>
      set((state) => {
        const elements = [...state.document.elements];
        const sourceIndex = elements.findIndex(
          (element) => element.id === sourceId,
        );
        const targetIndex = elements.findIndex(
          (element) => element.id === targetId,
        );
        if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex)
          return state;
        const [source] = elements.splice(sourceIndex, 1);
        elements.splice(targetIndex, 0, source);
        return {
          document: touch({ ...state.document, elements }),
          ...history(state),
        };
      }),
    alignSelected: (alignment) =>
      set((state) => {
        const selected = state.document.elements.filter(
          (element) =>
            state.selectedIds.includes(element.id) &&
            element.type !== "connector" &&
            !element.locked,
        );
        if (!selected.length) return state;
        const minX = Math.min(...selected.map((element) => element.x));
        const minY = Math.min(...selected.map((element) => element.y));
        const maxX = Math.max(
          ...selected.map((element) => element.x + element.width),
        );
        const maxY = Math.max(
          ...selected.map((element) => element.y + element.height),
        );
        const single = selected.length === 1;
        const target = single
          ? {
              left: 0,
              right: state.document.canvas.width,
              top: 0,
              bottom: state.document.canvas.height,
              center: state.document.canvas.width / 2,
              middle: state.document.canvas.height / 2,
            }
          : {
              left: minX,
              right: maxX,
              top: minY,
              bottom: maxY,
              center: (minX + maxX) / 2,
              middle: (minY + maxY) / 2,
            };
        const patches = new Map<string, Partial<ElementNode>>();
        if (
          alignment === "distribute-horizontal" &&
          selected.length >= 3
        ) {
          const ordered = [...selected].sort((a, b) => a.x - b.x);
          const totalWidth = ordered.reduce(
            (sum, element) => sum + element.width,
            0,
          );
          const gap = (maxX - minX - totalWidth) / (ordered.length - 1);
          let cursor = minX;
          ordered.forEach((element) => {
            patches.set(element.id, { x: cursor });
            cursor += element.width + gap;
          });
        } else if (
          alignment === "distribute-vertical" &&
          selected.length >= 3
        ) {
          const ordered = [...selected].sort((a, b) => a.y - b.y);
          const totalHeight = ordered.reduce(
            (sum, element) => sum + element.height,
            0,
          );
          const gap = (maxY - minY - totalHeight) / (ordered.length - 1);
          let cursor = minY;
          ordered.forEach((element) => {
            patches.set(element.id, { y: cursor });
            cursor += element.height + gap;
          });
        } else {
          selected.forEach((element) => {
            if (alignment === "left")
              patches.set(element.id, { x: target.left });
            if (alignment === "center")
              patches.set(element.id, {
                x: target.center - element.width / 2,
              });
            if (alignment === "right")
              patches.set(element.id, {
                x: target.right - element.width,
              });
            if (alignment === "top")
              patches.set(element.id, { y: target.top });
            if (alignment === "middle")
              patches.set(element.id, {
                y: target.middle - element.height / 2,
              });
            if (alignment === "bottom")
              patches.set(element.id, {
                y: target.bottom - element.height,
              });
          });
        }
        if (!patches.size) return state;
        return {
          document: touch({
            ...state.document,
            elements: state.document.elements.map((element) =>
              patches.has(element.id)
                ? applyElementPatch(element, patches.get(element.id)!)
                : element,
            ),
          }),
          ...history(state),
        };
      }),
    linkSelected: (lock = false) =>
      set((state) => {
        if (state.selectedIds.length < 2) return state;
        const groupId = id("group");
        return {
          document: touch({
            ...state.document,
            elements: state.document.elements.map((element) =>
              state.selectedIds.includes(element.id)
                ? { ...element, groupId, groupLocked: lock }
                : element,
            ),
          }),
          ...history(state),
        };
      }),
    unlinkSelected: () =>
      set((state) => ({
        document: touch({
          ...state.document,
          elements: state.document.elements.map((element) =>
            state.selectedIds.includes(element.id)
              ? {
                  ...element,
                  groupId: undefined,
                  groupLocked: undefined,
                }
              : element,
          ),
        }),
        ...history(state),
      })),
    setSelectedLocked: (locked) =>
      set((state) => ({
        document: touch({
          ...state.document,
          elements: state.document.elements.map((element) =>
            state.selectedIds.includes(element.id)
              ? { ...element, locked }
              : element,
          ),
        }),
        ...history(state),
      })),
    undo: () =>
      set((state) => {
        const document = state.past[state.past.length - 1];
        return document
          ? {
              document,
              past: state.past.slice(0, -1),
              future: [state.document, ...state.future],
              dirty: true,
              interactionStart: undefined,
              interactionChanged: false,
            }
          : state;
      }),
    redo: () =>
      set((state) => {
        const document = state.future[0];
        return document
          ? {
              document,
              past: [...state.past, state.document],
              future: state.future.slice(1),
              dirty: true,
              interactionStart: undefined,
              interactionChanged: false,
            }
          : state;
      }),
  };
});

export { id, solid };
