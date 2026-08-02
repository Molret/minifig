import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ClipboardText,
  Copy,
  CopySimple,
  DownloadSimple,
  FilePlus,
  FolderOpen,
  FloppyDisk,
  SidebarSimple,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { id, solid } from "./elements";
import { CanvasWorkspace } from "./editor/CanvasWorkspace";
import { Inspector } from "./editor/Inspector";
import { LeftPanel } from "./editor/LeftPanel";
import { documentToSvg, download } from "./export";
import {
  createExportPlan,
  type ExportPresetId,
} from "./export-options";
import { emptyDocument, useEditorStore, type Tool } from "./store";
import type { Asset, ImageElement } from "./types";

function IconButton({
  label,
  children,
  onClick,
  disabled,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

const projectSchema = z
  .object({
    version: z.literal(1),
    metadata: z.object({
      name: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
    canvas: z.object({
      width: z.number().positive(),
      height: z.number().positive(),
      background: z.object({ kind: z.enum(["solid", "linear", "radial"]) }).passthrough(),
    }).passthrough(),
    elements: z.array(z.object({ id: z.string(), type: z.string() }).passthrough()),
    assets: z.array(z.object({ id: z.string() }).passthrough()),
  })
  .passthrough();

function readImageDimensions(dataUrl: string) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve({
        width: Math.max(1, image.naturalWidth),
        height: Math.max(1, image.naturalHeight),
      });
    image.onerror = () => resolve({ width: 360, height: 240 });
    image.src = dataUrl;
  });
}

export function App() {
  const store = useEditorStore();
  const [hydrated, setHydrated] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat] = useState<"svg" | "png" | "webp">("svg");
  const [exportTarget, setExportTarget] = useState<"scene" | "selection">(
    "scene",
  );
  const [exportScale, setExportScale] = useState<1 | 2 | 4>(2);
  const [exportBackground, setExportBackground] = useState<
    "document" | "transparent"
  >("document");
  const [exportPreset, setExportPreset] = useState<
    ExportPresetId | "none"
  >("none");
  const [exportPadding, setExportPadding] = useState(0);
  const [notice, setNotice] = useState("");
  const [leftOpen, setLeftOpen] = useState(
    () => !window.matchMedia("(max-width: 900px)").matches,
  );
  const [rightOpen, setRightOpen] = useState(
    () => !window.matchMedia("(max-width: 1100px)").matches,
  );
  const projectInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const exportCloseButton = useRef<HTMLButtonElement>(null);
  const exportModal = useRef<HTMLDivElement>(null);
  const autosaveErrorShown = useRef(false);
  const toastTimer = useRef<number>();
  const toast = (message: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setNotice(message);
    toastTimer.current = window.setTimeout(() => setNotice(""), 1800);
  };
  const save = () => {
    download(
      new Blob([JSON.stringify(store.document, null, 2)], {
        type: "application/json",
      }),
      `${store.document.metadata.name.replace(/\s+/g, "-").toLowerCase()}.minifig`,
    );
    store.markSaved();
    toast("Project saved locally");
  };
  const importFiles = (files: FileList | File[]) =>
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result);
        let asset: Asset = {
          id: id("asset"),
          name: file.name,
          mime: file.type,
          dataUrl,
        };
        if (
          /font|woff|ttf|otf/.test(file.type) ||
          /\.(woff2?|ttf|otf)$/i.test(file.name)
        ) {
          store.addAsset(asset);
          const family = file.name.replace(/\.[^.]+$/, "");
          try {
            const face = new FontFace(family, `url(${dataUrl})`);
            await face.load();
            document.fonts.add(face);
            toast(`${family} font added`);
          } catch {
            toast("The font could not be loaded");
          }
          return;
        }
        if (!file.type.startsWith("image/") && file.type !== "image/svg+xml") {
          store.addAsset(asset);
          return;
        }
        const intrinsic = await readImageDimensions(dataUrl);
        asset = { ...asset, ...intrinsic };
        store.addAsset(asset);
        const maximumInitialWidth = Math.min(
          640,
          store.document.canvas.width * 0.7,
        );
        const maximumInitialHeight = Math.min(
          480,
          store.document.canvas.height * 0.7,
        );
        const initialScale = Math.min(
          1,
          maximumInitialWidth / intrinsic.width,
          maximumInitialHeight / intrinsic.height,
        );
        const initialWidth = Math.max(1, intrinsic.width * initialScale);
        const initialHeight = Math.max(1, intrinsic.height * initialScale);
        const element: ImageElement = {
          id: id("image"),
          name: file.name,
          type: file.type === "image/svg+xml" ? "svg" : "image",
          assetId: dataUrl,
          x: store.document.canvas.width / 2 - initialWidth / 2,
          y: store.document.canvas.height / 2 - initialHeight / 2,
          width: initialWidth,
          height: initialHeight,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: solid("transparent", 0),
          radius: 16,
          stroke: undefined,
          crop: { x: 0, y: 0, scale: 1 },
          fitMode: "fit",
        };
        store.addElement(element);
      };
      reader.readAsDataURL(file);
    });
  useEffect(() => {
    if (!exportOpen) return;
    const previouslyFocused = window.document.activeElement as HTMLElement | null;
    exportCloseButton.current?.focus();
    const focusable = () =>
      Array.from(
        exportModal.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExportOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = window.document.activeElement;
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [exportOpen]);
  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("minifig:autosave:v1");
      if (saved) store.setDocument(JSON.parse(saved));
    } catch {
      try {
        localStorage.removeItem("minifig:autosave:v1");
      } catch {
        // Storage can be unavailable in strict privacy modes.
      }
    } finally {
      setHydrated(true);
    }
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          "minifig:autosave:v1",
          JSON.stringify(store.document),
        );
      } catch {
        if (!autosaveErrorShown.current) {
          autosaveErrorShown.current = true;
          toast("Local autosave is full — download the project to keep it");
        }
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hydrated, store.document]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!store.dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [store.dirty]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select, [contenteditable=true]"))
        return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        event.shiftKey ? store.redo() : store.undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
        return;
      }
      if (mod && event.key.toLowerCase() === "a") {
        event.preventDefault();
        store.selectAll();
        return;
      }
      if (mod && event.key.toLowerCase() === "d") {
        event.preventDefault();
        store.duplicateSelected();
        return;
      }
      if (mod && event.key.toLowerCase() === "c" && store.selectedIds.length) {
        event.preventDefault();
        store.copySelected();
        toast("Selection copied");
        return;
      }
      if (mod && event.key.toLowerCase() === "v" && store.clipboard.length) {
        event.preventDefault();
        store.pasteCopied();
        toast("Selection pasted");
        return;
      }
      if (
        (event.key === "Backspace" || event.key === "Delete") &&
        store.selectedIds.length
      ) {
        event.preventDefault();
        store.removeSelected();
        return;
      }
      const shortcuts: Record<string, Tool> = {
        v: "select",
        h: "hand",
        s: "square",
        r: "rect",
        o: "ellipse",
        t: "triangle",
        l: "line",
        b: "brush",
      };
      const tool = shortcuts[event.key.toLowerCase()];
      if (tool) store.setTool(tool);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store.document, store.selectedIds]);
  const loadProject = (file?: File) => {
    if (!file) return;
    file.text().then((text) => {
      try {
        const parsed = projectSchema.safeParse(JSON.parse(text));
        if (!parsed.success) throw new Error("Invalid Minifig document");
        store.setDocument(parsed.data as typeof store.document);
        toast("Project opened");
      } catch {
        toast("This .minifig file is invalid");
      }
    });
  };
  const exportFile = () => {
    let plan;
    try {
      plan = createExportPlan(store.document, {
        target:
          exportTarget === "selection" && store.selectedIds.length
            ? { mode: "selection", elementIds: store.selectedIds }
            : { mode: "scene" },
        sizing:
          exportPreset === "none"
            ? { mode: "scale", scale: exportScale }
            : { mode: "preset", preset: exportPreset },
        background: { mode: exportBackground },
        padding: exportPadding,
      });
    } catch {
      toast("Select at least one visible element before exporting");
      return;
    }
    const svg = documentToSvg(store.document, plan);
    if (format === "svg")
      download(
        new Blob([svg], { type: "image/svg+xml" }),
        `${store.document.metadata.name}.svg`,
      );
    else {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = plan.pixelWidth;
        canvas.height = plan.pixelHeight;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) {
            toast("Export failed — try a different format");
            return;
          }
          download(blob, `${store.document.metadata.name}.${format}`);
          setExportOpen(false);
          toast(`Exported ${format.toUpperCase()}`);
        }, `image/${format}`);
      };
      image.onerror = () => toast("Export failed — try a different format");
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      return;
    }
    setExportOpen(false);
    toast(`Exported ${format.toUpperCase()}`);
  };
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">m</span>
          <strong translate="no">minifig</strong>
          <span className="beta">MVP</span>
          <IconButton
            label={leftOpen ? "Hide asset panel" : "Show asset panel"}
            onClick={() => setLeftOpen((open) => !open)}
          >
            <SidebarSimple size={18} />
          </IconButton>
        </div>
        <div className="file-actions">
          <IconButton
            label="New artboard"
            onClick={() => {
              if (!store.dirty || confirm("Create a new blank artboard?"))
                store.setDocument(emptyDocument());
            }}
          >
            <FilePlus size={18} />
          </IconButton>
          <IconButton
            label="Open .minifig"
            onClick={() => projectInput.current?.click()}
          >
            <FolderOpen size={18} />
          </IconButton>
          <IconButton label="Save .minifig" onClick={save}>
            <FloppyDisk size={18} />
          </IconButton>
          <input
            ref={projectInput}
            hidden
            type="file"
            accept=".minifig,application/json"
            onChange={(event) => loadProject(event.target.files?.[0])}
          />
          <label className="document-title">
            <span className="sr-only">Canvas name</span>
            <input
              value={store.document.metadata.name}
              aria-label="Canvas name"
              spellCheck={false}
              onChange={(event) => store.renameDocument(event.target.value)}
              onBlur={(event) => {
                if (!event.target.value.trim())
                  store.renameDocument("Untitled canvas");
              }}
            />
            {store.dirty && <i aria-label="Unsaved changes" />}
          </label>
          <span className="autosave-label">Saved locally</span>
        </div>
        <div className="top-actions">
          <IconButton
            label="Undo"
            disabled={!store.past.length}
            onClick={store.undo}
          >
            <ArrowCounterClockwise size={18} />
          </IconButton>
          <IconButton
            label="Redo"
            disabled={!store.future.length}
            onClick={store.redo}
          >
            <ArrowClockwise size={18} />
          </IconButton>
          <div className="clipboard-actions">
            <span className="top-action-divider" />
            <IconButton
              label="Duplicate selection"
              disabled={!store.selectedIds.length}
              onClick={store.duplicateSelected}
            >
              <CopySimple size={18} />
            </IconButton>
            <IconButton
              label="Copy selection"
              disabled={!store.selectedIds.length}
              onClick={() => {
                store.copySelected();
                toast("Selection copied");
              }}
            >
              <Copy size={18} />
            </IconButton>
            <IconButton
              label="Paste selection"
              disabled={!store.clipboard.length}
              onClick={store.pasteCopied}
            >
              <ClipboardText size={18} />
            </IconButton>
          </div>
          <IconButton
            label={rightOpen ? "Hide properties" : "Show properties"}
            onClick={() => setRightOpen((open) => !open)}
          >
            <SlidersHorizontal size={18} />
          </IconButton>
          <button className="export-button" onClick={() => setExportOpen(true)}>
            <DownloadSimple size={16} /> Export
          </button>
        </div>
      </header>
      <div
        className={`workspace${leftOpen ? "" : " left-collapsed"}${rightOpen ? "" : " right-collapsed"}`}
      >
        <LeftPanel onImport={importFiles} />
        <CanvasWorkspace onOpenImage={() => imageInput.current?.click()} />
        <Inspector />
      </div>
      <input
        ref={imageInput}
        hidden
        type="file"
        multiple
        accept="image/*,.svg"
        onChange={(event) =>
          event.target.files && importFiles(event.target.files)
        }
      />
      {exportOpen && (
        <div
          className="modal-backdrop"
          onPointerDown={() => setExportOpen(false)}
        >
          <div
            ref={exportModal}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-title"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <small>Export scene</small>
                <h2 id="export-title">Ready for the web</h2>
              </div>
              <button
                ref={exportCloseButton}
                aria-label="Close export dialog"
                onClick={() => setExportOpen(false)}
              >
                <X size={18} />
              </button>
            </header>
            <p>Export the complete artboard without editor controls.</p>
            <div className="format-grid">
              {(["svg", "png", "webp"] as const).map((item) => (
                <button
                  key={item}
                  className={format === item ? "active" : ""}
                  onClick={() => setFormat(item)}
                >
                  <strong>{item.toUpperCase()}</strong>
                          <span>
                            {item === "svg"
                              ? "Vector"
                              : `${exportPreset === "none" ? `${exportScale}×` : "Preset"} raster`}
                          </span>
                </button>
              ))}
            </div>
            <div className="export-settings">
              <label>
                <span>Content</span>
                <select
                  value={exportTarget}
                  onChange={(event) =>
                    setExportTarget(
                      event.target.value as "scene" | "selection",
                    )
                  }
                >
                  <option value="scene">Full scene</option>
                  <option
                    value="selection"
                    disabled={!store.selectedIds.length}
                  >
                    Current selection
                  </option>
                </select>
              </label>
              <label>
                <span>Preset</span>
                <select
                  value={exportPreset}
                  onChange={(event) =>
                    setExportPreset(
                      event.target.value as ExportPresetId | "none",
                    )
                  }
                >
                  <option value="none">Custom scale</option>
                  <option value="hero">Hero · 1440×900</option>
                  <option value="card">Card · 1200×900</option>
                  <option value="og">Open Graph · 1200×630</option>
                </select>
              </label>
              {exportPreset === "none" && (
                <div className="export-scale" role="group" aria-label="Export scale">
                  {([1, 2, 4] as const).map((scale) => (
                    <button
                      key={scale}
                      className={exportScale === scale ? "active" : ""}
                      aria-pressed={exportScale === scale}
                      onClick={() => setExportScale(scale)}
                    >
                      {scale}×
                    </button>
                  ))}
                </div>
              )}
              <label>
                <span>Background</span>
                <select
                  value={exportBackground}
                  onChange={(event) =>
                    setExportBackground(
                      event.target.value as "document" | "transparent",
                    )
                  }
                >
                  <option value="document">Document</option>
                  <option value="transparent">Transparent</option>
                </select>
              </label>
              <label>
                <span>Padding</span>
                <input
                  type="number"
                  min="0"
                  value={exportPadding}
                  onChange={(event) =>
                    setExportPadding(Math.max(0, Number(event.target.value)))
                  }
                />
              </label>
            </div>
            <button className="primary-button" onClick={exportFile}>
              <DownloadSimple size={17} /> Download {format.toUpperCase()}
            </button>
          </div>
        </div>
      )}
      {notice && (
        <div className="toast" role="status" aria-live="polite">
          {notice}
        </div>
      )}
    </div>
  );
}
