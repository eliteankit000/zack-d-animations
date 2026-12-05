// Brain effects for the x-ray hero head (coffee video, reusable for any "brain chemical" story).
//   const FX = headFX(H);                       H = heroMan(...), lives inside H.anatomy (shown only while H.setXray(true))
//   FX.update(t, { adenosine, caffeine, tighten, crash })     every frame, AFTER H.anatomy.reset() / other anatomy calls
//     adenosine 0..1  sleepy blue: brain glows blue, a blue haze of molecules fills it, rim glow shell
//     caffeine  0..1  warm amber sparkles twinkle across the brain surface, brain warms; it also pushes the blue back
//                     (blue shown = adenosine * (1 - 0.75 * caffeine)), i.e. "caffeine takes the parking spots"
//     tighten   0..1  brain arteries get visibly thinner (negative normal push) and darker red (only touched when > 0)
//     crash     0..1  blue floods back fast: drive it 0→1 over ~0.8-1.2 s, molecules rush in from outside + a flash
// Everything is in the BodyParts3D millimetre frame (child of the brain's parent), so it follows the head fit.
import * as THREE from 'three';

const BLUE = new THREE.Color('#3F7CFF'), BLUE_HI = new THREE.Color('#7FB4FF'), AMBER = new THREE.Color('#FF9A10'), AMBER_HI = new THREE.Color('#FFE2A0');
const ART = new THREE.Color('#E0263C'), ART_TIGHT = new THREE.Color('#B0001C');
const cl = (x) => Math.min(1, Math.max(0, x));
const sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = r; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// point cloud material: size in metres (world), soft round dot with a hot core, staggered reveal by aSeed
function dotMat({ depthTest, twinkle }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest, blending: THREE.NormalBlending,
    uniforms: { uT: { value: 0 }, uLevel: { value: 0 }, uCrash: { value: 0 }, uSize: { value: 0.004 }, uH: { value: 1920 },
      uCol: { value: new THREE.Color() }, uHot: { value: new THREE.Color() }, uOp: { value: 1 }, uScale: { value: 0.001 } },
    vertexShader: /* glsl */`
      uniform float uT, uLevel, uCrash, uSize, uH, uScale; attribute vec3 aDir; attribute float aSeed;
      varying float vA; varying float vTw;
      void main(){
        float vis = smoothstep(aSeed - 0.12, aSeed, uLevel);
        // crash: molecules rush in from outside along aDir, staggered
        float c = clamp((uCrash - aSeed * 0.45) / 0.55, 0.0, 1.0);
        float cv = c * c * (3.0 - 2.0 * c);
        vis = max(vis, cv);
        vec3 p = position + aDir * 70.0 * (1.0 - cv) * step(0.001, uCrash) * (1.0 - smoothstep(aSeed - 0.12, aSeed, uLevel));
        p += vec3(sin(uT * 0.7 + aSeed * 41.0), sin(uT * 0.55 + aSeed * 23.0), cos(uT * 0.63 + aSeed * 57.0)) * 2.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = ${twinkle ? 'pow(0.5 + 0.5 * sin(uT * 5.0 + aSeed * 61.0), 3.0)' : '1.0'};
        vTw = tw;
        gl_PointSize = max(1.0, uSize * (0.6 + 0.8 * fract(aSeed * 7.13)) * (${twinkle ? '0.6 + 0.7 * tw' : '1.0'}) * projectionMatrix[1][1] * uH * 0.5 / -mv.z);
        vA = vis${twinkle ? ' * smoothstep(0.05, 0.45, dot(normalize(normalMatrix * aDir), normalize(-mv.xyz)))' : ''};
      }`,
    fragmentShader: twinkle ? /* glsl */`
      uniform vec3 uCol, uHot; uniform float uOp; varying float vA; varying float vTw;
      void main(){                                   // amber spark: hot core + 4-point star + coloured halo
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
        float halo = exp(-r2 * 4.0) * (1.0 - r2), core = exp(-r2 * 28.0);
        float star = (exp(-abs(q.x) * 16.0) * exp(-abs(q.y) * 2.6) + exp(-abs(q.y) * 16.0) * exp(-abs(q.x) * 2.6)) * vTw;
        float hot = clamp(core + 0.8 * star, 0.0, 1.0);
        vec3 col = mix(uCol, uHot, hot) * (1.0 + 0.9 * hot);
        float a = clamp(0.75 * halo + hot, 0.0, 1.0) * vA * uOp * (0.55 + 0.45 * vTw);
        gl_FragColor = vec4(col, a);
      }` : /* glsl */`
      uniform vec3 uCol, uHot; uniform float uOp; varying float vA; varying float vTw;
      void main(){                                   // molecule: small shaded ball + soft glow halo
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (r > 1.0) discard;
        const float br = 0.4; vec3 col; float a;
        if (r < br) {
          vec2 s = q / br; vec3 n = vec3(s.x, -s.y, sqrt(max(0.0, 1.0 - dot(s, s))));
          float l = 0.45 + 0.6 * max(0.0, dot(n, normalize(vec3(-0.4, 0.6, 0.7))));
          float sp = pow(max(0.0, dot(n, normalize(vec3(-0.25, 0.45, 1.0)))), 30.0);
          col = uCol * l + vec3(0.9) * sp; a = smoothstep(br, br - 0.06, r) * 0.95 + 0.05;
        } else { float h = 1.0 - (r - br) / (1.0 - br); col = uHot; a = 0.38 * h * h; }
        gl_FragColor = vec4(col, a * vA * uOp);
      }`,
  });
}

function shellMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.FrontSide,
    uniforms: { uT: { value: 0 }, uI: { value: 0 }, uPush: { value: 3.5 }, uCol: { value: new THREE.Color() } },
    vertexShader: /* glsl */`
      uniform float uPush; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec3 p = position + normal * uPush; vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform float uT, uI; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float fr = pow(f, 2.2) * 0.9 + 0.12;
        float n = 0.65 + 0.35 * sin(vP.x * 0.09 + uT * 0.9) * sin(vP.y * 0.07 - uT * 0.7) * sin(vP.z * 0.08 + uT * 0.5);
        float a = clamp(fr * n * uI, 0.0, 0.85);
        gl_FragColor = vec4(uCol * (0.9 + 0.5 * pow(f, 4.0)), a);
      }`,
  });
}

export function headFX(H, { seed = 7, motes = 520, sparks = 240 } = {}) {
  const an = H.anatomy, brain = an.parts.brain, host = brain.parent;    // host = BodyParts3D mm frame
  const brainM = an.brainMat, base = brainM.color.clone(), baseE = brainM.emissive.clone();
  const fx = new THREE.Group(); host.add(fx);

  // brain surface samples (vertices + normals) from the merged brain meshes
  const verts = [], norms = [];
  brain.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) { verts.push(p.getX(i), p.getY(i), p.getZ(i)); norms.push(n.getX(i), n.getY(i), n.getZ(i)); } });
  const NV = verts.length / 3, box = new THREE.Box3(); brain.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
  const C = box.getCenter(new THREE.Vector3());
  const R = rng(seed);

  // 1) adenosine haze: molecules through the brain volume (seen through it, depthTest off)
  const mk = (n, fill) => {
    const pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = Math.floor(R() * NV) * 3; fill(i, v, pos, dir); sd[i] = R();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    g.boundingSphere = new THREE.Sphere(C.clone(), 400); return g;
  };
  const moteG = mk(motes, (i, v, pos, dir) => {
    const k = 0.6 + 0.42 * Math.sqrt(R());                                  // cortex band (deep ones clump in projection)
    const x = C.x + (verts[v] - C.x) * k, y = C.y + (verts[v + 1] - C.y) * k, z = C.z + (verts[v + 2] - C.z) * k;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const d = new THREE.Vector3(x - C.x, y - C.y, z - C.z).normalize(); dir[i * 3] = d.x; dir[i * 3 + 1] = d.y; dir[i * 3 + 2] = d.z;
  });
  const moteM = dotMat({ depthTest: false, twinkle: false });
  moteM.uniforms.uCol.value.copy(BLUE); moteM.uniforms.uHot.value.copy(BLUE_HI); moteM.uniforms.uSize.value = 0.0095;
  const moteP = new THREE.Points(moteG, moteM); moteP.renderOrder = 5; moteP.frustumCulled = false; fx.add(moteP);

  // 2) caffeine sparkles on the cortex surface (depth-tested, so only the near side twinkles)
  const sparkG = mk(sparks, (i, v, pos, dir) => {
    const o = 1.2 + 2.0 * R();
    pos[i * 3] = verts[v] + norms[v] * o; pos[i * 3 + 1] = verts[v + 1] + norms[v + 1] * o; pos[i * 3 + 2] = verts[v + 2] + norms[v + 2] * o;
    dir[i * 3] = norms[v]; dir[i * 3 + 1] = norms[v + 1]; dir[i * 3 + 2] = norms[v + 2];
  });
  const sparkM = dotMat({ depthTest: false, twinkle: true });
  sparkM.uniforms.uCol.value.copy(AMBER); sparkM.uniforms.uHot.value.copy(AMBER_HI); sparkM.uniforms.uSize.value = 0.015;
  const sparkP = new THREE.Points(sparkG, sparkM); sparkP.renderOrder = 6; sparkP.frustumCulled = false; fx.add(sparkP);

  // 3) rim-glow shell around the brain (adenosine blue / caffeine amber)
  const shM = shellMat(); const shell = new THREE.Group();
  brain.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, shM); m.renderOrder = 4; m.userData.noAO = true; shell.add(m); } });
  shell.position.copy(brain.position); fx.add(shell);

  // 4) soft aura sprites (the "haze" filling the skull)
  const tex = softTex();
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: BLUE, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.NormalBlending }));
  aura.position.copy(C); aura.scale.set(230, 200, 1); aura.renderOrder = 3; fx.add(aura);
  const warm = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: AMBER, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.NormalBlending }));
  warm.position.copy(C); warm.scale.set(190, 165, 1); warm.renderOrder = 3; fx.add(warm);

  const vH = new THREE.Vector2();
  for (const p of [moteP, sparkP]) p.onBeforeRender = (r) => { r.getDrawingBufferSize(vH); p.material.uniforms.uH.value = vH.y; };

  const tmp = new THREE.Color();
  let tightened = false, artM = null;
  an.parts.arteries.traverse((o) => { if (o.isMesh && !artM) artM = o.material; });
  return {
    group: fx,
    update(t, { adenosine = 0, caffeine = 0, tighten = 0, crash = 0 } = {}) {
      const blue = Math.max(cl(adenosine) * (1 - 0.75 * cl(caffeine)), sm(crash));
      const cf = cl(caffeine) * (1 - sm(crash));
      const flash = crash > 0 && crash < 1 ? Math.sin(Math.PI * cl(crash)) : 0;
      fx.visible = blue > 0.002 || cf > 0.002 || flash > 0.002;
      // brain tissue tint
      brainM.color.copy(base).lerp(tmp.set('#7F9BFF'), 0.75 * blue).lerp(tmp.set('#FFB866'), 0.6 * cf);
      brainM.emissive.copy(baseE).lerp(tmp.set('#1F4DFF'), Math.min(1, 1.1 * blue)).lerp(tmp.set('#FF7A00'), 0.9 * cf);
      brainM.emissiveIntensity = 0.16 + 0.3 * blue + 0.3 * cf + 0.35 * flash;
      // molecules
      moteM.uniforms.uT.value = t; moteM.uniforms.uLevel.value = cl(adenosine) * (1 - 0.75 * cl(caffeine)); moteM.uniforms.uCrash.value = cl(crash);
      moteM.uniforms.uOp.value = 0.85;
      sparkM.uniforms.uT.value = t; sparkM.uniforms.uLevel.value = cf; sparkM.uniforms.uOp.value = 1;
      // shell + aura
      shM.uniforms.uT.value = t; shM.uniforms.uCol.value.copy(BLUE_HI).lerp(AMBER, cf / Math.max(1e-3, cf + blue));
      shM.uniforms.uI.value = 0.7 * blue + 0.55 * cf + 0.4 * flash;
      aura.material.opacity = 0.3 * blue + 0.2 * flash; aura.scale.set(230 + 30 * flash, 200 + 30 * flash, 1);
      warm.material.opacity = 0.2 * cf * (0.85 + 0.15 * Math.sin(t * 3.1));
      // arteries narrow
      if (tighten > 0) {
        tightened = true; const k = sm(tighten);
        an.setWiden(-0.62 * k);                        // ≈ -1 mm normal push (realHead: uWiden = 1.6 * k mm)
        an.setArteryColor(tmp.copy(ART).lerp(ART_TIGHT, 0.8 * k)); if (artM) artM.emissiveIntensity = 0.3 + 0.15 * k;
      } else if (tightened) { tightened = false; an.setWiden(0); an.setArteryColor(ART); }
    },
  };
}
