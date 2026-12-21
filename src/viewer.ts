import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import catalog from "./catalog.json";

export type Model = (typeof catalog)[number];
export const study = (m: Model) => "format" in m && m.format === "clay-study";
export type CameraState = { pos: number[]; target: number[]; zoom: number };
export type Options = {
  mode: string;
  light: string;
  lod: number;
  clip: string;
  speed: number;
  playing: boolean;
  bones: boolean;
  explode: number;
  spin: boolean;
  ortho: boolean;
};
export const base = (m: Model) =>
  import.meta.env.BASE_URL + "models/" + m.id + "/";
export const initial = (m: Model): Options => ({
  mode: "Material",
  light: "Studio",
  lod: 0,
  clip: m.clips.includes("Idle") ? "Idle" : m.clips[0] || "",
  speed: 1,
  playing: false,
  bones: false,
  explode: 0,
  spin: false,
  ortho: false,
});
export function createViewer(
  el: HTMLDivElement,
  m: Model,
  get: () => Options,
  onCamera: (c: CameraState) => void,
  onFrame: (progress: number, duration: number, lod: number) => void,
  onZoom: (percent: number) => void,
  onError: (s: string) => void,
) {
  const scene = new T.Scene(),
    renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = study(m) ? 0.66 : m.bones ? 0.69 : 0.89;
  el.appendChild(renderer.domElement);
  const pm = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    env = pm.fromScene(room, 0.04);
  scene.environment = env.texture;
  room.dispose();
  pm.dispose();
  const key = new T.DirectionalLight(0xffffff, 2.2),
    fill = new T.HemisphereLight(0xffffff, 0x918b85, 1);
  key.position.set(4, 6, -3);
  scene.add(key, fill);
  const pivot = new T.Group();
  scene.add(pivot);
  const persp = new T.PerspectiveCamera(34, 1, 0.01, 100),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  let camera: T.PerspectiveCamera | T.OrthographicCamera = persp;
  const controls = new OrbitControls<
    T.PerspectiveCamera | T.OrthographicCamera
  >(camera, renderer.domElement);
  controls.enableZoom = true;
  controls.zoomToCursor = true;
  controls.zoomSpeed = 1.5;
  controls.minDistance = 0.7;
  controls.maxDistance = 22;
  controls.minZoom = 0.25;
  controls.maxZoom = 16;
  function zoom(factor: number) {
    if (factor > 1) controls.dollyIn(1 / factor);
    else if (factor > 0 && factor < 1) controls.dollyOut(factor);
  }
  // Safari on macOS exposes trackpad pinch as a gesture instead of a wheel.
  const canvas = renderer.domElement;
  let gestureScale = 1;
  function gesture(e: Event) {
    if (navigator.maxTouchPoints > 0) return;
    const scale = (e as Event & { scale: number }).scale;
    if (!Number.isFinite(scale) || scale <= 0) return;
    e.preventDefault();
    if (e.type === "gesturechange") zoom(scale / gestureScale);
    gestureScale = scale;
  }
  canvas.addEventListener("gesturestart", gesture, { passive: false });
  canvas.addEventListener("gesturechange", gesture, { passive: false });
  const state = () => ({
    pos: camera.position.toArray(),
    target: controls.target.toArray(),
    zoom: camera.zoom,
  });
  let applying = false,
    disposed = false,
    dirty = true,
    home = 4,
    lastPercent = 0;
  controls.addEventListener("change", () => {
    dirty = true;
    if (!applying) onCamera(state());
  });
  function sync(c: CameraState) {
    applying = true;
    camera.position.fromArray(c.pos);
    controls.target.fromArray(c.target);
    camera.zoom = c.zoom;
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
    applying = false;
  }
  let orbit = [1.12, 0.41, 0.82];
  const orbitTarget = new T.Vector3();
  const oneShot = new Set<string>();
  let floor: T.Mesh<T.PlaneGeometry, T.ShadowMaterial> | undefined;
  function view(name = "Orbit") {
    const dir: Record<string, number[]> = {
      Front: [0, 0, 1],
      Rear: [0, 0, -1],
      Side: [1, 0, 0],
      Top: [0, 1, 0.0001],
      Orbit: orbit,
    };
    const vec = new T.Vector3().fromArray(dir[name]).setLength(home);
    const target = name === "Orbit" ? orbitTarget : new T.Vector3();
    sync({ pos: vec.add(target).toArray(), target: target.toArray(), zoom: 1 });
  }
  function resize() {
    const w = Math.max(1, el.clientWidth),
      h = Math.max(1, el.clientHeight),
      aspect = w / h;
    renderer.setSize(w, h);
    persp.aspect = aspect;
    persp.updateProjectionMatrix();
    const span = Math.max(m.bones ? 1.07 : 0.97, 1.32 / aspect);
    home = span / Math.tan((17 * Math.PI) / 180);
    Object.assign(ortho, {
      left: -span * aspect,
      right: span * aspect,
      top: span,
      bottom: -span,
    });
    ortho.updateProjectionMatrix();
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();
  view();
  const matcap = document.createElement("canvas");
  matcap.width = matcap.height = 128;
  const ctx = matcap.getContext("2d")!,
    grad = ctx.createRadialGradient(40, 32, 1, 64, 64, 78);
  ["#ffffff", "#c2cdd6", "#495c73", "#17202d", "#aabacc"].forEach((c, i) =>
    grad.addColorStop(i / 4, c),
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(matcap);
  tex.colorSpace = T.SRGBColorSpace;
  const modes: Record<string, T.Material> = {
    Clay: new T.MeshStandardMaterial({ color: 0xbeb9af, roughness: 0.8 }),
    Wireframe: new T.MeshBasicMaterial({ color: 0x2d4354, wireframe: true }),
    Normals: new T.MeshNormalMaterial(),
    MatCap: new T.MeshMatcapMaterial({ matcap: tex }),
  };
  type Part = {
    obj: T.Mesh;
    lod: number;
    mat: T.Material | T.Material[];
    origin: T.Vector3;
    dir: T.Vector3;
  };
  const parts: Part[] = [];
  const maps: Record<string, T.MeshBasicMaterial> = {};
  function atlas(mode: string) {
    if (maps[mode]) return maps[mode];
    const materials = parts.flatMap((p) =>
      [p.mat].flat(),
    ) as T.MeshStandardMaterial[];
    const mat = materials.find((x) => x.map);
    const source =
      mode === "Base color"
        ? mat?.map
        : mode === "Normal map"
          ? mat?.normalMap
          : mat?.roughnessMap;
    if (!source) return;
    const image = source.image as HTMLImageElement;
    const flat = document.createElement("canvas");
    flat.width = image.width;
    flat.height = image.height;
    const c = flat.getContext("2d")!;
    c.drawImage(image, 0, 0);
    const channel = ["Occlusion", "Roughness", "Metallic"].indexOf(mode);
    if (channel >= 0) {
      const data = c.getImageData(0, 0, flat.width, flat.height),
        d = data.data;
      for (let i = 0; i < d.length; i += 4)
        d[i] = d[i + 1] = d[i + 2] = d[i + channel];
      c.putImageData(data, 0, 0);
    }
    const map = new T.CanvasTexture(flat);
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    return (maps[mode] = new T.MeshBasicMaterial({ map, toneMapped: false }));
  }
  const untextured = new T.MeshBasicMaterial({ color: 0xaaaaaa });

  let helper: T.SkeletonHelper | undefined,
    mixer: T.AnimationMixer | undefined,
    action: T.AnimationAction | undefined,
    clips: T.AnimationClip[] = [];
  let prev = "",
    last = performance.now(),
    raf = 0,
    loaded = false,
    actual = 0,
    report = 0;
  const release = (root: T.Object3D) =>
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        for (const mat of [o.material].flat()) {
          for (const x of Object.values(mat))
            if (x instanceof T.Texture) x.dispose();
          mat.dispose();
        }
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      }
    });
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
    base(m) + "model.glb",
    (g) => {
      if (disposed) {
        release(g.scene);
        return;
      }
      try {
        const model = g.scene;
        pivot.add(model);
        pivot.rotation.y = (m.front * Math.PI) / 180;
        pivot.updateMatrixWorld(true);
        const bounds = new T.Box3().setFromObject(pivot, true);
        // Optional staging hints are in glTF scene coordinates.
        const { previewOrbit, previewTarget, oneShotClips } = model.userData;
        if (
          Array.isArray(previewOrbit) && previewOrbit.length === 3 &&
          previewOrbit.every(Number.isFinite) && previewOrbit.some(Boolean)
        ) orbit = previewOrbit;
        if (Array.isArray(oneShotClips))
          for (const name of oneShotClips)
            if (typeof name === "string") oneShot.add(name);
        const motion = model.userData.motionBounds;
        if (Array.isArray(motion) && motion.length === 2) {
          const sweep = new T.Box3(
            new T.Vector3().fromArray(motion[0]),
            new T.Vector3().fromArray(motion[1]),
          ).applyMatrix4(model.matrixWorld);
          // Leave room below the moving object for the camera toolbar.
          const height = sweep.max.y - sweep.min.y;
          sweep.min.y -= height * 0.11;
          bounds.union(sweep.expandByScalar(height * 0.05));
        }
        const size = bounds.getSize(new T.Vector3()),
          center = bounds.getCenter(new T.Vector3());
        let scale = 2 / Math.max(size.x, size.y, size.z);
        // Reserve clearance for the camera toolbar in the initial perspective.
        // Thin diagonals need the actual vertices rather than the empty corners
        // of their bounding boxes. Keep any authored motion envelope.
        if (!Array.isArray(previewTarget)) {
          const forward = new T.Vector3().fromArray(orbit).normalize();
          const right = new T.Vector3().crossVectors(camera.up, forward).normalize();
          const up = new T.Vector3().crossVectors(forward, right).normalize();
          const tan = Math.tan((persp.fov * Math.PI) / 360);
          const point = new T.Vector3();
          let required = 0;
          model.traverse((obj) => {
            if (!(obj instanceof T.Mesh)) return;
            const count = obj.geometry.attributes.position.count;
            for (let i = 0; i < count; i++) {
              obj.getVertexPosition(i, point).applyMatrix4(obj.matrixWorld).sub(center);
              const depth = point.dot(forward) * tan;
              const y = point.dot(up);
              required = Math.max(required,
                (depth + Math.abs(point.dot(right)) / 0.9) / 1.32,
                (depth + Math.abs(y) / (y < 0 ? 0.72 : 0.87)) / (m.bones ? 1.07 : 0.97),
              );
            }
          });
          if (required > 0) scale = Math.min(scale, 1 / required);
        }
        pivot.scale.setScalar(scale);
        pivot.position.copy(center).multiplyScalar(-scale);
        if (
          Array.isArray(previewTarget) && previewTarget.length === 3 &&
          previewTarget.every(Number.isFinite)
        ) orbitTarget.fromArray(previewTarget).applyMatrix4(pivot.matrixWorld)
          .sub(center).multiplyScalar(scale);
        // Only assets with a solved support plane cast shadows on the viewer floor.
        const floorY = model.userData.shadowFloorY;
        if (Number.isFinite(floorY)) {
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = T.PCFShadowMap;
          key.castShadow = true;
          key.shadow.mapSize.set(1024, 1024);
          Object.assign(key.shadow.camera, {
            left: -1.65, right: 1.65, top: 1.65, bottom: -1.65, near: 1, far: 15,
          });
          key.shadow.camera.updateProjectionMatrix();
          key.shadow.bias = -0.00003;
          key.shadow.radius = 2.5;
          floor = new T.Mesh(
            new T.PlaneGeometry(10, 10),
            new T.ShadowMaterial({ opacity: 0.24, depthWrite: false }),
          );
          floor.rotation.x = -Math.PI / 2;
          floor.position.y = (floorY - center.y) * scale;
          floor.receiveShadow = true;
          scene.add(floor);
          renderer.domElement.dataset.grounded = "yes";
        }
        model.traverse((obj) => {
          if (!(obj instanceof T.Mesh)) return;
          obj.castShadow = !!floor;
          const name =
            obj.name.match(/_LOD(\d+)/) || obj.parent?.name.match(/_LOD(\d+)/);
          if (!name) throw Error("Missing LOD label");
          const dir = new T.Box3()
            .setFromObject(obj, true)
            .getCenter(new T.Vector3())
            .sub(center);
          dir.applyAxisAngle(new T.Vector3(0, 1, 0), -pivot.rotation.y);
          parts.push({
            obj,
            lod: +name[1],
            mat: obj.material,
            origin: obj.position.clone(),
            dir,
          });
        });
        if (m.bones) {
          helper = new T.SkeletonHelper(model);
          scene.add(helper);
          helper.visible = false;
          for (const mat of [helper.material].flat()) {
            mat.depthTest = false;
            mat.transparent = true;
          }
          helper.renderOrder = 10;
        }
        clips = g.animations;
        mixer = new T.AnimationMixer(model);
        loaded = true;
        prev = "";
        dirty = true;
        view();
      } catch (e) {
        onError(String(e));
      }
    },
    undefined,
    () => onError("Could not load the model. Reload to try again."),
  );
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const o = get(),
      dt = Math.min((now - last) / 1000, 0.08);
    last = now;
    if (!loaded) return;
    if (o.ortho !== (camera === ortho)) {
      const c = state();
      camera = o.ortho ? ortho : persp;
      controls.object = camera;
      sync({ ...c, zoom: 1 });
    }
    controls.autoRotate = o.spin;
    controls.update(dt);
    const ratio =
      camera === ortho
        ? 1 / ortho.zoom
        : camera.position.distanceTo(controls.target) / home;
    const percent = Math.round(100 / ratio);
    if (percent !== lastPercent) {
      onZoom(percent);
      lastPercent = percent;
    }
    const level =
      o.lod < 0
        ? Math.min(
            m.tris.length - 1,
            Math.max(0, Math.floor(Math.log2(Math.max(1, ratio) * 1.35))),
          )
        : o.lod;
    const signature = [o.mode, o.light, level, o.clip, o.bones, o.explode].join(
      "|",
    );
    if (signature !== prev) {
      prev = signature;
      actual = level;
      dirty = true;
      for (const p of parts) {
        p.obj.visible = p.lod === level;
        if (
          [
            "Base color",
            "Normal map",
            "ORM",
            "Occlusion",
            "Roughness",
            "Metallic",
          ].includes(o.mode)
        ) {
          const channel = (x: T.Material) =>
            (x as T.MeshStandardMaterial).map
              ? (atlas(o.mode) ?? x)
              : untextured;
          p.obj.material = Array.isArray(p.mat)
            ? p.mat.map(channel)
            : channel(p.mat);
        } else p.obj.material = modes[o.mode] ?? p.mat;
        p.obj.position.copy(p.origin).addScaledVector(p.dir, o.explode);
      }
      if (helper) helper.visible = o.bones;
      key.color.set(
        o.light === "Sunset"
          ? 0xffab70
          : o.light === "Daylight"
            ? 0xe1efff
            : 0xffffff,
      );
      key.position.set(
        o.light === "Sunset" ? -4 : 4,
        o.light === "Sunset" ? 2 : 6,
        -3,
      );
      if (floor) {
        floor.visible = ["Material", "Clay"].includes(o.mode) && !o.bones && !o.explode;
        key.position.set(o.light === "Sunset" ? -2 : 1.6, 7.5, -1.2);
      }
      key.intensity = o.light === "Studio" ? 2 : 3.2;
      scene.environmentIntensity = o.light === "Sunset" ? 0.55 : 1;
      if (study(m)) {
        // Side lighting keeps the recesses legible on the untextured clay.
        key.position.set(o.light === "Sunset" ? 5 : -4, 5, 3);
        key.intensity = o.light === "Studio" ? 3.1 : 4;
        fill.intensity = .35;
        scene.environmentIntensity *= .36;
      }
      if (action?.getClip().name !== o.clip) {
        action?.stop();
        action = undefined;
        const clip = clips.find((c) => c.name === o.clip);
        if (clip) {
          action = mixer!.clipAction(clip);
          if (oneShot.has(clip.name)) {
            action.setLoop(T.LoopOnce, 1);
            action.clampWhenFinished = true;
          }
          action.reset().play();
          mixer!.update(0);
        }
      }
      report = -1;
    }
    if (action && o.playing && !action.paused) {
      mixer!.update(dt * o.speed);
      if (action.paused) report = -1;
      dirty = true;
    }
    if (dirty) {
      renderer.render(scene, camera);
      dirty = false;
      renderer.domElement.dataset.ready = "yes";
      renderer.domElement.dataset.clip = action?.getClip().name ?? "";
      renderer.domElement.dataset.lod = String(level);
    }
    if (report < 0 || (now - report > 100 && action && o.playing)) {
      report = now;
      const d = action?.getClip().duration || 0;
      onFrame(d ? action!.time / d : 0, d, actual);
    }
  }
  raf = requestAnimationFrame(tick);
  return {
    view,
    zoom,
    sync,
    state,
    flat(mode: string) {
      return (atlas(mode)?.map?.image as HTMLCanvasElement)?.toDataURL();
    },
    seek(t: number) {
      if (action) {
        action.paused = false;
        action.time = t * action.getClip().duration;
        mixer!.update(0);
        dirty = true;
        report = -1;
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("gesturestart", gesture);
      canvas.removeEventListener("gesturechange", gesture);
      controls.dispose();
      mixer?.stopAllAction();
      for (const p of parts) p.obj.material = p.mat;
      release(pivot);
      floor?.geometry.dispose();
      floor?.material.dispose();
      key.shadow.dispose();
      helper?.dispose();
      Object.values(modes).forEach((x) => x.dispose());
      untextured.dispose();
      Object.values(maps).forEach((x) => {
        x.map?.dispose();
        x.dispose();
      });
      tex.dispose();
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
