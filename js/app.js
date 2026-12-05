// ============================================================================
// SAGE Research Page — Application Controller
//   1. Theme Toggle + Eyebrow Scrambler + Spotlight Caustics + Magnetic Chips
//   2. Natural Vertical Scrollspy, Reveals, Benchmark Tabs & Copy Buttons
//   3. Unified 02 // Adaptation Explorer:
//        - Ground Truth vs. SAGE Adapted Prediction (2D Split-Curtain)
//        - Interactive 3D Point Cloud Toggle + Fullscreen (F / Esc)
//        - Bottom Control Dock: Dataset Menu (Left) + Trained Data % (Right)
// ============================================================================

import { initStudioWebGL } from "./pointcloud_webgl.js?v=20261205f";

const GRID_W = 160;
const GRID_H = 120;
const GRID_N = GRID_W * GRID_H;

const reducedMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// IEEE 754 float16 -> float32 converter
const _f16Buf = new ArrayBuffer(4);
const _f16View = new DataView(_f16Buf);
function fp16ToFloat32(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 0x1f) return f ? NaN : (s ? -Infinity : Infinity);
  const bits = (s << 31) | ((e + 112) << 23) | (f << 13);
  _f16View.setUint32(0, bits, false);
  return _f16View.getFloat32(0, false);
}

function decodeFp16Array(buf, byteOffset, count) {
  const dv = new DataView(buf, byteOffset, count * 2);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) out[i] = fp16ToFloat32(dv.getUint16(i * 2, true));
  return out;
}

// ----------------------------------------------------------------------------
// 1. Theme Switcher + Eyebrow Scrambler
// ----------------------------------------------------------------------------
function initTheme() {
  const btn = document.getElementById("theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function resolvedTheme() {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark" || attr === "light") return attr;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    if (metaTheme) metaTheme.setAttribute("content", t === "dark" ? "#121311" : "#f6f3ec");
    try {
      localStorage.setItem("ae-theme", t);
      localStorage.setItem("sage_site_theme", t);
    } catch (_) {}
  }

  applyTheme(resolvedTheme());
  if (btn) {
    btn.addEventListener("click", () => {
      applyTheme(resolvedTheme() === "dark" ? "light" : "dark");
    });
  }
}

const SCRAMBLE_GLYPHS = "01/·ΔΣλ<>+=-";
function scrambleText(el) {
  if (!el || el.dataset.scrambled === "1" || reducedMotion) return;
  el.dataset.scrambled = "1";
  const finalStr = el.textContent;
  const total = 10;
  let step = 0;
  const timer = setInterval(() => {
    step++;
    let out = "";
    for (let i = 0; i < finalStr.length; i++) {
      const ch = finalStr[i];
      if (ch === " " || ch === "/" || i / Math.max(1, finalStr.length) < step / total) {
        out += ch;
      } else {
        out += SCRAMBLE_GLYPHS[(i * 3 + step) % SCRAMBLE_GLYPHS.length];
      }
    }
    el.textContent = out;
    if (step >= total) {
      clearInterval(timer);
      el.textContent = finalStr;
    }
  }, 24);
}

