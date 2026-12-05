// ============================================================================
// SAGE Perception Studio — Self-Contained 3D Point Cloud WebGL Inspector
// Strictly scoped to #studioGlCanvas inside 03 // Studio (no background WebGL).
// ============================================================================

const GRID_W = 160;
const GRID_H = 120;
const COUNT = GRID_W * GRID_H; // 19,200 points (1:1 aligned with grid.bin)
const FRUSTUM_VERTS = 16;      // 8 segments (4 rays + 4 image plane rectangle edges)

const PT_VERT = `
precision highp float;
attribute vec3 aPosA;
attribute vec3 aPosB;
attribute vec3 aCol;
attribute float aBoost;

uniform mat4 uProj;
uniform float uCamZ;
uniform float uMorph;
uniform vec2 uRot;       // yaw, pitch
uniform float uScale;
uniform float uPointSize;
uniform float uDpr;

varying vec3 vCol;
varying float vBoost;
varying float vFog;

float quintic(float x) {
  float u = clamp(x, 0.0, 1.0);
  return u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
}

void main() {
  float m = quintic(uMorph);
  vec3 p = mix(aPosA, aPosB, m) * uScale;

  float cy = cos(uRot.x), sy = sin(uRot.x);
  float cp = cos(uRot.y), sp = sin(uRot.y);
  vec3 q = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec3 r = vec3(q.x, q.y * cp - q.z * sp, q.y * sp + q.z * cp);

  vec4 mv = vec4(r.x, r.y, r.z - uCamZ, 1.0);
  float depth = max(-mv.z, 0.45);
  float szMul = aBoost > 1.3 ? 1.28 : (aBoost >= 0.0 && aBoost < 0.5 ? 0.78 : 1.0);
  gl_PointSize = clamp((uPointSize * szMul * uDpr * 4.2) / depth, 1.2, 13.0 * uDpr);

  vCol = aCol;
  vBoost = aBoost;
  vFog = smoothstep(8.2, 1.4, depth);
  gl_Position = uProj * mv;
}
`;

const PT_FRAG = `
precision highp float;
varying vec3 vCol;
varying float vBoost;
varying float vFog;

void main() {
  if (vBoost < -0.4) discard;
  vec2 uv = gl_PointCoord - vec2(0.5);
  float r = length(uv);
  if (r > 0.5) discard;
  float soft = pow(1.0 - r * 2.0, 0.55);

  vec3 col = vCol;
  float alpha = vFog * soft;
  if (vBoost >= 0.0 && vBoost < 0.5) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, 0.22);
    alpha *= 0.24;
  } else if (vBoost > 1.3) {
    col = mix(col, vec3(1.0, 0.98, 0.92), 0.16);
  }
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

const LINE_VERT = `
precision highp float;
attribute vec3 aLinePos;
uniform mat4 uProj;
uniform float uCamZ;
uniform vec2 uRot;
uniform float uScale;

