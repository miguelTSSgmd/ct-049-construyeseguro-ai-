import { computed, reactive, ref } from 'vue';
import type {
  CanvasTool,
  CountryCode,
  FloorSection,
  LotDimensions,
  LotShape,
  SectionTemplate,
  SelectedEntity,
  StructuralAxis,
  StructuralColumn,
  StructuralConfig,
  WallSegment,
} from '@/src/types/floorplan';
import {
  computePolygonArea,
  computePolygonPerimeter,
  getLotEdges,
  getLotPolygon,
  getPolygonBounds,
  isSectionInsideLot,
  sectionsOverlap,
} from '@/src/utils/lotGeometry';
import { createWallsForSection, nextId, SECTION_CATALOG, syncSectionWalls } from '@/src/utils/sectionCatalog';
import { computeStructuralAxes, recalculateStructuralColumns } from '@/src/utils/structuralAlgorithm';
import { buildFloorplanJson, type FloorplanJsonExport } from '@/src/utils/jsonExporter';

interface HistorySnapshot {
  lotShape: LotShape;
  lotDimensions: LotDimensions;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
}

export function snapValue(val: number, step: number): number {
  if (!step || step <= 0) return Math.round(val * 100) / 100;
  return Math.round((Math.round(val / step) * step) * 100) / 100;
}

function createStarterPlan() {
  const s1: FloorSection = {
    id: nextId('sec'),
    typeKey: 'sala',
    name: 'Sala / Estar',
    category: 'social',
    x: 1.5,
    y: 2.0,
    width: 4.5,
    length: 4.0,
    color: '#EFF6FF',
    stroke: '#3B82F6',
  };
  const s2: FloorSection = {
    id: nextId('sec'),
    typeKey: 'comedor',
    name: 'Comedor',
    category: 'social',
    x: 6.0,
    y: 2.0,
    width: 4.0,
    length: 4.0,
    color: '#F0F9FF',
    stroke: '#0284C7',
  };
  const s3: FloorSection = {
    id: nextId('sec'),
    typeKey: 'cocina',
    name: 'Cocina',
    category: 'servicio',
    x: 6.0,
    y: 6.0,
    width: 4.0,
    length: 3.5,
    color: '#FFFBEB',
    stroke: '#D97706',
  };
  const sections = [s1, s2, s3];
  const walls = [...createWallsForSection(s1), ...createWallsForSection(s2), ...createWallsForSection(s3)];
  return { sections, walls };
}

