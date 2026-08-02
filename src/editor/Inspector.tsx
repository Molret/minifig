import { Copy, ImageSquare, Minus, Plus, Trash } from "@phosphor-icons/react";
import { gradientPresets, pathBounds, solid } from "../elements";
import {
  flipElementHorizontal,
  flipElementVertical,
  getElementsBounds,
} from "./geometry";
import { DASH_PRESETS, dashArray, type DashPresetName } from "./shape-utils";
import { getBrowserPreset } from "./browser-utils";
import { useEditorStore, type Alignment } from "../store";
import type { BrowserElement, ElementNode, GradientStop, ImageElement, Paint, TerminalElement, TextElement } from "../types";

function NumberField({
  label,
  value,
  onChange,
  min,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        type="number"
        value={Math.round(value * 100) / 100}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function Inspector() {
  const store = useEditorStore();
  const selected = store.document.elements.filter((element) =>
    store.selectedIds.includes(element.id),
  );
  if (selected.length === 0) return <CanvasInspector />;
  if (selected.length > 1)
    return (
      <aside className="inspector">
        <InspectorHeader
          eyebrow="Selection"
          title={`${selected.length} elements`}
        />
        <section className="inspector-section">
          <div className="selection-summary">
            Edit shared properties or move the selection together.
          </div>
          <label className="range-field">
            <span>Opacity</span>
            <div>
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={selected[0].opacity}
                onChange={(event) =>
                  store.updateMany(
                    selected.map((element) => ({
                      id: element.id,
                      patch: { opacity: Number(event.target.value) },
                    })),
                  )
                }
              />
              <output>{Math.round(selected[0].opacity * 100)}%</output>
            </div>
          </label>
        </section>
        <AlignmentControls multiple />
        <InspectorActions />
      </aside>
    );
  return <ElementInspector element={selected[0]} />;
}

function InspectorHeader({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <header className="inspector-header">
      <div>
        <small>{eyebrow}</small>
        <strong>{title}</strong>
      </div>
      <span className="selection-indicator" />
    </header>
  );
}

function CanvasInspector() {
  const store = useEditorStore();
  const canvas = store.document.canvas;
  return (
    <aside className="inspector">
      <InspectorHeader eyebrow="Artboard" title="Canvas" />
      <section className="inspector-section">
        <div className="field-pair">
          <NumberField
            label="Width"
            value={canvas.width}
            min={100}
            onChange={(width) => store.updateCanvas({ width })}
          />
          <NumberField
            label="Height"
            value={canvas.height}
            min={100}
            onChange={(height) => store.updateCanvas({ height })}
          />
        </div>
        <NumberField
          label="Corner radius"
          value={canvas.radius || 0}
          min={0}
          onChange={(radius) => store.updateCanvas({ radius })}
        />
        <span className="control-label">Coordinate system</span>
        <div
          className="browser-options coordinate-options"
          role="group"
          aria-label="Coordinate system"
        >
          <button
            className={canvas.coordinateMode !== "cartesian" ? "active" : ""}
            aria-pressed={canvas.coordinateMode !== "cartesian"}
            onClick={() => store.updateCanvas({ coordinateMode: "screen" })}
          >
            Screen
          </button>
          <button
            className={canvas.coordinateMode === "cartesian" ? "active" : ""}
            aria-pressed={canvas.coordinateMode === "cartesian"}
            onClick={() =>
              store.updateCanvas({ coordinateMode: "cartesian" })
            }
          >
            Cartesian
          </button>
        </div>
        <div className="coordinate-note">
          {canvas.coordinateMode === "cartesian"
            ? "Origin at canvas center · positive Y points upward"
            : "Origin at top-left · positive Y points downward"}
        </div>
      </section>
      <section className="inspector-section">
        <SectionTitle
          title="Background"
          note="Click the artboard to return here"
        />
        <PaintEditor
          value={canvas.background}
          onChange={(background) => store.updateCanvas({ background })}
        />
      </section>
      <section className="inspector-section">
        <SectionTitle title="Glass surface" note="Optional canvas treatment" />
        <label className="switch-row">
          <span>Glassmorphism</span>
          <input
            type="checkbox"
            checked={Boolean(canvas.glass)}
            onChange={(event) =>
              store.updateCanvas({ glass: event.target.checked })
            }
          />
        </label>
        {canvas.glass && (
          <>
            <label className="range-field">
              <span>Surface opacity</span>
              <div>
                <input
                  type="range"
                  min=".2"
                  max="1"
                  step=".01"
                  value={canvas.glassOpacity ?? 0.9}
                  onChange={(event) =>
                    store.updateCanvas({
                      glassOpacity: Number(event.target.value),
                    })
                  }
                />
                <output>
                  {Math.round((canvas.glassOpacity ?? 0.9) * 100)}%
                </output>
              </div>
            </label>
            <label className="range-field">
              <span>Backdrop blur</span>
              <div>
                <input
                  type="range"
                  min="0"
                  max="40"
                  value={canvas.glassBlur ?? 18}
                  onChange={(event) =>
                    store.updateCanvas({
                      glassBlur: Number(event.target.value),
                    })
                  }
                />
                <output>{canvas.glassBlur ?? 18}px</output>
              </div>
            </label>
          </>
        )}
      </section>
      <section className="inspector-section">
        <SectionTitle title="Quick fades" note="Useful for landing pages" />
        <GradientPresets
          onSelect={(background) => store.updateCanvas({ background })}
        />
      </section>
      <section className="inspector-section danger-zone">
        <button
          onClick={() => {
            if (
              store.document.elements.length &&
              confirm(
                "Remove every element and imported asset from this artboard?",
              )
            )
              store.removeAll();
          }}
        >
          <Trash size={15} /> Clear artboard
        </button>
      </section>
    </aside>
  );
}

function ElementInspector({ element }: { element: ElementNode }) {
  const store = useEditorStore();
  const cartesian = store.document.canvas.coordinateMode === "cartesian";
  const shownX = cartesian
    ? element.x + element.width / 2 - store.document.canvas.width / 2
    : element.x;
  const shownY = cartesian
    ? store.document.canvas.height / 2 - (element.y + element.height / 2)
    : element.y;
  const update = (patch: Partial<ElementNode>) =>
    store.updateElement(element.id, patch);
  const borderCanToggle = ![
    "line",
    "path",
    "connector",
    "text",
    "blur",
  ].includes(element.type);
  return (
    <aside className="inspector">
      <InspectorHeader eyebrow={element.type} title={element.name} />
      <section className="inspector-section">
        <div className="field-pair">
          <NumberField
            label={cartesian ? "X · center" : "X"}
            value={shownX}
            onChange={(x) =>
              update({
                x: cartesian
                  ? x + store.document.canvas.width / 2 - element.width / 2
                  : x,
              })
            }
          />
          <NumberField
            label={cartesian ? "Y · up" : "Y"}
            value={shownY}
            onChange={(y) =>
              update({
                y: cartesian
                  ? store.document.canvas.height / 2 -
                    y -
                    element.height / 2
                  : y,
              })
            }
          />
        </div>
        <div className="field-pair">
          <NumberField
            label="Width"
            value={element.width}
            min={1}
            onChange={(width) => update({ width })}
          />
          <NumberField
            label="Height"
            value={element.height}
            min={1}
            onChange={(height) => update({ height })}
          />
        </div>
        <div className="field-pair">
          <NumberField
            label="Rotation"
            value={element.rotation}
            onChange={(rotation) => update({ rotation })}
          />
          {["rect", "browser", "terminal", "image", "svg"].includes(element.type) && (
            <NumberField
              label="Corner radius"
              value={element.radius}
              min={0}
              onChange={(radius) =>
                update({
                  radius: Math.min(
                    radius,
                    element.width / 2,
                    element.height / 2,
                  ),
                })
              }
            />
          )}
        </div>
      </section>
      {element.type !== "connector" && (
        <AlignmentControls multiple={false} />
      )}
      {element.type === "text" && (
        <TextControls element={element} onChange={update} />
      )}
      {element.type === "browser" && (
        <BrowserControls element={element} onChange={update} />
      )}
      {element.type === "terminal" && (
        <TerminalControls element={element} onChange={update} />
      )}
      {(element.type === "image" || element.type === "svg") && (
        <ImageControls element={element} onChange={update} />
      )}{" "}
      {!["line", "path", "connector", "image", "svg"].includes(
        element.type,
      ) && (
          <section className="inspector-section">
            <SectionTitle title="Fill" note="Solid or multi-color" />
            {["rect", "ellipse", "triangle", "browser", "terminal"].includes(
              element.type,
            ) && (
              <label className="switch-row fill-toggle">
                <span>Enable fill</span>
                <input
                  type="checkbox"
                  checked={element.fillEnabled !== false}
                  onChange={(event) =>
                    update({
                      fillEnabled: event.target.checked,
                      stroke:
                        !event.target.checked && !element.stroke
                          ? {
                              color: "#dce7e2",
                              width: 2,
                              linecap: "round",
                            }
                          : element.stroke,
                    })
                  }
                />
              </label>
            )}
            {element.fillEnabled !== false && (
              <>
                <PaintEditor
                  value={element.fill}
                  onChange={(fill) => update({ fill })}
                />
                <GradientPresets onSelect={(fill) => update({ fill })} />
              </>
            )}
          </section>
      )}
      <section className="inspector-section">
        <SectionTitle title="Appearance" />
        <label className="range-field">
          <span>Opacity</span>
          <div>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={element.opacity}
              onChange={(event) =>
                update({ opacity: Number(event.target.value) })
              }
            />
            <output>{Math.round(element.opacity * 100)}%</output>
          </div>
        </label>
        {element.type !== "text" && (
          <label className="range-field">
            <span>Blur</span>
            <div>
              <input
                type="range"
                min="0"
                max="60"
                value={element.blur || 0}
                onChange={(event) =>
                  update({ blur: Number(event.target.value) })
                }
              />
              <output>{element.blur || 0}</output>
            </div>
          </label>
        )}
        {borderCanToggle && (
          <label className="switch-row border-toggle">
            <span>Border</span>
            <input
              type="checkbox"
              checked={Boolean(element.stroke)}
              onChange={(event) =>
                update({
                  stroke: event.target.checked
                    ? { color: "#273237", width: 1, linecap: "round" }
                    : undefined,
                })
              }
            />
          </label>
        )}
        {element.stroke && (
          <>
          <div className="field-pair">
            <label className="color-field">
              <span>Stroke</span>
              <div>
                <input
                  type="color"
                  value={element.stroke.color}
                  onChange={(event) =>
                    update({
                      stroke: { ...element.stroke!, color: event.target.value },
                    })
                  }
                />
                <code>{element.stroke.color}</code>
              </div>
            </label>
            <NumberField
              label="Weight"
              value={element.stroke.width}
              min={0}
              onChange={(width) =>
                update({ stroke: { ...element.stroke!, width } })
              }
            />
          </div>
          <label className="select-field">
            <span>Stroke style</span>
            <select
              value={
                Object.entries(DASH_PRESETS).find(
                  ([, preset]) =>
                    dashArray(preset.name, element.stroke!.width) ===
                    element.stroke!.dash,
                )?.[0] || (element.stroke.dash ? "dashed" : "solid")
              }
              onChange={(event) => {
                const preset = event.target.value as DashPresetName;
                update({
                  stroke: {
                    ...element.stroke!,
                    dash: dashArray(preset, element.stroke!.width),
                  },
                });
              }}
            >
              {Object.values(DASH_PRESETS).map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          </>
        )}
      </section>
      {(element.type === "line" || element.type === "path") &&
        !element.brush && (
        <PathControls element={element} onChange={update} />
      )}
      {(element.type === "line" || element.type === "path") &&
        element.brush && (
          <section className="inspector-section">
            <SectionTitle title="Brush dynamics" note="Variable-width stroke" />
            <NumberField
              label="Brush size"
              value={element.brush.size ?? 12}
              min={1}
              onChange={(size) =>
                update({ brush: { ...element.brush, size } })
              }
            />
            <label className="range-field">
              <span>Smoothing</span>
              <div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={element.brush.smoothing ?? 0.55}
                  onChange={(event) =>
                    update({
                      brush: {
                        ...element.brush,
                        smoothing: Number(event.target.value),
                      },
                    })
                  }
                />
                <output>
                  {Math.round((element.brush.smoothing ?? 0.55) * 100)}%
                </output>
              </div>
            </label>
            <label className="range-field">
              <span>Velocity response</span>
              <div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={element.brush.velocityInfluence ?? 0.35}
                  onChange={(event) =>
                    update({
                      brush: {
                        ...element.brush,
                        velocityInfluence: Number(event.target.value),
                      },
                    })
                  }
                />
                <output>
                  {Math.round(
                    (element.brush.velocityInfluence ?? 0.35) * 100,
                  )}
                  %
                </output>
              </div>
            </label>
          </section>
        )}
      <InspectorActions />
    </aside>
  );
}

function ImageControls({
  element,
  onChange,
}: {
  element: ImageElement;
  onChange: (patch: Partial<ElementNode>) => void;
}) {
  const filters = element.filters || {};
  const setFilter = (key: keyof NonNullable<ImageElement["filters"]>, value: number) =>
    onChange({ filters: { ...filters, [key]: value } });
  return (
    <section className="inspector-section">
      <SectionTitle title="Image" note="Fit & color adjustments" />
      <label className="select-field">
        <span>Fit mode</span>
        <select
          value={element.fitMode || "fit"}
          onChange={(event) =>
            onChange({ fitMode: event.target.value as ImageElement["fitMode"] })
          }
        >
          <option value="fit">Fit inside · no crop</option>
          <option value="fill">Fill frame · crop</option>
          <option value="stretch">Stretch</option>
          <option value="original">Original ratio</option>
        </select>
      </label>
      {([
        ["brightness", "Brightness", 0, 2, filters.brightness ?? 1],
        ["contrast", "Contrast", 0, 2, filters.contrast ?? 1],
        ["saturation", "Saturation", 0, 2, filters.saturation ?? 1],
        ["grayscale", "Grayscale", 0, 1, filters.grayscale ?? 0],
      ] as const).map(([key, label, min, max, value]) => (
        <label className="range-field" key={key}>
          <span>{label}</span>
          <div>
            <input
              type="range"
              min={min}
              max={max}
              step=".01"
              value={value}
              onChange={(event) => setFilter(key, Number(event.target.value))}
            />
            <output>{Math.round(value * 100)}%</output>
          </div>
        </label>
      ))}
    </section>
  );
}

function BrowserControls({
  element,
  onChange,
}: {
  element: BrowserElement;
  onChange: (patch: Partial<ElementNode>) => void;
}) {
  return (
    <section className="inspector-section">
      <SectionTitle title="Browser chrome" note="Shown in the final export" />
      <span className="control-label">Style</span>
      <div className="browser-options" role="group" aria-label="Browser style">
        {(["safari", "chrome", "arc"] as const).map((style) => (
          <button
            key={style}
            className={element.browserStyle === style ? "active" : ""}
            aria-pressed={element.browserStyle === style}
            onClick={() => onChange({ browserStyle: style })}
          >
            {style === "safari" ? "Safari" : style === "arc" ? "Arc" : "Chrome"}
          </button>
        ))}
      </div>
      <span className="control-label">Device</span>
      <div className="browser-device-options" role="group" aria-label="Browser device">
        {(["desktop", "tablet", "mobile"] as const).map((device) => (
          <button
            key={device}
            className={(element.browserDevice || "desktop") === device ? "active" : ""}
            aria-pressed={(element.browserDevice || "desktop") === device}
            onClick={() => {
              const preset = getBrowserPreset(
                element.browserStyle,
                device,
                element.browserTheme,
              );
              onChange({
                browserDevice: device,
                width: preset.width,
                height: preset.height,
                radius: preset.radius,
              });
            }}
          >
            {device}
          </button>
        ))}
      </div>
      <span className="control-label">Appearance</span>
      <div className="browser-options appearance-options" role="group" aria-label="Browser appearance">
        {(["light", "dark"] as const).map((theme) => (
          <button
            key={theme}
            className={element.browserTheme === theme ? "active" : ""}
            aria-pressed={element.browserTheme === theme}
            onClick={() => onChange({ browserTheme: theme })}
          >
            {theme === "light" ? "Light" : "Dark"}
          </button>
        ))}
      </div>
      <span className="control-label">Chrome parts</span>
      <label className="switch-row">
        <span>Window controls</span>
        <input
          type="checkbox"
          checked={element.showControls !== false}
          onChange={(event) => onChange({ showControls: event.target.checked })}
        />
      </label>
      <label className="switch-row">
        <span>Tab</span>
        <input
          type="checkbox"
          checked={element.showTab !== false}
          onChange={(event) => onChange({ showTab: event.target.checked })}
        />
      </label>
      <label className="switch-row border-toggle">
        <span>Address bar</span>
        <input
          type="checkbox"
          checked={element.showUrl !== false}
          onChange={(event) => onChange({ showUrl: event.target.checked })}
        />
      </label>
      <label className="textarea-field compact-field">
        <span>Tab title</span>
        <input
          type="text"
          name="browser-tab-title"
          autoComplete="off"
          value={element.tabTitle}
          onChange={(event) => onChange({ tabTitle: event.target.value })}
        />
      </label>
      <label className="textarea-field compact-field">
        <span>URL</span>
        <input
          type="url"
          name="browser-url"
          autoComplete="off"
          value={element.url}
          spellCheck={false}
          onChange={(event) => onChange({ url: event.target.value })}
        />
      </label>
      <div className="favicon-field">
        <span>Favicon</span>
        <div>
          <span className="favicon-preview">
            {element.favicon ? (
              <img src={element.favicon} alt="" />
            ) : (
              <ImageSquare size={16} />
            )}
          </span>
          <label className="favicon-upload">
            Choose image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () =>
                  onChange({ favicon: String(reader.result) });
                reader.readAsDataURL(file);
                event.target.value = "";
              }}
            />
          </label>
          {element.favicon && (
            <button
              className="favicon-remove"
              aria-label="Remove favicon"
              onClick={() => onChange({ favicon: undefined })}
            >
              <Trash size={13} />
            </button>
          )}
        </div>
      </div>
      <label className="color-field">
        <span>Chrome tint</span>
        <div>
          <input
            type="color"
            value={
              element.chromeColor ||
              getBrowserPreset(
                element.browserStyle,
                element.browserDevice || "desktop",
                element.browserTheme,
              ).palette.chrome
            }
            onChange={(event) => onChange({ chromeColor: event.target.value })}
          />
          <code>{element.chromeColor || "Follows theme"}</code>
          {element.chromeColor && (
            <button
              className="favicon-remove"
              aria-label="Reset chrome tint to theme default"
              onClick={() => onChange({ chromeColor: undefined })}
            >
              <Trash size={13} />
            </button>
          )}
        </div>
      </label>
    </section>
  );
}

function TerminalControls({
  element,
  onChange,
}: {
  element: TerminalElement;
  onChange: (patch: Partial<ElementNode>) => void;
}) {
  return (
    <section className="inspector-section">
      <SectionTitle title="Terminal" note="Shown in the final export" />
      <span className="control-label">Variant</span>
      <div className="browser-options" role="group" aria-label="Terminal variant">
        {(["terminal", "code"] as const).map((variant) => (
          <button
            key={variant}
            className={element.variant === variant ? "active" : ""}
            aria-pressed={element.variant === variant}
            onClick={() => onChange({ variant })}
          >
            {variant === "terminal" ? "Terminal" : "Code block"}
          </button>
        ))}
      </div>
      <span className="control-label">Appearance</span>
      <div className="browser-options appearance-options" role="group" aria-label="Terminal appearance">
        {(["dark", "light"] as const).map((theme) => (
          <button
            key={theme}
            className={element.theme === theme ? "active" : ""}
            aria-pressed={element.theme === theme}
            onClick={() =>
              onChange({
                theme,
                fill: solid(theme === "dark" ? "#0d1117" : "#ffffff"),
              })
            }
          >
            {theme === "light" ? "Light" : "Dark"}
          </button>
        ))}
      </div>
      <label className="switch-row">
        <span>Window controls</span>
        <input
          type="checkbox"
          checked={element.showControls !== false}
          onChange={(event) => onChange({ showControls: event.target.checked })}
        />
      </label>
      {element.variant === "code" && (
        <label className="switch-row border-toggle">
          <span>Line numbers</span>
          <input
            type="checkbox"
            checked={Boolean(element.showLineNumbers)}
            onChange={(event) =>
              onChange({ showLineNumbers: event.target.checked })
            }
          />
        </label>
      )}
      <label className="textarea-field compact-field">
        <span>Window title</span>
        <input
          type="text"
          name="terminal-title"
          autoComplete="off"
          value={element.title}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </label>
      <label className="textarea-field">
        <span>Content</span>
        <textarea
          spellCheck={false}
          value={element.content}
          onChange={(event) => onChange({ content: event.target.value })}
        />
      </label>
      <NumberField
        label="Font size"
        value={element.fontSize || 13}
        min={9}
        onChange={(fontSize) => onChange({ fontSize })}
      />
    </section>
  );
}

function TextControls({
  element,
  onChange,
}: {
  element: TextElement;
  onChange: (patch: Partial<ElementNode>) => void;
}) {
  return (
    <section className="inspector-section">
      <SectionTitle title="Typography" />
      <label className="textarea-field">
        <span>Content</span>
        <textarea
          value={element.text}
          onChange={(event) => onChange({ text: event.target.value })}
        />
      </label>
      <div className="field-pair">
        <NumberField
          label="Size"
          value={element.fontSize}
          min={1}
          onChange={(fontSize) => onChange({ fontSize })}
        />
        <NumberField
          label="Weight"
          value={element.fontWeight}
          min={100}
          onChange={(fontWeight) => onChange({ fontWeight })}
        />
      </div>
    </section>
  );
}

function PathControls({
  element,
  onChange,
}: {
  element: Extract<ElementNode, { type: "line" | "path" }>;
  onChange: (patch: Partial<ElementNode>) => void;
}) {
  const updatePoints = (
    points: Extract<ElementNode, { type: "line" | "path" }>["points"],
    smoothing = element.smoothing,
  ) =>
    onChange({
      points,
      smoothing,
      ...pathBounds(points),
    } as Partial<ElementNode>);
  const addBend = () => {
    let segmentIndex = 0;
    let longest = 0;
    element.points.slice(0, -1).forEach((point, index) => {
      const next = element.points[index + 1];
      const length = Math.hypot(next.x - point.x, next.y - point.y);
      if (length > longest) {
        longest = length;
        segmentIndex = index;
      }
    });
    const start = element.points[segmentIndex];
    const end = element.points[segmentIndex + 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const bend = Math.min(64, length * 0.24);
    const point = {
      x: (start.x + end.x) / 2 + (-dy / length) * bend,
      y: (start.y + end.y) / 2 + (dx / length) * -bend,
    };
    const points = [...element.points];
    points.splice(segmentIndex + 1, 0, point);
    updatePoints(points, Math.max(0.62, element.smoothing));
  };
  return (
    <section className="inspector-section">
      <SectionTitle title="Line geometry" note="Endpoints set the slope" />
      <div className="path-help">
        Drag the visible points to incline the line. Add a bend to turn a
        straight or dashed line into an editable curve.
      </div>
      <div className="path-actions">
        <button onClick={addBend}>Add bend point</button>
        <button
          disabled={element.points.length <= 2 && element.smoothing === 0}
          onClick={() =>
            updatePoints(
              [element.points[0], element.points[element.points.length - 1]],
              0,
            )
          }
        >
          Straighten
        </button>
      </div>
      <label className="range-field">
        <span>Smoothing</span>
        <div>
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={element.smoothing}
            onChange={(event) =>
              onChange({ smoothing: Number(event.target.value) })
            }
          />
          <output>{Math.round(element.smoothing * 100)}%</output>
        </div>
      </label>
      <div className="point-list">
        {element.points.map((point, index) => (
          <div className="point-row" key={index}>
            <span>P{index + 1}</span>
            <NumberField
              label="X"
              value={point.x}
              onChange={(x) =>
                updatePoints(
                  element.points.map((item, pointIndex) =>
                    pointIndex === index ? { ...item, x } : item,
                  ),
                )
              }
            />
            <NumberField
              label="Y"
              value={point.y}
              onChange={(y) =>
                updatePoints(
                  element.points.map((item, pointIndex) =>
                    pointIndex === index ? { ...item, y } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      <label className="switch-row">
        <span>Dashed line</span>
        <input
          type="checkbox"
          checked={element.dashed}
          onChange={(event) =>
            onChange({
              dashed: event.target.checked,
              stroke: {
                ...element.stroke!,
                dash: event.target.checked ? "9 9" : undefined,
              },
            })
          }
        />
      </label>
      <label className="switch-row">
        <span>Arrow ending</span>
        <input
          type="checkbox"
          checked={Boolean(element.arrowEnd)}
          onChange={(event) => onChange({ arrowEnd: event.target.checked })}
        />
      </label>
    </section>
  );
}

const alignmentActions: {
  value: Alignment;
  label: string;
  symbol: string;
}[] = [
  { value: "left", label: "Align left", symbol: "┫" },
  { value: "center", label: "Center horizontally", symbol: "↔" },
  { value: "right", label: "Align right", symbol: "┣" },
  { value: "top", label: "Align top", symbol: "┻" },
  { value: "middle", label: "Center vertically", symbol: "↕" },
  { value: "bottom", label: "Align bottom", symbol: "┳" },
];

function AlignmentControls({ multiple }: { multiple: boolean }) {
  const store = useEditorStore();
  const selected = store.document.elements.filter((element) =>
    store.selectedIds.includes(element.id),
  );
  const selectionBounds = getElementsBounds(selected);
  const flip = (axis: "horizontal" | "vertical") => {
    if (!selectionBounds) return;
    store.updateMany(
      selected.map((element) => ({
        id: element.id,
        patch:
          axis === "horizontal"
            ? flipElementHorizontal(element, selectionBounds.centerX)
            : flipElementVertical(element, selectionBounds.centerY),
      })),
    );
  };
  return (
    <section className="inspector-section">
      <SectionTitle
        title="Alignment"
        note={multiple ? "Relative to selection" : "Relative to canvas"}
      />
      <div className="alignment-grid">
        {alignmentActions.map((action) => (
          <button
            key={action.value}
            title={action.label}
            aria-label={action.label}
            onClick={() => store.alignSelected(action.value)}
          >
            <span>{action.symbol}</span>
            {action.label.replace("Align ", "").replace("Center ", "")}
          </button>
        ))}
      </div>
      {multiple && store.selectedIds.length >= 3 && (
        <div className="distribute-grid">
          <button
            onClick={() => store.alignSelected("distribute-horizontal")}
          >
            Distribute horizontally
          </button>
          <button onClick={() => store.alignSelected("distribute-vertical")}>
            Distribute vertically
          </button>
        </div>
      )}
      <div className="distribute-grid transform-actions">
        <button onClick={() => flip("horizontal")}>Flip horizontal</button>
        <button onClick={() => flip("vertical")}>Flip vertical</button>
      </div>
    </section>
  );
}

function InspectorActions() {
  const store = useEditorStore();
  return (
    <section className="inspector-actions">
      <button onClick={store.duplicateSelected}>
        <Copy size={15} /> Duplicate
      </button>
      <button className="danger" onClick={store.removeSelected}>
        <Trash size={15} /> Delete
      </button>
    </section>
  );
}
function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="section-title">
      <strong>{title}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function PaintEditor({
  value,
  onChange,
}: {
  value: Paint;
  onChange: (paint: Paint) => void;
}) {
  const gradient =
    value.kind === "solid"
      ? {
          kind: "linear" as const,
          angle: 90,
          stops: [
            { color: value.color || "#68d6aa", offset: 0 },
            { color: "#edf7f2", offset: 1 },
          ],
        }
      : value;
  const setStop = (index: number, patch: Partial<GradientStop>) =>
    onChange({
      ...gradient,
      stops: gradient.stops?.map((stop, stopIndex) =>
        stopIndex === index ? { ...stop, ...patch } : stop,
      ),
    });
  return (
    <div className="paint-editor">
      <div className="paint-tabs">
        <button
          className={value.kind === "solid" ? "active" : ""}
          onClick={() =>
            onChange(
              solid(value.color || gradient.stops?.[0]?.color || "#68d6aa"),
            )
          }
        >
          Solid
        </button>
        <button
          className={value.kind === "linear" ? "active" : ""}
          onClick={() => onChange({ ...gradient, kind: "linear" })}
        >
          Linear
        </button>
        <button
          className={value.kind === "radial" ? "active" : ""}
          onClick={() =>
            onChange({
              ...gradient,
              kind: "radial",
              centerX: 0.5,
              centerY: 0.5,
            })
          }
        >
          Radial
        </button>
      </div>
      {value.kind === "solid" ? (
        <label className="color-field">
          <span>Color</span>
          <div>
            <input
              type="color"
              value={value.color || "#68d6aa"}
              onChange={(event) => onChange(solid(event.target.value))}
            />
            <code>{value.color || "#68d6aa"}</code>
          </div>
        </label>
      ) : (
        <>
          <div
            className="gradient-preview"
            style={{ background: cssGradient(value) }}
          />
          {value.kind === "linear" && (
            <>
              <label className="range-field">
                <span>Direction</span>
                <div>
                  <input
                    type="range"
                    min="0"
                    max="360"
                    value={value.angle ?? 90}
                    onChange={(event) =>
                      onChange({ ...value, angle: Number(event.target.value) })
                    }
                  />
                  <output>{Math.round(value.angle ?? 90)}°</output>
                </div>
              </label>
              <div className="gradient-directions" aria-label="Gradient direction presets">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                  <button
                    key={angle}
                    className={value.angle === angle ? "active" : ""}
                    aria-label={`Set gradient direction to ${angle} degrees`}
                    title={`${angle}°`}
                    onClick={() => onChange({ ...value, angle })}
                  >
                    <span style={{ transform: `rotate(${angle}deg)` }}>↑</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {value.kind === "radial" && (
            <div className="radial-controls">
              <span className="control-label">Glow origin</span>
              <div className="radial-origin-grid">
                {[
                  [0.18, 0.18],
                  [0.5, 0.18],
                  [0.82, 0.18],
                  [0.18, 0.5],
                  [0.5, 0.5],
                  [0.82, 0.5],
                  [0.18, 0.82],
                  [0.5, 0.82],
                  [0.82, 0.82],
                ].map(([centerX, centerY]) => (
                  <button
                    key={`${centerX}-${centerY}`}
                    aria-label={`Move radial origin to ${Math.round(centerX * 100)}, ${Math.round(centerY * 100)}`}
                    className={
                      Math.abs((value.centerX ?? 0.5) - centerX) < 0.03 &&
                      Math.abs((value.centerY ?? 0.5) - centerY) < 0.03
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      onChange({ ...value, centerX, centerY })
                    }
                  />
                ))}
              </div>
              <div className="field-pair">
                <NumberField
                  label="Center X %"
                  value={Math.round((value.centerX ?? 0.5) * 100)}
                  min={0}
                  onChange={(centerX) =>
                    onChange({
                      ...value,
                      centerX: Math.max(0, Math.min(1, centerX / 100)),
                    })
                  }
                />
                <NumberField
                  label="Center Y %"
                  value={Math.round((value.centerY ?? 0.5) * 100)}
                  min={0}
                  onChange={(centerY) =>
                    onChange({
                      ...value,
                      centerY: Math.max(0, Math.min(1, centerY / 100)),
                    })
                  }
                />
              </div>
            </div>
          )}
          <div className="stop-list">
            {value.stops?.map((stop, index) => (
              <div className="stop-row" key={`${index}-${stop.offset}`}>
                <input
                  aria-label={`Color stop ${index + 1}`}
                  type="color"
                  value={stop.color}
                  onChange={(event) =>
                    setStop(index, { color: event.target.value })
                  }
                />
                <input
                  aria-label={`Position stop ${index + 1}`}
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={stop.offset}
                  onChange={(event) =>
                    setStop(index, { offset: Number(event.target.value) })
                  }
                />
                <span>{Math.round(stop.offset * 100)}%</span>
                {(value.stops?.length || 0) > 2 && (
                  <button
                    aria-label={`Remove color stop ${index + 1}`}
                    onClick={() =>
                      onChange({
                        ...value,
                        stops: value.stops?.filter(
                          (_, stopIndex) => stopIndex !== index,
                        ),
                      })
                    }
                  >
                    <Minus size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            className="add-stop"
            onClick={() =>
              onChange({
                ...value,
                stops: [
                  ...(value.stops || []),
                  { color: "#ffffff", offset: 0.5 },
                ],
              })
            }
          >
            <Plus size={13} /> Add color
          </button>
        </>
      )}
    </div>
  );
}

function GradientPresets({ onSelect }: { onSelect: (paint: Paint) => void }) {
  return (
    <div className="gradient-presets">
      {gradientPresets.map((preset) => (
        <button
          key={preset.name}
          title={preset.name}
          aria-label={`Apply ${preset.name} gradient`}
          style={{ background: cssGradient(preset.paint) }}
          onClick={() => onSelect(structuredClone(preset.paint))}
        />
      ))}
    </div>
  );
}
function cssGradient(paint: Paint) {
  const stops = paint.stops
    ?.map(
      (stop) =>
        `${stop.color}${
          stop.opacity !== undefined && stop.opacity < 1
            ? Math.round(stop.opacity * 255)
                .toString(16)
                .padStart(2, "0")
            : ""
        } ${stop.offset * 100}%`,
    )
    .join(", ");
  return paint.kind === "radial"
    ? `radial-gradient(circle at ${(paint.centerX ?? 0.5) * 100}% ${(paint.centerY ?? 0.5) * 100}%, ${stops})`
    : `linear-gradient(${paint.angle ?? 90}deg, ${stops})`;
}
