import { Copy, CopySimple, Hand, Lock, LockOpen, Minus, Plus, Trash } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createElement, id, pathBounds, smoothPath, solid } from "../elements";
import { useEditorStore } from "../store";
import type { Asset, ElementNode, LineElement, Point } from "../types";
import { CanvasElement } from "./CanvasElement";
import { PaintDefinition, paintValue } from "./PaintDefs";
import { ToolDock } from "./ToolDock";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
type Interaction =
  | { kind: "pan"; client: Point; pan: Point }
  | { kind: "marquee"; start: Point; current: Point }
  | {
      kind: "move";
      start: Point;
      originals: { id: string; x: number; y: number; points?: Point[] }[];
      bounds: { x: number; y: number; width: number; height: number };
    }
  | { kind: "resize"; start: Point; handle: Handle; original: ElementNode }
  | { kind: "rotate"; center: Point; startAngle: number; original: ElementNode }
  | { kind: "point"; element: LineElement; pointIndex: number }
  | {
      kind: "draw";
      tool: "line" | "dashed-line" | "path" | "brush";
      points: Point[];
    };

const handles: { id: Handle; x: number; y: number; cursor: string }[] = [
  { id: "nw", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "n", x: 0.5, y: 0, cursor: "ns-resize" },
  { id: "ne", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "e", x: 1, y: 0.5, cursor: "ew-resize" },
  { id: "se", x: 1, y: 1, cursor: "nwse-resize" },
  { id: "s", x: 0.5, y: 1, cursor: "ns-resize" },
  { id: "sw", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "w", x: 0, y: 0.5, cursor: "ew-resize" },
];

