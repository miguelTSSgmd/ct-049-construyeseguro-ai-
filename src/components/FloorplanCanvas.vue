<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Crosshair,
  Grid3x3,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  RefreshCw,
} from 'lucide-vue-next';
import type {
  CanvasTool,
  FloorSection,
  Point2D,
  SectionTemplate,
  SelectedEntity,
  StructuralAxis,
  StructuralColumn,
  WallSegment,
} from '@/src/types/floorplan';
import type { LotEdge } from '@/src/utils/lotGeometry';
import { snapValue } from '@/src/composables/useFloorplan';

const props = defineProps<{
  lotPolygon: Point2D[];
  lotBounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  lotEdges: LotEdge[];
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  xAxes: StructuralAxis[];
  yAxes: StructuralAxis[];
  selected: SelectedEntity;
  activeTool: CanvasTool;
  gridSnap: number;
  showAxes: boolean;
  showDimensions: boolean;
  showGrid: boolean;
  outOfBoundsIds: Set<string>;
  overlappingIds: Set<string>;
  draggingTemplate: SectionTemplate | null;
}>();

const emit = defineEmits<{
  (e: 'update:selected', val: SelectedEntity): void;
  (e: 'update:activeTool', val: CanvasTool): void;
  (e: 'update:gridSnap', val: number): void;
  (e: 'update:showAxes', val: boolean): void;
  (e: 'update:showDimensions', val: boolean): void;
  (e: 'update:showGrid', val: boolean): void;
  (e: 'dropTemplate', template: SectionTemplate, worldX: number, worldY: number): void;
  (e: 'moveSection', id: string, x: number, y: number, recordHistory: boolean): void;
  (
    e: 'resizeSection',
    id: string,
    patch: { x: number; y: number; width: number; length: number },
    recordHistory: boolean
  ): void;
  (e: 'resizeWallLength', wallId: string, newLength: number): void;
  (e: 'addCustomWall', x1: number, y1: number, x2: number, y2: number): void;
  (e: 'addManualColumn', x: number, y: number): void;
  (e: 'moveColumn', id: string, x: number, y: number, recordHistory: boolean): void;
  (e: 'pushHistory'): void;
  (e: 'recalculateColumns'): void;
}>();

const containerRef = ref<HTMLDivElement | null>(null);
const svgRef = ref<SVGSVGElement | null>(null);

// Viewport transform: screenPx = worldMeters * ppm + pan
const ppm = ref(36); // pixels per meter
const panX = ref(180);
const panY = ref(90);
const viewportW = ref(900);
const viewportH = ref(700);

// Inline dimension editor state
const editingDim = ref<{
  wallId: string;
  screenX: number;
  screenY: number;
  value: string;
} | null>(null);
const dimInputRef = ref<HTMLInputElement | null>(null);

// Dragging over from left sidebar
const dragGhostPos = ref<Point2D | null>(null);

// Draw custom wall state
const wallDraftStart = ref<Point2D | null>(null);
const wallDraftCursor = ref<Point2D | null>(null);

// Interaction drag state
type DragAction =
  | { kind: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | {
      kind: 'section';
      id: string;
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
      moved: boolean;
    }
  | {
      kind: 'resize';
      id: string;
      handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
      origW: number;
      origL: number;
      moved: boolean;
    }
  | {
      kind: 'column';
      id: string;
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
      moved: boolean;
    };

const dragState = ref<DragAction | null>(null);
const spacePressed = ref(false);

function screenToWorld(clientX: number, clientY: number): Point2D {
  const rect = svgRef.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: (sx - panX.value) / ppm.value,
    y: (sy - panY.value) / ppm.value,
  };
}

function worldToScreen(wx: number, wy: number): Point2D {
  return {
    x: wx * ppm.value + panX.value,
    y: wy * ppm.value + panY.value,
  };
}

function fitToLot() {
  const el = containerRef.value;
  if (!el) return;
  const w = el.clientWidth || 900;
  const h = el.clientHeight || 700;
  viewportW.value = w;
  viewportH.value = h;

  const b = props.lotBounds;
  const pad = 110;
  const scaleX = (w - pad * 2) / Math.max(4, b.width);
  const scaleY = (h - pad * 2) / Math.max(4, b.height);
  const nextPpm = Math.max(14, Math.min(64, Math.min(scaleX, scaleY)));
  ppm.value = Math.round(nextPpm);
  panX.value = Math.round((w - b.width * ppm.value) / 2 - b.minX * ppm.value);
  panY.value = Math.round((h - b.height * ppm.value) / 2 - b.minY * ppm.value);
}

function zoomBy(factor: number, centerX?: number, centerY?: number) {
  const cx = centerX ?? viewportW.value / 2;
  const cy = centerY ?? viewportH.value / 2;
  const oldPpm = ppm.value;
  const nextPpm = Math.max(12, Math.min(110, Math.round(oldPpm * factor * 10) / 10));
  if (nextPpm === oldPpm) return;
  const wx = (cx - panX.value) / oldPpm;
  const wy = (cy - panY.value) / oldPpm;
  ppm.value = nextPpm;
  panX.value = cx - wx * nextPpm;
  panY.value = cy - wy * nextPpm;
}