export function useFloorplan() {
  const projectName = ref('Vivienda Unifamiliar');
  const country = ref<CountryCode>('PE');
  const lotShape = ref<LotShape>('rectangular');
  const lotDimensions = reactive<LotDimensions>({
    width: 12.0,
    length: 18.0,
    cutoutWidth: 4.0,
    cutoutLength: 6.0,
    lCorner: 'top-right',
    backWidth: 9.0,
    backOffset: 1.5,
    chamferSize: 3.0,
    chamferCorner: 'bottom-right',
  });

  const structuralConfig = reactive<StructuralConfig>({
    maxSpan: 4.5,
    defaultColumnWidth: 0.25,
    defaultColumnDepth: 0.25,
    defaultColumnShape: 'square',
    snapAxisTolerance: 0.3,
    autoRecalculate: true,
  });

  const starter = createStarterPlan();
  const sections = ref<FloorSection[]>(starter.sections);
  const walls = ref<WallSegment[]>(starter.walls);
  const columns = ref<StructuralColumn[]>([]);
  const xAxes = ref<StructuralAxis[]>([]);
  const yAxes = ref<StructuralAxis[]>([]);

  const selected = ref<SelectedEntity>(null);
  const activeTool = ref<CanvasTool>('select');
  const gridSnap = ref<number>(0.25);
  const showAxes = ref(true);
  const showDimensions = ref(true);
  const showGrid = ref(true);

  const undoStack = ref<HistorySnapshot[]>([]);
  const redoStack = ref<HistorySnapshot[]>([]);

  function recalculateColumns(force = false) {
    if (!structuralConfig.autoRecalculate && !force) {
      const axes = computeStructuralAxes(columns.value, structuralConfig.snapAxisTolerance);
      xAxes.value = axes.xAxes;
      yAxes.value = axes.yAxes;
      return;
    }
    const res = recalculateStructuralColumns(walls.value, columns.value, structuralConfig);
    columns.value = res.columns;
    xAxes.value = res.xAxes;
    yAxes.value = res.yAxes;
  }

  // Initial structural calculation
  recalculateColumns(true);

  function cloneSnapshot(): HistorySnapshot {
    return {
      lotShape: lotShape.value,
      lotDimensions: { ...lotDimensions },
      sections: sections.value.map((s) => ({ ...s })),
      walls: walls.value.map((w) => ({ ...w })),
      columns: columns.value.map((c) => ({ ...c })),
    };
  }

  function pushHistory() {
    undoStack.value.push(cloneSnapshot());
    if (undoStack.value.length > 35) {
      undoStack.value.shift();
    }
    redoStack.value = [];
  }

  function restoreSnapshot(snap: HistorySnapshot) {
    lotShape.value = snap.lotShape;
    Object.assign(lotDimensions, snap.lotDimensions);
    sections.value = snap.sections.map((s) => ({ ...s }));
    walls.value = snap.walls.map((w) => ({ ...w }));
    columns.value = snap.columns.map((c) => ({ ...c }));
    const axes = computeStructuralAxes(columns.value, structuralConfig.snapAxisTolerance);
    xAxes.value = axes.xAxes;
    yAxes.value = axes.yAxes;
    selected.value = null;
  }

  function undo() {
    const prev = undoStack.value.pop();
    if (!prev) return;
    redoStack.value.push(cloneSnapshot());
    restoreSnapshot(prev);
  }

  function redo() {
    const next = redoStack.value.pop();
    if (!next) return;
    undoStack.value.push(cloneSnapshot());
    restoreSnapshot(next);
  }

  const lotPolygon = computed(() => getLotPolygon(lotShape.value, lotDimensions));
  const lotBounds = computed(() => getPolygonBounds(lotPolygon.value));
  const lotEdges = computed(() => getLotEdges(lotPolygon.value));
  const lotArea = computed(() => computePolygonArea(lotPolygon.value));
  const lotPerimeter = computed(() => computePolygonPerimeter(lotPolygon.value));

  const builtArea = computed(() =>
    sections.value.reduce((acc, s) => acc + s.width * s.length, 0)
  );
  const occupancyPct = computed(() =>
    lotArea.value > 0 ? (builtArea.value / lotArea.value) * 100 : 0
  );

  const outOfBoundsSectionIds = computed(() => {
    const poly = lotPolygon.value;
    return new Set(
      sections.value.filter((s) => !isSectionInsideLot(s, poly)).map((s) => s.id)
    );
  });

  const overlappingSectionIds = computed(() => {
    const ids = new Set<string>();
    for (let i = 0; i < sections.value.length; i++) {
      for (let j = i + 1; j < sections.value.length; j++) {
        if (sectionsOverlap(sections.value[i], sections.value[j])) {
          ids.add(sections.value[i].id);
          ids.add(sections.value[j].id);
        }
      }
    }
    return ids;
  });

  const selectedSection = computed(() =>
    selected.value?.kind === 'section'
      ? sections.value.find((s) => s.id === selected.value?.id) ?? null
      : null
  );

  const selectedWall = computed(() =>
    selected.value?.kind === 'wall'
      ? walls.value.find((w) => w.id === selected.value?.id) ?? null
      : null
  );

  const selectedColumn = computed(() =>
    selected.value?.kind === 'column'
      ? columns.value.find((c) => c.id === selected.value?.id) ?? null
      : null
  );

  function addSectionAt(template: SectionTemplate, rawX: number, rawY: number, recordHistory = true) {
    if (recordHistory) pushHistory();
    const step = gridSnap.value || 0.25;
    const x = snapValue(rawX - template.defaultWidth / 2, step);
    const y = snapValue(rawY - template.defaultLength / 2, step);

    const existingCount = sections.value.filter((s) => s.typeKey === template.typeKey).length;
    const suffix = existingCount > 0 ? ` ${existingCount + 1}` : '';

    const sec: FloorSection = {
      id: nextId('sec'),
      typeKey: template.typeKey,
      name: `${template.name}${suffix}`,
      category: template.category,
      x,
      y,
      width: template.defaultWidth,
      length: template.defaultLength,
      color: template.color,
      stroke: template.stroke,
    };

    sections.value.push(sec);
    const newWalls = createWallsForSection(sec);
    walls.value.push(...newWalls);
    selected.value = { kind: 'section', id: sec.id };
    recalculateColumns();
    return sec;
  }

  function updateSectionPosition(id: string, x: number, y: number, recordHistory = false) {
    const sec = sections.value.find((s) => s.id === id);
    if (!sec) return;
    if (recordHistory) pushHistory();
    const dx = x - sec.x;
    const dy = y - sec.y;
    sec.x = Math.round(x * 100) / 100;
    sec.y = Math.round(y * 100) / 100;
    walls.value = walls.value.map((w) =>
      w.sectionId === id
        ? {
            ...w,
            x1: Math.round((w.x1 + dx) * 100) / 100,
            y1: Math.round((w.y1 + dy) * 100) / 100,
            x2: Math.round((w.x2 + dx) * 100) / 100,
            y2: Math.round((w.y2 + dy) * 100) / 100,
          }
        : w
    );
    recalculateColumns();
  }

  function updateSectionGeometry(
    id: string,
    patch: Partial<Pick<FloorSection, 'x' | 'y' | 'width' | 'length' | 'name'>>,
    recordHistory = true
  ) {
    const sec = sections.value.find((s) => s.id === id);
    if (!sec) return;
    if (recordHistory) pushHistory();
    if (patch.name !== undefined) sec.name = patch.name;
    if (patch.x !== undefined) sec.x = Math.round(patch.x * 100) / 100;
    if (patch.y !== undefined) sec.y = Math.round(patch.y * 100) / 100;
    if (patch.width !== undefined) sec.width = Math.max(0.8, Math.round(patch.width * 100) / 100);
    if (patch.length !== undefined) sec.length = Math.max(0.8, Math.round(patch.length * 100) / 100);

    walls.value = syncSectionWalls(sec, walls.value);
    recalculateColumns();
  }

  function duplicateSection(id: string) {
    const sec = sections.value.find((s) => s.id === id);
    if (!sec) return;
    pushHistory();
    const copy: FloorSection = {
      ...sec,
      id: nextId('sec'),
      name: `${sec.name} (Copia)`,
      x: Math.round((sec.x + 1.0) * 100) / 100,
      y: Math.round((sec.y + 1.0) * 100) / 100,
    };
    const origWalls = walls.value.filter((w) => w.sectionId === sec.id);
    sections.value.push(copy);
    if (origWalls.length > 0) {
      const clonedWalls = origWalls.map((w) => ({
        ...w,
        id: nextId('w'),
        sectionId: copy.id,
        label: w.label.replace(sec.name, copy.name),
        x1: Math.round((w.x1 + 1.0) * 100) / 100,
        y1: Math.round((w.y1 + 1.0) * 100) / 100,
        x2: Math.round((w.x2 + 1.0) * 100) / 100,
        y2: Math.round((w.y2 + 1.0) * 100) / 100,
      }));
      walls.value.push(...clonedWalls);
    } else {
      walls.value.push(...createWallsForSection(copy));
    }
    selected.value = { kind: 'section', id: copy.id };
    recalculateColumns();
  }

  function deleteSection(id: string) {
    pushHistory();
    sections.value = sections.value.filter((s) => s.id !== id);
    walls.value = walls.value.filter((w) => w.sectionId !== id);
    if (selected.value?.kind === 'section' && selected.value.id === id) {
      selected.value = null;
    }
    recalculateColumns();
  }

  function restoreSectionWalls(sectionId: string) {
    const sec = sections.value.find((s) => s.id === sectionId);
    if (!sec) return;
    pushHistory();
    const existingOrientations = new Set(
      walls.value.filter((w) => w.sectionId === sectionId).map((w) => w.orientation)
    );
    const fresh = createWallsForSection(sec).filter(
      (w) => !existingOrientations.has(w.orientation)
    );
    if (fresh.length > 0) {
      walls.value.push(...fresh);
      recalculateColumns();
    }
  }

  function updateWall(
    id: string,
    patch: Partial<
      Pick<
        WallSegment,
        'label' | 'thickness' | 'type' | 'opening' | 'openingWidth' | 'openingOffset' | 'x1' | 'y1' | 'x2' | 'y2'
      >
    >,
    recordHistory = true
  ) {
    const w = walls.value.find((item) => item.id === id);
    if (!w) return;
    if (recordHistory) pushHistory();
    const typeChanged = patch.type !== undefined && patch.type !== w.type;
    const coordsChanged =
      patch.x1 !== undefined ||
      patch.y1 !== undefined ||
      patch.x2 !== undefined ||
      patch.y2 !== undefined;

    Object.assign(w, patch);
    if (w.thickness < 0.05) w.thickness = 0.05;
    if (w.thickness > 0.8) w.thickness = 0.8;

    if (typeChanged || coordsChanged) {
      recalculateColumns();
    }
  }

  function resizeWallLength(
    wallId: string,
    newLength: number,
    anchor: 'start' | 'center' | 'end' = 'start'
  ) {
    const w = walls.value.find((item) => item.id === wallId);
    if (!w) return;
    const cleanLen = Math.max(0.6, Math.round(newLength * 100) / 100);
    pushHistory();

    if (w.sectionId) {
      const sec = sections.value.find((s) => s.id === w.sectionId);
      if (sec) {
        if (w.orientation === 'north' || w.orientation === 'south') {
          const oldW = sec.width;
          let nextX = sec.x;
          if (anchor === 'center') nextX = sec.x + (oldW - cleanLen) / 2;
          else if (anchor === 'end') nextX = sec.x + (oldW - cleanLen);
          sec.x = Math.round(nextX * 100) / 100;
          sec.width = cleanLen;
          walls.value = syncSectionWalls(sec, walls.value);
          recalculateColumns();
          return;
        }
        if (w.orientation === 'east' || w.orientation === 'west') {
          const oldL = sec.length;
          let nextY = sec.y;
          if (anchor === 'center') nextY = sec.y + (oldL - cleanLen) / 2;
          else if (anchor === 'end') nextY = sec.y + (oldL - cleanLen);
          sec.y = Math.round(nextY * 100) / 100;
          sec.length = cleanLen;
          walls.value = syncSectionWalls(sec, walls.value);
          recalculateColumns();
          return;
        }
      }
    }

    // Muro independiente o personalizado
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const curLen = Math.hypot(dx, dy) || 1;
    const ux = dx / curLen;
    const uy = dy / curLen;

    if (anchor === 'start') {
      w.x2 = Math.round((w.x1 + ux * cleanLen) * 100) / 100;
      w.y2 = Math.round((w.y1 + uy * cleanLen) * 100) / 100;
    } else if (anchor === 'end') {
      w.x1 = Math.round((w.x2 - ux * cleanLen) * 100) / 100;
      w.y1 = Math.round((w.y2 - uy * cleanLen) * 100) / 100;
    } else {
      const mx = (w.x1 + w.x2) / 2;
      const my = (w.y1 + w.y2) / 2;
      w.x1 = Math.round((mx - ux * (cleanLen / 2)) * 100) / 100;
      w.y1 = Math.round((my - uy * (cleanLen / 2)) * 100) / 100;
      w.x2 = Math.round((mx + ux * (cleanLen / 2)) * 100) / 100;
      w.y2 = Math.round((my + uy * (cleanLen / 2)) * 100) / 100;
    }
    recalculateColumns();
  }

  function addCustomWall(x1: number, y1: number, x2: number, y2: number) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 0.4) return null;
    pushHistory();
    const w: WallSegment = {
      id: nextId('w'),
      sectionId: null,
      orientation: 'custom',
      label: `Muro Personalizado`,
      x1: Math.round(x1 * 100) / 100,
      y1: Math.round(y1 * 100) / 100,
      x2: Math.round(x2 * 100) / 100,
      y2: Math.round(y2 * 100) / 100,
      thickness: 0.15,
      type: 'structural',
      opening: 'none',
      openingWidth: 0.9,
      openingOffset: 0.5,
    };
    walls.value.push(w);
    selected.value = { kind: 'wall', id: w.id };
    recalculateColumns();
    return w;
  }

  function deleteWall(id: string) {
    pushHistory();
    walls.value = walls.value.filter((w) => w.id !== id);
    if (selected.value?.kind === 'wall' && selected.value.id === id) {
      selected.value = null;
    }
    recalculateColumns();
  }

  function addManualColumn(rawX: number, rawY: number) {
    pushHistory();
    const step = gridSnap.value || 0.25;
    const x = snapValue(rawX, step);
    const y = snapValue(rawY, step);
    const col: StructuralColumn = {
      id: nextId('col'),
      code: `C-${String(columns.value.length + 1).padStart(2, '0')}`,
      x,
      y,
      width: structuralConfig.defaultColumnWidth,
      depth: structuralConfig.defaultColumnDepth,
      shape: structuralConfig.defaultColumnShape,
      origin: 'manual',
      locked: true,
    };
    columns.value.push(col);
    recalculateColumns();
    selected.value = { kind: 'column', id: col.id };
    return col;
  }

  function updateColumn(
    id: string,
    patch: Partial<Pick<StructuralColumn, 'x' | 'y' | 'width' | 'depth' | 'shape' | 'locked'>>,
    recordHistory = true
  ) {
    const col = columns.value.find((c) => c.id === id);
    if (!col) return;
    if (recordHistory) pushHistory();
    Object.assign(col, patch);
    if (col.width < 0.15) col.width = 0.15;
    if (col.depth < 0.15) col.depth = 0.15;
    if (patch.x !== undefined || patch.y !== undefined) {
      col.x = Math.round(col.x * 100) / 100;
      col.y = Math.round(col.y * 100) / 100;
      col.locked = true;
    }
    const axes = computeStructuralAxes(columns.value, structuralConfig.snapAxisTolerance);
    xAxes.value = axes.xAxes;
    yAxes.value = axes.yAxes;
  }

  function deleteColumn(id: string) {
    pushHistory();
    columns.value = columns.value.filter((c) => c.id !== id);
    if (selected.value?.kind === 'column' && selected.value.id === id) {
      selected.value = null;
    }
    const axes = computeStructuralAxes(columns.value, structuralConfig.snapAxisTolerance);
    xAxes.value = axes.xAxes;
    yAxes.value = axes.yAxes;
  }

  function clearPlan() {
    pushHistory();
    sections.value = [];
    walls.value = [];
    columns.value = [];
    xAxes.value = [];
    yAxes.value = [];
    selected.value = null;
  }

  function exportJsonData(): FloorplanJsonExport {
    return buildFloorplanJson({
      projectName: projectName.value,
      country: country.value,
      lotShape: lotShape.value,
      lotDimensions,
      sections: sections.value,
      walls: walls.value,
      columns: columns.value,
      structuralConfig,
    });
  }

  function importJsonData(raw: unknown): { ok: boolean; error?: string } {
    try {
      if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'El archivo no contiene un objeto JSON válido.' };
      }
      const data = raw as Partial<FloorplanJsonExport>;
      if (!data.terreno || !Array.isArray(data.secciones) || !Array.isArray(data.muros)) {
        return { ok: false, error: 'Formato incompatible: faltan terreno, secciones o muros.' };
      }
      pushHistory();

      if (data.proyecto?.nombre) {
        projectName.value = String(data.proyecto.nombre);
      }
      if (data.proyecto?.codigoPais === 'PE' || data.proyecto?.codigoPais === 'CO') {
        country.value = data.proyecto.codigoPais;
      }
      lotShape.value = data.terreno.forma || 'rectangular';
      if (data.terreno.medidas) {
        Object.assign(lotDimensions, data.terreno.medidas);
      }

      sections.value = data.secciones.map((s) => {
        const tmpl = SECTION_CATALOG.find((t) => t.typeKey === s.tipo) || SECTION_CATALOG[0];
        return {
          id: s.id || nextId('sec'),
          typeKey: s.tipo || 'custom',
          name: s.nombre || 'Sección',
          category: (s.categoria as FloorSection['category']) || 'social',
          x: Number(s.x) || 0,
          y: Number(s.y) || 0,
          width: Math.max(0.8, Number(s.anchoM) || 3),
          length: Math.max(0.8, Number(s.largoM) || 3),
          color: tmpl.color,
          stroke: tmpl.stroke,
        };
      });

      walls.value = data.muros.map((w) => ({
        id: w.id || nextId('w'),
        sectionId: w.seccionId ?? null,
        orientation: (w.orientacion as WallSegment['orientation']) || 'custom',
        label: w.etiqueta || 'Muro',
        x1: Number(w.inicio?.x) || 0,
        y1: Number(w.inicio?.y) || 0,
        x2: Number(w.fin?.x) || 0,
        y2: Number(w.fin?.y) || 0,
        thickness: Number(w.espesorM) || 0.15,
        type: (w.tipo as WallSegment['type']) || 'structural',
        opening: (w.abertura?.tipo as WallSegment['opening']) || 'none',
        openingWidth: Number(w.abertura?.anchoM) || 0.9,
        openingOffset: Number(w.abertura?.posicionRelativa) || 0.5,
      }));

      if (data.configuracionEstructural) {
        structuralConfig.maxSpan = Number(data.configuracionEstructural.luzMaximaM) || 4.5;
        structuralConfig.defaultColumnWidth =
          Number(data.configuracionEstructural.seccionColumnaDefectoM?.ancho) || 0.25;
        structuralConfig.defaultColumnDepth =
          Number(data.configuracionEstructural.seccionColumnaDefectoM?.profundidad) || 0.25;
        structuralConfig.defaultColumnShape =
          (data.configuracionEstructural.seccionColumnaDefectoM?.forma as 'square' | 'circle') ||
          'square';
        structuralConfig.snapAxisTolerance =
          Number(data.configuracionEstructural.toleranciaEjesM) || 0.3;
        structuralConfig.autoRecalculate =
          data.configuracionEstructural.recalculoAutomatico ?? true;
      }

      if (Array.isArray(data.columnas)) {
        columns.value = data.columnas.map((c, idx) => ({
          id: c.id || nextId('col'),
          code: c.codigo || `C-${String(idx + 1).padStart(2, '0')}`,
          x: Number(c.centro?.x) || 0,
          y: Number(c.centro?.y) || 0,
          width: Number(c.anchoM) || 0.25,
          depth: Number(c.profundidadM) || 0.25,
          shape: (c.forma as 'square' | 'circle') || 'square',
          origin: c.origen === 'manual' ? 'manual' : 'auto',
          locked: Boolean(c.bloqueada),
        }));
      } else {
        recalculateColumns(true);
      }

      const axes = computeStructuralAxes(columns.value, structuralConfig.snapAxisTolerance);
      xAxes.value = axes.xAxes;
      yAxes.value = axes.yAxes;
      selected.value = null;
      return { ok: true };
    } catch {
      return { ok: false, error: 'Error al procesar el archivo JSON.' };
    }
  }

  return {
    projectName,
    country,
    lotShape,
    lotDimensions,
    structuralConfig,
    sections,
    walls,
    columns,
    xAxes,
    yAxes,
    selected,
    activeTool,
    gridSnap,
    showAxes,
    showDimensions,
    showGrid,
    undoStack,
    redoStack,
    lotPolygon,
    lotBounds,
    lotEdges,
    lotArea,
    lotPerimeter,
    builtArea,
    occupancyPct,
    outOfBoundsSectionIds,
    overlappingSectionIds,
    selectedSection,
    selectedWall,
    selectedColumn,
    pushHistory,
    undo,
    redo,
    recalculateColumns,
    addSectionAt,
    updateSectionPosition,
    updateSectionGeometry,
    duplicateSection,
    deleteSection,
    restoreSectionWalls,
    updateWall,
    resizeWallLength,
    addCustomWall,
    deleteWall,
    addManualColumn,
    updateColumn,
    deleteColumn,
    clearPlan,
    exportJsonData,
    importJsonData,
  };
}
