import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Box,
  ArrowUpRight,
  Layers3,
  Play,
  Pause,
  RotateCcw,
  Move3d,
  Download,
  Maximize,
  Minus,
  Plus,
  Link2,
  ChevronLeft,
  Copy,
  Check,
  Expand,
  Grid2x2,
  Rows2,
  Triangle,
  Clapperboard,
  X,
  GitCompareArrows,
} from "lucide-react";
import models from "./catalog.json";
import {
  base,
  createViewer,
  study,
  initial,
  type Model,
  type Options,
} from "./viewer";
import "./style.css";
const author = "Dymytrii Tretiakov",
  license = "https://creativecommons.org/licenses/by-nc/4.0/";
const fmt = (n: number) => n.toLocaleString("en-US");
const mb = (m: Model) => (m.bytes / 1e6).toFixed(1) + " MB";
const url = (m: Model) => base(m) + "model.glb";
const link = (m: Model) => "#/" + m.id;
const detail = (m: Model) => study(m) ? "Clay study" : m.tris.length + " LODs";
const maps = [
  "Base color",
  "Normal map",
  "ORM",
  "Occlusion",
  "Roughness",
  "Metallic",
];
const modes = ["Material", "Clay", "Wireframe", "Normals", "MatCap", ...maps];
const clipLabels: Record<string, string> = {
  Demonstration: "Full cycle",
  RemoveFilter: "Filter out",
  InsertFilter: "Filter in",
};
const label = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
type API = ReturnType<typeof createViewer>;
function Gallery({ category }: { category: string }) {
  const [rows, layout] = useState(false);
  const filter = models.find(m => encodeURIComponent(m.category.toLowerCase()) === category)?.category ?? "All models";
  return (
    <>
      <div className="title">
        <div>
          <small>01 / COLLECTION</small>
          <h1>
            Model gallery<span>.</span>
          </h1>
        </div>
        <p>
          Interactive 3D studies by {author}.<br />
          Explore the geometry, materials and motion.
        </p>
      </div>
      <div className="bar">
        <div className="filters">
          {["All models", ...new Set(models.map((m) => m.category))].map(
            (f) => (
              <button
                key={f}
                aria-pressed={f === filter}
                onClick={() => { location.hash = f === "All models" ? "#/" : "#/category/" + encodeURIComponent(f.toLowerCase()); }}
              >
                {f} {f === "All models" && <b>{models.length}</b>}
              </button>
            ),
          )}
        </div>
        <div className="switch">
          <button
            title="Grid"
            aria-pressed={!rows}
            onClick={() => layout(false)}
          >
            <Grid2x2 />
          </button>
          <button title="List" aria-pressed={rows} onClick={() => layout(true)}>
            <Rows2 />
          </button>
        </div>
      </div>
      <div className={rows ? "cards list" : "cards"}>
        {models.map((m, i) =>
          filter === "All models" || filter === m.category ? (
            <a className="card" href={link(m)} key={m.id}>
              <div className="art" style={{ backgroundColor: m.color }}>
                <small>ML / {String(i + 1).padStart(2, "0")}</small>
                <img
                  src={base(m) + "preview.webp"}
                  alt={m.name + " 3D preview"}
                />
                <i>
                  <ArrowUpRight />
                </i>
              </div>
              <div className="caption">
                <div>
                  <h2>{m.name}</h2>
                  <span>{m.category}</span>
                </div>
                <div className="specs">
                  <span>
                    <Triangle />
                    {fmt(m.tris[0])} tris
                  </span>
                  <span>
                    <Layers3 />
                    {detail(m)}
                  </span>
                  {!!m.clips.length && (
                    <span>
                      <Play />
                      {m.clips.length} {m.clips.length === 1 ? "clip" : "clips"}
                    </span>
                  )}
                </div>
              </div>
            </a>
          ) : null,
        )}
      </div>
    </>
  );
}
function Select({
  name,
  value,
  items,
  on,
}: {
  name: string;
  value: string;
  items: string[];
  on: (s: string) => void;
}) {
  return (
    <label>
      {name}
      <select
        aria-label={name}
        value={value}
        onChange={(e) => on(e.target.value)}
      >
        {items.map((x) => (
          <option key={x} value={x}>
            {label(x)}
          </option>
        ))}
      </select>
    </label>
  );
}
function Inspector({
  first,
  compare = false,
}: {
  first: Model;
  compare?: boolean;
}) {
  const [pair, pairSet] = useState([first, first]),
    [options, set] = useState([
      initial(first),
      {
        ...initial(first),
        lod: Math.min(2, first.tris.length - 1),
        ...(study(first) && first.clips.length > 1 ? { clip: first.clips[1] } : {}),
      },
    ]);
  const [sync, toggle] = useState(true),
    [motion, lock] = useState(true),
    [lighting, light] = useState(true);
  const refs = useRef<(API | undefined)[]>([]),
    [flat, show] = useState(""),
    [zoom, scale] = useState(1),
    [copied, copy] = useState(false);
  const update = (i: number, patch: Partial<Options>) =>
    set((prev) =>
      prev.map((o, j) => {
        if (i === j) return { ...o, ...patch };
        if (!compare) return o;
        const next = { ...o };
        if (lighting && patch.light) next.light = patch.light;
        if (sync && patch.ortho !== undefined) next.ortho = patch.ortho;
        if (sync && patch.spin !== undefined) next.spin = patch.spin;
        if (motion && pair[0].id === pair[1].id)
          for (const k of ["clip", "speed", "playing"] as const)
            if (k in patch && (k !== "clip" || !study(pair[i])))
              Object.assign(next, { [k]: patch[k] });
        return next;
      }),
    );
  function change(i: number, id: string) {
    const m = models.find((x) => x.id === id)!;
    pairSet(pair.map((p, j) => (j === i ? m : p)));
    set(
      options.map((o, j) =>
        i === j
          ? {
              ...initial(m),
              lod: Math.min(o.lod, m.tris.length - 1),
              light: o.light,
              ortho: o.ortho,
            }
          : o,
      ),
    );
  }
  return (
    <>
      <div className="bar back">
        <a href={study(first) ? "#/category/anatomy" : "#/"}>
          <ChevronLeft /> Gallery
        </a>
        {compare ? (
          <div className="tools">
            {[
              ["Camera", sync, toggle],
              ["Animation", motion, lock],
              ["Lighting", lighting, light],
            ].map(([k, v, f]) => (
              <button
                key={String(k)}
                aria-pressed={!!v}
                onClick={() => {
                  (f as (b: boolean) => void)(!v);
                  if (!v) {
                    if (k === "Camera") {
                      const c = refs.current[0]?.state();
                      if (c) refs.current[1]?.sync(c);
                    }
                    const a = options[0];
                    set([
                      a,
                      {
                        ...options[1],
                        ...(k === "Lighting"
                          ? { light: a.light }
                          : k === "Camera"
                            ? { ortho: a.ortho }
                            : pair[0].id === pair[1].id
                              ? {
                                  ...(!study(pair[0]) ? { clip: a.clip } : {}),
                                  playing: a.playing,
                                  speed: a.speed,
                                }
                              : {}),
                      },
                    ]);
                  }
                }}
              >
                <Link2 />
                {String(k)}
              </button>
            ))}
          </div>
        ) : (
          <a href={"#/compare/" + first.id}>
            <GitCompareArrows /> {study(first) ? "Compare forms" : "Compare LODs"}
          </a>
        )}
      </div>
      <div className={compare ? "compare" : "single"}>
        {pair.slice(0, compare ? 2 : 1).map((m, i) => (
          <Panel
            key={i + m.id}
            {...{
              m,
              i,
              compare,
              change,
              refs,
              update,
              sync,
              motion: motion && pair[0].id === pair[1].id,
              show,
            }}
            o={options[i]}
          />
        ))}
      </div>
      {!compare && (
        <div className="info">
          <div>
            <small>ABOUT THIS MODEL</small>
            <p>{first.description}</p>
            <p>
              {author} · <a href={license}>CC BY-NC 4.0 ↗</a>
            </p>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(
                  first.name +
                    " by " +
                    author +
                    " · " +
                    location.href +
                    " · CC BY-NC 4.0 " +
                    license,
                );
                copy(true);
                setTimeout(() => copy(false), 1800);
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy attribution"}
            </button>
          </div>
          <div>
            <small>DOWNLOADS · NONCOMMERCIAL USE</small>
            <a download className="download" href={url(first)}>
              <Box />
              GLB · {mb(first)}
              <Download />
            </a>
            {!study(first) && <a
              className="download"
              download
              href={base(first) + first.id + ".zip"}
            >
              <Layers3 />
              FBX + textures · ZIP
              <Download />
            </a>}
          </div>
        </div>
      )}
      {flat && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show("")}
        >
          <div className="bar">
            <label>
              Zoom{" "}
              <input
                aria-label="Texture zoom"
                type="range"
                min="1"
                max="4"
                step=".1"
                value={zoom}
                onChange={(e) => scale(+e.target.value)}
              />
            </label>
            <button onClick={() => show("")} title="Close">
              <X />
            </button>
          </div>
          <div className="atlas">
            <img
              width={700 * zoom}
              style={{ width: zoom * 100 + "%" }}
              src={flat}
              alt="Flat texture map"
            />
          </div>
        </dialog>
      )}
    </>
  );
}
function Panel({
  m,
  i,
  compare,
  change,
  refs,
  update,
  sync,
  motion,
  show,
  o,
}: {
  m: Model;
  i: number;
  compare: boolean;
  change: (i: number, id: string) => void;
  refs: { current: (API | undefined)[] };
  update: (i: number, p: Partial<Options>) => void;
  sync: boolean;
  motion: boolean;
  show: (s: string) => void;
  o: Options;
}) {
  const el = useRef<HTMLDivElement>(null),
    live = useRef({ o, sync, motion, update }),
    [error, fail] = useState(""),
    [frame, set] = useState({ time: 0, d: 0, lod: 0 }),
    [percent, setPercent] = useState(100),
    [ready, load] = useState(false);
  live.current = { o, sync, motion, update };
  const other = () => refs.current[1 - i];
  useEffect(() => {
    try {
      const v = createViewer(
        el.current!,
        m,
        () => live.current.o,
        (c) => {
          if (live.current.sync && !live.current.o.spin) other()?.sync(c);
        },
        (time, d, lod) => {
          set({ time, d, lod });
          load(true);
          if (time >= 1 && live.current.o.playing)
            live.current.update(i, { playing: false });
          if (
            i === 0 &&
            live.current.motion &&
            live.current.o.playing &&
            other()
          )
            other()?.seek(time);
        },
        setPercent,
        fail,
      );
      refs.current[i] = v;
      return () => {
        v.dispose();
        refs.current[i] = undefined;
      };
    } catch {
      fail(
        "WebGL 2 is unavailable. Enable hardware acceleration or use a different browser.",
      );
    }
  }, []);
  const edit = (p: Partial<Options>) => update(i, p);
  const view = (name: string) => {
    edit({ spin: false });
    refs.current[i]?.view(name);
    const c = refs.current[i]?.state();
    if (sync && c) other()?.sync(c);
  };
  return (
    <section>
      <div>
        <div className="stage" style={{ backgroundColor: m.color }}>
          <div className="viewport" ref={el} />
          {!ready && <strong>{error || "Loading geometry…"}</strong>}
          <div className="float">
            <small>
              {study(m) ? "CLAY" : "LOD " + frame.lod}
              <span className="triangle-count"> · {fmt(m.tris[frame.lod])} TRIS</span>
            </small>
            <div className="zoom" role="group" aria-label="Zoom">
              <button
                title="Zoom out"
                aria-label="Zoom out"
                onClick={() => refs.current[i]?.zoom(0.8)}
              >
                <Minus />
              </button>
              <button
                className="zoom-percent"
                title="Fit model · Scroll or pinch over a detail to zoom"
                aria-label="Fit model"
                onClick={() => view("Orbit")}
              >
                {percent}%
              </button>
              <button
                title="Zoom in"
                aria-label="Zoom in"
                onClick={() => refs.current[i]?.zoom(1.25)}
              >
                <Plus />
              </button>
            </div>
            <button
              title="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : el.current?.parentElement?.requestFullscreen()
              }
            >
              <Maximize />
            </button>
          </div>
          <div className="cameras">
            {["Front", "Side", "Top", "Rear"].map((n) => (
              <button key={n} onClick={() => view(n)}>
                {n}
              </button>
            ))}
            <button title="Reset view" onClick={() => view("Orbit")}>
              <RotateCcw />
            </button>
            <button
              title="Auto rotate"
              aria-pressed={o.spin}
              onClick={() => edit({ spin: !o.spin })}
            >
              <Move3d />
            </button>
          </div>
        </div>
        {!!m.clips.length && (
          <div className="player">
            <button
              title={o.playing ? "Pause" : "Play"}
              onClick={() => {
                if (!o.playing && frame.time >= 1) {
                  refs.current[i]?.seek(0);
                  if (motion) other()?.seek(0);
                }
                edit({ playing: !o.playing });
              }}
            >
              {o.playing ? <Pause /> : <Play />}
            </button>
            {study(m) ? (
              <span className="motion-name">
                {m.id === "lips" ? "Corner lift" : m.id === "nose" ? "Nostril flare" : "Rim pull"}
              </span>
            ) : <select
              aria-label="Animation"
              value={o.clip}
              onChange={(e) => edit({ clip: e.target.value, playing: true })}
            >
              {m.clips.map((c) => (
                <option value={c} key={c}>
                  {clipLabels[c] ?? label(c)}
                </option>
              ))}
            </select>}
            <input
              type="range"
              aria-label="Timeline"
              min="0"
              max=".9999"
              step=".0001"
              value={frame.time}
              onChange={(e) => {
                edit({ playing: false });
                refs.current[i]?.seek(+e.target.value);
                if (motion) other()?.seek(+e.target.value);
              }}
            />
            <small>
              {(frame.time * frame.d).toFixed(1)} / {frame.d.toFixed(1)}s
            </small>
            <select
              aria-label="Playback speed"
              value={o.speed}
              onChange={(e) => edit({ speed: +e.target.value })}
            >
              {[0.25, 0.5, 1, 1.5, 2].map((x) => (
                <option key={x} value={x}>
                  {x}×
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <aside>
        {compare ? (
          <Select
            name="Model"
            value={m.id}
            items={models.map((p) => p.id)}
            on={(s) => change(i, s)}
          />
        ) : (
          <>
            <small>{m.category.toUpperCase()}</small>
            <h1>{m.name}</h1>
            <div className="specs">
              {detail(m)} ·{" "}
              {m.bones ? m.bones + (m.bones === 1 ? " bone" : " bones") + " · " : ""}
              {m.clips.length
                ? m.clips.length + (m.clips.length === 1 ? " clip" : " clips")
                : m.bones ? "Rigged mesh" : "Static mesh"}
            </div>
          </>
        )}
        {study(m) ? (
          <div className="study-forms" role="group" aria-label="Form">
            <small>FORM</small>
            {m.clips.map((clip) => (
              <button key={clip} aria-pressed={o.clip === clip} onClick={() => {
                if (o.clip === clip) return;
                if (motion) other()?.seek(0);
                edit({ clip });
              }}>{label(clip)}</button>
            ))}
          </div>
        ) : <div className="levels">
          {[-1, ...m.tris.keys()].map((x) => (
            <button
              key={x}
              aria-pressed={o.lod === x}
              onClick={() => edit({ lod: x })}
            >
              {x < 0 ? "Auto" : "L" + x}
            </button>
          ))}
        </div>}
        <Select
          name="Surface"
          items={study(m) ? modes.filter((x) => !maps.includes(x)) : modes}
          value={o.mode}
          on={(mode) => edit({ mode })}
        />
        {maps.includes(o.mode) && (
          <button
            disabled={!ready}
            onClick={() => show(refs.current[i]?.flat(o.mode) || "")}
          >
            <Expand /> Open flat map
          </button>
        )}
        <Select
          name="Lighting"
          items={["Studio", "Daylight", "Sunset"]}
          value={o.light}
          on={(light) => edit({ light })}
        />
        <Select
          name="Camera"
          items={["Perspective", "Orthographic"]}
          value={o.ortho ? "Orthographic" : "Perspective"}
          on={(s) => edit({ ortho: s === "Orthographic" })}
        />
        {m.bones ? (
          <button
            aria-pressed={o.bones}
            onClick={() => edit({ bones: !o.bones })}
          >
            Skeleton {o.bones ? "on" : "off"}
          </button>
        ) : study(m) ? null : (
          <label>
            Explode
            <input
              aria-label="Explode"
              type="range"
              min="0"
              max=".7"
              step=".01"
              value={o.explode}
              onChange={(e) => edit({ explode: +e.target.value })}
            />
          </label>
        )}
      </aside>
    </section>
  );
}
function App() {
  const [hash, set] = useState(location.hash);
  useEffect(() => {
    const route = () => {
      set(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  const [, path, id] = hash.split("/"),
    m = models.find((x) => x.id === path);
  return (
    <>
      <header>
        <div>
          <a href="#/" className="brand">
            <Box />
            Model Lab
          </a>
          <nav>
            {["Gallery", "Compare", "Statistics"].map((n, i) => (
              <a
                className={
                  (
                    i === 0
                      ? !["statistics", "compare"].includes(path)
                      : path === n.toLowerCase()
                  )
                    ? "active"
                    : ""
                }
                key={n}
                href={["#/", "#/compare", "#/statistics"][i]}
              >
                {n}
              </a>
            ))}
          </nav>
          <a
            className="repo"
            href="https://github.com/dymytrii-tretiakov/model-lab"
          >
            GitHub <ArrowUpRight />
          </a>
        </div>
      </header>
      <main>
        {path === "compare" ? (
          <Inspector
            key={hash}
            first={models.find((x) => x.id === id) ?? models[0]}
            compare
          />
        ) : path === "statistics" ? (
          <>
            <h1>
              Statistics<span>.</span>
            </h1>
            {models.map((x) => (
              <a className="stats" key={x.id} href={link(x)}>
                <h2>{x.name}</h2>
                {x.tris.map((t, i) => (
                  <div key={i}>
                    <small>{study(x) ? "Clay study" : "LOD " + i}</small>
                    <p>{fmt(t)} tris</p>
                    <div style={{ width: (t / x.tris[0]) * 100 + "%" }} />
                  </div>
                ))}
                <div>
                  <Clapperboard /> {x.clips.length} {x.clips.length === 1 ? "clip" : "clips"} · {mb(x)}
                </div>
              </a>
            ))}
          </>
        ) : m ? (
          <Inspector first={m} key={m.id} />
        ) : (
          <Gallery category={path === "category" ? id ?? "" : ""} />
        )}
      </main>
      <footer>
        <span>© {author}</span>
        <a href={license}>
          Models · CC BY-NC 4.0 <ArrowUpRight />
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