function onWheel(e: WheelEvent) {
  e.preventDefault();
  const rect = svgRef.value?.getBoundingClientRect();
  if (!rect) return;
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  zoomBy(factor, cx, cy);
}

const lotPolygonPoints = computed(() =>
  props.lotPolygon.map((p) => `${p.x * ppm.value},${p.y * ppm.value}`).join(' ')
);

const gridLines = computed(() => {
  const minWX = Math.floor(-panX.value / ppm.value) - 2;
  const maxWX = Math.ceil((viewportW.value - panX.value) / ppm.value) + 2;
  const minWY = Math.floor(-panY.value / ppm.value) - 2;
  const maxWY = Math.ceil((viewportH.value - panY.value) / ppm.value) + 2;

  const vMajor: number[] = [];
  const hMajor: number[] = [];
  const vMinor: number[] = [];
  const hMinor: number[] = [];

  for (let x = minWX; x <= maxWX; x++) {
    vMajor.push(x);
    if (ppm.value >= 24) {
      vMinor.push(x + 0.5);
    }
  }
  for (let y = minWY; y <= maxWY; y++) {
    hMajor.push(y);
    if (ppm.value >= 24) {
      hMinor.push(y + 0.5);
    }
  }
  return { minWX, maxWX, minWY, maxWY, vMajor, hMajor, vMinor, hMinor };
});

function wallLength(w: WallSegment): number {
  return Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
}

function wallGeometry(w: WallSegment) {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const len = Math.hypot(dx, dy) || 0.001;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const midX = (w.x1 + w.x2) / 2;
  const midY = (w.y1 + w.y2) / 2;
  // Normal unit vector
  const nx = -dy / len;
  const ny = dx / len;
  return { len, angleDeg, midX, midY, nx, ny };
}

function onCanvasMouseDown(e: MouseEvent) {
  if (editingDim.value) {
    editingDim.value = null;
  }

  // Middle click, Space+click, or Pan tool
  if (e.button === 1 || spacePressed.value || props.activeTool === 'pan') {
    e.preventDefault();
    dragState.value = {
      kind: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: panX.value,
      startPanY: panY.value,
    };
    return;
  }

  if (e.button !== 0) return;

  const world = screenToWorld(e.clientX, e.clientY);
  const step = props.gridSnap || 0.25;
  const snapped = { x: snapValue(world.x, step), y: snapValue(world.y, step) };

  if (props.activeTool === 'add-column') {
    emit('addManualColumn', snapped.x, snapped.y);
    return;
  }

  if (props.activeTool === 'draw-wall') {
    if (!wallDraftStart.value) {
      wallDraftStart.value = snapped;
      wallDraftCursor.value = snapped;
    } else {
      const endPt = snapOrthogonal(wallDraftStart.value, snapped);
      emit('addCustomWall', wallDraftStart.value.x, wallDraftStart.value.y, endPt.x, endPt.y);
      wallDraftStart.value = null;
      wallDraftCursor.value = null;
    }
    return;
  }

  // Empty canvas click clears selection
  emit('update:selected', null);
}

function snapOrthogonal(start: Point2D, pt: Point2D): Point2D {
  const dx = Math.abs(pt.x - start.x);
  const dy = Math.abs(pt.y - start.y);
  if (dx < 0.25 && dy > 0.3) return { x: start.x, y: pt.y };
  if (dy < 0.25 && dx > 0.3) return { x: pt.x, y: start.y };
  return pt;
}

function onSectionMouseDown(sec: FloorSection, e: MouseEvent) {
  if (props.activeTool !== 'select' || spacePressed.value) return;
  e.stopPropagation();
  editingDim.value = null;
  emit('update:selected', { kind: 'section', id: sec.id });
  const world = screenToWorld(e.clientX, e.clientY);
  dragState.value = {
    kind: 'section',
    id: sec.id,
    startWorldX: world.x,
    startWorldY: world.y,
    origX: sec.x,
    origY: sec.y,
    moved: false,
  };
}

function onResizeMouseDown(
  sec: FloorSection,
  handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w',
  e: MouseEvent
) {
  if (props.activeTool !== 'select') return;
  e.stopPropagation();
  const world = screenToWorld(e.clientX, e.clientY);
  dragState.value = {
    kind: 'resize',
    id: sec.id,
    handle,
    startWorldX: world.x,
    startWorldY: world.y,
    origX: sec.x,
    origY: sec.y,
    origW: sec.width,
    origL: sec.length,
    moved: false,
  };
}

function onWallMouseDown(wall: WallSegment, e: MouseEvent) {
  if (props.activeTool !== 'select' || spacePressed.value) return;
  e.stopPropagation();
  editingDim.value = null;
  emit('update:selected', { kind: 'wall', id: wall.id });
}

