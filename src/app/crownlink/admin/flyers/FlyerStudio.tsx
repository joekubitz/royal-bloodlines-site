"use client";

import AIArtwork from "./AIArtwork";
import { detectTextAreas } from "@/app/lib/flyers/detect-text";
import { detectPortraitAreas } from "@/app/lib/flyers/detect-layout";
import ProtectedPortrait from "./ProtectedPortrait";

import TemplateLibrary from "./TemplateLibrary";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from "react";

import {
  defaultFlyerLayout,
  flyerLayerKeys,
  type FlyerLayout,
  type FlyerLayerKey
} from "@/app/lib/flyers/flyer-layout";

const labels: Record<FlyerLayerKey, string> = {
  photoOne: "Creator 1 Picture",
  photoTwo: "Creator 2 Picture",
  usernameOne: "Creator 1 Username",
  usernameTwo: "Creator 2 Username",
  date: "Battle Date",
  time: "Battle Time"
};

type ImageKey = "background" | "photoOne" | "photoTwo";
type TextKey = "usernameOne" | "usernameTwo" | "date" | "time";

const fieldClass =
  "w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-500";

const buttonClass =
  "rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-40";

function isPhoto(key: FlyerLayerKey): key is "photoOne" | "photoTwo" {
  return key === "photoOne" || key === "photoTwo";
}

function clamp(value: number, min: number, max: number) {
  return Math.round(Math.max(min, Math.min(max, value)));
}

