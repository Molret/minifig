import {
  Browser,
  Circle,
  DotsSixVertical,
  Drop,
  Eye,
  EyeSlash,
  ImageSquare,
  LineSegment,
  Link,
  LinkBreak,
  Lock,
  LockOpen,
  PaintBrush,
  Rectangle,
  Stack,
  Terminal,
  TextT,
  Triangle,
  UploadSimple,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createElement, id, type InsertKind } from "../elements";
import { templateDocument, useEditorStore } from "../store";
import type { Asset } from "../types";

const creationItems: {
  kind: InsertKind;
  label: string;
  icon: React.ReactNode;
  className?: string;
}[] = [
  { kind: "square", label: "Square", icon: <span className="square-icon" /> },
  { kind: "rect", label: "Rectangle", icon: <Rectangle size={23} /> },
  { kind: "ellipse", label: "Ellipse", icon: <Circle size={23} /> },
  { kind: "triangle", label: "Triangle", icon: <Triangle size={23} /> },
  { kind: "text", label: "Text", icon: <TextT size={23} /> },
];
const lineItems: { kind: InsertKind; label: string; icon: React.ReactNode }[] =
  [
    { kind: "line", label: "Straight line", icon: <LineSegment size={21} /> },
    {
      kind: "dashed-line",
      label: "Dashed line",
      icon: <span className="dashed-icon" />,
    },
    {
      kind: "path",
      label: "Guided curve",
      icon: <span className="curve-icon" />,
    },
  ];

