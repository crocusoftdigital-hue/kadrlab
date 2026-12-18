// KadrLab — 3D otaq, proyektiv teksturalama və virtual kamera
import * as THREE from 'three';
import { makeCamera } from './solver.js';

const NEAR = 0.05, FAR = 60;
const MAX_PHOTOS = 6;

export class RoomScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d10);
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.03, 100);
    this.camera.rotation.order = 'YXZ';
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.photos = []; // {cam, tex, rt}
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
    this.coverage = false;
    this.material = null;
    this.covRT = new THREE.WebGLRenderTarget(96, 54);
    this.covBuf = new Uint8Array(96 * 54 * 4);
  }

  // --- geometriya ---
  build(room, furniture) {
    this.room = room;
    for (const c of [...this.group.children]) { this.group.remove(c); c.geometry?.dispose(); }
    const { W, D, H } = room;
    const planes = [
      // [en, hündürlük, mövqe, fırlanma]
      [W, D, [W / 2, 0, D / 2], [-Math.PI / 2, 0, 0]], // döşəmə (yuxarı baxır)
      [W, D, [W / 2, H, D / 2], [Math.PI / 2, 0, 0]], // tavan
      [W, H, [W / 2, H / 2, 0], [0, 0, 0]], // divar 1–2 (z=0), +z-yə baxır
      [W, H, [W / 2, H / 2, D], [0, Math.PI, 0]], // divar 3–4
      [D, H, [0, H / 2, D / 2], [0, Math.PI / 2, 0]], // divar 4–1 (x=0)
      [D, H, [W, H / 2, D / 2], [0, -Math.PI / 2, 0]], // divar 2–3
    ];
    for (const [a, b, p, r] of planes) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), this.getMaterial());
      m.position.set(...p); m.rotation.set(...r);
      this.group.add(m);
    }
    for (const f of furniture) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.h, f.d), this.getMaterial());
      m.position.set(f.x, f.h / 2, f.z);
      m.rotation.y = (f.rot || 0) * Math.PI / 180;
      m.userData.furniture = f.id;
      this.group.add(m);
    }
    this.updateDepth();
  }

  // --- şəkillər ---
  setPhotos(list) {
    for (const p of this.photos) { p.tex.dispose(); p.rt.dispose(); }
    this.photos = [];
    for (const ph of list.slice(0, MAX_PHOTOS)) {
      if (!ph.solve || !ph.solve.ok || ph.hidden || ph.template) continue;
      const c = makeCamera(ph.solve.params, ph.w, ph.h);
      const cam = new THREE.PerspectiveCamera(
        2 * Math.atan(ph.h / 2 / c.f) * 180 / Math.PI, ph.w / ph.h, NEAR, FAR);
      cam.rotation.order = 'YXZ';
      cam.position.set(...c.C);
      cam.rotation.set(c.pitch, c.yaw, c.roll);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      const tex = new THREE.CanvasTexture(ph.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const s = 1024;
      const rt = new THREE.WebGLRenderTarget(s, Math.round(s * ph.h / ph.w));
      rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height);
      rt.depthTexture.type = THREE.UnsignedIntType;
      this.photos.push({ cam, tex, rt, id: ph.id });
    }
    this.material?.dispose();
    this.material = null;
    const mat = this.getMaterial();
    this.group.traverse((o) => { if (o.isMesh) o.material = mat; });
    this.updateDepth();
  }

  updateDepth() {
    if (!this.photos.length) return;
    const r = this.renderer;
    this.scene.overrideMaterial = this.depthMat;
    for (const p of this.photos) {
      r.setRenderTarget(p.rt);
      r.clear();
      r.render(this.scene, p.cam);
    }
    r.setRenderTarget(null);
    this.scene.overrideMaterial = null;
  }

  getMaterial() {
    if (this.material) return this.material;
    const n = this.photos.length;
    const uniforms = { uCoverage: { value: 0 }, uNear: { value: NEAR }, uFar: { value: FAR } };
    let decl = '', body = '';
    for (let i = 0; i < n; i++) {
      const p = this.photos[i];
      p.cam.updateMatrixWorld(true);
      const vp = new THREE.Matrix4().multiplyMatrices(p.cam.projectionMatrix, p.cam.matrixWorldInverse);
      uniforms['uVP' + i] = { value: vp };
      uniforms['uPos' + i] = { value: p.cam.position.clone() };
      uniforms['uTex' + i] = { value: p.tex };
      uniforms['uDep' + i] = { value: p.rt.depthTexture };
      decl += `uniform mat4 uVP${i}; uniform vec3 uPos${i}; uniform sampler2D uTex${i}; uniform sampler2D uDep${i};\n`;
      body += `
      {
        vec4 clip = uVP${i} * vec4(vWorld, 1.0);
        if (clip.w > 0.0) {
          vec3 ndc = clip.xyz / clip.w;
          vec2 uv = ndc.xy * 0.5 + 0.5;
          if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
            float ls = linDepth(texture2D(uDep${i}, uv).r);
            float lf = linDepth(ndc.z * 0.5 + 0.5);
            if (lf - ls < 0.03 + 0.012 * lf) {
              vec3 toCam = normalize(uPos${i} - vWorld);
              float facing = abs(dot(N, toCam));
              float ang = acos(clamp(dot(toView, toCam), -1.0, 1.0));
              float edge = smoothstep(0.0, 0.035, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
              float w = (exp(-ang * ang * 5.0) + 0.015) * smoothstep(0.04, 0.3, facing) * edge;
              w = w * w;
              acc += texture2D(uTex${i}, uv).rgb * w;
              wsum += w;
            }
          }
        }
      }`;
    }
    this.uniforms = uniforms;
    this.material = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.FrontSide,
      extensions: {},
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        varying vec3 vWorld;
        uniform float uCoverage; uniform float uNear; uniform float uFar;
        ${decl}
        float linDepth(float d) {
          float z = d * 2.0 - 1.0;
          return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
        }
        void main() {
          vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
          vec3 toView = normalize(cameraPosition - vWorld);
          vec3 acc = vec3(0.0); float wsum = 0.0;
          ${body}
          // örtülməyən sahə: boz şəbəkə
          vec3 g = fract(vWorld * 2.0);
          float line = step(0.97, max(max(g.x, g.y), g.z));
          vec3 empty = mix(vec3(0.055, 0.06, 0.07), vec3(0.16, 0.17, 0.2), line);
          float cov = smoothstep(0.0, 0.0006, wsum);
          vec3 col = wsum > 0.0 ? acc / wsum : vec3(0.0);
          col = mix(empty, col, cov);
          if (uCoverage > 0.5) col = vec3(cov, 0.0, 0.0);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    return this.material;
  }

  // --- virtual kamera ---
  setCamera(st, frameAspect, canvasW, canvasH) {
    const c = this.camera;
    c.position.set(st.x, st.y, st.z);
    c.rotation.set(st.pitch * Math.PI / 180, st.yaw * Math.PI / 180, st.roll * Math.PI / 180);
    // kadr çərçivəsi canvasın içinə sığdırılır; obyektiv 36mm en sensora görə
    const ca = canvasW / canvasH;
    const fw = frameAspect > ca ? canvasW : canvasH * frameAspect;
    const tanHf = 18 / st.lens;
    const tanHc = tanHf * canvasW / fw;
    const tanV = tanHc / ca;
    c.fov = 2 * Math.atan(tanV) * 180 / Math.PI;
    c.aspect = ca;
    c.updateProjectionMatrix();
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // kadrın neçə faizi şəkillərlə örtülüb
  measureCoverage(frameAspect) {
    if (!this.material) return 0;
    const r = this.renderer;
    const u = this.material.uniforms.uCoverage;
    u.value = 1;
    const saved = this.camera.aspect;
    const fov = this.camera.fov;
    // yalnız kadr hissəsi: kameranı kadr nisbətinə görə qur
    const tanV = Math.tan(fov * Math.PI / 360);
    const tanH = tanV * saved;
    const fwFrac = Math.min(1, frameAspect / saved);
    const tanHf = tanH * fwFrac;
    this.camera.aspect = frameAspect;
    this.camera.fov = 2 * Math.atan(tanHf / frameAspect) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
    r.setRenderTarget(this.covRT);
    r.render(this.scene, this.camera);
    r.readRenderTargetPixels(this.covRT, 0, 0, 96, 54, this.covBuf);
    r.setRenderTarget(null);
    this.camera.aspect = saved; this.camera.fov = fov; this.camera.updateProjectionMatrix();
    u.value = 0;
    let s = 0;
    for (let i = 0; i < this.covBuf.length; i += 4) s += this.covBuf[i];
    return s / (255 * 96 * 54);
  }
}