export default function FlyerStudio() {
  const [layout, setLayout] = useState<FlyerLayout>(
    () => structuredClone(defaultFlyerLayout)
  );

  const [selected, setSelected] =
    useState<FlyerLayerKey>("photoOne");

  const [files, setFiles] = useState<
    Partial<Record<ImageKey, File>>
  >({});

  const [urls, setUrls] = useState<
    Partial<Record<ImageKey, string>>
  >({});

  const [values, setValues] = useState<Record<TextKey, string>>({
    usernameOne: "@creator_one",
    usernameTwo: "@creator_two",
    date: "December 19, 2026",
    time: "7:00 PM EST"
  });

  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [detectionMessage, setDetectionMessage] = useState("");
  const detectionRun = useRef(0);


  const canvasRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    key: FlyerLayerKey;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    scale: number;
    initial: FlyerLayout[FlyerLayerKey];
  } | null>(null);

  useEffect(() => {
    const next: Partial<Record<ImageKey, string>> = {};

    for (const key of [
      "background", "photoOne", "photoTwo"
    ] as const) {
      if (files[key]) {
        next[key] = URL.createObjectURL(files[key]);
      }
    }

    setUrls(next);

    return () => {
      Object.values(next).forEach(URL.revokeObjectURL);
    };
  }, [files]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function invalidatePreview() {
    setPreview("");
    setError("");
  }

  async function detectFrames(file: File) {
    const run = ++detectionRun.current;

    setDetecting(true);
    setDetectionMessage("Analyzing portraits and text panels...");

    try {
      const detected = await detectPortraitAreas(file);

      if (run !== detectionRun.current) return;

      if (!detected) {
        setDetectionMessage(
          "No reliable pair of frames found. Adjust the layers manually."
        );
        return;
      }

      const text = await detectTextAreas(file, detected);

      if (run !== detectionRun.current) return;

      setLayout(previous => ({
        ...previous,
        ...detected,
        usernameOne: { ...previous.usernameOne, ...text.usernameOne },
        usernameTwo: { ...previous.usernameTwo, ...text.usernameTwo },
        date: { ...previous.date, ...text.date },
        time: { ...previous.time, ...text.time }
      }));

      invalidatePreview();

      setDetectionMessage(
        `Two portraits and ${Object.keys(text).length} text positions suggested. Review all layers before saving.`
      );
    } catch {
      if (run === detectionRun.current) {
        setDetectionMessage(
          "Automatic detection was unavailable. Manual controls remain available."
        );
      }
    } finally {
      if (run === detectionRun.current) {
        setDetecting(false);
      }
    }
  }

  function upload(key: ImageKey, file?: File) {
    if (!file) return;

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 4 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP image under 4 MB.");
      return;
    }

    invalidatePreview();
    setFiles(previous => ({ ...previous, [key]: file }));
    if (key === "background") {
      void detectFrames(file);
    }

  }

  function updateLayer(
    key: FlyerLayerKey,
    patch: Partial<FlyerLayout[FlyerLayerKey]>
  ) {
    invalidatePreview();

    setLayout(previous => {
      const next = structuredClone(previous);

      if (isPhoto(key)) {
        const area = { ...next[key], ...patch };

        area.width = clamp(area.width, 20, 1080);
        area.height = clamp(area.height, 20, 1080);
        area.zoom = clamp(area.zoom ?? 100, 100, 300);
        area.focusX = clamp(area.focusX ?? 50, 0, 100);
        area.focusY = clamp(area.focusY ?? 50, 0, 100);
        area.x = clamp(area.x, 0, 1080 - area.width);
        area.y = clamp(area.y, 0, 1080 - area.height);

        next[key] = area;
      } else {
        const area = { ...next[key], ...patch };

        area.width = clamp(area.width, 20, 1080);
        area.fontSize = clamp(area.fontSize, 8, 180);
        area.x = clamp(area.x, 0, 1080 - area.width);
        area.y = clamp(area.y, 0, 1080);

        next[key] = area;
      }

      return next;
    });
  }

  function startDrag(
    event: ReactPointerEvent<HTMLElement>,
    key: FlyerLayerKey,
    mode: "move" | "resize" = "move"
  ) {
    event.preventDefault();
    event.stopPropagation();

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    setSelected(key);

    dragRef.current = {
      key,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      scale: 1080 / rect.width,
      initial: { ...layout[key] }
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    const dx = (event.clientX - drag.startX) * drag.scale;
    const dy = (event.clientY - drag.startY) * drag.scale;

    if (drag.mode === "move") {
      updateLayer(drag.key, {
        x: drag.initial.x + dx,
        y: drag.initial.y + dy
      });
    } else if ("height" in drag.initial) {
      updateLayer(drag.key, {
        width: drag.initial.width + dx,
        height: drag.initial.height + dy
      });
    } else {
      updateLayer(drag.key, {
        width: drag.initial.width + dx
      });
    }
  }

  function stopDrag() {
    dragRef.current = null;
  }

  async function generatePreview() {
    if (!files.background || !files.photoOne || !files.photoTwo) {
      setError("Upload background artwork and both sample pictures first.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const form = new FormData();

      form.append("background", files.background);
      form.append("photoOne", files.photoOne);
      form.append("photoTwo", files.photoTwo);
      form.append("layout", JSON.stringify(layout));

      for (const [key, value] of Object.entries(values)) {
        form.append(key, value);
      }

      const response = await fetch(
        "/api/crownlink/admin/flyers/preview",
        { method: "POST", body: form }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Unable to render flyer.");
      }

      setPreview(URL.createObjectURL(await response.blob()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rendering failed.");
    } finally {
      setBusy(false);
    }
  }

  const active = layout[selected];

  function numberField(
    label: string,
    key: "x" | "y" | "width" | "height" | "fontSize",
    value: number
  ) {
    return (
      <label className="space-y-1">
        <span className="text-xs text-zinc-400">{label}</span>
        <input
          className={fieldClass}
          type="number"
          value={value}
          onChange={event => {
            updateLayer(selected, {
              [key]: Number(event.target.value)
            });
          }}
        />
      </label>
    );
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 text-white">
      <section className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
        <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
          Cross-Agency Battles
        </div>
        <h2 className="mt-2 text-xl font-bold text-white">
          Manual Battle Flyers
        </h2>
        <p className="mt-2 text-sm text-white/60">
          Create a standalone battle flyer without an Arena
          event or scheduled matchup. Load a saved template
          or upload artwork, add both creator pictures,
          enter their usernames, date and time, then
          generate and download the finished flyer.
        </p>
      </section>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <a
            href="/bloodline-arena/admin"
            className="text-xs text-zinc-400 hover:text-white"
          >
            Admin Center / Flyer Studio
          </a>

          <h1 className="mt-2 text-3xl font-bold">
            Royals Flyer Studio
          </h1>

          <p className="mt-1 text-sm text-zinc-400">
            Design once. Generate every matchup.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            className={buttonClass}
            onClick={() => {
              setLayout(structuredClone(defaultFlyerLayout));
              invalidatePreview();
            }}
          >
            Reset Layout
          </button>

          <button
            disabled={busy}
            onClick={generatePreview}
            className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40"
          >
            {busy ? "Rendering..." : "Generate Flyer"}
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-amber-500/20 bg-zinc-950 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Smart Template Detection
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Automatically locate portrait openings and suggest text placement.
            </p>
          </div>

          <button
            type="button"
            disabled={!files.background || detecting}
            onClick={() => {
              if (files.background) {
                void detectFrames(files.background);
              }
            }}
            className={buttonClass}
          >
            {detecting ? "Detecting..." : "Detect All Layers"}
          </button>
        </div>

        {detectionMessage && (
          <p role="status" className="mt-3 text-sm text-amber-300">
            {detectionMessage}
          </p>
        )}
      </section>

      <AIArtwork
        onUse={background => {
          setFiles(previous => ({ ...previous, background }));
          invalidatePreview();
          void detectFrames(background);
        }}
      />

      <div className="grid items-start gap-4 xl:grid-cols-[240px_minmax(0,1fr)_280px]">

        <aside className="space-y-5 rounded-2xl border border-white/10 bg-zinc-950 p-4">
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Artwork
            </h2>

            {([
              ["background", "Background Template"],
              ["photoOne", "Sample Creator 1"],
              ["photoTwo", "Sample Creator 2"]
            ] as const).map(([key, label]) => (
              <label key={key} className="block space-y-2">
                <span className="text-sm text-zinc-300">{label}</span>

                {urls[key] && (
                  <img
                    src={urls[key]}
                    alt={label}
                    className="h-20 w-full rounded-lg object-cover"
                  />
                )}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="w-full text-xs text-zinc-400"
                  onChange={event => upload(key, event.target.files?.[0])}
                />
              </label>
            ))}
          </section>

          <section className="space-y-2 border-t border-white/10 pt-4">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber-400">
              Design Layers
            </h2>

            {flyerLayerKeys.map(key => (
              <button
                key={key}
                onClick={() => setSelected(key)}
                className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm ${
                  selected === key
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                    : "border-white/5 bg-white/5 text-zinc-300"
                }`}
              >
                <span className="font-bold">
                  {isPhoto(key) ? "▧" : "T"}
                </span>
                {labels[key]}
              </button>
            ))}
          </section>
        </aside>

        <section className="min-w-0 rounded-2xl border border-white/10 bg-zinc-950 p-4">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-semibold">Design Canvas</span>
            <span className="text-xs text-zinc-500">1080 × 1080</span>
          </div>

          <div
            ref={canvasRef}
            className="relative mx-auto aspect-square w-full max-w-[850px] overflow-hidden bg-zinc-900"
            style={{ containerType: "inline-size" }}
          >
            {urls.background ? (
              <img
                src={urls.background}
                alt="Flyer background"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-zinc-900 via-purple-950 to-black">
                <span className="absolute top-[10%] text-[4cqw] font-bold text-amber-300">
                  ROYALS BLOODLINE
                </span>

                <span className="absolute top-[22%] text-[6cqw] font-black text-amber-400">
                  BATTLE NIGHT
                </span>

                <span className="text-[8cqw] font-black text-amber-300">
                  VS
                </span>
              </div>
            )}

            {flyerLayerKeys.map(key => {
              const area = layout[key];
              const photo = isPhoto(key);
              const chosen = selected === key;

              const textArea = !photo ? layout[key] : null;
              const photoArea = photo ? layout[key] : null;

              return (
                <div
                  key={key}
                  onPointerDown={event => startDrag(event, key)}
                  onPointerMove={moveDrag}
                  onPointerUp={stopDrag}
                  onPointerCancel={stopDrag}
                  onLostPointerCapture={stopDrag}
                  className={`absolute cursor-move select-none touch-none ${
                    chosen ? "outline outline-2 outline-amber-400" : ""
                  }`}
                  style={{
                    left: `${area.x / 10.8}%`,
                    top: `${area.y / 10.8}%`,
                    width: `${area.width / 10.8}%`,
                    height: photoArea
                      ? `${photoArea.height / 10.8}%`
                      : `${(textArea?.fontSize ?? 30) * 1.4 / 10.8}%`,
                    transform: photo ? undefined : "translateY(-50%)"
                  }}
                >
                  {photo && photoArea ? (
                    <div
                      className="flex h-full w-full items-center justify-center overflow-hidden"
                      style={{
                        borderRadius: photoArea.shape === "circle"
                          ? "50%" : "0"
                      }}
                    >
                      {urls[key] ? (
                        <ProtectedPortrait
                          src={urls[key]}
                          background={urls.background}
                          area={photoArea}
                        />
                      ) : (
                        <span className="text-[2cqw] font-bold text-white/60">
                          {key === "photoOne" ? "CREATOR 1" : "CREATOR 2"}
                        </span>
                      )}
                    </div>
                  ) : !photo && textArea ? (
                    <div
                      className="flex h-full items-center justify-center whitespace-nowrap font-bold"
                      style={{
                        color: textArea.color,
                        fontFamily: textArea.font === "royal"
                          ? "DejaVu Serif, Georgia, serif"
                          : "DejaVu Sans, Arial, sans-serif",
                        fontWeight: textArea.font === "bold" ? 900 : 700,
                        WebkitTextStroke: `${(textArea.outlineWidth ?? 1) / 10.8}cqw ${textArea.outlineColor ?? "#16091E"}`,
                        paintOrder: "stroke fill",
                        fontSize: `${Math.min(
                          textArea.fontSize,
                          textArea.width /
                            (Math.max(1, Array.from(values[key]).length) * 0.64)
                        ) / 10.8}cqw`,
                        textShadow: textArea.shadow ? "2px 3px 2px #000000" : "none"
                      }}
                    >
                      {values[key]}
                    </div>
                  ) : null}

                  {chosen && (
                    <button
                      aria-label="Resize selected layer"
                      onPointerDown={event => startDrag(event, key, "resize")}
                      className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-amber-400"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-4 text-center text-xs text-zinc-500">
            Drag or resize portrait areas. Dark portrait openings automatically preserve decorative frame details.
          </p>
        </section>

        <aside className="space-y-5 rounded-2xl border border-white/10 bg-zinc-950 p-4">
          <section className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Layer Properties
            </h2>

            <p className="font-semibold">{labels[selected]}</p>

            <div className="grid grid-cols-2 gap-3">
              {numberField("X Position", "x", active.x)}
              {numberField("Y Position", "y", active.y)}
              {numberField("Width", "width", active.width)}

              {"height" in active &&
                numberField("Height", "height", active.height)}

              {"fontSize" in active &&
                numberField("Font Size", "fontSize", active.fontSize)}
            </div>

            {isPhoto(selected) && (
              <section className="space-y-4 rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400">
                    Photo Positioning
                  </h3>

                  <button
                    type="button"
                    className="text-xs text-zinc-400 hover:text-white"
                    onClick={() => updateLayer(selected, {
                      zoom: 100,
                      focusX: 50,
                      focusY: 50
                    })}
                  >
                    Reset
                  </button>
                </div>

                {([
                  ["Zoom", "zoom", 100, 300, 100],
                  ["Horizontal", "focusX", 0, 100, 50],
                  ["Vertical", "focusY", 0, 100, 50]
                ] as const).map(([label, key, min, max, fallback]) => (
                  <label key={key} className="block space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-400">{label}</span>
                      <span className="font-bold text-amber-300">
                        {layout[selected][key] ?? fallback}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={1}
                      value={layout[selected][key] ?? fallback}
                      className="w-full accent-amber-500"
                      onChange={event => updateLayer(selected, {
                        [key]: Number(event.target.value)
                      })}
                    />
                  </label>
                ))}

                <p className="text-xs leading-relaxed text-zinc-500">
                  Adjust the picture inside its frame without
                  moving or resizing the frame itself.
                </p>
              </section>
            )}

            {isPhoto(selected) ? (
              <label className="block space-y-2">
                <span className="text-xs text-zinc-400">Picture Shape</span>
                <select
                  className={fieldClass}
                  value={layout[selected].shape}
                  onChange={event => updateLayer(selected, {
                    shape: event.target.value as "circle" | "rectangle"
                  })}
                >
                  <option value="circle">Circle / Oval</option>
                  <option value="rectangle">Rectangle</option>
                </select>
              </label>
            ) : (
              <div className="space-y-3">
                <label className="block space-y-2">
                  <span className="text-xs text-zinc-400">Text Color</span>
                  <input
                    type="color"
                    value={layout[selected].color}
                    className="h-10 w-full cursor-pointer rounded-lg bg-transparent"
                    onChange={event => updateLayer(selected, {
                      color: event.target.value
                    })}
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-zinc-400">Font Style</span>
                  <select
                    className={fieldClass}
                    value={layout[selected].font ?? "modern"}
                    onChange={event => updateLayer(selected, {
                      font: event.target.value as "modern" | "royal" | "bold"
                    })}
                  >
                    <option value="modern">Modern</option>
                    <option value="royal">Royal Serif</option>
                    <option value="bold">Heavy Bold</option>
                  </select>
                </label>

                <div className="grid grid-cols-3 gap-2">
                  {["#FFF0B8", "#FFD700", "#FFFFFF"].map(color => (
                    <button
                      key={color}
                      type="button"
                      title={color}
                      onClick={() => updateLayer(selected, { color })}
                      className="h-8 rounded-lg border border-white/20"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>

                <label className="block space-y-2">
                  <span className="text-xs text-zinc-400">Outline Color</span>
                  <input
                    type="color"
                    className="h-9 w-full rounded-lg bg-transparent"
                    value={layout[selected].outlineColor ?? "#16091E"}
                    onChange={event => updateLayer(selected, {
                      outlineColor: event.target.value
                    })}
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-zinc-400">
                    Outline Width: {layout[selected].outlineWidth ?? 1}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    className="w-full accent-amber-500"
                    value={layout[selected].outlineWidth ?? 1}
                    onChange={event => updateLayer(selected, {
                      outlineWidth: Number(event.target.value)
                    })}
                  />
                </label>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={layout[selected].shadow ?? false}
                    onChange={event => updateLayer(selected, {
                      shadow: event.target.checked
                    })}
                  />
                  Text Shadow
                </label>

                <label className="block space-y-2">
                  <span className="text-xs text-zinc-400">Sample Text</span>
                  <input
                    className={fieldClass}
                    value={values[selected]}
                    maxLength={selected === "date" ? 60 : selected === "time" ? 40 : 50}
                    onChange={event => {
                      invalidatePreview();
                      setValues(previous => ({
                        ...previous,
                        [selected]: event.target.value
                      }));
                    }}
                  />
                </label>
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-white/10 pt-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Automatic Fields
            </h2>

            <p className="text-xs leading-relaxed text-zinc-400">
              Creator pictures, usernames, battle date and battle time
              will be populated from Bloodline Arena when event
              automation is connected.
            </p>
          </section>
        </aside>
      </div>

      <TemplateLibrary
        layout={layout}
        background={files.background}
        onLoad={(savedLayout, background) => {
          detectionRun.current++;
          setDetecting(false);
          setDetectionMessage("");
          setLayout(structuredClone(savedLayout));
          setFiles(previous => ({ ...previous, background }));
          invalidatePreview();
        }}
      />

      {preview && (
        <section className="space-y-4 rounded-2xl border border-amber-500/20 bg-zinc-950 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Rendered Flyer</h2>
              <p className="text-sm text-zinc-400">
                Final server-generated PNG
              </p>
            </div>

            <a
              href={preview}
              download="royals-battle-flyer.png"
              className="rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-black"
            >
              Download Flyer
            </a>
          </div>

          <img
            src={preview}
            alt="Generated battle flyer"
            className="mx-auto w-full max-w-[650px] rounded-lg"
          />
        </section>
      )}
    </main>
  );
}
