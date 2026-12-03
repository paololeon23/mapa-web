(() => {
  const FUNDOS = {
    licapa1: { id: "licapa1", label: "LICAPA I", etapa: "I", dataKey: "MAP_DATA" },
    licapa2: { id: "licapa2", label: "LICAPA II", etapa: "II", dataKey: "MAP_DATA_LICAPA2" }
  };

  const viewport = document.getElementById("viewport");
  const stageClip = document.getElementById("mapStageClip");
  const scaler = document.getElementById("scaler");
  const stage = document.getElementById("stage");
  const grid = document.getElementById("grid");
  const mapLabels = document.getElementById("mapLabels");
  const fundoSelect = document.getElementById("fundoSelect");
  const bannerText = document.getElementById("mapBannerText");
  const modList = document.getElementById("modList");
  const lotFloat = document.getElementById("lotFloat");
  const lotCard = document.getElementById("lotCard");
  const zoomChip = document.getElementById("zoomChip");
  const kpiFundo = document.getElementById("kpiFundo");
  const kpiHa = document.getElementById("kpiHa");
  const kpiLots = document.getElementById("kpiLots");
  const mobChrome = document.getElementById("mobChrome");
  const mobTitle = document.getElementById("mobTitle");
  const mobFundoSelect = document.getElementById("mobFundoSelect");
  const mobModScroll = document.getElementById("mobModScroll");
  const mobFilterInfo = document.getElementById("mobFilterInfo");
  const mobKpiLots = document.getElementById("mobKpiLots");
  const mobKpiHa = document.getElementById("mobKpiHa");
  const mobKpiMods = document.getElementById("mobKpiMods");
  const mobKpiFilter = document.getElementById("mobKpiFilter");
  const MOBILE_MQ = "(max-width: 768px), ((max-height: 520px) and (max-width: 1024px))";

  let activeFundoId = "licapa1";
  let data = null;
  let lots = [];
  let modules = [];
  let modById = {};
  let byPos = new Map();
  let minC = 0;
  let maxC = 0;
  let cols = 1;
  let labelRows = [];
  let rowsCount = 0;
  let activeMod = null;
  let selectedKey = "";

  // Mismo motor visual que Desktop/mapa
  let baseCellW = 40;
  let baseCellH = 38;
  let cellW = baseCellW;
  let cellH = baseCellH;
  let mapW = 0;
  let mapH = 0;
  let zoomMul = 1;
  let minZoomMul = 0.2;
  let maxZoomMul = 4;
  const MOB_READ_CELL_W = 38;
  const MOB_READ_CELL_H = 36;
  const MOB_CELL_W = 22;
  const MOB_CELL_H = 32;
  const MOB_OVERVIEW_FS = 6;
  let mobViewScale = 1;
  let panX = 0;
  let panY = 0;

  function fundoDataset(id) {
    const key = (FUNDOS[id] || FUNDOS.licapa1).dataKey;
    return window[key] || null;
  }

  function activeFundo() {
    return FUNDOS[activeFundoId] || FUNDOS.licapa1;
  }

  function formatHa(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return "—";
    return v.toFixed(2) + " ha";
  }

  function formatLoteTag(lote) {
    return String(lote == null ? "" : lote);
  }

  function lotHasSplit(lot) {
    return !!(lot && lot.split && (lot.split.lote != null));
  }

  function lotTotalHa(lot) {
    if (!lot) return 0;
    let n = Number(lot.ha) || 0;
    if (lotHasSplit(lot)) n += Number(lot.split.ha) || 0;
    return Math.round(n * 100) / 100;
  }

  function recomputeGeometry() {
    if (!lots.length) {
      minC = 0; maxC = 0; cols = 1; labelRows = []; byPos = new Map(); rowsCount = 0;
      return;
    }
    minC = Math.min(...lots.map(l => l.c));
    maxC = Math.max(...lots.map(l => l.c));
    cols = maxC - minC + 1;
    labelRows = [...new Set(lots.map(l => l.r))].sort((a, b) => a - b);
    rowsCount = labelRows.length;
    byPos = new Map(lots.map(l => [`${l.r},${l.c}`, l]));
  }

  function isMobileMap() {
    return window.matchMedia(MOBILE_MQ).matches;
  }

  let mobChromeOpen = true;
  try { mobChromeOpen = sessionStorage.getItem("mapa-web-mob-chrome") !== "0"; } catch (_) {}

  function syncMobileChromeUi() {
    const mobile = isMobileMap();
    const show = mobile && mobChromeOpen;
    document.body.classList.toggle("is-mobile", mobile);
    document.body.classList.toggle("mob-chrome-hidden", mobile && !mobChromeOpen);
    if (mobChrome) {
      mobChrome.style.display = "";
      mobChrome.setAttribute("aria-hidden", show ? "false" : "true");
    }
    const mobUi = document.getElementById("mapMobileUi");
    if (mobUi) {
      mobUi.style.display = "";
      mobUi.setAttribute("aria-hidden", mobile ? "false" : "true");
    }
    const panelBtn = document.getElementById("mobPanelToggle");
    if (panelBtn) {
      const label = show ? "Ocultar panel" : "Mostrar panel";
      panelBtn.title = label;
      panelBtn.setAttribute("aria-label", label);
      panelBtn.setAttribute("aria-pressed", show ? "true" : "false");
    }
  }

  function toggleMobChrome() {
    mobChromeOpen = !mobChromeOpen;
    try { sessionStorage.setItem("mapa-web-mob-chrome", mobChromeOpen ? "1" : "0"); } catch (_) {}
    syncMobileChromeUi();
    requestAnimationFrame(() => {
      fitToScreen();
      requestAnimationFrame(fitToScreen);
    });
  }

  function getViewportSize() {
    if (!viewport) return { w: 1, h: 1 };
    const s = getComputedStyle(viewport);
    const pl = parseFloat(s.paddingLeft) || 0;
    const pr = parseFloat(s.paddingRight) || 0;
    const pt = parseFloat(s.paddingTop) || 0;
    const pb = parseFloat(s.paddingBottom) || 0;
    return {
      w: Math.max(1, viewport.clientWidth - pl - pr),
      h: Math.max(1, viewport.clientHeight - pt - pb)
    };
  }

  function updateMobOverviewScale() {
    if (!isMobileMap() || zoomMul > 1.001) return;
    const { w, h } = getViewportSize();
    const inset = 4;
    const availW = Math.max(1, w - inset);
    const availH = Math.max(1, h - inset);
    mobViewScale = Math.min(1, Math.min(availW / Math.max(1, mapW), availH / Math.max(1, mapH)));
  }

  function mapDisplaySize() {
    if (isMobileMap() && zoomMul <= 1.001 && mobViewScale < 0.999) {
      return { w: mapW * mobViewScale, h: mapH * mobViewScale };
    }
    return { w: mapW, h: mapH };
  }

  function applyTransform() {
    if (!scaler) return;
    let transform = `translate(${panX}px, ${panY}px)`;
    if (isMobileMap() && zoomMul <= 1.001 && mobViewScale < 0.999) {
      transform += ` scale(${mobViewScale})`;
    }
    scaler.style.transform = transform;
    if (zoomChip) {
      const pct = isMobileMap()
        ? Math.round((zoomMul / Math.max(0.01, minZoomMul)) * 100)
        : Math.round(zoomMul * 100);
      zoomChip.textContent = pct + "%";
    }
  }

  function computeCellFontSize(cw, ch, mobile) {
    const padV = 3;
    const padH = mobile ? 3 : 2;
    const availH = Math.max(1, ch - padV);
    const availW = Math.max(1, cw - padH);
    if (mobile) {
      const fs = Math.min(availH / (3 * 1.04), availW / 4.5);
      if (cw >= MOB_READ_CELL_W - 2 && ch >= MOB_READ_CELL_H - 2) return Math.max(10, fs);
      if (cw >= 24) return Math.max(7, fs);
      return Math.max(4, fs);
    }
    const fs = Math.min(availH / (3 * 1.03), availW / 4.55);
    const minFs = cw >= 40 ? 10 : (cw >= 32 ? 9 : 7);
    return Math.max(minFs, fs);
  }

  function applyMapLayout() {
    const mobile = isMobileMap();
    cellW = baseCellW * zoomMul;
    cellH = baseCellH * zoomMul;
    mapW = cols * cellW;
    mapH = rowsCount * cellH;
    grid.style.width = mapW + "px";
    grid.style.height = mapH + "px";
    grid.style.gridTemplateColumns = `repeat(${cols}, ${cellW}px)`;
    grid.style.gridTemplateRows = `repeat(${rowsCount}, ${cellH}px)`;
    if (stage) {
      stage.style.width = mapW + "px";
      stage.style.height = mapH + "px";
    }
    if (scaler) {
      scaler.style.width = mapW + "px";
      scaler.style.height = mapH + "px";
    }
    const fsCell = computeCellFontSize(cellW, cellH, mobile);
    const mobOverview =
      mobile &&
      zoomMul <= 1.001 &&
      Math.abs(cellW - MOB_CELL_W) < 0.01 &&
      Math.abs(cellH - MOB_CELL_H) < 0.01;
    if (mobOverview) {
      grid.style.setProperty("--fs-cell", MOB_OVERVIEW_FS + "px");
      grid.style.setProperty("--cell-border", "1px");
    } else {
      grid.style.setProperty("--fs-cell", Math.round(fsCell) + "px");
      grid.style.setProperty("--cell-border", Math.max(1, Math.min(3, Math.round(zoomMul))) + "px");
    }
    grid.classList.toggle("map-zoomed", mobile && zoomMul > minZoomMul * 1.04);
    renderMapLabels();
  }

  function clampPan() {
    const { w, h } = getViewportSize();
    const edge = 1;
    const { w: dispW, h: dispH } = mapDisplaySize();
    if (dispW <= w + 1) panX = (w - dispW) / 2;
    else panX = Math.max(w - dispW - edge, Math.min(edge, panX));
    if (dispH <= h + 1) panY = (h - dispH) / 2;
    else panY = Math.max(h - dispH - edge, Math.min(edge, panY));
  }

  function defaultStartZoom() {
    // Desktop: Licapa I 111%, Licapa II 115%. Móvil: motor mapa (MOB_CELL).
    if (isMobileMap()) return null;
    return activeFundoId === "licapa2" ? 1.15 : 1.11;
  }

  function fitToScreen() {
    const { w, h } = getViewportSize();
    const inset = isMobileMap() ? 4 : 2;
    const availW = Math.max(1, w - inset);
    const availH = Math.max(1, h - inset);

    if (isMobileMap()) {
      // Igual que Desktop/mapa: celdas fijas + scale overview
      baseCellW = MOB_CELL_W;
      baseCellH = MOB_CELL_H;
      zoomMul = 1;
      minZoomMul = 1;
      applyMapLayout();
      updateMobOverviewScale();
      maxZoomMul = Math.max(3.5, MOB_READ_CELL_W / MOB_CELL_W);
    } else {
      baseCellW = 40;
      baseCellH = 38;
      const fitZoom = Math.min(
        availW / (cols * baseCellW),
        availH / (rowsCount * baseCellH)
      );
      const startZoom = defaultStartZoom();
      minZoomMul = startZoom;
      maxZoomMul = Math.max(4, startZoom * 4);
      zoomMul = startZoom;
      // Si el fit es muy chico no importa: el piso desktop manda
      void fitZoom;
      applyMapLayout();
      mobViewScale = 1;
    }

    const disp = mapDisplaySize();
    panX = (w - disp.w) / 2;
    panY = (h - disp.h) / 2;
    clampPan();
    applyTransform();
  }

  function applyZoom(next, cx, cy) {
    const prevDisp = mapDisplaySize();
    const prevMul = zoomMul;
    zoomMul = Math.min(maxZoomMul, Math.max(minZoomMul, next));
    if (isMobileMap() && zoomMul > 1.001) mobViewScale = 1;
    applyMapLayout();
    if (isMobileMap() && zoomMul <= 1.001) {
      updateMobOverviewScale();
      if (prevMul > 1.001) {
        const { w, h } = getViewportSize();
        const disp = mapDisplaySize();
        panX = (w - disp.w) / 2;
        panY = (h - disp.h) / 2;
        clampPan();
        applyTransform();
        return;
      }
    }
    if (cx != null && cy != null && prevDisp.w > 0 && prevDisp.h > 0) {
      const rect = viewport.getBoundingClientRect();
      const px = cx - rect.left;
      const py = cy - rect.top;
      const fx = (px - panX) / prevDisp.w;
      const fy = (py - panY) / prevDisp.h;
      const disp = mapDisplaySize();
      panX = px - fx * disp.w;
      panY = py - fy * disp.h;
    }
    clampPan();
    applyTransform();
  }

  function lotCellHtml(lot) {
    if (!lotHasSplit(lot)) {
      const tag = formatLoteTag(lot.lote);
      const compact = /[A-Z]/.test(tag) ? " is-compact" : "";
      return `
        <span class="t">${String(lot.tunel || "").toUpperCase()}</span>
        <span class="l${compact}">LT.${tag}</span>
        <span class="h">${lot.ha != null ? Number(lot.ha).toFixed(2) : ""}</span>`;
    }
    const a = lot;
    const b = lot.split;
    const tagA = formatLoteTag(a.lote);
    const tagB = formatLoteTag(b.lote);
    const compactA = /[A-Z]/.test(tagA) ? " is-compact" : "";
    const compactB = /[A-Z]/.test(tagB) ? " is-compact" : "";
    return `
      <div class="split-half is-top" data-half="top" data-lote="${a.lote}" data-part-key="${a.r},${a.c}">
        <span class="t">${String(a.tunel || "").toUpperCase()}</span>
        <span class="l${compactA}">LT.${tagA}</span>
        <span class="h">${a.ha != null ? Number(a.ha).toFixed(2) : ""}</span>
      </div>
      <div class="split-half is-bot" data-half="bot" data-lote="${b.lote}" data-part-key="${a.r},${a.c}#${b.lote}">
        <span class="t">${String(b.tunel || a.tunel || "").toUpperCase()}</span>
        <span class="l${compactB}">LT.${tagB}</span>
        <span class="h">${b.ha != null ? Number(b.ha).toFixed(2) : ""}</span>
      </div>`;
  }

  function renderMapLabels() {
    if (!mapLabels) return;
    mapLabels.innerHTML = "";
    const labels = (data && Array.isArray(data.labels)) ? data.labels : [];
    if (!labelRows.length || !cellW || !cellH) return;
    labels.forEach(lab => {
      if (!lab || !lab.text) return;
      if (lab.kind === "module") return;
      const txt = String(lab.text).toUpperCase().replace(/\s+/g, " ").trim();
      if (activeFundoId === "licapa2" && (txt === "MAGICA" || txt === "LAS TUNAS" || txt.includes("TUNAS"))) return;
      const ri = labelRows.indexOf(Number(lab.r));
      if (ri < 0) return;
      const c0 = Number(lab.cStart != null ? lab.cStart : lab.c);
      const c1 = Number(lab.cEnd != null ? lab.cEnd : c0);
      if (!Number.isFinite(c0) || !Number.isFinite(c1)) return;
      const midC = (c0 + c1) / 2;
      const el = document.createElement("div");
      el.className = "map-zone-label";
      if (lab.anchor === "bottom") el.classList.add("is-bottom");
      else if (lab.anchor === "center") el.classList.add("is-center");
      if (txt === "MAGICA") el.style.background = "#6a1b9a";
      el.textContent = String(lab.text);
      el.style.left = ((midC - minC + 0.5) * cellW) + "px";
      el.style.top = (ri * cellH) + "px";
      mapLabels.appendChild(el);
    });
  }

  function countLotesModulo(m) {
    if (!m) return 0;
    if (m.lotes != null) return Number(m.lotes) || 0;
    return lots.filter(l => Number(l.modulo) === Number(m.id)).length;
  }

  function moduleTheme(id) {
    // Colores tipo tarjetas (imagen 2) alineados al plano
    return ({
      1:  { accent: "#d32f2f", soft: "#fdecea", bar: "#e57373" },
      2:  { accent: "#2e7d32", soft: "#e8f5e9", bar: "#66bb6a" },
      3:  { accent: "#1565c0", soft: "#e3f2fd", bar: "#42a5f5" },
      4:  { accent: "#f9a825", soft: "#fff8e1", bar: "#ffca28" },
      5:  { accent: "#ef6c00", soft: "#fff3e0", bar: "#ffa726" },
      6:  { accent: "#5e35b1", soft: "#ede7f6", bar: "#9575cd" },
      7:  { accent: "#1565c0", soft: "#e3f2fd", bar: "#42a5f5" },
      8:  { accent: "#2e7d32", soft: "#e8f5e9", bar: "#66bb6a" },
      9:  { accent: "#ef6c00", soft: "#fff3e0", bar: "#ffa726" },
      10: { accent: "#00897b", soft: "#e0f2f1", bar: "#4db6ac" }
    })[id] || { accent: "#455a64", soft: "#eceff1", bar: "#90a4ae" };
  }

  function setActiveMod(id) {
    activeMod = id == null ? null : Number(id);
    applyModFilter();
    renderModules();
    updateMobileKpis();
  }

  function buildMobModChips() {
    if (!mobModScroll) return;
    mobModScroll.innerHTML = "";
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "mob-mod-chip" + (activeMod == null ? " active" : "");
    allBtn.textContent = "Todos";
    allBtn.addEventListener("click", () => setActiveMod(null));
    mobModScroll.appendChild(allBtn);
    modules.forEach(m => {
      const theme = moduleTheme(m.id);
      const count = countLotesModulo(m);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mob-mod-chip" + (activeMod === m.id ? " active" : "");
      btn.innerHTML = `<span class="dot" style="background:${theme.accent}"></span>${m.label}<span class="mob-mod-count">${count}</span>`;
      btn.title = `${m.label} · ${count} lotes · ${(Number(m.ha) || 0).toFixed(2)} ha`;
      btn.addEventListener("click", () => setActiveMod(activeMod === m.id ? null : m.id));
      mobModScroll.appendChild(btn);
    });
  }

  function updateMobileKpis() {
    const f = activeFundo();
    const ha = data && data.totalHa != null ? Number(data.totalHa) : 0;
    const nLots = lots.length;
    const nMods = modules.length;
    if (mobTitle) mobTitle.textContent = f.label;
    if (mobKpiLots) mobKpiLots.textContent = String(nLots || "—");
    if (mobKpiHa) {
      mobKpiHa.textContent = Number.isFinite(ha) ? ha.toFixed(2) : "—";
    }
    if (mobKpiMods) mobKpiMods.textContent = String(nMods || "—");
    if (mobKpiFilter) {
      const mod = activeMod != null ? modById[activeMod] : null;
      mobKpiFilter.textContent = mod ? mod.label : "Todos";
    }
    if (mobFilterInfo) {
      const mod = activeMod != null ? modById[activeMod] : null;
      mobFilterInfo.textContent = mod
        ? `${f.label} · ${mod.label} · ${countLotesModulo(mod)} lotes`
        : `${f.label} · todos los módulos · ${nLots} lotes`;
    }
    if (mobFundoSelect && mobFundoSelect.value !== activeFundoId) {
      mobFundoSelect.value = activeFundoId;
    }
  }

  function renderModules() {
    if (modList) {
      modList.innerHTML = "";
      const totalHa = Number(data && data.totalHa) || modules.reduce((s, m) => s + (Number(m.ha) || 0), 0) || 1;
      modules.forEach((m, i) => {
        const count = countLotesModulo(m);
        const ha = Number(m.ha) || 0;
        const haTxt = ha.toFixed(2);
        const pct = Math.max(0, Math.min(100, (ha / totalHa) * 100));
        const pctTxt = pct.toFixed(1) + "%";
        const theme = moduleTheme(m.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mod-card" + (activeMod === m.id ? " is-on" : "");
        btn.dataset.mod = String(m.id);
        btn.style.setProperty("--mod-accent", theme.accent);
        btn.style.setProperty("--mod-soft", theme.soft);
        btn.style.setProperty("--mod-bar", theme.bar);
        btn.title = `${m.label} · ${count} lotes · ${haTxt} ha · ${pctTxt}`;
        btn.innerHTML = `
          <div class="mod-card-top">
            <div class="mod-card-id">
              <span class="mod-card-ico" aria-hidden="true">
                <i></i><i></i><i></i>
              </span>
              <b>${m.label}</b>
            </div>
            <span class="mod-card-pct">${pctTxt}</span>
          </div>
          <div class="mod-card-ha"><strong>${haTxt}</strong><small>ha</small></div>
          <div class="mod-card-lots">${count} lote${count === 1 ? "" : "s"}</div>
          <div class="mod-card-bar" aria-hidden="true"><span data-bar-pct="${pct.toFixed(2)}"></span></div>`;
        btn.addEventListener("click", () => {
          setActiveMod(activeMod === m.id ? null : m.id);
        });
        modList.appendChild(btn);
        const bar = btn.querySelector(".mod-card-bar span");
        playBarAnim(bar, pct, 0.55 + i * 0.42, 3600 + (i % 3) * 180);
      });
    }
    buildMobModChips();
    updateMobileKpis();
  }

  function applyModFilter() {
    grid.querySelectorAll(".cell:not(.empty)").forEach(cell => {
      const m = Number(cell.dataset.mod);
      const on = activeMod == null || m === activeMod;
      cell.classList.toggle("dim", !on);
    });
  }

  function lotDetailHtml(lot, part) {
    const show = part || lot;
    const mod = modById[show.modulo != null ? show.modulo : lot.modulo];
    const ha = part ? (Number(part.ha) || 0) : lotTotalHa(lot);
    const variedad = show.variedad || lot.variedad || (activeFundoId === "licapa2" ? "—" : "SEKOYA POP");
    return `
      <div class="lot-card-head">
        <div class="lot-card-brand">
          <img src="assets/logo-qberries.png" alt="QBerries" width="92" height="28" />
          <span class="lot-card-sep" aria-hidden="true"></span>
          <span class="lot-card-eyebrow">Ficha técnica · Plano</span>
        </div>
        <button type="button" class="lot-close" id="lotCloseBtn" title="Cerrar" aria-label="Cerrar">×</button>
      </div>
      <h3>LT.${formatLoteTag(show.lote)}</h3>
      <div class="lot-card-rule" aria-hidden="true"><span></span></div>
      <div class="lot-meta">
        <div class="lm-fundo"><span>Fundo</span><strong>${activeFundo().label}</strong></div>
        <div class="lm-mod"><span>Módulo</span><strong>${mod ? mod.label : ("M" + (show.modulo || "—"))}</strong></div>
        <div class="lm-turno"><span>Turno</span><strong>${String(show.tunel || "—").toUpperCase()}</strong></div>
        <div class="lm-area"><span>Área</span><strong>${formatHa(ha)}</strong></div>
        <div class="lm-var"><span>Variedad</span><strong>${variedad}</strong></div>
        <div class="lm-pos"><span>Posición</span><strong>R${lot.r} · C${lot.c}</strong></div>
      </div>`;
  }

  function showLot(lot, part) {
    if (!lot || !lotCard || !lotFloat) return;
    lotCard.innerHTML = lotDetailHtml(lot, part);
    lotFloat.hidden = false;
    lotFloat.classList.add("is-open");
    lotCard.querySelector("#lotCloseBtn")?.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      clearLotCard();
    });
  }

  function clearLotCard() {
    if (lotFloat) {
      lotFloat.classList.remove("is-open");
      lotFloat.hidden = true;
    }
    if (lotCard) lotCard.innerHTML = "";
    grid?.querySelectorAll(".cell.active").forEach(el => el.classList.remove("active"));
    grid?.querySelectorAll(".split-half.active").forEach(el => el.classList.remove("active"));
    selectedKey = "";
  }

  function updateKpis() {
    const f = activeFundo();
    if (kpiFundo) kpiFundo.textContent = f.label;

    const ha = data && data.totalHa != null ? Number(data.totalHa) : 0;
    const nLots = lots.length;
    const nMods = modules.length || 1;
    const avgHa = nLots > 0 && Number.isFinite(ha) ? ha / nLots : 0;

    if (kpiHa) kpiHa.textContent = Number.isFinite(ha) ? ha.toFixed(2) : "—";
    const kpiHaPct = document.getElementById("kpiHaPct");
    const kpiHaBar = document.getElementById("kpiHaBar");
    const kpiHaSub = document.getElementById("kpiHaSub");
    if (kpiHaPct) kpiHaPct.textContent = "100%";
    if (kpiHaSub) kpiHaSub.textContent = "Total fundo";
    playBarAnim(kpiHaBar, 100, 0, 3400);

    if (kpiLots) kpiLots.textContent = String(nLots);
    const kpiLotsPct = document.getElementById("kpiLotsPct");
    const kpiLotsBar = document.getElementById("kpiLotsBar");
    const kpiLotsSub = document.getElementById("kpiLotsSub");
    // Densidad visual: ha promedio por lote vs 1 ha
    const densPct = avgHa > 0 ? Math.max(18, Math.min(100, avgHa * 100)) : 100;
    if (kpiLotsPct) kpiLotsPct.textContent = densPct.toFixed(1) + "%";
    playBarAnim(kpiLotsBar, densPct, 0.45, 3550);
    if (kpiLotsSub) {
      kpiLotsSub.textContent = nMods + " módulo" + (nMods === 1 ? "" : "s");
    }
    updateMobileKpis();
  }

  function playBarAnim(el, pct, delaySec, durationMs) {
    if (!el) return;
    const target = Math.max(0, Math.min(100, Number(pct) || 0));
    const end = target.toFixed(2) + "%";
    const delay = Math.max(0, Number(delaySec) || 0) * 1000;
    const duration = Math.max(2400, Number(durationMs) || 3600);
    if (el._barTimer) {
      clearTimeout(el._barTimer);
      el._barTimer = null;
    }
    if (el._barAnim) {
      try { el._barAnim.cancel(); } catch (_) {}
      el._barAnim = null;
    }
    el.style.width = end;
    const run = () => {
      if (!el.isConnected) return;
      if (typeof el.animate === "function") {
        // Ola continua: espera → llena → sostiene → vuelve al % real → pausa → repite
        el._barAnim = el.animate(
          [
            { width: end, offset: 0 },
            { width: end, offset: 0.1 },
            { width: "100%", offset: 0.38 },
            { width: "100%", offset: 0.5 },
            { width: end, offset: 0.78 },
            { width: end, offset: 1 }
          ],
          {
            duration,
            delay,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            iterations: Infinity
          }
        );
      } else {
        const tick = () => {
          if (!el.isConnected) return;
          el.style.transition = "width 0.95s cubic-bezier(0.4, 0, 0.2, 1)";
          el.style.width = "100%";
          el._barTimer = setTimeout(() => {
            if (!el.isConnected) return;
            el.style.width = end;
            el._barTimer = setTimeout(tick, Math.max(900, duration - 1800));
          }, 1100);
        };
        el._barTimer = setTimeout(tick, delay || 80);
      }
    };
    run();
  }

  function selectCell(cell, lot, part) {
    grid.querySelectorAll(".cell.active").forEach(el => el.classList.remove("active"));
    grid.querySelectorAll(".split-half.active").forEach(el => el.classList.remove("active"));
    if (cell) cell.classList.add("active");
    if (part && cell) {
      const half = cell.querySelector(`.split-half[data-lote="${CSS.escape(String(part.lote))}"]`);
      if (half) half.classList.add("active");
    }
    selectedKey = cell ? cell.dataset.key : "";
    showLot(lot, part);
  }

  function buildGrid() {
    grid.innerHTML = "";
    labelRows.forEach(r => {
      for (let c = minC; c <= maxC; c++) {
        const lot = byPos.get(`${r},${c}`);
        const cell = document.createElement("div");
        if (!lot) {
          cell.className = "cell empty";
          grid.appendChild(cell);
          continue;
        }
        const m = lot.modulo;
        const isMagica = !!(lot.zonaMagica || (lot.split && lot.split.zonaMagica));
        cell.className = "cell"
          + (m ? ` m${m}` : "")
          + (lotHasSplit(lot) ? " is-split" : "")
          + (isMagica ? " is-magica" : "");
        cell.dataset.key = `${lot.r},${lot.c}`;
        cell.dataset.lote = String(lot.lote);
        cell.dataset.tunel = lot.tunel || "";
        cell.dataset.mod = m == null ? "" : String(m);
        cell.innerHTML = lotCellHtml(lot);

        if (lotHasSplit(lot)) {
          cell.querySelectorAll(".split-half").forEach(half => {
            half.addEventListener("click", e => {
              e.preventDefault();
              e.stopPropagation();
              const isBot = half.dataset.half === "bot";
              const part = isBot ? Object.assign({}, lot.split, { modulo: lot.split.modulo != null ? lot.split.modulo : lot.modulo }) : lot;
              selectCell(cell, lot, part);
            });
          });
        } else {
          cell.addEventListener("click", e => {
            e.preventDefault();
            selectCell(cell, lot, null);
          });
        }
        grid.appendChild(cell);
      }
    });
    renderMapLabels();
    applyModFilter();
  }

  function setBanner() {
    const f = activeFundo();
    if (bannerText) {
      bannerText.textContent = `PLANO · FUNDO ${f.label} · ARÁNDANO`;
    }
    document.title = `Q Berries · ${f.label}`;
  }

  function loadFundo(id) {
    const next = FUNDOS[id] ? id : "licapa1";
    const ds = fundoDataset(next);
    if (!ds || !Array.isArray(ds.lots) || !ds.lots.length) {
      alert("No hay data de mapa para " + (FUNDOS[next] || {}).label);
      return;
    }
    activeFundoId = next;
    data = ds;
    lots = ds.lots.slice();
    modules = ds.modules || [];
    modById = Object.fromEntries(modules.map(m => [m.id, m]));
    activeMod = null;
    selectedKey = "";
    document.body.classList.toggle("fundo-licapa1", next === "licapa1");
    document.body.classList.toggle("fundo-licapa2", next === "licapa2");
    if (fundoSelect) fundoSelect.value = next;
    recomputeGeometry();
    setBanner();
    updateKpis();
    renderModules();
    clearLotCard();
    buildGrid();
    requestAnimationFrame(fitToScreen);
  }

  // Pan / zoom (mouse + touch + pinch)
  let dragging = false, sx = 0, sy = 0, startPanX = 0, startPanY = 0, moved = false;
  let suppressClick = false;
  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  function pointerDist(a, b) {
    const dx = a.clientX - b.clientX;
    const dy = a.clientY - b.clientY;
    return Math.hypot(dx, dy);
  }
  function pointerMid(a, b) {
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
  }

  viewport.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("select, button, input, .side, .topbar, .lot-float, .hint, .map-mobile-ui, .mob-chrome")) return;
    activePointers.set(e.pointerId, e);
    try { viewport.setPointerCapture(e.pointerId); } catch (_) {}

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      pinchStartDist = pointerDist(pts[0], pts[1]) || 1;
      pinchStartZoom = zoomMul;
      dragging = false;
      viewport.classList.remove("dragging");
      return;
    }

    // En móvil se puede panear desde celdas; en desktop mouse sobre celda = solo ficha
    const onCell = !!e.target.closest(".cell:not(.empty), .split-half");
    if (e.pointerType === "mouse" && onCell) return;

    dragging = true;
    moved = false;
    viewport.classList.add("dragging");
    sx = e.clientX;
    sy = e.clientY;
    startPanX = panX;
    startPanY = panY;
  });

  viewport.addEventListener("pointermove", e => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, e);

    if (activePointers.size >= 2) {
      const pts = [...activePointers.values()];
      const dist = pointerDist(pts[0], pts[1]) || 1;
      const mid = pointerMid(pts[0], pts[1]);
      applyZoom(pinchStartZoom * (dist / pinchStartDist), mid.x, mid.y);
      moved = true;
      suppressClick = true;
      return;
    }

    if (!dragging) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      moved = true;
      suppressClick = true;
    }
    panX = startPanX + dx;
    panY = startPanY + dy;
    clampPan();
    applyTransform();
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    try { viewport.releasePointerCapture(e.pointerId); } catch (_) {}
    if (activePointers.size < 2) {
      pinchStartDist = 0;
    }
    if (activePointers.size === 1) {
      const left = [...activePointers.values()][0];
      dragging = true;
      moved = false;
      sx = left.clientX;
      sy = left.clientY;
      startPanX = panX;
      startPanY = panY;
      viewport.classList.add("dragging");
      return;
    }
    dragging = false;
    viewport.classList.remove("dragging");
    if (suppressClick) {
      setTimeout(() => { suppressClick = false; }, 280);
    }
  }
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);

  viewport.addEventListener("click", e => {
    if (!suppressClick) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  viewport.addEventListener("wheel", e => {
    e.preventDefault();
    applyZoom(zoomMul * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY);
  }, { passive: false });

  document.getElementById("zoomIn")?.addEventListener("click", () => applyZoom(zoomMul * 1.15));
  document.getElementById("zoomOut")?.addEventListener("click", () => applyZoom(zoomMul / 1.15));
  document.getElementById("zoomFit")?.addEventListener("click", fitToScreen);
  fundoSelect?.addEventListener("change", e => loadFundo(e.target.value));
  mobFundoSelect?.addEventListener("change", e => loadFundo(e.target.value));
  document.getElementById("mobLogoutBtn")?.addEventListener("click", () => {
    clearLotCard();
    lockApp();
  });
  document.getElementById("mobPanelToggle")?.addEventListener("click", toggleMobChrome);
  window.addEventListener("resize", () => {
    syncMobileChromeUi();
    requestAnimationFrame(fitToScreen);
  });
  window.addEventListener("orientationchange", () => {
    syncMobileChromeUi();
    requestAnimationFrame(() => requestAnimationFrame(fitToScreen));
  });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") clearLotCard();
  });
  syncMobileChromeUi();

  // ——— Acceso por contraseña ———
  const ACCESS_KEY = "mapa-web-access-ok";
  const ACCESS_PASS = "Qberries2026";
  const accessGate = document.getElementById("accessGate");
  const accessForm = document.getElementById("accessForm");
  const accessPass = document.getElementById("accessPass");
  const accessError = document.getElementById("accessError");
  const accessEye = document.getElementById("accessEye");
  const accessClose = document.getElementById("accessClose");

  function hasAccess() {
    try { return sessionStorage.getItem(ACCESS_KEY) === "1"; } catch (_) { return false; }
  }
  function unlockApp() {
    try { sessionStorage.setItem(ACCESS_KEY, "1"); } catch (_) {}
    document.body.classList.remove("is-locked");
    if (accessGate) accessGate.hidden = true;
    requestAnimationFrame(() => requestAnimationFrame(fitToScreen));
  }
  function lockApp() {
    try { sessionStorage.removeItem(ACCESS_KEY); } catch (_) {}
    document.body.classList.add("is-locked");
    if (accessGate) accessGate.hidden = false;
    if (accessPass) {
      accessPass.value = "";
      accessPass.type = "password";
      setTimeout(() => accessPass.focus(), 60);
    }
    if (accessError) accessError.hidden = true;
  }

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    clearLotCard();
    lockApp();
  });

  accessEye?.addEventListener("click", () => {
    if (!accessPass) return;
    const show = accessPass.type === "password";
    accessPass.type = show ? "text" : "password";
    accessEye.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
  });
  accessForm?.addEventListener("submit", e => {
    e.preventDefault();
    const val = String(accessPass?.value || "");
    if (val === ACCESS_PASS) {
      unlockApp();
      return;
    }
    if (accessError) accessError.hidden = false;
    if (accessPass) {
      accessPass.focus();
      accessPass.select();
    }
  });
  accessClose?.addEventListener("click", () => {
    // Cerrar solo limpia el campo; mantiene el gate por seguridad
    if (accessPass) accessPass.value = "";
    if (accessError) accessError.hidden = true;
  });

  // boot — siempre inicia con fit/zoom
  if (!window.MAP_DATA && !window.MAP_DATA_LICAPA2) {
    return;
  }
  let bootFundo = "licapa1";
  try { bootFundo = localStorage.getItem("mapa-web-fundo") || "licapa1"; } catch (_) {}
  loadFundo(bootFundo);
  requestAnimationFrame(() => requestAnimationFrame(fitToScreen));
  fundoSelect?.addEventListener("change", () => {
    try { localStorage.setItem("mapa-web-fundo", activeFundoId); } catch (_) {}
  });

  if (hasAccess()) unlockApp();
  else lockApp();
})();