// ----------------------------------------------------------------------------
// 2. Natural Scrollspy, Reveals, Spotlights, Tabs & Copy Buttons
// ----------------------------------------------------------------------------
function initNavigationAndPolish() {
  document.querySelectorAll("[data-spotlight]").forEach((panel) => {
    panel.addEventListener(
      "pointermove",
      (e) => {
        const rect = panel.getBoundingClientRect();
        panel.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(0)}px`);
        panel.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(0)}px`);
      },
      { passive: true }
    );
  });

  const reveals = document.querySelectorAll(".reveal");
  if (window.__IS_CRAWLER__ || !("IntersectionObserver" in window) || reducedMotion) {
    reveals.forEach((el) => el.classList.add("is-visible"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            const eyebrow = entry.target.querySelector("[data-scramble]");
            if (eyebrow) scrambleText(eyebrow);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -24px 0px" }
    );
    reveals.forEach((el) => io.observe(el));
  }

  const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const secTargets = navLinks
    .map((lnk) => {
      const id = lnk.getAttribute("href").slice(1);
      return { id, el: document.getElementById(id), lnk };
    })
    .filter((s) => s.el);

  function syncActiveNav() {
    const markerY = window.scrollY + Math.min(220, window.innerHeight * 0.28);
    let currentId = "";
    for (const s of secTargets) {
      if (s.el.offsetTop <= markerY) currentId = s.id;
    }
    navLinks.forEach((lnk) => {
      lnk.classList.toggle("is-active", lnk.getAttribute("href") === `#${currentId}`);
    });
  }
  window.addEventListener("scroll", syncActiveNav, { passive: true });
  syncActiveNav();

  const finePointer =
    !reducedMotion &&
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (finePointer) {
    document.querySelectorAll("[data-magnetic]").forEach((el) => {
      el.addEventListener(
        "pointermove",
        (e) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          const mx = Math.max(-5, Math.min(5, dx * 0.14));
          const my = Math.max(-4, Math.min(4, dy * 0.18));
          el.style.transform = `translate3d(${mx.toFixed(1)}px,${my.toFixed(1)}px,0)`;
        },
        { passive: true }
      );
      el.addEventListener(
        "pointerleave",
        () => {
          el.style.transform = "";
        },
        { passive: true }
      );
    });
  }

  document.querySelectorAll("[data-tab-group]").forEach((groupEl) => {
    const btns = Array.from(groupEl.querySelectorAll("[data-tab-btn]"));
    const panels = Array.from(groupEl.querySelectorAll("[data-tab-panel]"));
    const benchPanel = groupEl.querySelector(".bench-panel");

    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-tab-btn");
        btns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        if (benchPanel) benchPanel.classList.toggle("show-all-panels", key === "all");
        if (key !== "all") {
          panels.forEach((p) => p.classList.toggle("is-active", p.getAttribute("data-tab-panel") === key));
        }
      });
    });
  });

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    const origHTML = btn.innerHTML;
    btn.addEventListener("click", async () => {
      const targetEl = document.getElementById(btn.getAttribute("data-copy-target"));
      if (!targetEl) return;
      try {
        await navigator.clipboard.writeText(targetEl.textContent.trim());
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.innerHTML = origHTML;
        }, 1600);
      } catch (_) {}
    });
  });
}