export function LeftPanel({
  onImport,
}: {
  onImport: (files: FileList | File[]) => void;
}) {
  const store = useEditorStore();
  const { document, selectedIds } = store;
  const [tab, setTab] = useState<"create" | "uploads" | "layers">("create");
  const [dragId, setDragId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    elementId: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const insert = (kind: InsertKind) =>
    store.addElement(
      createElement(
        kind,
        document.canvas.width / 2,
        document.canvas.height / 2,
      ),
    );
  const startToolDrag = (event: React.DragEvent, kind: InsertKind) =>
    event.dataTransfer.setData("application/minifig-tool", kind);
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
  const selectedElements = document.elements.filter((element) =>
    selectedIds.includes(element.id),
  );
  const allSelectedLocked =
    selectedElements.length > 0 &&
    selectedElements.every((element) => element.locked);
  const selectionHasLink = selectedElements.some((element) => element.groupId);
  return (
    <aside className="left-panel">
      <div className="panel-tabs">
        <button
          className={tab === "create" ? "active" : ""}
          onClick={() => setTab("create")}
        >
          Assets
        </button>
        <button
          className={tab === "uploads" ? "active" : ""}
          onClick={() => setTab("uploads")}
        >
          Uploads
        </button>
        <button
          className={tab === "layers" ? "active" : ""}
          onClick={() => setTab("layers")}
        >
          Layers
        </button>
      </div>
      {tab === "create" && (
        <div className="panel-scroll">
          <section className="asset-section">
            <header>
              <span>Shapes</span>
              <small>Drag or click</small>
            </header>
            <div className="asset-grid">
              {creationItems.map((item) => (
                <button
                  draggable
                  key={item.kind}
                  onDragStart={(event) => startToolDrag(event, item.kind)}
                  onClick={() => insert(item.kind)}
                >
                  <span className="asset-icon">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="asset-section">
            <header>
              <span>Lines & paths</span>
              <small>Editable points</small>
            </header>
            <div className="asset-list">
              {lineItems.map((item) => (
                <button
                  draggable
                  key={item.kind}
                  onDragStart={(event) => startToolDrag(event, item.kind)}
                  onClick={() => insert(item.kind)}
                >
                  <span className="asset-icon small">{item.icon}</span>
                  <span>{item.label}</span>
                  <small>
                    {item.kind === "path"
                      ? "Morph"
                      : item.kind === "dashed-line"
                        ? "Dashed"
                        : "Line"}
                  </small>
                </button>
              ))}
            </div>
          </section>
          <section className="asset-section">
            <header>
              <span>Visual tools</span>
              <small>Build atmosphere</small>
            </header>
            <div className="asset-grid visual-grid">
              <button
                draggable
                onDragStart={(event) => startToolDrag(event, "blur")}
                onClick={() => insert("blur")}
              >
                <span className="asset-icon gradient-orb">
                  <Drop size={20} />
                </span>
                <span>Gradient blur</span>
              </button>
              <button onClick={() => store.setTool("brush")}>
                <span className="asset-icon">
                  <PaintBrush size={23} />
                </span>
                <span>Brush</span>
              </button>
              <button
                draggable
                onDragStart={(event) => startToolDrag(event, "browser")}
                onClick={() => insert("browser")}
              >
                <span className="asset-icon">
                  <Browser size={23} />
                </span>
                <span>Browser</span>
              </button>
              <button
                draggable
                onDragStart={(event) => startToolDrag(event, "terminal")}
                onClick={() => insert("terminal")}
              >
                <span className="asset-icon">
                  <Terminal size={23} />
                </span>
                <span>Terminal</span>
              </button>
              <button
                onClick={() => {
                  store.setTool("image");
                  setTab("uploads");
                }}
              >
                <span className="asset-icon">
                  <ImageSquare size={23} />
                </span>
                <span>Image</span>
              </button>
            </div>
          </section>
          <section className="asset-section presets">
            <header>
              <span>Starting points</span>
              <small>Editable</small>
            </header>
            <button
              className="preset-row"
              onClick={() =>
                store.setDocument(templateDocument("integrations"))
              }
            >
              <span className="preset-thumb integrations" />
              <span>
                <strong>Integration map</strong>
                <small>Nodes & guided connectors</small>
              </span>
            </button>
            <button
              className="preset-row"
              onClick={() => store.setDocument(templateDocument("hero"))}
            >
              <span className="preset-thumb browser" />
              <span>
                <strong>Browser hero</strong>
                <small>Mockup & fading glow</small>
              </span>
            </button>
          </section>
        </div>
      )}
      {tab === "uploads" && (
        <div className="panel-scroll uploads-panel">
          <button
            className="upload-drop"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              onImport(event.dataTransfer.files);
            }}
          >
            <UploadSimple size={24} />
            <strong>Drop images or SVGs</strong>
            <span>PNG, JPG, WebP, SVG and fonts</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            hidden
            multiple
            accept="image/*,.svg,.ttf,.otf,.woff,.woff2"
            onChange={(event) =>
              event.target.files && onImport(event.target.files)
            }
          />
          {document.assets.length === 0 ? (
            <div className="asset-empty">
              <ImageSquare size={25} />
              <span>Imported assets will stay inside your .minifig file.</span>
            </div>
          ) : (
            <div className="uploaded-grid">
              {document.assets.map((asset) => (
                <button
                  key={asset.id}
                  onClick={() => addAssetToCanvas(asset, store)}
                >
                  <img src={asset.dataUrl} alt="" />
                  <span>{asset.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {tab === "layers" && (
        <div className="panel-scroll layers-panel">
          <div className="layers-heading">
            <span>{document.elements.length} elements</span>
            <button onClick={store.selectAll}>Select all</button>
          </div>
          {document.elements.length === 0 ? (
            <div className="asset-empty">
              <Stack size={25} />
              <span>Your layers appear here after you add something.</span>
            </div>
          ) : (
            <div role="listbox" aria-label="Layers" aria-multiselectable="true">
            {[...document.elements].reverse().map((element) => (
              <div
                draggable
                key={element.id}
                role="option"
                tabIndex={0}
                aria-selected={selectedIds.includes(element.id)}
                className={
                  selectedIds.includes(element.id)
                    ? "layer-row active"
                    : "layer-row"
                }
                onClick={(event) => store.select([element.id], event.shiftKey)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    store.select([element.id], event.shiftKey);
                  }
                  if (
                    event.key === "ContextMenu" ||
                    (event.shiftKey && event.key === "F10")
                  ) {
                    event.preventDefault();
                    const bounds = event.currentTarget.getBoundingClientRect();
                    if (!selectedIds.includes(element.id))
                      store.select([element.id]);
                    setContextMenu({
                      x: Math.min(bounds.left + 24, window.innerWidth - 210),
                      y: Math.min(bounds.bottom, window.innerHeight - 230),
                      elementId: element.id,
                    });
                  }
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  if (!selectedIds.includes(element.id))
                    store.select([element.id]);
                  setContextMenu({
                    x: Math.min(event.clientX, window.innerWidth - 210),
                    y: Math.min(event.clientY, window.innerHeight - 230),
                    elementId: element.id,
                  });
                }}
                onDragStart={() => setDragId(element.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragId) store.reorderElements(dragId, element.id);
                  setDragId(null);
                }}
              >
                <DotsSixVertical className="drag-grip" size={15} />
                <span className={`layer-kind ${element.type}`} />
                <span className="layer-title">
                  {element.groupId && (
                    <>
                      <Link
                        className="layer-link"
                        size={11}
                        aria-label="Linked layer"
                      />
                      {element.groupLocked && (
                        <Lock
                          className="layer-group-lock"
                          size={10}
                          aria-label="Relationship locked"
                        />
                      )}
                    </>
                  )}
                  <span>{element.name}</span>
                </span>
                <button
                  aria-label={
                    element.visible
                      ? `Hide ${element.name}`
                      : `Show ${element.name}`
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    store.updateElement(element.id, {
                      visible: !element.visible,
                    });
                  }}
                >
                  {element.visible ? <Eye size={15} /> : <EyeSlash size={15} />}
                </button>
                <button
                  aria-label={
                    element.locked
                      ? `Unlock ${element.name}`
                      : `Lock ${element.name}`
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    store.updateElement(element.id, {
                      locked: !element.locked,
                    });
                  }}
                >
                  {element.locked ? <Lock size={14} /> : <LockOpen size={14} />}
                </button>
              </div>
            ))}
            </div>
          )}
          {contextMenu && (
            <div
              className="layer-context-menu"
              role="menu"
              aria-label="Layer actions"
              style={{ left: contextMenu.x, top: contextMenu.y }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="context-menu-heading">
                {selectedIds.length} selected
              </div>
              <button
                role="menuitem"
                disabled={selectedIds.length < 2}
                onClick={() => {
                  store.linkSelected();
                  setContextMenu(null);
                }}
              >
                <Link size={14} />
                <span>
                  <strong>Link selection</strong>
                  <small>Select and move them together</small>
                </span>
              </button>
              <button
                role="menuitem"
                disabled={selectedIds.length < 2}
                onClick={() => {
                  store.linkSelected(true);
                  setContextMenu(null);
                }}
              >
                <Lock size={14} />
                <span>
                  <strong>Link and lock</strong>
                  <small>Keep the association fixed</small>
                </span>
              </button>
              <button
                role="menuitem"
                disabled={!selectionHasLink}
                onClick={() => {
                  store.unlinkSelected();
                  setContextMenu(null);
                }}
              >
                <LinkBreak size={14} />
                <span>
                  <strong>Unlink</strong>
                  <small>Return to independent layers</small>
                </span>
              </button>
              <div className="context-menu-divider" />
              <button
                role="menuitem"
                onClick={() => {
                  store.setSelectedLocked(!allSelectedLocked);
                  setContextMenu(null);
                }}
              >
                {allSelectedLocked ? (
                  <LockOpen size={14} />
                ) : (
                  <Lock size={14} />
                )}
                <span>
                  <strong>
                    {allSelectedLocked ? "Unlock selection" : "Lock selection"}
                  </strong>
                  <small>
                    {allSelectedLocked
                      ? "Allow canvas editing"
                      : "Prevent accidental changes"}
                  </small>
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function addAssetToCanvas(
  asset: Asset,
  store: ReturnType<typeof useEditorStore.getState>,
) {
  store.addElement({
    ...createElement(
      "rect",
      store.document.canvas.width / 2,
      store.document.canvas.height / 2,
    ),
    id: id("image"),
    name: asset.name,
    type: asset.mime === "image/svg+xml" ? "svg" : "image",
    assetId: asset.dataUrl,
    width: 320,
    height: 220,
    fill: { kind: "solid", color: "transparent" },
  });
}
