(() => {
  "use strict";

  const STORAGE_KEY = "minecraft-coordinate-map-memo-v1";
  const APP_NAME = "minecraft_coordinate_map_memo";
  const DEFAULT_COLORS = [
    "#73c7ff",
    "#ff9f86",
    "#ffd166",
    "#9bd99b",
    "#c6a5ff",
    "#ff8fc7",
  ];
  const DIMENSION_LABELS = {
    overworld: "オーバーワールド",
    nether: "ネザー",
    end: "エンド",
  };
  const THEME_COLORS = { dark: "#0e1418", pastel: "#eef3ed" };

  const $ = (id) => document.getElementById(id);
  const elements = {
    body: document.body,
    worldSelect: $("worldSelect"),
    newWorldBtn: $("newWorldBtn"),
    deleteWorldBtn: $("deleteWorldBtn"),
    worldName: $("worldName"),
    seedValue: $("seedValue"),
    dimensionSelect: $("dimensionSelect"),
    themeSelect: $("themeSelect"),
    coordinateBody: $("coordinateBody"),
    rowTemplate: $("rowTemplate"),
    addRowBtn: $("addRowBtn"),
    exportBtn: $("exportBtn"),
    importFile: $("importFile"),
    deleteAllBtn: $("deleteAllBtn"),
    emptyMessage: $("emptyMessage"),
    saveStatus: $("saveStatus"),
    canvas: $("mapCanvas"),
    canvasWrap: $("canvasWrap"),
    tooltip: $("tooltip"),
    zoomInBtn: $("zoomInBtn"),
    zoomOutBtn: $("zoomOutBtn"),
    fitBtn: $("fitBtn"),
    centerBtn: $("centerBtn"),
    zoomLabel: $("zoomLabel"),
    gridLabel: $("gridLabel"),
    importDialogBackdrop: $("importDialogBackdrop"),
    importDialogMessage: $("importDialogMessage"),
    importTargetLabel: $("importTargetLabel"),
    importTargetSelect: $("importTargetSelect"),
    importAppendBtn: $("importAppendBtn"),
    importNewBtn: $("importNewBtn"),
    importCancelBtn: $("importCancelBtn"),
  };

  const ctx = elements.canvas.getContext("2d");
  let store = loadStore();
  let state = currentWorld();
  let view = { centerX: 0, centerZ: 0, pixelsPerBlock: 0.1 };
  let renderedMarkers = [],
    saveTimer = null,
    dragging = false,
    dragStart = null,
    tooltipPinned = false;
  const activePointers = new Map();
  let pinchStart = null;

  function createPoint(index = 0, sample = false) {
    return {
      id: randomId(),
      name: sample ? "拠点" : "",
      x: sample ? 0 : "",
      y: sample ? 64 : "",
      z: sample ? 0 : "",
      color: DEFAULT_COLORS[index % DEFAULT_COLORS.length],
      note: "",
    };
  }
  function createWorld(id) {
    return {
      id,
      worldName: "",
      seedValue: "",
      dimension: "overworld",
      points: [createPoint(0, true)],
    };
  }
  function defaultStore() {
    return {
      nextWorldId: 2,
      activeWorldId: 1,
      theme: "dark",
      worlds: [createWorld(1)],
    };
  }
  function randomId() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeStore(JSON.parse(raw));
    } catch (error) {
      console.warn("保存データを読み込めませんでした。", error);
    }
    return defaultStore();
  }
  function normalizeStore(value) {
    const worlds =
      Array.isArray(value.worlds) && value.worlds.length
        ? value.worlds.map((w, i) => ({
            id: Number.isInteger(Number(w.id)) ? Number(w.id) : i + 1,
            worldName: String(w.worldName ?? ""),
            seedValue: String(w.seedValue ?? ""),
            dimension: normalizeDimension(w.dimension),
            points: normalizePoints(w.points),
          }))
        : [createWorld(1)];
    const maxId = Math.max(...worlds.map((w) => w.id));
    const active = worlds.some((w) => w.id === Number(value.activeWorldId))
      ? Number(value.activeWorldId)
      : worlds[0].id;
    return {
      nextWorldId: Math.max(Number(value.nextWorldId) || maxId + 1, maxId + 1),
      activeWorldId: active,
      theme: value.theme === "pastel" ? "pastel" : "dark",
      worlds,
    };
  }
  function normalizePoints(points) {
    return Array.isArray(points)
      ? points.map((p, i) => ({
          id: p.id || randomId(),
          name: String(p.name ?? ""),
          x: numOrBlank(p.x),
          y: numOrBlank(p.y),
          z: numOrBlank(p.z),
          color: /^#[0-9a-f]{6}$/i.test(p.color || "")
            ? p.color
            : DEFAULT_COLORS[i % DEFAULT_COLORS.length],
          note: String(p.note ?? "").slice(0, 100),
        }))
      : [];
  }
  function normalizeDimension(value) {
    return Object.prototype.hasOwnProperty.call(DIMENSION_LABELS, value)
      ? value
      : "overworld";
  }
  function numOrBlank(value) {
    if (value === "" || value == null) return "";
    const n = Number(value);
    return Number.isFinite(n) ? n : "";
  }
  function currentWorld() {
    return (
      store.worlds.find((w) => w.id === store.activeWorldId) || store.worlds[0]
    );
  }

  function initialize() {
    bindEvents();
    applyTheme();
    renderWorldSelect();
    loadWorldIntoForm();
    resizeCanvas();
    fitAllPoints();
    registerServiceWorker();
  }
  function bindEvents() {
    elements.worldSelect.addEventListener("change", switchWorld);
    elements.newWorldBtn.addEventListener("click", createNewWorld);
    elements.deleteWorldBtn.addEventListener("click", deleteCurrentWorld);
    elements.worldName.addEventListener("input", () => {
      state.worldName = elements.worldName.value;
      renderWorldSelect();
      scheduleSave();
    });
    elements.seedValue.addEventListener("input", () => {
      state.seedValue = elements.seedValue.value;
      scheduleSave();
    });
    elements.dimensionSelect.addEventListener("change", () => {
      state.dimension = normalizeDimension(elements.dimensionSelect.value);
      renderWorldSelect();
      scheduleSave();
    });
    elements.themeSelect.addEventListener("change", () => {
      store.theme = elements.themeSelect.value;
      applyTheme();
      scheduleSave();
      drawMap();
    });
    elements.addRowBtn.addEventListener("click", addRow);
    elements.exportBtn.addEventListener("click", exportCsv);
    elements.importFile.addEventListener("change", importCsv);
    elements.deleteAllBtn.addEventListener("click", deleteAllData);
    elements.zoomInBtn.addEventListener("click", () => zoomAt(1.35));
    elements.zoomOutBtn.addEventListener("click", () => zoomAt(1 / 1.35));
    elements.fitBtn.addEventListener("click", fitAllPoints);
    elements.centerBtn.addEventListener("click", () => {
      view.centerX = 0;
      view.centerZ = 0;
      drawMap();
    });
    elements.canvas.addEventListener("wheel", onWheel, { passive: false });
    elements.canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    elements.canvas.addEventListener("pointermove", onCanvasHover);
    elements.canvas.addEventListener("pointerleave", () => {
      if (!tooltipPinned) hideTooltip();
    });
    window.addEventListener("resize", resizeCanvas);
  }
  function applyTheme() {
    elements.body.dataset.theme = store.theme;
    elements.themeSelect.value = store.theme;
    document
      .querySelector("#themeColorMeta")
      ?.setAttribute("content", THEME_COLORS[store.theme] || THEME_COLORS.dark);
  }
  function worldLabel(w) {
    return `メモID ${w.id}［${
      DIMENSION_LABELS[normalizeDimension(w.dimension)]
    }］${w.worldName ? `：${w.worldName}` : ""}`;
  }
  function renderWorldSelect() {
    elements.worldSelect.innerHTML = "";
    store.worlds
      .slice()
      .sort((a, b) => a.id - b.id)
      .forEach((w) => {
        const o = document.createElement("option");
        o.value = w.id;
        o.textContent = worldLabel(w);
        elements.worldSelect.appendChild(o);
      });
    elements.worldSelect.value = String(store.activeWorldId);
  }
  function loadWorldIntoForm() {
    state = currentWorld();
    elements.worldName.value = state.worldName;
    elements.seedValue.value = state.seedValue;
    elements.dimensionSelect.value = normalizeDimension(state.dimension);
    renderRows();
  }
  function switchWorld() {
    store.activeWorldId = Number(elements.worldSelect.value);
    state = currentWorld();
    scheduleSave();
    loadWorldIntoForm();
    fitAllPoints();
  }
  function createNewWorld() {
    const id = store.nextWorldId++;
    store.worlds.push(createWorld(id));
    store.activeWorldId = id;
    state = currentWorld();
    scheduleSave();
    renderWorldSelect();
    loadWorldIntoForm();
    fitAllPoints();
    elements.worldName.focus();
  }
  function deleteCurrentWorld() {
    if (
      !confirm(
        `ワールドメモID ${state.id} を削除します。よろしいですか？\n\nゲーム本体のワールドには影響せず、このアプリ内のメモだけを削除します。`
      )
    )
      return;
    store.worlds = store.worlds.filter((w) => w.id !== state.id);
    if (!store.worlds.length) {
      const id = store.nextWorldId++;
      store.worlds.push(createWorld(id));
    }
    store.activeWorldId = store.worlds[0].id;
    state = currentWorld();
    scheduleSave();
    renderWorldSelect();
    loadWorldIntoForm();
    fitAllPoints();
  }
  function scheduleSave() {
    elements.saveStatus.textContent = "保存中...";
    elements.saveStatus.classList.add("saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      elements.saveStatus.textContent = "保存済み";
      elements.saveStatus.classList.remove("saving");
    }, 200);
  }

  function renderRows() {
    elements.coordinateBody.innerHTML = "";
    state.points.forEach((point, index) => {
      const row =
        elements.rowTemplate.content.firstElementChild.cloneNode(true);
      row.dataset.id = point.id;
      row.querySelector(".row-number").textContent = index + 1;
      row.querySelector(".name-input").value = point.name;
      row.querySelector(".x-input").value = point.x;
      row.querySelector(".y-input").value = point.y;
      row.querySelector(".z-input").value = point.z;
      row.querySelector(".color-input").value = point.color;
      row.querySelector(".note-input").value = point.note || "";
      updateCount(row);
      row
        .querySelectorAll("input, textarea")
        .forEach((input) =>
          input.addEventListener("input", () =>
            updatePointFromRow(point.id, row)
          )
        );
      row
        .querySelector(".delete-row-btn")
        .addEventListener("click", () => deleteRow(point.id));
      elements.coordinateBody.appendChild(row);
    });
    elements.emptyMessage.hidden = state.points.length !== 0;
    drawMap();
  }
  function updateCount(row) {
    const t = row.querySelector(".note-input");
    row.querySelector(".char-count").textContent = `${t.value.length} / 100`;
  }
  function updatePointFromRow(id, row) {
    const p = state.points.find((v) => v.id === id);
    if (!p) return;
    p.name = row.querySelector(".name-input").value;
    p.x = readNum(row.querySelector(".x-input"));
    p.y = readNum(row.querySelector(".y-input"));
    p.z = readNum(row.querySelector(".z-input"));
    p.color = row.querySelector(".color-input").value;
    p.note = row.querySelector(".note-input").value.slice(0, 100);
    updateCount(row);
    scheduleSave();
    drawMap();
  }
  function readNum(input) {
    return input.value === "" ? "" : Number(input.value);
  }
  function addRow() {
    state.points.push(createPoint(state.points.length));
    scheduleSave();
    renderRows();
    elements.coordinateBody.lastElementChild
      ?.querySelector(".name-input")
      ?.focus();
  }
  function deleteRow(id) {
    const point = state.points.find((p) => p.id === id);
    if (!point) return;

    const name = point.name.trim() || "名称未設定";
    const x = point.x === "" ? "未入力" : point.x;
    const y = point.y === "" ? "未入力" : point.y;
    const z = point.z === "" ? "未入力" : point.z;
    const message = `次の座標を削除します。\n\n名前: ${name}\nX: ${x} / Y: ${y} / Z: ${z}\n\nこの操作は元に戻せません。よろしいですか？`;

    if (!confirm(message)) return;

    state.points = state.points.filter((p) => p.id !== id);
    scheduleSave();
    renderRows();
  }
  function deleteAllData() {
    if (
      !confirm(
        "すべてのワールドメモと座標メモを削除します。よろしいですか？\n\nゲーム本体のワールドには影響せず、このアプリ内のメモだけを削除します。"
      )
    )
      return;
    localStorage.removeItem(STORAGE_KEY);
    store = defaultStore();
    state = currentWorld();
    renderWorldSelect();
    loadWorldIntoForm();
    applyTheme();
    scheduleSave();
    fitAllPoints();
  }

  function exportCsv() {
    const rows = [
      [
        "world_memo_id",
        "world_name",
        "seed",
        "dimension",
        "name",
        "x",
        "y",
        "z",
        "color",
        "note",
      ],
      ...state.points.map((p) => [
        state.id,
        state.worldName,
        state.seedValue,
        state.dimension,
        p.name,
        p.x,
        p.y,
        p.z,
        p.color,
        p.note,
      ]),
    ];
    if (!state.points.length)
      rows.push([
        state.id,
        state.worldName,
        state.seedValue,
        state.dimension,
        "",
        "",
        "",
        "",
        "",
        "",
      ]);
    const csv =
      "\uFEFF" + rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${APP_NAME}_${timestamp()}_worldmemoid${state.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  function timestamp() {
    const d = new Date(),
      p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(
      d.getHours()
    )}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }
  function csvEscape(v) {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  async function importCsv(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    let text = "";
    try {
      text = await file.text();
    } catch (error) {
      alert("CSVファイルを読み込めませんでした。");
      console.error(error);
      return;
    }

    let imported;
    try {
      imported = parseImportCsv(text);
    } catch (error) {
      alert(error.message || "CSVの形式を確認してください。");
      return;
    }

    const importedSeed = imported.seedValue.trim();
    const importedDimension = normalizeDimension(imported.dimension);
    const sameWorldCandidates = importedSeed
      ? store.worlds.filter(
          (w) =>
            String(w.seedValue || "").trim() === importedSeed &&
            normalizeDimension(w.dimension) === importedDimension
        )
      : [];

    const importChoice = await showImportChoiceDialog(
      imported,
      sameWorldCandidates
    );
    if (!importChoice || importChoice.action === "cancel") return;

    if (importChoice.action === "append" && importChoice.targetWorld) {
      importChoice.targetWorld.points.push(...imported.points);
      store.activeWorldId = importChoice.targetWorld.id;
      state = currentWorld();
      scheduleSave();
      renderWorldSelect();
      loadWorldIntoForm();
      fitAllPoints();
      alert(
        `ワールドメモID ${importChoice.targetWorld.id} へ ${imported.points.length} 件の座標を追記しました。`
      );
      return;
    }

    const newId = store.nextWorldId++;
    const newWorld = {
      id: newId,
      worldName: imported.worldName,
      seedValue: imported.seedValue,
      dimension: imported.dimension,
      points: imported.points,
    };
    store.worlds.push(newWorld);
    store.activeWorldId = newId;
    state = currentWorld();
    scheduleSave();
    renderWorldSelect();
    loadWorldIntoForm();
    fitAllPoints();
    alert(
      `ワールドメモID ${newId} として ${imported.points.length} 件の座標をインポートしました。`
    );
  }

  function showImportChoiceDialog(imported, candidates) {
    return new Promise((resolve) => {
      const seedText = imported.seedValue.trim() || "未入力";
      const dimensionText =
        DIMENSION_LABELS[normalizeDimension(imported.dimension)];
      const candidateText = candidates.length
        ? candidates
            .map(
              (w) =>
                `・メモID ${w.id}［${
                  DIMENSION_LABELS[normalizeDimension(w.dimension)]
                }］${w.worldName ? ` ${w.worldName}` : " 名称未設定"}`
            )
            .join("\n")
        : "一致するワールドメモは見つかりませんでした。";

      elements.importDialogMessage.textContent = candidates.length
        ? `同じシード値・同じディメンジョンのワールドメモが見つかりました。\n\n` +
          `CSV: seed=${seedText} / dimension=${dimensionText}\n` +
          `座標: ${imported.points.length}件\n\n` +
          `${candidateText}\n\n` +
          `既存メモに追加する場合は「追記」、別メモとして分ける場合は「新規」、取り込みをやめる場合は「キャンセル」を選択してください。`
        : `CSVを新規ワールドメモとしてインポートします。\n\n` +
          `CSV: seed=${seedText} / dimension=${dimensionText}\n` +
          `座標: ${imported.points.length}件\n\n` +
          `${candidateText}\n\n` +
          `取り込む場合は「新規」、取り込みをやめる場合は「キャンセル」を選択してください。`;

      elements.importTargetSelect.innerHTML = "";
      candidates.forEach((w) => {
        const option = document.createElement("option");
        option.value = w.id;
        option.textContent = `メモID ${w.id}: ${
          w.worldName || "名称未設定"
        } / ${DIMENSION_LABELS[normalizeDimension(w.dimension)]}`;
        elements.importTargetSelect.appendChild(option);
      });
      elements.importTargetLabel.hidden = candidates.length <= 1;
      elements.importAppendBtn.hidden = !candidates.length;
      if (candidates.length === 1)
        elements.importTargetSelect.value = String(candidates[0].id);
      elements.importDialogBackdrop.hidden = false;
      (candidates.length
        ? elements.importAppendBtn
        : elements.importNewBtn
      ).focus();

      const cleanup = (result) => {
        elements.importDialogBackdrop.hidden = true;
        elements.importAppendBtn.removeEventListener("click", onAppend);
        elements.importNewBtn.removeEventListener("click", onNew);
        elements.importCancelBtn.removeEventListener("click", onCancel);
        elements.importDialogBackdrop.removeEventListener("click", onBackdrop);
        window.removeEventListener("keydown", onKeydown);
        resolve(result);
      };
      const selectedTarget = () => {
        const id = Number(
          elements.importTargetSelect.value || candidates[0].id
        );
        return candidates.find((w) => w.id === id) || candidates[0];
      };
      const onAppend = () =>
        cleanup({ action: "append", targetWorld: selectedTarget() });
      const onNew = () => cleanup({ action: "new", targetWorld: null });
      const onCancel = () => cleanup({ action: "cancel", targetWorld: null });
      const onBackdrop = (event) => {
        if (event.target === elements.importDialogBackdrop) onCancel();
      };
      const onKeydown = (event) => {
        if (event.key === "Escape") onCancel();
      };

      elements.importAppendBtn.addEventListener("click", onAppend);
      elements.importNewBtn.addEventListener("click", onNew);
      elements.importCancelBtn.addEventListener("click", onCancel);
      elements.importDialogBackdrop.addEventListener("click", onBackdrop);
      window.addEventListener("keydown", onKeydown);
    });
  }

  function parseImportCsv(text) {
    const records = parseCsvRecords(text.replace(/^\uFEFF/, ""));
    if (records.length < 2) throw new Error("CSVにデータ行がありません。");
    const headers = records[0].map((h) =>
      String(h || "")
        .trim()
        .toLowerCase()
    );
    const required = [
      "world_name",
      "seed",
      "dimension",
      "name",
      "x",
      "y",
      "z",
      "color",
      "note",
    ];
    const missing = required.filter((h) => !headers.includes(h));
    if (missing.length)
      throw new Error(`CSV項目が不足しています: ${missing.join(", ")}`);
    const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
    const rows = records
      .slice(1)
      .filter((row) => row.some((v) => String(v ?? "").trim() !== ""));
    if (!rows.length)
      throw new Error("インポートできる座標データがありません。");

    const first = rows[0];
    const worldName = String(first[idx.world_name] ?? "").slice(0, 100);
    const seedValue = String(first[idx.seed] ?? "").slice(0, 100);
    const dimension = normalizeDimension(
      String(first[idx.dimension] ?? "")
        .trim()
        .toLowerCase()
    );
    const points = rows
      .map((row, i) => importRowToPoint(row, idx, i))
      .filter(Boolean);

    if (!points.length) throw new Error("インポートできる座標行がありません。");
    return { worldName, seedValue, dimension, points };
  }

  function importRowToPoint(row, idx, i) {
    const name = String(row[idx.name] ?? "").slice(0, 100);
    const x = parseMaybeNumber(row[idx.x]);
    const y = parseMaybeNumber(row[idx.y]);
    const z = parseMaybeNumber(row[idx.z]);
    const colorRaw = String(row[idx.color] ?? "").trim();
    const note = String(row[idx.note] ?? "").slice(0, 100);
    const hasPointData =
      name || x !== "" || y !== "" || z !== "" || colorRaw || note;
    if (!hasPointData) return null;
    return {
      id: randomId(),
      name,
      x,
      y,
      z,
      color: /^#[0-9a-f]{6}$/i.test(colorRaw)
        ? colorRaw
        : DEFAULT_COLORS[i % DEFAULT_COLORS.length],
      note,
    };
  }

  function parseMaybeNumber(value) {
    const text = String(value ?? "").trim();
    if (text === "") return "";
    const number = Number(text);
    return Number.isFinite(number) ? number : "";
  }

  function parseCsvRecords(text) {
    const rows = [];
    let row = [],
      field = "",
      inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (c === '"' && next === '"') {
          field += '"';
          i++;
        } else if (c === '"') inQuotes = false;
        else field += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ",") {
          row.push(field);
          field = "";
        } else if (c === "\n") {
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else if (c === "\r") {
          /* CRLFのCRは無視 */
        } else field += c;
      }
    }
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
    return rows;
  }

  function resizeCanvas() {
    const rect = elements.canvas.getBoundingClientRect(),
      dpr = window.devicePixelRatio || 1;
    elements.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    elements.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap();
  }
  function drawMap() {
    const width = elements.canvas.clientWidth,
      height = elements.canvas.clientHeight;
    if (!width || !height) return;
    const css = getComputedStyle(document.body);
    const canvasColor = css.getPropertyValue("--canvas").trim(),
      gridColor = css.getPropertyValue("--grid").trim(),
      muted = css.getPropertyValue("--muted").trim(),
      text = css.getPropertyValue("--text").trim(),
      accent = css.getPropertyValue("--accent").trim();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = canvasColor;
    ctx.fillRect(0, 0, width, height);
    const step = chooseGridStep(view.pixelsPerBlock),
      major = step * 5;
    elements.zoomLabel.textContent = `1 px = ${(
      1 / view.pixelsPerBlock
    ).toFixed(view.pixelsPerBlock >= 1 ? 2 : 0)} block`;
    elements.gridLabel.textContent = `補助線: ${step.toLocaleString()} block`;
    drawGrid(width, height, step, major, gridColor, muted);
    drawAxes(width, height, text, accent);
    drawDirection(width, height, muted);
    drawMarkers(width, height, text);
  }
  function chooseGridStep(ppb) {
    const raw = 70 / ppb,
      steps = [
        1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
        50000, 100000,
      ];
    return steps.find((s) => s >= raw) || 100000;
  }
  function drawGrid(width, height, step, majorStep, gridColor, muted) {
    const minX = view.centerX - width / 2 / view.pixelsPerBlock,
      maxX = view.centerX + width / 2 / view.pixelsPerBlock,
      minZ = view.centerZ - height / 2 / view.pixelsPerBlock,
      maxZ = view.centerZ + height / 2 / view.pixelsPerBlock;
    const labelEveryLine = step * view.pixelsPerBlock >= 48;
    ctx.lineWidth = 1;
    ctx.textBaseline = "top";
    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
      const sx = worldToScreen(x, 0, width, height).x,
        major = almostMultiple(x, majorStep);
      ctx.strokeStyle = major ? muted : gridColor;
      ctx.globalAlpha = major ? 0.72 : 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.round(sx) + 0.5, 0);
      ctx.lineTo(Math.round(sx) + 0.5, height);
      ctx.stroke();
      if (x !== 0 && labelEveryLine && sx >= 5 && sx <= width - 78) {
        ctx.globalAlpha = major ? 0.82 : 0.52;
        ctx.fillStyle = muted;
        ctx.font = major ? "bold 11px system-ui" : "10px system-ui";
        ctx.fillText(`X ${formatCoord(x)}`, sx + 4, 5);
      }
    }
    for (let z = Math.floor(minZ / step) * step; z <= maxZ; z += step) {
      const sy = worldToScreen(0, z, width, height).y,
        major = almostMultiple(z, majorStep);
      ctx.strokeStyle = major ? muted : gridColor;
      ctx.globalAlpha = major ? 0.72 : 0.5;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(sy) + 0.5);
      ctx.lineTo(width, Math.round(sy) + 0.5);
      ctx.stroke();
      if (z !== 0 && labelEveryLine && sy >= 5 && sy <= height - 20) {
        ctx.globalAlpha = major ? 0.82 : 0.52;
        ctx.fillStyle = muted;
        ctx.font = major ? "bold 11px system-ui" : "10px system-ui";
        ctx.fillText(`Z ${formatCoord(z)}`, 5, sy + 4);
      }
    }
    ctx.globalAlpha = 1;
  }
  function almostMultiple(v, s) {
    return Math.abs(v / s - Math.round(v / s)) < 1e-7;
  }
  function drawAxes(width, height, text, accent) {
    const o = worldToScreen(0, 0, width, height);
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.9;
    if (o.x >= 0 && o.x <= width) {
      ctx.beginPath();
      ctx.moveTo(o.x, 0);
      ctx.lineTo(o.x, height);
      ctx.stroke();
    }
    if (o.y >= 0 && o.y <= height) {
      ctx.beginPath();
      ctx.moveTo(0, o.y);
      ctx.lineTo(width, o.y);
      ctx.stroke();
    }
    if (o.x >= 0 && o.x <= width && o.y >= 0 && o.y <= height) {
      ctx.fillStyle = text;
      ctx.font = "bold 11px system-ui";
      ctx.fillText("原点 (0, 0)", o.x + 7, o.y + 7);
    }
    ctx.restore();
  }
  function drawDirection(width, height, muted) {
    ctx.save();
    ctx.fillStyle = muted;
    ctx.globalAlpha = 0.45;
    ctx.font = "bold 22px system-ui";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("↓Z", 12, height / 2);
    ctx.restore();
  }
  function drawMarkers(width, height, text) {
    renderedMarkers = [];
    const valid = state.points.filter(isPlottable);
    valid.forEach((p, i) => {
      const pos = worldToScreen(Number(p.x), Number(p.z), width, height),
        r = 7;
      if (
        pos.x < -20 ||
        pos.x > width + 20 ||
        pos.y < -20 ||
        pos.y > height + 20
      )
        return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = text;
      ctx.stroke();
      ctx.restore();
      renderedMarkers.push({ point: p, x: pos.x, y: pos.y, radius: r + 7 });
      if (valid.length <= 20 && p.name) {
        ctx.save();
        ctx.font = "12px system-ui";
        ctx.fillStyle = text;
        ctx.globalAlpha = 0.9;
        ctx.fillText(p.name, pos.x + 11, pos.y - 17 + (i % 2) * 14);
        ctx.restore();
      }
    });
  }
  function isPlottable(p) {
    return (
      p.x !== "" &&
      p.z !== "" &&
      Number.isFinite(Number(p.x)) &&
      Number.isFinite(Number(p.z))
    );
  }
  function worldToScreen(x, z, w, h) {
    return {
      x: w / 2 + (x - view.centerX) * view.pixelsPerBlock,
      y: h / 2 + (z - view.centerZ) * view.pixelsPerBlock,
    };
  }
  function screenToWorld(x, y) {
    return {
      x:
        view.centerX +
        (x - elements.canvas.clientWidth / 2) / view.pixelsPerBlock,
      z:
        view.centerZ +
        (y - elements.canvas.clientHeight / 2) / view.pixelsPerBlock,
    };
  }
  function zoomAt(
    factor,
    sx = elements.canvas.clientWidth / 2,
    sy = elements.canvas.clientHeight / 2
  ) {
    const before = screenToWorld(sx, sy);
    view.pixelsPerBlock = clamp(view.pixelsPerBlock * factor, 0.0008, 8);
    const after = screenToWorld(sx, sy);
    view.centerX += before.x - after.x;
    view.centerZ += before.z - after.z;
    drawMap();
  }
  function onWheel(e) {
    e.preventDefault();
    const r = elements.canvas.getBoundingClientRect();
    zoomAt(
      e.deltaY < 0 ? 1.18 : 1 / 1.18,
      e.clientX - r.left,
      e.clientY - r.top
    );
  }
  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = elements.canvas.getBoundingClientRect();
    activePointers.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
      x: e.clientX - r.left,
      y: e.clientY - r.top,
    });
    elements.canvas.setPointerCapture?.(e.pointerId);
    hideTooltip();
    if (activePointers.size === 1) {
      dragging = true;
      pinchStart = null;
      elements.canvasWrap.classList.add("dragging");
      dragStart = {
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        centerX: view.centerX,
        centerZ: view.centerZ,
        moved: false,
      };
    } else if (activePointers.size === 2) {
      dragging = false;
      dragStart = null;
      elements.canvasWrap.classList.add("dragging");
      startPinch();
    }
  }
  function onPointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      const r = elements.canvas.getBoundingClientRect();
      activePointers.set(e.pointerId, {
        clientX: e.clientX,
        clientY: e.clientY,
        x: e.clientX - r.left,
        y: e.clientY - r.top,
      });
    }
    if (pinchStart && activePointers.size >= 2) {
      e.preventDefault();
      updatePinch();
      return;
    }
    if (
      !dragging ||
      !dragStart ||
      e.pointerId !== dragStart.pointerId ||
      activePointers.size !== 1
    )
      return;
    const dx = e.clientX - dragStart.clientX,
      dy = e.clientY - dragStart.clientY;
    if (Math.hypot(dx, dy) > 4) dragStart.moved = true;
    if (!dragStart.moved) return;
    view.centerX = dragStart.centerX - dx / view.pixelsPerBlock;
    view.centerZ = dragStart.centerZ - dy / view.pixelsPerBlock;
    drawMap();
  }
  function onPointerUp(e) {
    const wasClick =
      activePointers.size === 1 &&
      dragging &&
      dragStart &&
      e.pointerId === dragStart.pointerId &&
      !dragStart.moved;
    activePointers.delete(e.pointerId);
    elements.canvas.releasePointerCapture?.(e.pointerId);
    if (pinchStart) {
      if (activePointers.size >= 2) {
        startPinch();
        return;
      }
      pinchStart = null;
      if (activePointers.size === 1) {
        const [remaining] = activePointers.entries();
        const [pointerId, p] = remaining;
        dragging = true;
        dragStart = {
          pointerId,
          clientX: p.clientX,
          clientY: p.clientY,
          centerX: view.centerX,
          centerZ: view.centerZ,
          moved: true,
        };
        return;
      }
      dragging = false;
      dragStart = null;
      elements.canvasWrap.classList.remove("dragging");
      return;
    }
    dragging = false;
    elements.canvasWrap.classList.remove("dragging");
    if (wasClick) {
      const r = elements.canvas.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top,
        m = findMarkerAt(x, y);
      if (m) showMarkerTooltip(m, x, y, true);
      else hideTooltip();
    }
    dragStart = null;
  }
  function startPinch() {
    const pts = [...activePointers.values()].slice(0, 2),
      mid = midpoint(pts[0], pts[1]);
    pinchStart = {
      distance: Math.max(1, distance(pts[0], pts[1])),
      pixelsPerBlock: view.pixelsPerBlock,
      midpointWorld: screenToWorld(mid.x, mid.y),
    };
  }
  function updatePinch() {
    const pts = [...activePointers.values()].slice(0, 2);
    if (pts.length < 2 || !pinchStart) return;
    const mid = midpoint(pts[0], pts[1]),
      factor = distance(pts[0], pts[1]) / pinchStart.distance;
    view.pixelsPerBlock = clamp(pinchStart.pixelsPerBlock * factor, 0.0008, 8);
    view.centerX =
      pinchStart.midpointWorld.x -
      (mid.x - elements.canvas.clientWidth / 2) / view.pixelsPerBlock;
    view.centerZ =
      pinchStart.midpointWorld.z -
      (mid.y - elements.canvas.clientHeight / 2) / view.pixelsPerBlock;
    drawMap();
  }
  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function midpoint(a, b) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  function onCanvasHover(e) {
    if (dragging || tooltipPinned || activePointers.size > 0) return;
    const r = elements.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      m = findMarkerAt(x, y);
    if (!m) {
      hideTooltip();
      return;
    }
    showMarkerTooltip(m, x, y, false);
  }
  function findMarkerAt(x, y) {
    return renderedMarkers.find(
      (v) => Math.hypot(v.x - x, v.y - y) <= v.radius
    );
  }
  function showMarkerTooltip(marker, x, y, pinned = false) {
    const p = marker.point;
    tooltipPinned = pinned;
    elements.tooltip.innerHTML = `<strong>${escapeHtml(
      p.name || "名称未設定"
    )}</strong><br>X: ${p.x} / Y: ${p.y === "" ? "未入力" : p.y} / Z: ${p.z}${
      p.note ? `<br><span>${escapeHtml(p.note)}</span>` : ""
    }`;
    elements.tooltip.hidden = false;
    const r = elements.canvas.getBoundingClientRect(),
      tr = elements.tooltip.getBoundingClientRect();
    elements.tooltip.style.left = `${Math.max(
      8,
      Math.min(x + 14, r.width - tr.width - 8)
    )}px`;
    elements.tooltip.style.top = `${Math.max(
      8,
      Math.min(y + 14, r.height - tr.height - 8)
    )}px`;
  }
  function hideTooltip() {
    tooltipPinned = false;
    elements.tooltip.hidden = true;
  }
  function fitAllPoints() {
    const points = state.points.filter(isPlottable),
      w = elements.canvas.clientWidth || 800,
      h = elements.canvas.clientHeight || 560;
    if (!points.length) {
      view = { centerX: 0, centerZ: 0, pixelsPerBlock: 0.1 };
      drawMap();
      return;
    }
    const xs = points.map((p) => Number(p.x)),
      zs = points.map((p) => Number(p.z));
    let minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minZ = Math.min(...zs),
      maxZ = Math.max(...zs);
    if (minX === maxX) {
      minX -= 100;
      maxX += 100;
    }
    if (minZ === maxZ) {
      minZ -= 100;
      maxZ += 100;
    }
    const pad = 70;
    view.centerX = (minX + maxX) / 2;
    view.centerZ = (minZ + maxZ) / 2;
    view.pixelsPerBlock = clamp(
      Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ)),
      0.0008,
      8
    );
    drawMap();
  }
  function formatCoord(v) {
    return Math.abs(v) >= 1000 ? v.toLocaleString() : String(v);
  }
  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }
  function escapeHtml(v) {
    return String(v).replace(
      /[&<>'"]/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          "'": "&#39;",
          '"': "&quot;",
        }[c])
    );
  }
  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || location.protocol === "file:")
      return;
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./service-worker.js")
        .catch((error) =>
          console.warn("Service Workerを登録できませんでした。", error)
        );
    });
  }
  initialize();
})();