export function CanvasWorkspace({ onOpenImage }: { onOpenImage: () => void }) {
  const store = useEditorStore();
  const { document, selectedIds, activeTool, zoom, pan } = store;
  const svgRef = useRef<SVGSVGElement>(null);
  const spacePressed = useRef(false);
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{
    vertical?: number;
    horizontal?: number;
    verticalLabel?: string;
    horizontalLabel?: string;
  } | null>(null);
  useEffect(() => {
    const viewport = svgRef.current?.parentElement;
    if (!viewport) return;
    const fit = () =>
      store.setZoom(
        Math.min(
          1,
          Math.max(
            0.2,
            Math.min(
              (viewport.clientWidth - 72) / document.canvas.width,
              (viewport.clientHeight - 96) / document.canvas.height,
            ),
          ),
        ),
      );
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    fit();
    return () => observer.disconnect();
  }, [document.canvas.width, document.canvas.height]);
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      return Boolean(
        element?.closest("input, textarea, select, [contenteditable='true']"),
      );
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isEditableTarget(event.target)) return;
      event.preventDefault();
      if (spacePressed.current) return;
      spacePressed.current = true;
      setIsSpacePanning(true);
    };
    const keyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      spacePressed.current = false;
      setIsSpacePanning(false);
    };
    const clearSpace = () => {
      spacePressed.current = false;
      setIsSpacePanning(false);
    };
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", clearSpace);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", clearSpace);
    };
  }, []);
  const clientToCanvas = (clientX: number, clientY: number) => {
    const point = svgRef.current!.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const transformed = point.matrixTransform(
      svgRef.current!.getScreenCTM()!.inverse(),
    );
    return { x: transformed.x, y: transformed.y };
  };
  const selected =
    selectedIds.length === 1
      ? document.elements.find(
          (element) =>
            element.id === selectedIds[0] && element.visible,
        )
      : undefined;

  const beginCanvas = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as Element).closest("[data-editor-control]")) return;
    if (event.button !== 0 && event.button !== 1) return;
    const point = clientToCanvas(event.clientX, event.clientY);
    if (activeTool === "hand" || spacePressed.current || event.button === 1) {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setInteraction({
        kind: "pan",
        client: { x: event.clientX, y: event.clientY },
        pan,
      });
    } else if (activeTool === "select") {
      store.select([]);
      setInteraction({ kind: "marquee", start: point, current: point });
    } else if (
      activeTool === "line" ||
      activeTool === "dashed-line" ||
      activeTool === "path" ||
      activeTool === "brush"
    )
      setInteraction({ kind: "draw", tool: activeTool, points: [point] });
    else if (activeTool === "image") onOpenImage();
    else {
      const kind =
        activeTool === "square" ||
        activeTool === "ellipse" ||
        activeTool === "triangle" ||
        activeTool === "rect" ||
        activeTool === "text" ||
        activeTool === "blur" ||
        activeTool === "browser"
          ? activeTool
          : "rect";
      store.addElement(createElement(kind, point.x, point.y));
      store.setTool("select");
    }
  };

  const beginElement = (
    event: React.PointerEvent<SVGElement>,
    element: ElementNode,
  ) => {
    if (activeTool === "hand" || spacePressed.current || event.button === 1)
      return;
    event.stopPropagation();
    if (activeTool !== "select" || element.locked) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const relatedIds = element.groupId
      ? document.elements
          .filter((item) => item.groupId === element.groupId)
          .map((item) => item.id)
      : [element.id];
    store.select(relatedIds, event.shiftKey);
    const ids = event.shiftKey
      ? [...new Set([...selectedIds, ...relatedIds])]
      : relatedIds.every((id) => selectedIds.includes(id))
        ? selectedIds
        : relatedIds;
    const movingElements = document.elements.filter((item) =>
      ids.includes(item.id),
    );
    const minX = Math.min(...movingElements.map((item) => item.x));
    const minY = Math.min(...movingElements.map((item) => item.y));
    const maxX = Math.max(
      ...movingElements.map((item) => item.x + item.width),
    );
    const maxY = Math.max(
      ...movingElements.map((item) => item.y + item.height),
    );
    store.beginInteraction();
    setInteraction({
      kind: "move",
      start: clientToCanvas(event.clientX, event.clientY),
      originals: movingElements
        .map((item) => ({
          id: item.id,
          x: item.x,
          y: item.y,
          points:
            item.type === "line" || item.type === "path"
              ? item.points.map((point) => ({ x: point.x, y: point.y }))
              : undefined,
        })),
      bounds: {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      },
    });
  };

  const move = (event: React.PointerEvent) => {
    if (!interaction) return;
    if (interaction.kind === "pan") {
      store.setPan({
        x: interaction.pan.x + event.clientX - interaction.client.x,
        y: interaction.pan.y + event.clientY - interaction.client.y,
      });
      return;
    }
    const point = clientToCanvas(event.clientX, event.clientY);
    if (interaction.kind === "marquee")
      setInteraction({ ...interaction, current: point });
    if (interaction.kind === "move") {
      let dx = point.x - interaction.start.x;
      let dy = point.y - interaction.start.y;
      if (!event.altKey) {
        const movingIds = new Set(
          interaction.originals.map((item) => item.id),
        );
        const otherElements = document.elements.filter(
          (element) =>
            !movingIds.has(element.id) &&
            element.visible &&
            element.type !== "connector",
        );
        const xTargets = [
          { value: 0, label: "canvas left edge" },
          {
            value: document.canvas.width / 2,
            label: "canvas vertical center",
          },
          {
            value: document.canvas.width,
            label: "canvas right edge",
          },
          ...otherElements.flatMap((element) => [
            { value: element.x, label: `${element.name} left edge` },
            {
              value: element.x + element.width / 2,
              label: `${element.name} vertical center`,
            },
            {
              value: element.x + element.width,
              label: `${element.name} right edge`,
            },
          ]),
        ];
        const yTargets = [
          { value: 0, label: "canvas top edge" },
          {
            value: document.canvas.height / 2,
            label: "canvas horizontal center",
          },
          {
            value: document.canvas.height,
            label: "canvas bottom edge",
          },
          ...otherElements.flatMap((element) => [
            { value: element.y, label: `${element.name} top edge` },
            {
              value: element.y + element.height / 2,
              label: `${element.name} horizontal center`,
            },
            {
              value: element.y + element.height,
              label: `${element.name} bottom edge`,
            },
          ]),
        ];
        const xSnap = closestSnap(
          [
            interaction.bounds.x + dx,
            interaction.bounds.x + interaction.bounds.width / 2 + dx,
            interaction.bounds.x + interaction.bounds.width + dx,
          ],
          xTargets,
          8 / zoom,
        );
        const ySnap = closestSnap(
          [
            interaction.bounds.y + dy,
            interaction.bounds.y + interaction.bounds.height / 2 + dy,
            interaction.bounds.y + interaction.bounds.height + dy,
          ],
          yTargets,
          8 / zoom,
        );
        if (xSnap) dx += xSnap.adjustment;
        if (ySnap) dy += ySnap.adjustment;
        setSnapGuides({
          vertical: xSnap?.guide,
          horizontal: ySnap?.guide,
          verticalLabel: xSnap?.label,
          horizontalLabel: ySnap?.label,
        });
      } else setSnapGuides(null);
      store.updateManyTransient(
        interaction.originals.map((item) => ({
          id: item.id,
          patch: {
            x: item.x + dx,
            y: item.y + dy,
            ...(item.points
              ? {
                  points: item.points.map((pathPoint) => ({
                    x: pathPoint.x + dx,
                    y: pathPoint.y + dy,
                  })),
                }
              : {}),
          },
        })),
      );
    }
    if (interaction.kind === "draw") {
      const points =
        interaction.tool === "line" || interaction.tool === "dashed-line"
          ? [interaction.points[0], point]
          : [...interaction.points, point];
      setInteraction({ ...interaction, points });
    }
    if (interaction.kind === "point") {
      const points = interaction.element.points.map((item, index) =>
        index === interaction.pointIndex ? point : item,
      );
      store.updateElementTransient(interaction.element.id, {
        points,
        ...pathBounds(points),
      } as Partial<ElementNode>);
    }
    if (interaction.kind === "rotate") {
      const angle =
        (Math.atan2(
          point.y - interaction.center.y,
          point.x - interaction.center.x,
        ) *
          180) /
        Math.PI;
      store.updateElementTransient(interaction.original.id, {
        rotation:
          interaction.original.rotation + angle - interaction.startAngle,
      });
    }
    if (interaction.kind === "resize")
      resize(
        interaction,
        point,
        event.shiftKey ||
          interaction.original.type === "image" ||
          interaction.original.type === "svg",
      );
  };

  const resize = (
    state: Extract<Interaction, { kind: "resize" }>,
    point: Point,
    preserveRatio: boolean,
  ) => {
    const original = state.original;
    const dx = point.x - state.start.x;
    const dy = point.y - state.start.y;
    let { x, y, width, height } = original;
    if (state.handle.includes("e")) width = Math.max(12, original.width + dx);
    if (state.handle.includes("s")) height = Math.max(12, original.height + dy);
    if (state.handle.includes("w")) {
      width = Math.max(12, original.width - dx);
      x = original.x + original.width - width;
    }
    if (state.handle.includes("n")) {
      height = Math.max(12, original.height - dy);
      y = original.y + original.height - height;
    }
    if (preserveRatio && !["n", "s", "e", "w"].includes(state.handle)) {
      const ratio = original.width / original.height;
      if (Math.abs(dx) > Math.abs(dy)) height = width / ratio;
      else width = height * ratio;
      if (state.handle.includes("w"))
        x = original.x + original.width - width;
      if (state.handle.includes("n"))
        y = original.y + original.height - height;
    }
    store.updateElementTransient(original.id, { x, y, width, height });
  };

  const finish = () => {
    if (!interaction) return;
    if (interaction.kind === "marquee") {
      const x1 = Math.min(interaction.start.x, interaction.current.x);
      const y1 = Math.min(interaction.start.y, interaction.current.y);
      const x2 = Math.max(interaction.start.x, interaction.current.x);
      const y2 = Math.max(interaction.start.y, interaction.current.y);
      store.select(
        document.elements
          .filter(
            (element) =>
              !element.locked &&
              element.x >= x1 &&
              element.y >= y1 &&
              element.x + element.width <= x2 &&
              element.y + element.height <= y2,
          )
          .map((element) => element.id),
      );
    }
    if (interaction.kind === "draw" && interaction.points.length > 1) {
      const points = interaction.points;
      const minX = Math.min(...points.map((point) => point.x));
      const minY = Math.min(...points.map((point) => point.y));
      const maxX = Math.max(...points.map((point) => point.x));
      const maxY = Math.max(...points.map((point) => point.y));
      const element: LineElement = {
        id: id(interaction.tool),
        name:
          interaction.tool === "brush"
            ? "Brush stroke"
            : interaction.tool === "path"
              ? "Guided path"
              : interaction.tool === "dashed-line"
                ? "Dashed line"
                : "Line",
        type:
          interaction.tool === "path" || interaction.tool === "brush"
            ? "path"
            : "line",
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: solid("transparent", 0),
        radius: 0,
        points,
        smoothing:
          interaction.tool === "line" || interaction.tool === "dashed-line"
            ? 0
            : interaction.tool === "brush"
              ? 0.78
              : 0.62,
        dashed: interaction.tool === "dashed-line",
        stroke: {
          color: interaction.tool === "brush" ? "#8de9c0" : "#dce7e2",
          width: interaction.tool === "brush" ? 8 : 2,
          dash: interaction.tool === "dashed-line" ? "9 9" : undefined,
          linecap: "round",
        },
        brush:
          interaction.tool === "brush"
            ? {
                size: 12,
                minSize: 3,
                smoothing: 0.55,
                simplify: 0.3,
                velocityInfluence: 0.35,
                simulatedPressure: 0.7,
              }
            : undefined,
      };
      store.addElement(element);
      store.setTool("select");
    }
    if (
      interaction.kind === "move" ||
      interaction.kind === "point" ||
      interaction.kind === "rotate" ||
      interaction.kind === "resize"
    )
      store.commitInteraction();
    setInteraction(null);
    setSnapGuides(null);
  };

  const addDroppedFile = (file: File, point: Point) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const asset: Asset = {
        id: id("asset"),
        name: file.name,
        mime: file.type,
        dataUrl,
      };
      store.addAsset(asset);
      store.addElement({
        ...createElement("rect", point.x, point.y),
        id: id("image"),
        name: file.name,
        type: file.type === "image/svg+xml" ? "svg" : "image",
        assetId: dataUrl,
        width: 320,
        height: 220,
        x: point.x - 160,
        y: point.y - 110,
        fill: solid("transparent", 0),
      });
    };
    reader.readAsDataURL(file);
  };
  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const point = clientToCanvas(event.clientX, event.clientY);
    const kind = event.dataTransfer.getData("application/minifig-tool");
    if (kind)
      store.addElement(
        createElement(
          kind as Parameters<typeof createElement>[0],
          point.x,
          point.y,
        ),
      );
    else
      Array.from(event.dataTransfer.files)
        .filter((file) => file.type.startsWith("image/"))
        .forEach((file) => addDroppedFile(file, point));
  };

  const marquee =
    interaction?.kind === "marquee"
      ? {
          x: Math.min(interaction.start.x, interaction.current.x),
          y: Math.min(interaction.start.y, interaction.current.y),
          width: Math.abs(interaction.current.x - interaction.start.x),
          height: Math.abs(interaction.current.y - interaction.start.y),
        }
      : null;
  const preview =
    interaction?.kind === "draw"
      ? smoothPath(
          interaction.points,
          interaction.tool === "line" || interaction.tool === "dashed-line"
            ? 0
            : 0.7,
        )
      : "";
  return (
    <main className="canvas-shell">
      <div className="canvas-bar">
        <div>
          <strong>{document.metadata.name}</strong>
          <span>
            {document.canvas.width} × {document.canvas.height}
          </span>
        </div>
        <div className="zoom-controls">
          <button
            onClick={() => store.setZoom(zoom - 0.1)}
            aria-label="Zoom out"
          >
            <Minus size={14} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => store.setZoom(zoom + 0.1)}
            aria-label="Zoom in"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
      <div
        className={
          activeTool === "hand" || isSpacePanning
            ? "canvas-viewport hand-mode"
            : "canvas-viewport"
        }
        onPointerDown={beginCanvas}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerLeave={finish}
        onWheel={(event) => {
          event.preventDefault();
          if (event.metaKey || event.ctrlKey) {
            store.setZoom(zoom - event.deltaY * 0.001);
            return;
          }
          store.setPan({
            x: pan.x - event.deltaX - (event.shiftKey ? event.deltaY : 0),
            y: pan.y - (event.shiftKey ? 0 : event.deltaY),
          });
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
      >
        <svg
          ref={svgRef}
          className="canvas"
          width={document.canvas.width * zoom}
          height={document.canvas.height * zoom}
          viewBox={`0 0 ${document.canvas.width} ${document.canvas.height}`}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px)`,
            borderRadius: document.canvas.radius,
            backdropFilter: document.canvas.glass
              ? `blur(${document.canvas.glassBlur ?? 18}px) saturate(1.2)`
              : undefined,
          }}
          onContextMenu={(event) => {
            const target = (event.target as Element).closest<SVGElement>(
              "[data-element-id]",
            );
            const elementId = target?.dataset.elementId;
            if (!elementId) return;
            event.preventDefault();
            if (!selectedIds.includes(elementId)) store.select([elementId]);
            setContextMenu({
              x: Math.min(event.clientX, window.innerWidth - 210),
              y: Math.min(event.clientY, window.innerHeight - 230),
            });
          }}
        >
          <defs>
            <PaintDefinition
              id="canvas-fill"
              paint={document.canvas.background}
            />
            {document.elements.map((element) => (
              <PaintDefinition
                key={element.id}
                id={`fill-${element.id}`}
                paint={element.fill}
              />
            ))}
            {document.elements
              .filter((element) => element.blur)
              .map((element) => (
                <filter
                  key={element.id}
                  id={`blur-${element.id}`}
                  x="-50%"
                  y="-50%"
                  width="200%"
                  height="200%"
                >
                  <feGaussianBlur stdDeviation={element.blur} />
                </filter>
              ))}
            <pattern
              id="artboard-grid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M24 0H0V24"
                fill="none"
                stroke="#ffffff"
                strokeOpacity=".055"
                strokeWidth="1"
              />
            </pattern>
            <marker
              id="arrow"
              markerWidth="9"
              markerHeight="9"
              refX="7"
              refY="3"
              orient="auto"
            >
              <path d="M0 0L0 6L7 3Z" fill="context-stroke" />
            </marker>
            <marker
              id="arrow-start"
              markerWidth="9"
              markerHeight="9"
              refX="1"
              refY="3"
              orient="auto-start-reverse"
            >
              <path d="M7 0L7 6L0 3Z" fill="context-stroke" />
            </marker>
          </defs>
          <rect
            className="artboard-hit"
            width="100%"
            height="100%"
            fill={paintValue(document.canvas.background, "canvas-fill")}
            fillOpacity={
              document.canvas.glass
                ? (document.canvas.glassOpacity ?? 0.9)
                : 1
            }
          />
          <rect
            width="100%"
            height="100%"
            fill="url(#artboard-grid)"
            pointerEvents="none"
          />
          {document.canvas.coordinateMode === "cartesian" && (
            <g className="coordinate-axes" pointerEvents="none">
              <line
                x1={document.canvas.width / 2}
                x2={document.canvas.width / 2}
                y1="0"
                y2={document.canvas.height}
              />
              <line
                x1="0"
                x2={document.canvas.width}
                y1={document.canvas.height / 2}
                y2={document.canvas.height / 2}
              />
              <text
                x={document.canvas.width / 2 + 7}
                y={document.canvas.height / 2 - 8}
              >
                0, 0
              </text>
            </g>
          )}
          {document.elements.map((element) => (
            <CanvasElement
              key={element.id}
              element={element}
              document={document}
              selected={selectedIds.includes(element.id)}
              onPointerDown={beginElement}
            />
          ))}
          {snapGuides && (
            <g className="snap-guides" pointerEvents="none">
              {snapGuides.vertical !== undefined && (
                <>
                  <line
                    x1={snapGuides.vertical}
                    x2={snapGuides.vertical}
                    y1="0"
                    y2={document.canvas.height}
                  />
                  <text x={snapGuides.vertical + 8} y="18">
                    {snapGuides.verticalLabel}
                  </text>
                </>
              )}
              {snapGuides.horizontal !== undefined && (
                <>
                  <line
                    x1="0"
                    x2={document.canvas.width}
                    y1={snapGuides.horizontal}
                    y2={snapGuides.horizontal}
                  />
                  <text x="8" y={snapGuides.horizontal - 8}>
                    {snapGuides.horizontalLabel}
                  </text>
                </>
              )}
            </g>
          )}
          {preview && (
            <path
              d={preview}
              fill="none"
              stroke="#8de9c0"
              strokeWidth={
                interaction?.kind === "draw" && interaction.tool === "brush"
                  ? 8
                  : 2
              }
              strokeLinecap="round"
              strokeDasharray={
                interaction?.kind === "draw" &&
                interaction.tool === "dashed-line"
                  ? "9 9"
                  : undefined
              }
              pointerEvents="none"
            />
          )}
          {document.elements.length === 0 && (
            <g
              className="empty-artboard"
              pointerEvents="none"
              transform={`translate(${document.canvas.width / 2 - 120} ${document.canvas.height / 2 - 34})`}
            >
              <rect
                width="240"
                height="68"
                rx="12"
                fill="#0d1215"
                fillOpacity=".68"
                stroke="#ffffff"
                strokeOpacity=".12"
              />
              <circle cx="34" cy="34" r="15" fill="#68d6aa" fillOpacity=".14" />
              <path d="M28 34h12M34 28v12" stroke="#8de9c0" strokeWidth="1.5" />
              <text
                x="60"
                y="30"
                fill="#e5eee9"
                fontFamily="Manrope"
                fontSize="12"
                fontWeight="600"
              >
                Empty artboard
              </text>
              <text
                x="60"
                y="47"
                fill="#7f8c87"
                fontFamily="DM Mono"
                fontSize="9"
              >
                Drag an asset or choose a tool
              </text>
            </g>
          )}
          {marquee && (
            <rect
              {...marquee}
              fill="#68d6aa"
              fillOpacity=".08"
              stroke="#68d6aa"
              strokeDasharray="5 5"
              pointerEvents="none"
            />
          )}
          {selected && selected.type !== "connector" && (
            <SelectionControls
              element={selected}
              onResize={(event, handle) => {
                event.stopPropagation();
                store.beginInteraction();
                setInteraction({
                  kind: "resize",
                  start: clientToCanvas(event.clientX, event.clientY),
                  handle,
                  original: structuredClone(selected),
                });
              }}
              onRotate={(event) => {
                event.stopPropagation();
                store.beginInteraction();
                const center = {
                  x: selected.x + selected.width / 2,
                  y: selected.y + selected.height / 2,
                };
                const point = clientToCanvas(event.clientX, event.clientY);
                setInteraction({
                  kind: "rotate",
                  center,
                  startAngle:
                    (Math.atan2(point.y - center.y, point.x - center.x) * 180) /
                    Math.PI,
                  original: structuredClone(selected),
                });
              }}
              onPoint={(event, pointIndex) => {
                event.stopPropagation();
                event.currentTarget.setPointerCapture?.(event.pointerId);
                if (selected.type === "line" || selected.type === "path")
                  store.beginInteraction();
                if (selected.type === "line" || selected.type === "path")
                  setInteraction({
                    kind: "point",
                    element: {
                      ...selected,
                      points: selected.points.map((point) => ({
                        x: point.x,
                        y: point.y,
                      })),
                    },
                    pointIndex,
                  });
              }}
              onMove={(event) => beginElement(event, selected)}
            />
          )}
        </svg>
        {contextMenu && (
          <div
            className="canvas-context-menu"
            role="menu"
            aria-label="Element actions"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              role="menuitem"
              onClick={() => {
                store.duplicateSelected();
                setContextMenu(null);
              }}
            >
              <CopySimple size={15} />
              <span><strong>Duplicate</strong><small>⌘ D</small></span>
            </button>
            <button
              role="menuitem"
              onClick={() => {
                store.copySelected();
                setContextMenu(null);
              }}
            >
              <Copy size={15} />
              <span><strong>Copy</strong><small>⌘ C</small></span>
            </button>
            <button
              role="menuitem"
              onClick={() => {
                const selection = document.elements.filter((element) =>
                  selectedIds.includes(element.id),
                );
                store.setSelectedLocked(
                  !selection.every((element) => element.locked),
                );
                setContextMenu(null);
              }}
            >
              {document.elements
                .filter((element) => selectedIds.includes(element.id))
                .every((element) => element.locked) ? (
                <LockOpen size={15} />
              ) : (
                <Lock size={15} />
              )}
              <span>
                <strong>
                  {document.elements
                    .filter((element) => selectedIds.includes(element.id))
                    .every((element) => element.locked)
                    ? "Unlock"
                    : "Lock"}
                </strong>
                <small>Protect selection</small>
              </span>
            </button>
            <button
              className="danger"
              role="menuitem"
              onClick={() => {
                store.removeSelected();
                setContextMenu(null);
              }}
            >
              <Trash size={15} />
              <span><strong>Delete</strong><small>Backspace</small></span>
            </button>
          </div>
        )}
      </div>
      <ToolDock
        active={activeTool}
        onChange={store.setTool}
        onImage={onOpenImage}
      />
      <div className="canvas-help">
        <Hand size={13} /> Space/Hand to pan · Shift-click to multi-select ·
        Drag corners to resize
      </div>
    </main>
  );
}

function closestSnap(
  moving: number[],
  targets: { value: number; label: string }[],
  tolerance: number,
) {
  let best:
    | {
        adjustment: number;
        guide: number;
        distance: number;
        label: string;
      }
    | undefined;
  moving.forEach((position) => {
    targets.forEach((target) => {
      const adjustment = target.value - position;
      const distance = Math.abs(adjustment);
      if (
        distance <= tolerance &&
        (!best || distance < best.distance)
      )
        best = {
          adjustment,
          guide: target.value,
          distance,
          label: target.label,
        };
    });
  });
  return best;
}

function SelectionControls({
  element,
  onResize,
  onRotate,
  onPoint,
  onMove,
}: {
  element: ElementNode;
  onResize: (event: React.PointerEvent, handle: Handle) => void;
  onRotate: (event: React.PointerEvent) => void;
  onPoint: (event: React.PointerEvent, index: number) => void;
  onMove: (event: React.PointerEvent<SVGElement>) => void;
}) {
  if (element.type === "line" || element.type === "path")
    return (
      <g data-editor-control="true">
        <g
          className="path-move-control"
          onPointerDown={onMove}
          style={{ cursor: "move" }}
        >
          <rect
            x={element.x + element.width / 2 - 31}
            y={element.y - 34}
            width="62"
            height="20"
            rx="6"
            fill="#11181b"
            stroke="#4f8a72"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M ${element.x + element.width / 2 - 22} ${element.y - 24} H ${element.x + element.width / 2 - 14} M ${element.x + element.width / 2 - 18} ${element.y - 28} V ${element.y - 20}`}
            stroke="#91e3bd"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
          <text
            x={element.x + element.width / 2 - 8}
            y={element.y - 20.5}
            fill="#a9b8b1"
            fontFamily="DM Mono"
            fontSize="7"
            pointerEvents="none"
          >
            move line
          </text>
        </g>
        {element.points.map((point, index) => (
          <g key={index}>
            <circle
              cx={point.x}
              cy={point.y}
              r="8"
              fill="#0f1518"
              stroke="#8de9c0"
              strokeWidth="1.5"
              onPointerDown={(event) => onPoint(event, index)}
            />
            <circle
              cx={point.x}
              cy={point.y}
              r="2"
              fill="#dff8ed"
              pointerEvents="none"
            />
          </g>
        ))}
      </g>
    );
  return (
    <g
      data-editor-control="true"
      transform={`rotate(${element.rotation} ${element.x + element.width / 2} ${element.y + element.height / 2})`}
    >
      <rect
        x={element.x}
        y={element.y}
        width={element.width}
        height={element.height}
        fill="none"
        stroke="#78dfb5"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={`M ${element.x + element.width / 2} ${element.y} V ${element.y - 26}`}
        stroke="#78dfb5"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={element.x + element.width / 2}
        cy={element.y - 32}
        r="5"
        fill="#0f1518"
        stroke="#78dfb5"
        strokeWidth="1.5"
        onPointerDown={onRotate}
      />
      {handles.map((handle) => (
        <rect
          key={handle.id}
          x={element.x + element.width * handle.x - 4}
          y={element.y + element.height * handle.y - 4}
          width="8"
          height="8"
          rx="2"
          fill="#ecfff7"
          stroke="#286e54"
          strokeWidth="1"
          style={{ cursor: handle.cursor }}
          onPointerDown={(event) => onResize(event, handle.id)}
        />
      ))}
    </g>
  );
}