function onColumnMouseDown(col: StructuralColumn, e: MouseEvent) {
  if (props.activeTool !== 'select' || spacePressed.value) return;
  e.stopPropagation();
  editingDim.value = null;
  emit('update:selected', { kind: 'column', id: col.id });
  const world = screenToWorld(e.clientX, e.clientY);
  dragState.value = {
    kind: 'column',
    id: col.id,
    startWorldX: world.x,
    startWorldY: world.y,
    origX: col.x,
    origY: col.y,
    moved: false,
  };
}

function openWallDimensionEdit(wall: WallSegment, e: MouseEvent) {
  e.stopPropagation();
  const g = wallGeometry(wall);
  const screen = worldToScreen(g.midX, g.midY);
  emit('update:selected', { kind: 'wall', id: wall.id });
  editingDim.value = {
    wallId: wall.id,
    screenX: screen.x,
    screenY: screen.y,
    value: g.len.toFixed(2),
  };
  setTimeout(() => {
    dimInputRef.value?.focus();
    dimInputRef.value?.select();
  }, 15);
}

function commitDimensionEdit() {
  if (!editingDim.value) return;
  const val = parseFloat(editingDim.value.value);
  if (!Number.isNaN(val) && val >= 0.6) {
    emit('resizeWallLength', editingDim.value.wallId, val);
  }
  editingDim.value = null;
}

function onWindowMouseMove(e: MouseEvent) {
  if (props.activeTool === 'draw-wall' && wallDraftStart.value) {
    const world = screenToWorld(e.clientX, e.clientY);
    const step = props.gridSnap || 0.25;
    const snapped = { x: snapValue(world.x, step), y: snapValue(world.y, step) };
    wallDraftCursor.value = snapOrthogonal(wallDraftStart.value, snapped);
  }

  const d = dragState.value;
  if (!d) return;

  if (d.kind === 'pan') {
    panX.value = d.startPanX + (e.clientX - d.startClientX);
    panY.value = d.startPanY + (e.clientY - d.startClientY);
    return;
  }

  const world = screenToWorld(e.clientX, e.clientY);
  const dx = world.x - d.startWorldX;
  const dy = world.y - d.startWorldY;
  const step = props.gridSnap || 0.05;

  if (d.kind === 'section') {
    if (!d.moved && Math.hypot(dx, dy) > 0.04) {
      d.moved = true;
      emit('pushHistory');
    }
    if (d.moved) {
      const nextX = snapValue(d.origX + dx, step);
      const nextY = snapValue(d.origY + dy, step);
      emit('moveSection', d.id, nextX, nextY, false);
    }
    return;
  }

  if (d.kind === 'resize') {
    if (!d.moved && Math.hypot(dx, dy) > 0.03) {
      d.moved = true;
      emit('pushHistory');
    }
    if (!d.moved) return;

    let nx = d.origX;
    let ny = d.origY;
    let nw = d.origW;
    let nl = d.origL;
    const minSize = 1.0;

    if (d.handle.includes('e')) {
      nw = Math.max(minSize, snapValue(d.origW + dx, step));
    }
    if (d.handle.includes('s')) {
      nl = Math.max(minSize, snapValue(d.origL + dy, step));
    }
    if (d.handle.includes('w')) {
      const right = d.origX + d.origW;
      const candX = snapValue(d.origX + dx, step);
      nx = Math.min(right - minSize, candX);
      nw = right - nx;
    }
    if (d.handle.includes('n')) {
      const bottom = d.origY + d.origL;
      const candY = snapValue(d.origY + dy, step);
      ny = Math.min(bottom - minSize, candY);
      nl = bottom - ny;
    }

    emit('resizeSection', d.id, { x: nx, y: ny, width: nw, length: nl }, false);
    return;
  }

  if (d.kind === 'column') {
    if (!d.moved && Math.hypot(dx, dy) > 0.03) {
      d.moved = true;
      emit('pushHistory');
    }
    if (d.moved) {
      const nextX = snapValue(d.origX + dx, step);
      const nextY = snapValue(d.origY + dy, step);
      emit('moveColumn', d.id, nextX, nextY, false);
    }
  }
}

function onWindowMouseUp() {
  dragState.value = null;
}

// Drag and Drop from Sidebar
function onDragOver(e: DragEvent) {
  e.preventDefault();
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy';
  }
  const world = screenToWorld(e.clientX, e.clientY);
  const step = props.gridSnap || 0.25;
  dragGhostPos.value = {
    x: snapValue(world.x, step),
    y: snapValue(world.y, step),
  };
}

function onDragLeave() {
  dragGhostPos.value = null;
}

function onDrop(e: DragEvent) {
  e.preventDefault();
  dragGhostPos.value = null;
  let tmpl: SectionTemplate | null = props.draggingTemplate;
  const raw = e.dataTransfer?.getData('application/json');
  if (raw) {
    try {
      tmpl = JSON.parse(raw) as SectionTemplate;
    } catch {
      // fallback to prop
    }
  }
  if (!tmpl) return;
  const world = screenToWorld(e.clientX, e.clientY);
  emit('dropTemplate', tmpl, world.x, world.y);
}