// ----------------------------------------------------------------------------
// 3. Drag-Safe Split-Curtain Controller
// ----------------------------------------------------------------------------
function attachCurtain(stageEl, initialPct = 50) {
  let pct = initialPct;
  let dragging = false;

  function setPct(next) {
    pct = Math.max(4, Math.min(96, next));
    stageEl.style.setProperty("--split", `${pct.toFixed(1)}%`);
  }
  setPct(initialPct);

  function uFromEvent(e) {
    const r = stageEl.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
  }

  stageEl.addEventListener("pointerdown", (e) => {
    dragging = true;
    setPct(uFromEvent(e) * 100);
    try {
      stageEl.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  stageEl.addEventListener("pointermove", (e) => {
    if (dragging) setPct(uFromEvent(e) * 100);
  });

  const stop = (e) => {
    dragging = false;
    try {
      stageEl.releasePointerCapture(e.pointerId);
    } catch (_) {}
  };
  stageEl.addEventListener("pointerup", stop);
  stageEl.addEventListener("pointercancel", stop);
}

// ----------------------------------------------------------------------------
// 4. Unified 02 // Adaptation Explorer (GT vs. Prediction + 3D + Fullscreen)
// ----------------------------------------------------------------------------
async function initAdaptationExplorer(webgl) {
  const viewportEl = document.getElementById("adaptViewport");
  const pairTabsEl = document.getElementById("adaptPairTabs");
  const stage2dEl = document.getElementById("adaptStage");
  const stage3dEl = document.getElementById("adapt3dStage");
  const rgbBgImg = document.getElementById("adaptRgbBg");
  const leftImg = document.getElementById("adaptLeftImg");
  const rightImg = document.getElementById("adaptRightImg");
  const leftPill = document.getElementById("adaptLeftPill");
  const rightPill = document.getElementById("adaptRightPill");
  const modGroupEl = document.getElementById("adaptModGroup");
  const btnToggle3D = document.getElementById("btnToggle3D");
  const btnFullscreen = document.getElementById("btnFullscreen");
  const pctMenuEl = document.getElementById("adaptPctMenu");
  const opacityWrapEl = document.getElementById("adaptOpacityWrap");
  const predOpacityInput = document.getElementById("adaptPredOpacity");
  const predOpacityVal = document.getElementById("adaptOpacityVal");

  if (!viewportEl || !pairTabsEl || !stage2dEl || !leftImg || !rightImg) return;

  attachCurtain(stage2dEl, 50);

  let pairs = [];
  try {
    const aRes = await fetch("assets/adapt/manifest.json?v=20261205g");
    const aJson = await aRes.json();
    pairs = aJson.pairs || [];
  } catch (err) {
    console.warn("Failed to load Adaptation manifest:", err);
    return;
  }
  if (!pairs.length) return;

  const gridCache = new Map();

  let activeIdx = 0;
  let activeMod = "depth";
  let activePct = "100";
  let is3D = false;
  let renderSeq = 0;
  let cloudSeq = 0;

  function preloadImg(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => resolve(url);
      img.src = url;
    });
  }

  async function loadPairGridBinary(pr, pct) {
    const key = `${pr.id}_${pct}`;
    if (gridCache.has(key)) return gridCache.get(key);

    const gridFile = pct === "3" ? "p3_grid.bin" : "p100_grid.bin";
    const gRes = await fetch(`assets/adapt/${pr.id}/${gridFile}?v=20261205g`);
    const gBuf = await gRes.arrayBuffer();

    const xyzRaw = decodeFp16Array(gBuf, 0, GRID_N * 3);
    const rgbBytes = new Uint8Array(gBuf, GRID_N * 6, GRID_N * 3);
    const nrmBytes = new Uint8Array(gBuf, GRID_N * 9, GRID_N * 3);
    const depBytes = new Uint8Array(gBuf, GRID_N * 12, GRID_N * 3);
    const depthM = decodeFp16Array(gBuf, GRID_N * 15, GRID_N);

    const sceneRadius = pct === "3" ? pr.p3_scene_radius : pr.p100_scene_radius;
    const camOrigin = (pct === "3" ? pr.p3_cam_origin : pr.p100_cam_origin) || [0, 0, 3.0];
    const normScale = 1.18 / Math.max(0.5, sceneRadius || 2.0);
    const xyzNorm = new Float32Array(GRID_N * 3);
    const edgeMask = new Uint8Array(GRID_N);
    for (let r = 0; r < GRID_H; r++) {
      for (let c = 0; c < GRID_W; c++) {
        const i = r * GRID_W + c;
        let x = xyzRaw[i * 3] * normScale;
        let y = xyzRaw[i * 3 + 1] * normScale;
        let z = xyzRaw[i * 3 + 2] * normScale;
        const rad = Math.hypot(x, y, z);
        if (rad > 1.85) {
          const s = 1.85 / rad;
          x *= s;
          y *= s;
          z *= s;
        }
        xyzNorm[i * 3] = x;
        xyzNorm[i * 3 + 1] = y;
        xyzNorm[i * 3 + 2] = z;

        const d = depthM[i];
        let isEdge = d > 48.0 ? 1 : 0;
        if (!isEdge && c + 1 < GRID_W) {
          const dR = depthM[i + 1];
          if (Math.abs(d - dR) / Math.max(0.1, Math.min(d, dR)) > 0.16) isEdge = 1;
        }
        if (!isEdge && r + 1 < GRID_H) {
          const dD = depthM[i + GRID_W];
          if (Math.abs(d - dD) / Math.max(0.1, Math.min(d, dD)) > 0.16) isEdge = 1;
        }
        edgeMask[i] = isEdge;
      }
    }

    const camPosNorm = [
      camOrigin[0] * normScale,
      camOrigin[1] * normScale,
      camOrigin[2] * normScale,
    ];

    const record = {
      id: key,
      xyzNorm,
      rgbBytes,
      nrmBytes,
      depBytes,
      semBytes: rgbBytes,
      edgeMask,
      camPosNorm,
    };
    gridCache.set(key, record);
    return record;
  }

  async function sync3DCloud() {
    if (!webgl || !is3D) return;
    const mySeq = ++cloudSeq;
    const payload = await loadPairGridBinary(pairs[activeIdx], activePct);
    if (mySeq !== cloudSeq || !payload) return;
    webgl.setScenePointCloud(payload);
    requestAnimationFrame(() => webgl.resize());
  }

  async function render2D() {
    const mySeq = ++renderSeq;
    const pr = pairs[activeIdx];
    const predPrefix = activePct === "3" ? "p3" : "adapt";
    const rgbSrc = `assets/adapt/${pr.id}/rgb.webp`;
    const leftSrc = `assets/adapt/${pr.id}/gt_${activeMod}.webp`;
    const rightSrc = `assets/adapt/${pr.id}/${predPrefix}_${activeMod}.webp`;

    Array.from(pairTabsEl.children).forEach((btn, i) => {
      btn.classList.toggle("is-active", i === activeIdx);
    });

    const [loadedRgb, loadedL, loadedR] = await Promise.all([
      preloadImg(rgbSrc),
      preloadImg(leftSrc),
      preloadImg(rightSrc),
    ]);
    if (mySeq !== renderSeq) return;

    if (rgbBgImg) rgbBgImg.src = loadedRgb;
    leftImg.src = loadedL;
    rightImg.src = loadedR;
    if (leftPill) leftPill.textContent = "GROUND TRUTH";
    if (rightPill) rightPill.textContent = activePct === "3" ? "SAGE · 3% (24 FRAMES)" : "SAGE · 100% (795 FRAMES)";
  }

  function set3DMode(on) {
    is3D = Boolean(on);
    stage2dEl.hidden = is3D;
    if (stage3dEl) stage3dEl.hidden = !is3D;
    if (modGroupEl) modGroupEl.hidden = is3D;
    if (opacityWrapEl) opacityWrapEl.hidden = is3D;
    if (btnToggle3D) {
      btnToggle3D.classList.toggle("is-active", is3D);
      btnToggle3D.setAttribute("aria-pressed", is3D ? "true" : "false");
    }
    if (is3D) sync3DCloud();
  }

  // Fullscreen Toggle (HTML5 Fullscreen API + CSS Fallback + F / Esc)
  function isFullscreenNow() {
    return document.fullscreenElement === viewportEl || viewportEl.classList.contains("is-fullscreen");
  }

  async function toggleFullscreen() {
    if (isFullscreenNow()) {
      if (document.fullscreenElement === viewportEl && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch (_) {}
      }
      viewportEl.classList.remove("is-fullscreen");
    } else {
      if (viewportEl.requestFullscreen) {
        try {
          await viewportEl.requestFullscreen();
        } catch (_) {
          viewportEl.classList.add("is-fullscreen");
        }
      } else {
        viewportEl.classList.add("is-fullscreen");
      }
    }
    if (webgl && is3D) requestAnimationFrame(() => webgl.resize());
  }

  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement !== viewportEl) {
      viewportEl.classList.remove("is-fullscreen");
    }
    if (webgl && is3D) requestAnimationFrame(() => webgl.resize());
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && viewportEl.classList.contains("is-fullscreen")) {
      viewportEl.classList.remove("is-fullscreen");
      if (webgl && is3D) requestAnimationFrame(() => webgl.resize());
    } else if (
      (e.key === "f" || e.key === "F") &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      document.activeElement &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
    ) {
      const r = viewportEl.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) {
        e.preventDefault();
        toggleFullscreen();
      }
    }
  });

  // Populate Scene Sample Tabs
  pairs.forEach((pr, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pca-btn${idx === 0 ? " is-active" : ""}`;
    btn.textContent = pr.title;
    btn.addEventListener("click", () => {
      activeIdx = idx;
      if (predOpacityInput) {
    const syncPredOpacity = () => {
      const pct = Number(predOpacityInput.value);
      rightImg.style.opacity = String(pct / 100.0);
      if (predOpacityVal) predOpacityVal.textContent = `${pct}%`;
    };
    predOpacityInput.addEventListener("input", syncPredOpacity);
    syncPredOpacity();
  }

  render2D();
      if (is3D) sync3DCloud();
    });
    pairTabsEl.appendChild(btn);
  });

  // 2D Modality Buttons
  document.querySelectorAll("[data-adapt-mod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMod = btn.getAttribute("data-adapt-mod") || "depth";
      document.querySelectorAll("[data-adapt-mod]").forEach((b) => b.classList.toggle("is-active", b === btn));
      if (predOpacityInput) {
    const syncPredOpacity = () => {
      const pct = Number(predOpacityInput.value);
      rightImg.style.opacity = String(pct / 100.0);
      if (predOpacityVal) predOpacityVal.textContent = `${pct}%`;
    };
    predOpacityInput.addEventListener("input", syncPredOpacity);
    syncPredOpacity();
  }

  render2D();
    });
  });

  if (btnToggle3D) btnToggle3D.addEventListener("click", () => set3DMode(!is3D));
  if (btnFullscreen) btnFullscreen.addEventListener("click", toggleFullscreen);

  // Bottom Control Dock: Trained Percentage Toggle (3% vs 100%)
  if (pctMenuEl) {
    pctMenuEl.querySelectorAll("[data-pct]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activePct = btn.getAttribute("data-pct") || "100";
        pctMenuEl.querySelectorAll("[data-pct]").forEach((b) => b.classList.toggle("is-active", b === btn));
        if (predOpacityInput) {
    const syncPredOpacity = () => {
      const pct = Number(predOpacityInput.value);
      rightImg.style.opacity = String(pct / 100.0);
      if (predOpacityVal) predOpacityVal.textContent = `${pct}%`;
    };
    predOpacityInput.addEventListener("input", syncPredOpacity);
    syncPredOpacity();
  }

  render2D();
        if (is3D) sync3DCloud();
      });
    });
  }

  // 3D HUD Controls inside #adapt3dStage
  document.querySelectorAll("[data-mode-3d]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-mode-3d") || "rgb";
      document.querySelectorAll("[data-mode-3d]").forEach((b) => b.classList.toggle("is-active", b === btn));
      if (webgl) webgl.setStudioMode(mode);
    });
  });

  const orbitBtn = document.getElementById("btnAutoOrbit");
  const zoomInBtn = document.getElementById("btnZoomIn");
  const zoomOutBtn = document.getElementById("btnZoomOut");
  const resetViewBtn = document.getElementById("btnResetView");
  const pointSlider = document.getElementById("pointSizeSlider");

  if (orbitBtn) {
    orbitBtn.addEventListener("click", () => {
      const next = !orbitBtn.classList.contains("is-active");
      orbitBtn.classList.toggle("is-active", next);
      if (webgl) webgl.setStudioAutoOrbit(next);
    });
  }
  if (zoomInBtn) zoomInBtn.addEventListener("click", () => webgl && webgl.zoomStudioBy(1.18));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => webgl && webgl.zoomStudioBy(0.84));
  if (resetViewBtn) {
    resetViewBtn.addEventListener("click", () => {
      if (webgl) webgl.resetStudioView();
      if (orbitBtn) orbitBtn.classList.add("is-active");
    });
  }
  if (pointSlider) {
    pointSlider.addEventListener("input", () => {
      if (webgl) webgl.setStudioPointScale(Number(pointSlider.value));
    });
  }

  if (predOpacityInput) {
    const syncPredOpacity = () => {
      const pct = Number(predOpacityInput.value);
      rightImg.style.opacity = String(pct / 100.0);
      if (predOpacityVal) predOpacityVal.textContent = `${pct}%`;
    };
    predOpacityInput.addEventListener("input", syncPredOpacity);
    syncPredOpacity();
  }

  render2D();
}

// ----------------------------------------------------------------------------
// 5. Boot
// ----------------------------------------------------------------------------
(function boot() {
  initTheme();
  initNavigationAndPolish();
  const webgl = initStudioWebGL();
  initAdaptationExplorer(webgl);
})();