void main() {
  vec3 p = aLinePos * uScale;
  float cy = cos(uRot.x), sy = sin(uRot.x);
  float cp = cos(uRot.y), sp = sin(uRot.y);
  vec3 q = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec3 r = vec3(q.x, q.y * cp - q.z * sp, q.y * sp + q.z * cp);
  gl_Position = uProj * vec4(r.x, r.y, r.z - uCamZ, 1.0);
}
`;

const LINE_FRAG = `
precision highp float;
void main() {
  gl_FragColor = vec4(0.87, 0.84, 0.76, 0.42);
}
`;

function compileProgram(gl, vsSrc, fsSrc) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    console.warn("Studio VS error:", gl.getShaderInfoLog(vs));
    return null;
  }
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    console.warn("Studio FS error:", gl.getShaderInfoLog(fs));
    return null;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn("Studio link error:", gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

function perspectiveMat4(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / Math.max(0.1, aspect), 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function buildFrustumVerts(cam) {
  const cx = cam[0], cy = cam[1], cz = Math.min(1.8, Math.max(0.8, cam[2]));
  const zP = cz - 0.55;
  const hw = 0.44;
  const hh = 0.33;
  const corners = [
    [-hw, -hh, zP],
    [hw, -hh, zP],
    [hw, hh, zP],
    [-hw, hh, zP],
  ];
  const out = new Float32Array(FRUSTUM_VERTS * 3);
  for (let i = 0; i < 4; i++) {
    const oRay = i * 6;
    out[oRay] = cx; out[oRay + 1] = cy; out[oRay + 2] = cz;
    out[oRay + 3] = corners[i][0]; out[oRay + 4] = corners[i][1]; out[oRay + 5] = corners[i][2];

    const oEdge = (4 + i) * 6;
    const nxt = corners[(i + 1) & 3];
    out[oEdge] = corners[i][0]; out[oEdge + 1] = corners[i][1]; out[oEdge + 2] = corners[i][2];
    out[oEdge + 3] = nxt[0]; out[oEdge + 4] = nxt[1]; out[oEdge + 5] = nxt[2];
  }
  return out;
}

export function initStudioWebGL() {
  const canvas = document.getElementById("adaptGlCanvas");
  const slotEl = document.getElementById("adapt3dStage");
  if (!canvas || !slotEl || window.__IS_CRAWLER__) return null;

  const gl =
    canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" }) ||
    canvas.getContext("experimental-webgl");
  if (!gl) return null;

  const ptProg = compileProgram(gl, PT_VERT, PT_FRAG);
  const lineProg = compileProgram(gl, LINE_VERT, LINE_FRAG);
  if (!ptProg || !lineProg) return null;

  const posA = new Float32Array(COUNT * 3);
  const posB = new Float32Array(COUNT * 3);
  const colArr = new Uint8Array(COUNT * 3);
  const boostArr = new Float32Array(COUNT).fill(1.0);
  const frustumArr = buildFrustumVerts([0, 0, 1.4]);

  function makeBuf(data, usage) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  }

  const bufs = {
    aPosA: makeBuf(posA, gl.DYNAMIC_DRAW),
    aPosB: makeBuf(posB, gl.DYNAMIC_DRAW),
    aCol: makeBuf(colArr, gl.DYNAMIC_DRAW),
    aBoost: makeBuf(boostArr, gl.DYNAMIC_DRAW),
    aLinePos: makeBuf(frustumArr, gl.DYNAMIC_DRAW),
  };

  const ptLoc = {
    aPosA: gl.getAttribLocation(ptProg, "aPosA"),
    aPosB: gl.getAttribLocation(ptProg, "aPosB"),
    aCol: gl.getAttribLocation(ptProg, "aCol"),
    aBoost: gl.getAttribLocation(ptProg, "aBoost"),
    uProj: gl.getUniformLocation(ptProg, "uProj"),
    uCamZ: gl.getUniformLocation(ptProg, "uCamZ"),
    uMorph: gl.getUniformLocation(ptProg, "uMorph"),
    uRot: gl.getUniformLocation(ptProg, "uRot"),
    uScale: gl.getUniformLocation(ptProg, "uScale"),
    uPointSize: gl.getUniformLocation(ptProg, "uPointSize"),
    uDpr: gl.getUniformLocation(ptProg, "uDpr"),
  };

  const lineLoc = {
    aLinePos: gl.getAttribLocation(lineProg, "aLinePos"),
    uProj: gl.getUniformLocation(lineProg, "uProj"),
    uCamZ: gl.getUniformLocation(lineProg, "uCamZ"),
    uRot: gl.getUniformLocation(lineProg, "uRot"),
    uScale: gl.getUniformLocation(lineProg, "uScale"),
  };

  const CAM_Z = 3.25;
  const FOV_RAD = (44.0 * Math.PI) / 180.0;
  let dpr = 1;
  let projMat = perspectiveMat4(FOV_RAD, 4 / 3, 0.15, 20.0);

  function resize() {
    if (slotEl.hidden) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const w = Math.max(160, Math.round(r.width));
    const h = Math.max(120, Math.round(r.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    projMat = perspectiveMat4(FOV_RAD, w / h, 0.15, 20.0);
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(resize));
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resize).observe(slotEl);
  }

  const state = {
    hasScene: false,
    morph: 1.0,
    mode: "rgb",
    activeSceneData: null,
    activeClassIds: null,
    isolatedClass: -1,
    yaw: -0.24,
    pitch: 0.14,
    targetYaw: -0.24,
    targetPitch: 0.14,
    zoom: 1.0,
    targetZoom: 1.0,
    autoOrbit: true,
    pointSize: 2.9,
  };

  // Interactive Orbit + Wheel Zoom strictly inside #studio-3d-slot
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  slotEl.addEventListener("pointerdown", (e) => {
    if (e.target && e.target.closest && e.target.closest("button, input, label, .segmented")) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    state.autoOrbit = false;
    const orbitBtn = document.getElementById("btnAutoOrbit");
    if (orbitBtn) orbitBtn.classList.remove("is-active");
    slotEl.classList.add("is-dragging");
    try {
      slotEl.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  slotEl.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.targetYaw = Math.max(-1.45, Math.min(1.45, state.targetYaw + dx * 0.008));
    state.targetPitch = Math.max(-0.78, Math.min(0.85, state.targetPitch + dy * 0.007));
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    slotEl.classList.remove("is-dragging");
    try {
      slotEl.releasePointerCapture(e.pointerId);
    } catch (_) {}
  };
  slotEl.addEventListener("pointerup", endDrag);
  slotEl.addEventListener("pointercancel", endDrag);

  slotEl.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.925;
      state.targetZoom = Math.max(0.62, Math.min(1.95, state.targetZoom * factor));
    },
    { passive: false }
  );

  function refreshColors() {
    const sc = state.activeSceneData;
    if (!sc) return;
    let src = sc.semBytes;
    if (state.mode === "rgb") src = sc.rgbBytes;
    else if (state.mode === "normals") src = sc.nrmBytes;
    else if (state.mode === "depth") src = sc.depBytes;
    if (!src) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aCol);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, src);
  }

  function refreshBoosts() {
    const sc = state.activeSceneData;
    if (!sc) return;
    const edge = sc.edgeMask;
    const cls = state.activeClassIds;
    const iso = state.isolatedClass;
    for (let i = 0; i < COUNT; i++) {
      if (edge && edge[i]) {
        boostArr[i] = -1.0;
      } else if (iso >= 0 && cls) {
        boostArr[i] = cls[i] === iso ? 1.65 : 0.22;
      } else {
        boostArr[i] = 1.0;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aBoost);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, boostArr);
  }

  const activeAttrs = new Set();
  function enableOnly(locs) {
    const next = new Set(locs);
    for (const l of next) {
      if (l >= 0 && !activeAttrs.has(l)) gl.enableVertexAttribArray(l);
    }
    for (const old of activeAttrs) {
      if (!next.has(old)) gl.disableVertexAttribArray(old);
    }
    activeAttrs.clear();
    for (const l of next) activeAttrs.add(l);
  }

  let lastT = performance.now() * 0.001;
  function tick(nowMs) {
    requestAnimationFrame(tick);
    if (!state.hasScene || slotEl.hidden) return;

    const t = nowMs * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;

    if (state.morph < 1.0) state.morph = Math.min(1.0, state.morph + dt / 0.55);
    if (state.autoOrbit) {
      state.targetYaw = -0.22 + Math.sin(t * 0.45) * 0.24;
      state.targetPitch = 0.14 + Math.cos(t * 0.34) * 0.05;
    }

    const k = 1.0 - Math.exp(-dt * 9.5);
    state.yaw += (state.targetYaw - state.yaw) * k;
    state.pitch += (state.targetPitch - state.pitch) * k;
    state.zoom += (state.targetZoom - state.zoom) * k;

    gl.clearColor(0.078, 0.082, 0.075, 1.0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Draw camera frustum wireframe
    gl.useProgram(lineProg);
    enableOnly([lineLoc.aLinePos]);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aLinePos);
    gl.vertexAttribPointer(lineLoc.aLinePos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(lineLoc.uProj, false, projMat);
    gl.uniform1f(lineLoc.uCamZ, CAM_Z);
    gl.uniform2f(lineLoc.uRot, state.yaw, state.pitch);
    gl.uniform1f(lineLoc.uScale, state.zoom);
    gl.drawArrays(gl.LINES, 0, FRUSTUM_VERTS);

    // Draw 19,200 reconstructed neural points
    gl.useProgram(ptProg);
    enableOnly([ptLoc.aPosA, ptLoc.aPosB, ptLoc.aCol, ptLoc.aBoost]);

    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aPosA);
    gl.vertexAttribPointer(ptLoc.aPosA, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aPosB);
    gl.vertexAttribPointer(ptLoc.aPosB, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aCol);
    gl.vertexAttribPointer(ptLoc.aCol, 3, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aBoost);
    gl.vertexAttribPointer(ptLoc.aBoost, 1, gl.FLOAT, false, 0, 0);

    gl.uniformMatrix4fv(ptLoc.uProj, false, projMat);
    gl.uniform1f(ptLoc.uCamZ, CAM_Z);
    gl.uniform1f(ptLoc.uMorph, state.morph);
    gl.uniform2f(ptLoc.uRot, state.yaw, state.pitch);
    gl.uniform1f(ptLoc.uScale, state.zoom);
    gl.uniform1f(ptLoc.uPointSize, state.pointSize);
    gl.uniform1f(ptLoc.uDpr, dpr);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }
  requestAnimationFrame(tick);

  return {
    setScenePointCloud(scenePayload) {
      if (state.hasScene) posA.set(posB);
      else posA.set(scenePayload.xyzNorm);
      posB.set(scenePayload.xyzNorm);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aPosA);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, posA);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aPosB);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, posB);

      const fv = buildFrustumVerts(scenePayload.camPosNorm || [0, 0, 1.4]);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs.aLinePos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fv);

      state.activeSceneData = scenePayload;
      state.morph = state.hasScene ? 0.0 : 1.0;
      state.hasScene = true;
      state.isolatedClass = -1;
      refreshColors();
      refreshBoosts();
    },
    setStudioColors(semBytes, classIds) {
      if (state.activeSceneData) state.activeSceneData.semBytes = semBytes;
      if (classIds) state.activeClassIds = classIds;
      if (state.mode === "semantic") refreshColors();
      refreshBoosts();
    },
    setStudioMode(mode) {
      state.mode = mode;
      refreshColors();
    },
    setStudioIsolatedClass(clsIdx) {
      state.isolatedClass = clsIdx;
      refreshBoosts();
    },
    setStudioPointScale(val) {
      state.pointSize = val;
    },
    setStudioAutoOrbit(on) {
      state.autoOrbit = !!on;
    },
    zoomStudioBy(factor) {
      state.targetZoom = Math.max(0.62, Math.min(1.95, state.targetZoom * factor));
    },
    resetStudioView() {
      state.targetYaw = -0.24;
      state.targetPitch = 0.14;
      state.targetZoom = 1.0;
      state.autoOrbit = true;
    },
    resize,
  };
}