function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
    spacePressed.value = true;
  }
  if (e.key === 'Escape') {
    wallDraftStart.value = null;
    wallDraftCursor.value = null;
    editingDim.value = null;
    if (props.activeTool !== 'select') {
      emit('update:activeTool', 'select');
    }
  }
}

function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') {
    spacePressed.value = false;
  }
}

function handleResize() {
  if (!containerRef.value) return;
  viewportW.value = containerRef.value.clientWidth;
  viewportH.value = containerRef.value.clientHeight;
}

onMounted(() => {
  fitToLot();
  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('mouseup', onWindowMouseUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('mousemove', onWindowMouseMove);
  window.removeEventListener('mouseup', onWindowMouseUp);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('resize', handleResize);
});

watch(
  () => props.lotBounds,
  () => {
    // Keep view accessible if user radically changes lot size
  }
);

defineExpose({ fitToLot });

const cursorClass = computed(() => {
  if (spacePressed.value || props.activeTool === 'pan' || dragState.value?.kind === 'pan') {
    return 'cursor-grab active:cursor-grabbing';
  }
  if (props.activeTool === 'draw-wall' || props.activeTool === 'add-column') {
    return 'cursor-crosshair';
  }
  return 'cursor-default';
});

function isSelectedSection(id: string) {
  return props.selected?.kind === 'section' && props.selected.id === id;
}

function isSelectedWall(id: string) {
  return props.selected?.kind === 'wall' && props.selected.id === id;
}

function isSelectedColumn(id: string) {
  return props.selected?.kind === 'column' && props.selected.id === id;
}

const snapOptions = [
  { val: 0.25, label: '0.25 m' },
  { val: 0.5, label: '0.50 m' },
  { val: 0.1, label: '0.10 m' },
  { val: 0, label: 'Libre' },
];
</script>

<template>
  <div
    ref="containerRef"
    class="relative flex-1 h-full bg-slate-100 overflow-hidden select-none"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- Interactive SVG CAD Canvas -->
    <svg
      ref="svgRef"
      class="w-full h-full block"
      :class="cursorClass"
      @mousedown="onCanvasMouseDown"
      @wheel="onWheel"
    >
      <defs>
        <pattern id="colHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#334155" stroke-width="1.5" />
        </pattern>
      </defs>

      <g :transform="`translate(${panX}, ${panY})`">
        <!-- 1. Minor & Major Grid -->
        <g v-if="showGrid">
          <line
            v-for="x in gridLines.vMinor"
            :key="`vmin-${x}`"
            :x1="x * ppm"
            :y1="gridLines.minWY * ppm"
            :x2="x * ppm"
            :y2="gridLines.maxWY * ppm"
            stroke="#E2E8F0"
            stroke-width="0.6"
          />
          <line
            v-for="y in gridLines.hMinor"
            :key="`hmin-${y}`"
            :x1="gridLines.minWX * ppm"
            :y1="y * ppm"
            :x2="gridLines.maxWX * ppm"
            :y2="y * ppm"
            stroke="#E2E8F0"
            stroke-width="0.6"
          />
          <line
            v-for="x in gridLines.vMajor"
            :key="`vmaj-${x}`"
            :x1="x * ppm"
            :y1="gridLines.minWY * ppm"
            :x2="x * ppm"
            :y2="gridLines.maxWY * ppm"
            stroke="#CBD5E1"
            stroke-width="0.9"
          />
          <line
            v-for="y in gridLines.hMajor"
            :key="`hmaj-${y}`"
            :x1="gridLines.minWX * ppm"
            :y1="y * ppm"
            :x2="gridLines.maxWX * ppm"
            :y2="y * ppm"
            stroke="#CBD5E1"
            stroke-width="0.9"
          />
        </g>

        <!-- 2. Lot Polygon (Terreno) -->
        <polygon
          :points="lotPolygonPoints"
          fill="#FFFFFF"
          fill-opacity="0.92"
          stroke="#0F172A"
          stroke-width="2"
          stroke-dasharray="8 4"
        />

        <!-- Lot Dimension Callouts -->
        <g v-if="showDimensions">
          <g v-for="(edge, idx) in lotEdges" :key="`lot-edge-${idx}`">
            <line
              :x1="(edge.x1 + edge.normalX * 0.65) * ppm"
              :y1="(edge.y1 + edge.normalY * 0.65) * ppm"
              :x2="(edge.x2 + edge.normalX * 0.65) * ppm"
              :y2="(edge.y2 + edge.normalY * 0.65) * ppm"
              stroke="#64748B"
              stroke-width="1"
            />
            <rect
              :x="(edge.midX + edge.normalX * 0.65) * ppm - 26"
              :y="(edge.midY + edge.normalY * 0.65) * ppm - 9"
              width="52"
              height="18"
              rx="3"
              fill="#F8FAFC"
              stroke="#CBD5E1"
              stroke-width="0.8"
            />
            <text
              :x="(edge.midX + edge.normalX * 0.65) * ppm"
              :y="(edge.midY + edge.normalY * 0.65) * ppm + 3.5"
              text-anchor="middle"
              class="fill-slate-700 text-[10px] font-mono-num font-medium"
            >
              {{ edge.length.toFixed(2) }}m
            </text>
          </g>
        </g>

        <!-- 3. Structural Axis Lines (Ejes Estructurales) -->
        <g v-if="showAxes">
          <g v-for="ax in xAxes" :key="`ax-x-${ax.label}`">
            <line
              :x1="ax.position * ppm"
              :y1="(lotBounds.minY - 1.35) * ppm"
              :x2="ax.position * ppm"
              :y2="(lotBounds.maxY + 0.85) * ppm"
              stroke="#94A3B8"
              stroke-width="0.9"
              stroke-dasharray="5 5"
            />
            <circle
              :cx="ax.position * ppm"
              :cy="(lotBounds.minY - 1.55) * ppm"
              r="11"
              fill="#FFFFFF"
              stroke="#475569"
              stroke-width="1.2"
            />
            <text
              :x="ax.position * ppm"
              :y="(lotBounds.minY - 1.55) * ppm + 3.5"
              text-anchor="middle"
              class="fill-slate-800 text-[10px] font-mono-num font-semibold"
            >
              {{ ax.label }}
            </text>
          </g>
          <g v-for="ay in yAxes" :key="`ax-y-${ay.label}`">
            <line
              :x1="(lotBounds.minX - 1.35) * ppm"
              :y1="ay.position * ppm"
              :x2="(lotBounds.maxX + 0.85) * ppm"
              :y2="ay.position * ppm"
              stroke="#94A3B8"
              stroke-width="0.9"
              stroke-dasharray="5 5"
            />
            <circle
              :cx="(lotBounds.minX - 1.55) * ppm"
              :cy="ay.position * ppm"
              r="11"
              fill="#FFFFFF"
              stroke="#475569"
              stroke-width="1.2"
            />
            <text
              :x="(lotBounds.minX - 1.55) * ppm"
              :y="ay.position * ppm + 3.5"
              text-anchor="middle"
              class="fill-slate-800 text-[10px] font-mono-num font-semibold"
            >
              {{ ay.label }}
            </text>
          </g>
        </g>

        <!-- 4. Sections (Secciones de la vivienda) -->
        <g v-for="sec in sections" :key="sec.id">
          <rect
            :x="sec.x * ppm"
            :y="sec.y * ppm"
            :width="sec.width * ppm"
            :height="sec.length * ppm"
            :fill="sec.color"
            :fill-opacity="isSelectedSection(sec.id) ? 0.9 : 0.72"
            :stroke="
              outOfBoundsIds.has(sec.id)
                ? '#DC2626'
                : overlappingIds.has(sec.id)
                  ? '#D97706'
                  : isSelectedSection(sec.id)
                    ? '#2563EB'
                    : sec.stroke
            "
            :stroke-width="isSelectedSection(sec.id) ? 2 : 1"
            class="cursor-move"
            @mousedown="onSectionMouseDown(sec, $event)"
          />

          <!-- Room Name & Area Label -->
          <text
            :x="(sec.x + sec.width / 2) * ppm"
            :y="(sec.y + sec.length / 2) * ppm - 4"
            text-anchor="middle"
            class="pointer-events-none fill-slate-900 font-semibold text-[11px]"
          >
            {{ sec.name }}
          </text>
          <text
            :x="(sec.x + sec.width / 2) * ppm"
            :y="(sec.y + sec.length / 2) * ppm + 11"
            text-anchor="middle"
            class="pointer-events-none fill-slate-600 font-mono-num text-[10px]"
          >
            {{ (sec.width * sec.length).toFixed(2) }} m²
          </text>

          <!-- Boundary/Overlap inline label (never hue-only) -->
          <text
            v-if="outOfBoundsIds.has(sec.id)"
            :x="(sec.x + sec.width / 2) * ppm"
            :y="(sec.y + sec.length / 2) * ppm + 24"
            text-anchor="middle"
            class="pointer-events-none fill-red-700 font-medium text-[9px]"
          >
            Fuera de terreno
          </text>
          <text
            v-else-if="overlappingIds.has(sec.id)"
            :x="(sec.x + sec.width / 2) * ppm"
            :y="(sec.y + sec.length / 2) * ppm + 24"
            text-anchor="middle"
            class="pointer-events-none fill-amber-700 font-medium text-[9px]"
          >
            Superposición
          </text>
        </g>

        <!-- 5. Walls (Muros con espesor real, puertas y ventanas) -->
        <g v-for="w in walls" :key="w.id">
          <g
            :transform="`translate(${w.x1 * ppm}, ${w.y1 * ppm}) rotate(${wallGeometry(w).angleDeg})`"
            class="cursor-pointer"
            @mousedown="onWallMouseDown(w, $event)"
          >
            <!-- Hitbox invisible más ancho para facilitar clic -->
            <rect
              x="0"
              :y="-Math.max(8, (w.thickness * ppm) / 2 + 4)"
              :width="wallGeometry(w).len * ppm"
              :height="Math.max(16, w.thickness * ppm + 8)"
              fill="transparent"
            />
            <!-- Cuerpo del muro -->
            <rect
              x="0"
              :y="-(w.thickness * ppm) / 2"
              :width="wallGeometry(w).len * ppm"
              :height="Math.max(3, w.thickness * ppm)"
              :fill="
                isSelectedWall(w.id)
                  ? '#2563EB'
                  : w.type === 'partition'
                    ? '#64748B'
                    : '#1E293B'
              "
              :stroke="isSelectedWall(w.id) ? '#1D4ED8' : '#0F172A'"
              stroke-width="0.6"
            />

            <!-- Abertura: Puerta -->
            <g
              v-if="w.opening === 'door' && wallGeometry(w).len > w.openingWidth + 0.15"
              :transform="`translate(${wallGeometry(w).len * ppm * w.openingOffset - (w.openingWidth * ppm) / 2}, 0)`"
            >
              <rect
                x="0"
                :y="-(w.thickness * ppm) / 2 - 1"
                :width="w.openingWidth * ppm"
                :height="Math.max(5, w.thickness * ppm + 2)"
                fill="#FFFFFF"
              />
              <!-- Hoja y arco de puerta -->
              <line
                x1="0"
                y1="0"
                x2="0"
                :y2="w.openingWidth * ppm"
                stroke="#2563EB"
                stroke-width="1.5"
              />
              <path
                :d="`M 0 ${w.openingWidth * ppm} A ${w.openingWidth * ppm} ${w.openingWidth * ppm} 0 0 0 ${w.openingWidth * ppm} 0`"
                fill="none"
                stroke="#3B82F6"
                stroke-width="1"
                stroke-dasharray="3 2"
              />
            </g>

            <!-- Abertura: Ventana -->
            <g
              v-if="w.opening === 'window' && wallGeometry(w).len > w.openingWidth + 0.15"
              :transform="`translate(${wallGeometry(w).len * ppm * w.openingOffset - (w.openingWidth * ppm) / 2}, 0)`"
            >
              <rect
                x="0"
                :y="-(w.thickness * ppm) / 2"
                :width="w.openingWidth * ppm"
                :height="Math.max(3, w.thickness * ppm)"
                fill="#E0F2FE"
                stroke="#0284C7"
                stroke-width="1"
              />
              <line
                x1="0"
                y1="0"
                :x2="w.openingWidth * ppm"
                y2="0"
                stroke="#0284C7"
                stroke-width="1.1"
              />
            </g>
          </g>

          <!-- Cota editable del muro -->
          <g
            v-if="
              showDimensions &&
              (isSelectedWall(w.id) ||
                (selected?.kind === 'section' && w.sectionId === selected.id))
            "
            class="cursor-pointer"
            @mousedown.stop="openWallDimensionEdit(w, $event)"
          >
            <rect
              :x="wallGeometry(w).midX * ppm + wallGeometry(w).nx * 16 - 24"
              :y="wallGeometry(w).midY * ppm + wallGeometry(w).ny * 16 - 9"
              width="48"
              height="18"
              rx="3"
              :fill="isSelectedWall(w.id) ? '#1D4ED8' : '#FFFFFF'"
              :stroke="isSelectedWall(w.id) ? '#1D4ED8' : '#3B82F6'"
              stroke-width="1"
            />
            <text
              :x="wallGeometry(w).midX * ppm + wallGeometry(w).nx * 16"
              :y="wallGeometry(w).midY * ppm + wallGeometry(w).ny * 16 + 3.5"
              text-anchor="middle"
              :class="[
                'text-[10px] font-mono-num font-semibold',
                isSelectedWall(w.id) ? 'fill-white' : 'fill-blue-700',
              ]"
            >
              {{ wallLength(w).toFixed(2) }}m
            </text>
          </g>
        </g>

        <!-- 6. Resize Handles for Selected Section -->
        <g v-if="selected?.kind === 'section'">
          <template v-for="sec in sections" :key="`handles-${sec.id}`">
            <g v-if="sec.id === selected.id">
              <!-- Corners -->
              <rect
                v-for="h in [
                  { key: 'nw' as const, x: sec.x, y: sec.y, cur: 'nwse-resize' },
                  { key: 'ne' as const, x: sec.x + sec.width, y: sec.y, cur: 'nesw-resize' },
                  { key: 'sw' as const, x: sec.x, y: sec.y + sec.length, cur: 'nesw-resize' },
                  { key: 'se' as const, x: sec.x + sec.width, y: sec.y + sec.length, cur: 'nwse-resize' },
                  { key: 'n' as const, x: sec.x + sec.width / 2, y: sec.y, cur: 'ns-resize' },
                  { key: 's' as const, x: sec.x + sec.width / 2, y: sec.y + sec.length, cur: 'ns-resize' },
                  { key: 'w' as const, x: sec.x, y: sec.y + sec.length / 2, cur: 'ew-resize' },
                  { key: 'e' as const, x: sec.x + sec.width, y: sec.y + sec.length / 2, cur: 'ew-resize' },
                ]"
                :key="h.key"
                :x="h.x * ppm - 4.5"
                :y="h.y * ppm - 4.5"
                width="9"
                height="9"
                rx="1.5"
                fill="#FFFFFF"
                stroke="#2563EB"
                stroke-width="1.8"
                :style="{ cursor: h.cur }"
                @mousedown="onResizeMouseDown(sec, h.key, $event)"
              />
            </g>
          </template>
        </g>

        <!-- 7. Structural Columns (Columnas Estructurales) -->
        <g v-for="col in columns" :key="col.id" class="cursor-pointer" @mousedown="onColumnMouseDown(col, $event)">
          <template v-if="col.shape === 'circle'">
            <circle
              :cx="col.x * ppm"
              :cy="col.y * ppm"
              :r="Math.max(6, (Math.max(col.width, col.depth) * ppm) / 2)"
              :fill="isSelectedColumn(col.id) ? '#2563EB' : '#0F172A'"
              stroke="#FFFFFF"
              stroke-width="1.2"
            />
          </template>
          <template v-else>
            <rect
              :x="col.x * ppm - Math.max(10, col.width * ppm) / 2"
              :y="col.y * ppm - Math.max(10, col.depth * ppm) / 2"
              :width="Math.max(10, col.width * ppm)"
              :height="Math.max(10, col.depth * ppm)"
              :fill="isSelectedColumn(col.id) ? '#2563EB' : '#0F172A'"
              stroke="#FFFFFF"
              stroke-width="1.2"
            />
          </template>

          <!-- Indicador de columna fijada o manual -->
          <circle
            v-if="col.locked || col.origin === 'manual'"
            :cx="col.x * ppm"
            :cy="col.y * ppm"
            :r="Math.max(9, (Math.max(col.width, col.depth) * ppm) / 2 + 3.5)"
            fill="none"
            :stroke="col.origin === 'manual' ? '#0D9488' : '#2563EB'"
            stroke-width="1.2"
            stroke-dasharray="2 2"
          />

          <!-- Código de columna cuando está seleccionada o zoom >= 32 -->
          <text
            v-if="isSelectedColumn(col.id) || ppm >= 34"
            :x="col.x * ppm + Math.max(8, (col.width * ppm) / 2 + 4)"
            :y="col.y * ppm - Math.max(6, (col.depth * ppm) / 2 + 2)"
            class="pointer-events-none text-[9px] font-mono-num font-semibold"
            :class="isSelectedColumn(col.id) ? 'fill-blue-700' : 'fill-slate-700'"
          >
            {{ col.code }}
          </text>
        </g>

        <!-- 8. Ghost preview when dragging section from sidebar -->
        <g v-if="dragGhostPos && draggingTemplate" class="pointer-events-none">
          <rect
            :x="(dragGhostPos.x - draggingTemplate.defaultWidth / 2) * ppm"
            :y="(dragGhostPos.y - draggingTemplate.defaultLength / 2) * ppm"
            :width="draggingTemplate.defaultWidth * ppm"
            :height="draggingTemplate.defaultLength * ppm"
            :fill="draggingTemplate.color"
            fill-opacity="0.65"
            stroke="#2563EB"
            stroke-width="1.8"
            stroke-dasharray="6 4"
          />
          <text
            :x="dragGhostPos.x * ppm"
            :y="dragGhostPos.y * ppm"
            text-anchor="middle"
            class="fill-blue-700 text-xs font-semibold"
          >
            {{ draggingTemplate.name }}
          </text>
        </g>

        <!-- 9. Draft line when drawing a custom wall -->
        <g v-if="activeTool === 'draw-wall' && wallDraftStart && wallDraftCursor" class="pointer-events-none">
          <line
            :x1="wallDraftStart.x * ppm"
            :y1="wallDraftStart.y * ppm"
            :x2="wallDraftCursor.x * ppm"
            :y2="wallDraftCursor.y * ppm"
            stroke="#2563EB"
            stroke-width="4"
            stroke-dasharray="5 3"
          />
          <circle :cx="wallDraftStart.x * ppm" :cy="wallDraftStart.y * ppm" r="4" fill="#2563EB" />
          <text
            :x="((wallDraftStart.x + wallDraftCursor.x) / 2) * ppm"
            :y="((wallDraftStart.y + wallDraftCursor.y) / 2) * ppm - 10"
            text-anchor="middle"
            class="fill-blue-700 text-xs font-mono-num font-semibold"
          >
            {{ Math.hypot(wallDraftCursor.x - wallDraftStart.x, wallDraftCursor.y - wallDraftStart.y).toFixed(2) }} m
          </text>
        </g>
      </g>
    </svg>

    <!-- Inline Wall Length Popover Input -->
    <div
      v-if="editingDim"
      class="absolute z-20 -translate-x-1/2 -translate-y-1/2 bg-white border border-blue-500 rounded-md shadow-md p-1.5 flex items-center gap-1.5"
      :style="{ left: `${editingDim.screenX}px`, top: `${editingDim.screenY}px` }"
      @mousedown.stop
    >
      <input
        ref="dimInputRef"
        v-model="editingDim.value"
        type="number"
        min="0.6"
        max="80"
        step="0.05"
        class="w-20 px-2 py-1 text-xs font-mono-num border border-slate-200 rounded focus:outline-none focus:border-blue-600"
        @keydown.enter="commitDimensionEdit"
        @keydown.esc="editingDim = null"
      />
      <span class="text-[11px] text-slate-500">m</span>
      <button
        type="button"
        @click="commitDimensionEdit"
        class="px-2 py-1 text-[11px] font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
      >
        OK
      </button>
    </div>

    <!-- Active Tool Hint Banner (only when drawing wall / adding column) -->
    <div
      v-if="activeTool === 'draw-wall' || activeTool === 'add-column'"
      class="absolute top-3 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs px-3.5 py-1.5 rounded-md shadow-sm flex items-center gap-3"
    >
      <span v-if="activeTool === 'draw-wall'">
        {{ wallDraftStart ? 'Haz clic en el punto final del muro (Esc para cancelar)' : 'Haz clic en el punto inicial para trazar un muro' }}
      </span>
      <span v-else>
        Haz clic en el plano para colocar una columna manual (Esc para salir)
      </span>
      <button
        type="button"
        @click="
          wallDraftStart = null;
          wallDraftCursor = null;
          emit('update:activeTool', 'select');
        "
        class="text-slate-300 hover:text-white underline text-[11px]"
      >
        Volver
      </button>
    </div>

    <!-- Floating Bottom CAD Toolbar -->
    <div
      class="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
    >
      <!-- Left: Tools & Snap -->
      <div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1 shadow-xs pointer-events-auto">
        <button
          type="button"
          title="Seleccionar y mover"
          @click="emit('update:activeTool', 'select')"
          :class="[
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            activeTool === 'select'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          ]"
        >
          <MousePointer2 class="w-3.5 h-3.5" />
          <span>Seleccionar</span>
        </button>
        <button
          type="button"
          title="Mover lienzo (o mantén Espacio)"
          @click="emit('update:activeTool', 'pan')"
          :class="[
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            activeTool === 'pan'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          ]"
        >
          <Hand class="w-3.5 h-3.5" />
          <span>Encuadre</span>
        </button>
        <button
          type="button"
          title="Trazar muro adicional"
          @click="emit('update:activeTool', 'draw-wall')"
          :class="[
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            activeTool === 'draw-wall'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          ]"
        >
          <PenLine class="w-3.5 h-3.5" />
          <span>Muro</span>
        </button>
        <button
          type="button"
          title="Colocar columna manual"
          @click="emit('update:activeTool', 'add-column')"
          :class="[
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            activeTool === 'add-column'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          ]"
        >
          <Crosshair class="w-3.5 h-3.5" />
          <span>Columna</span>
        </button>

        <div class="w-px h-5 bg-slate-200 mx-0.5" />

        <label class="flex items-center gap-1.5 px-2 text-xs text-slate-600">
          <Grid3x3 class="w-3.5 h-3.5 text-slate-400" />
          <select
            :value="gridSnap"
            @change="emit('update:gridSnap', parseFloat(($event.target as HTMLSelectElement).value))"
            class="bg-transparent text-xs font-mono-num text-slate-800 focus:outline-none cursor-pointer"
          >
            <option v-for="s in snapOptions" :key="s.val" :value="s.val">{{ s.label }}</option>
          </select>
        </label>
      </div>

      <!-- Right: Layer Toggles, Recalc & Zoom -->
      <div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1 shadow-xs pointer-events-auto">
        <button
          type="button"
          @click="emit('update:showGrid', !showGrid)"
          :class="[
            'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            showGrid ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900',
          ]"
        >
          Rejilla
        </button>
        <button
          type="button"
          @click="emit('update:showAxes', !showAxes)"
          :class="[
            'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            showAxes ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900',
          ]"
        >
          Ejes
        </button>
        <button
          type="button"
          @click="emit('update:showDimensions', !showDimensions)"
          :class="[
            'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
            showDimensions ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900',
          ]"
        >
          Cotas
        </button>

        <div class="w-px h-5 bg-slate-200 mx-0.5" />

        <button
          type="button"
          title="Recalcular columnas automáticas"
          @click="emit('recalculateColumns')"
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap"
        >
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Recalcular columnas</span>
        </button>

        <div class="w-px h-5 bg-slate-200 mx-0.5" />

        <button
          type="button"
          title="Alejar"
          @click="zoomBy(0.85)"
          class="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
        >
          <Minus class="w-3.5 h-3.5" />
        </button>
        <span class="text-xs font-mono-num text-slate-700 w-11 text-center">
          {{ Math.round((ppm / 36) * 100) }}%
        </span>
        <button
          type="button"
          title="Acercar"
          @click="zoomBy(1.18)"
          class="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
        >
          <Plus class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Encuadrar terreno"
          @click="fitToLot"
          class="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
        >
          <Maximize2 class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
