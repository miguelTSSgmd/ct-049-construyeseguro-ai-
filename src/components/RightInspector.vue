<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Copy, Lock, RotateCcw, Trash2, Unlock } from 'lucide-vue-next';
import type {
  ColumnShape,
  FloorSection,
  SelectedEntity,
  StructuralColumn,
  StructuralConfig,
  WallOpening,
  WallSegment,
  WallType,
} from '@/src/types/floorplan';

const props = defineProps<{
  projectName: string;
  lotArea: number;
  builtArea: number;
  occupancyPct: number;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  structuralConfig: StructuralConfig;
  selected: SelectedEntity;
  selectedSection: FloorSection | null;
  selectedWall: WallSegment | null;
  selectedColumn: StructuralColumn | null;
  outOfBoundsIds: Set<string>;
  overlappingIds: Set<string>;
}>();

const emit = defineEmits<{
  (e: 'update:projectName', val: string): void;
  (e: 'update:selected', val: SelectedEntity): void;
  (
    e: 'updateSectionGeometry',
    id: string,
    patch: Partial<Pick<FloorSection, 'x' | 'y' | 'width' | 'length' | 'name'>>
  ): void;
  (e: 'duplicateSection', id: string): void;
  (e: 'deleteSection', id: string): void;
  (e: 'restoreSectionWalls', sectionId: string): void;
  (
    e: 'updateWall',
    id: string,
    patch: Partial<
      Pick<WallSegment, 'label' | 'thickness' | 'type' | 'opening' | 'openingWidth' | 'openingOffset'>
    >
  ): void;
  (e: 'resizeWallLength', id: string, length: number, anchor: 'start' | 'center' | 'end'): void;
  (e: 'deleteWall', id: string): void;
  (
    e: 'updateColumn',
    id: string,
    patch: Partial<Pick<StructuralColumn, 'x' | 'y' | 'width' | 'depth' | 'shape' | 'locked'>>
  ): void;
  (e: 'deleteColumn', id: string): void;
  (e: 'updateStructuralConfig', patch: Partial<StructuralConfig>): void;
  (e: 'recalculateColumns'): void;
}>();

const wallAnchor = ref<'start' | 'center' | 'end'>('start');
const wallLengthDraft = ref<number>(0);

watch(
  () => props.selectedWall,
  (w) => {
    if (w) {
      wallLengthDraft.value = Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * 100) / 100;
    }
  },
  { immediate: true, deep: true }
);

const sectionWalls = computed(() => {
  if (!props.selectedSection) return [];
  return props.walls.filter((w) => w.sectionId === props.selectedSection?.id);
});

const autoCount = computed(() => props.columns.filter((c) => c.origin === 'auto').length);
const manualCount = computed(() => props.columns.filter((c) => c.origin === 'manual').length);

function wallLen(w: WallSegment): number {
  return Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * 100) / 100;
}

function orientationLabel(o: WallSegment['orientation']): string {
  switch (o) {
    case 'north':
      return 'Norte';
    case 'south':
      return 'Sur';
    case 'east':
      return 'Este';
    case 'west':
      return 'Oeste';
    default:
      return 'Libre';
  }
}

function onSectionNum(key: 'x' | 'y' | 'width' | 'length', e: Event) {
  if (!props.selectedSection) return;
  const val = parseFloat((e.target as HTMLInputElement).value);
  if (!Number.isNaN(val)) {
    emit('updateSectionGeometry', props.selectedSection.id, { [key]: val });
  }
}

function applyWallLength() {
  if (!props.selectedWall) return;
  if (!Number.isNaN(wallLengthDraft.value) && wallLengthDraft.value >= 0.6) {
    emit('resizeWallLength', props.selectedWall.id, wallLengthDraft.value, wallAnchor.value);
  }
}

function onInlineSectionWallLength(w: WallSegment, e: Event) {
  const val = parseFloat((e.target as HTMLInputElement).value);
  if (!Number.isNaN(val) && val >= 0.6) {
    emit('resizeWallLength', w.id, val, 'start');
  }
}

function onInlineSectionWallThicknessCm(w: WallSegment, e: Event) {
  const cm = parseFloat((e.target as HTMLInputElement).value);
  if (!Number.isNaN(cm) && cm >= 5 && cm <= 80) {
    emit('updateWall', w.id, { thickness: Math.round(cm) / 100 });
  }
}
</script>

<template>
  <aside class="w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col h-full overflow-y-auto">
    <!-- 1. Inspector de Sección Seleccionada -->
    <div v-if="selectedSection" class="p-4 space-y-5">
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <span class="text-[11px] text-slate-500">Sección seleccionada</span>
          <h2 class="text-sm font-semibold text-slate-900">{{ selectedSection.name }}</h2>
        </div>
        <button
          type="button"
          @click="emit('update:selected', null)"
          class="text-xs text-slate-500 hover:text-slate-900"
        >
          Cerrar
        </button>
      </div>

      <!-- Nombre y medidas -->
      <div class="space-y-3">
        <label class="block">
          <span class="block text-[11px] text-slate-500 mb-1">Nombre del ambiente</span>
          <input
            type="text"
            :value="selectedSection.name"
            @input="
              emit('updateSectionGeometry', selectedSection.id, {
                name: ($event.target as HTMLInputElement).value,
              })
            "
            class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>

        <div class="grid grid-cols-2 gap-2.5">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Ancho (m)</span>
            <input
              type="number"
              min="0.8"
              max="50"
              step="0.25"
              :value="selectedSection.width"
              @change="onSectionNum('width', $event)"
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Largo (m)</span>
            <input
              type="number"
              min="0.8"
              max="50"
              step="0.25"
              :value="selectedSection.length"
              @change="onSectionNum('length', $event)"
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Posición X (m)</span>
            <input
              type="number"
              step="0.25"
              :value="selectedSection.x"
              @change="onSectionNum('x', $event)"
              class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Posición Y (m)</span>
            <input
              type="number"
              step="0.25"
              :value="selectedSection.y"
              @change="onSectionNum('y', $event)"
              class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        <div class="flex items-center justify-between text-xs pt-1">
          <span class="text-slate-500">Área de sección</span>
          <span class="font-mono-num font-semibold text-slate-900">
            {{ (selectedSection.width * selectedSection.length).toFixed(2) }} m²
          </span>
        </div>
      </div>

      <!-- Muros editables de la sección -->
      <div class="pt-3 border-t border-slate-100 space-y-2.5">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold text-slate-900">Muros de la sección</h3>
          <button
            v-if="sectionWalls.length < 4"
            type="button"
            @click="emit('restoreSectionWalls', selectedSection.id)"
            class="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700"
          >
            <RotateCcw class="w-3 h-3" />
            Restaurar 4 muros
          </button>
        </div>

        <div class="space-y-2">
          <div
            v-for="w in sectionWalls"
            :key="w.id"
            class="p-2 rounded-md border border-slate-200 bg-slate-50/70 space-y-1.5"
          >
            <div class="flex items-center justify-between">
              <button
                type="button"
                @click="emit('update:selected', { kind: 'wall', id: w.id })"
                class="text-xs font-medium text-slate-800 hover:text-blue-600"
              >
                Muro {{ orientationLabel(w.orientation) }}
              </button>
              <button
                type="button"
                @click="emit('update:selected', { kind: 'wall', id: w.id })"
                class="text-[11px] text-blue-600 hover:underline"
              >
                Editar abertura
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <label class="block">
                <span class="block text-[10px] text-slate-500">Largo (m)</span>
                <input
                  type="number"
                  min="0.6"
                  max="50"
                  step="0.05"
                  :value="wallLen(w)"
                  @change="onInlineSectionWallLength(w, $event)"
                  class="w-full px-2 py-1 text-xs font-mono-num bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </label>
              <label class="block">
                <span class="block text-[10px] text-slate-500">Espesor (cm)</span>
                <input
                  type="number"
                  min="5"
                  max="80"
                  step="5"
                  :value="Math.round(w.thickness * 100)"
                  @change="onInlineSectionWallThicknessCm(w, $event)"
                  class="w-full px-2 py-1 text-xs font-mono-num bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Acciones de sección -->
      <div class="pt-3 border-t border-slate-100 flex items-center gap-2">
        <button
          type="button"
          @click="emit('duplicateSection', selectedSection.id)"
          class="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
        >
          <Copy class="w-3.5 h-3.5" />
          Duplicar
        </button>
        <button
          type="button"
          @click="emit('deleteSection', selectedSection.id)"
          class="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-red-200 rounded-md text-red-700 hover:bg-red-50"
        >
          <Trash2 class="w-3.5 h-3.5" />
          Eliminar
        </button>
      </div>
    </div>

    <!-- 2. Inspector de Muro Seleccionado -->
    <div v-else-if="selectedWall" class="p-4 space-y-5">
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <span class="text-[11px] text-slate-500">Muro seleccionado</span>
          <h2 class="text-sm font-semibold text-slate-900">{{ selectedWall.label }}</h2>
        </div>
        <button
          type="button"
          @click="emit('update:selected', null)"
          class="text-xs text-slate-500 hover:text-slate-900"
        >
          Cerrar
        </button>
      </div>

      <!-- Longitud editable -->
      <div class="space-y-2.5">
        <label class="block">
          <span class="block text-[11px] text-slate-500 mb-1">Longitud del muro (m)</span>
          <div class="flex items-center gap-2">
            <input
              v-model.number="wallLengthDraft"
              type="number"
              min="0.6"
              max="80"
              step="0.05"
              @keydown.enter="applyWallLength"
              class="flex-1 px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
            <button
              type="button"
              @click="applyWallLength"
              class="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
            >
              Aplicar
            </button>
          </div>
        </label>

        <div>
          <span class="block text-[11px] text-slate-500 mb-1">Anclaje al redimensionar</span>
          <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
            <button
              v-for="a in [
                { id: 'start' as const, label: 'Inicio' },
                { id: 'center' as const, label: 'Centro' },
                { id: 'end' as const, label: 'Fin' },
              ]"
              :key="a.id"
              type="button"
              @click="wallAnchor = a.id"
              :class="[
                'py-1 text-[11px] font-medium rounded transition-colors',
                wallAnchor === a.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              ]"
            >
              {{ a.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Espesor editable -->
      <div class="pt-3 border-t border-slate-100 space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-slate-900">Espesor del muro</span>
          <span class="text-xs font-mono-num text-slate-700">
            {{ Math.round(selectedWall.thickness * 100) }} cm
          </span>
        </div>
        <div class="grid grid-cols-4 gap-1.5">
          <button
            v-for="cm in [15, 20, 25, 30]"
            :key="cm"
            type="button"
            @click="emit('updateWall', selectedWall.id, { thickness: cm / 100 })"
            :class="[
              'py-1.5 text-xs font-mono-num rounded border transition-colors',
              Math.round(selectedWall.thickness * 100) === cm
                ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50',
            ]"
          >
            {{ cm }}cm
          </button>
        </div>
        <label class="block">
          <span class="block text-[11px] text-slate-500 mb-1">Espesor personalizado (cm)</span>
          <input
            type="number"
            min="5"
            max="80"
            step="1"
            :value="Math.round(selectedWall.thickness * 100)"
            @change="
              emit('updateWall', selectedWall.id, {
                thickness: Math.max(5, parseFloat(($event.target as HTMLInputElement).value) || 15) / 100,
              })
            "
            class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>
      </div>

      <!-- Función estructural -->
      <div class="pt-3 border-t border-slate-100 space-y-2">
        <span class="block text-xs font-semibold text-slate-900">Función estructural</span>
        <select
          :value="selectedWall.type"
          @change="
            emit('updateWall', selectedWall.id, {
              type: ($event.target as HTMLSelectElement).value as WallType,
            })
          "
          class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
        >
          <option value="structural">Muro portante / estructural (con columnas)</option>
          <option value="perimeter">Muro perimetral (con columnas)</option>
          <option value="partition">Tabique divisorio (sin columnas)</option>
        </select>
      </div>

      <!-- Aberturas: Puerta / Ventana -->
      <div class="pt-3 border-t border-slate-100 space-y-3">
        <span class="block text-xs font-semibold text-slate-900">Abertura en muro</span>
        <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
          <button
            v-for="op in [
              { id: 'none' as WallOpening, label: 'Cerrado' },
              { id: 'door' as WallOpening, label: 'Puerta' },
              { id: 'window' as WallOpening, label: 'Ventana' },
            ]"
            :key="op.id"
            type="button"
            @click="
              emit('updateWall', selectedWall.id, {
                opening: op.id,
                openingWidth: op.id === 'door' ? 0.9 : op.id === 'window' ? 1.4 : selectedWall.openingWidth,
              })
            "
            :class="[
              'py-1.5 text-[11px] font-medium rounded transition-colors',
              selectedWall.opening === op.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900',
            ]"
          >
            {{ op.label }}
          </button>
        </div>

        <template v-if="selectedWall.opening !== 'none'">
          <div class="grid grid-cols-2 gap-2.5">
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Ancho vano (m)</span>
              <input
                type="number"
                min="0.5"
                max="6"
                step="0.1"
                :value="selectedWall.openingWidth"
                @change="
                  emit('updateWall', selectedWall.id, {
                    openingWidth: Math.max(
                      0.5,
                      parseFloat(($event.target as HTMLInputElement).value) || 0.9
                    ),
                  })
                "
                class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Posición (%)</span>
              <input
                type="number"
                min="15"
                max="85"
                step="5"
                :value="Math.round(selectedWall.openingOffset * 100)"
                @input="
                  emit('updateWall', selectedWall.id, {
                    openingOffset:
                      Math.min(85, Math.max(15, parseFloat(($event.target as HTMLInputElement).value) || 50)) /
                      100,
                  })
                "
                class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
          </div>
        </template>
      </div>

      <div class="pt-3 border-t border-slate-100">
        <button
          type="button"
          @click="emit('deleteWall', selectedWall.id)"
          class="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-red-200 rounded-md text-red-700 hover:bg-red-50"
        >
          <Trash2 class="w-3.5 h-3.5" />
          Eliminar muro
        </button>
      </div>
    </div>

    <!-- 3. Inspector de Columna Seleccionada -->
    <div v-else-if="selectedColumn" class="p-4 space-y-5">
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <span class="text-[11px] text-slate-500">
            Columna {{ selectedColumn.origin === 'auto' ? 'automática' : 'manual' }}
            <template v-if="selectedColumn.axisX && selectedColumn.axisY">
              · Eje {{ selectedColumn.axisX }}-{{ selectedColumn.axisY }}
            </template>
          </span>
          <h2 class="text-sm font-semibold text-slate-900 font-mono-num">
            {{ selectedColumn.code }}
          </h2>
        </div>
        <button
          type="button"
          @click="emit('update:selected', null)"
          class="text-xs text-slate-500 hover:text-slate-900"
        >
          Cerrar
        </button>
      </div>

      <!-- Dimensiones de columna -->
      <div class="space-y-3">
        <span class="block text-xs font-semibold text-slate-900">Sección de columna</span>
        <div class="grid grid-cols-2 gap-2.5">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Ancho (cm)</span>
            <input
              type="number"
              min="15"
              max="120"
              step="5"
              :value="Math.round(selectedColumn.width * 100)"
              @change="
                emit('updateColumn', selectedColumn.id, {
                  width: Math.max(15, parseFloat(($event.target as HTMLInputElement).value) || 25) / 100,
                })
              "
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Profundidad (cm)</span>
            <input
              type="number"
              min="15"
              max="120"
              step="5"
              :value="Math.round(selectedColumn.depth * 100)"
              @change="
                emit('updateColumn', selectedColumn.id, {
                  depth: Math.max(15, parseFloat(($event.target as HTMLInputElement).value) || 25) / 100,
                })
              "
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        <div>
          <span class="block text-[11px] text-slate-500 mb-1">Geometría</span>
          <div class="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
            <button
              v-for="sh in [
                { id: 'square' as ColumnShape, label: 'Rectangular' },
                { id: 'circle' as ColumnShape, label: 'Circular' },
              ]"
              :key="sh.id"
              type="button"
              @click="emit('updateColumn', selectedColumn.id, { shape: sh.id })"
              :class="[
                'py-1.5 text-xs font-medium rounded transition-colors',
                selectedColumn.shape === sh.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              ]"
            >
              {{ sh.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Coordenadas y fijación -->
      <div class="pt-3 border-t border-slate-100 space-y-3">
        <span class="block text-xs font-semibold text-slate-900">Ubicación (m)</span>
        <div class="grid grid-cols-2 gap-2.5">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Coord. X</span>
            <input
              type="number"
              step="0.05"
              :value="selectedColumn.x"
              @change="
                emit('updateColumn', selectedColumn.id, {
                  x: parseFloat(($event.target as HTMLInputElement).value) || 0,
                })
              "
              class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Coord. Y</span>
            <input
              type="number"
              step="0.05"
              :value="selectedColumn.y"
              @change="
                emit('updateColumn', selectedColumn.id, {
                  y: parseFloat(($event.target as HTMLInputElement).value) || 0,
                })
              "
              class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        <button
          type="button"
          @click="emit('updateColumn', selectedColumn.id, { locked: !selectedColumn.locked })"
          :class="[
            'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border transition-colors',
            selectedColumn.locked
              ? 'border-blue-300 bg-blue-50 text-blue-800'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50',
          ]"
        >
          <Lock v-if="selectedColumn.locked" class="w-3.5 h-3.5" />
          <Unlock v-else class="w-3.5 h-3.5" />
          <span>{{ selectedColumn.locked ? 'Posición fijada (conservada)' : 'Fijar posición ante recálculo' }}</span>
        </button>
      </div>

      <div class="pt-3 border-t border-slate-100">
        <button
          type="button"
          @click="emit('deleteColumn', selectedColumn.id)"
          class="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-red-200 rounded-md text-red-700 hover:bg-red-50"
        >
          <Trash2 class="w-3.5 h-3.5" />
          Eliminar columna
        </button>
      </div>
    </div>

    <!-- 4. Vista General del Proyecto y Algoritmo Estructural -->
    <div v-else class="p-4 space-y-5">
      <div class="space-y-2.5">
        <h2 class="text-xs font-semibold text-slate-900">Resumen del Proyecto</h2>
        <label class="block">
          <span class="block text-[11px] text-slate-500 mb-1">Nombre del plano</span>
          <input
            type="text"
            :value="projectName"
            @input="emit('update:projectName', ($event.target as HTMLInputElement).value)"
            class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>

        <div class="pt-1 space-y-1.5 text-xs">
          <div class="flex justify-between">
            <span class="text-slate-500">Área del terreno</span>
            <span class="font-mono-num font-medium text-slate-900">{{ lotArea.toFixed(2) }} m²</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Área construida</span>
            <span class="font-mono-num font-semibold text-slate-900">{{ builtArea.toFixed(2) }} m²</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Ocupación de lote</span>
            <span
              class="font-mono-num font-medium"
              :class="occupancyPct > 85 ? 'text-amber-700' : 'text-slate-700'"
            >
              {{ occupancyPct.toFixed(1) }} %
            </span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Secciones / Muros</span>
            <span class="font-mono-num text-slate-700">{{ sections.length }} · {{ walls.length }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Columnas (Auto / Manual)</span>
            <span class="font-mono-num text-slate-900 font-medium">
              {{ columns.length }} ({{ autoCount }} / {{ manualCount }})
            </span>
          </div>
        </div>

        <!-- Alertas de geometría -->
        <div
          v-if="outOfBoundsIds.size > 0 || overlappingIds.size > 0"
          class="p-2.5 rounded-md border border-amber-200 bg-amber-50 text-[11px] text-amber-900 space-y-1"
        >
          <p v-if="outOfBoundsIds.size > 0">
            {{ outOfBoundsIds.size }} sección(es) sobresalen de los límites del terreno.
          </p>
          <p v-if="overlappingIds.size > 0">
            {{ overlappingIds.size }} sección(es) presentan superposición.
          </p>
        </div>
      </div>

      <!-- Algoritmo de Columnas Automáticas -->
      <div class="pt-4 border-t border-slate-100 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold text-slate-900">Algoritmo de Columnas</h3>
        </div>
        <p class="text-[11px] leading-relaxed text-slate-500">
          Inserta columnas automáticamente en esquinas, intersecciones en T y luces mayores al máximo configurado.
        </p>

        <label class="block">
          <div class="flex justify-between text-[11px] mb-1">
            <span class="text-slate-600">Luz máxima entre columnas</span>
            <span class="font-mono-num font-semibold text-slate-900">
              {{ structuralConfig.maxSpan.toFixed(2) }} m
            </span>
          </div>
          <input
            type="range"
            min="2.5"
            max="7.5"
            step="0.25"
            :value="structuralConfig.maxSpan"
            @input="
              emit('updateStructuralConfig', {
                maxSpan: parseFloat(($event.target as HTMLInputElement).value),
              })
            "
            class="w-full accent-blue-600"
          />
        </label>

        <div class="grid grid-cols-2 gap-2">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Ancho defecto (cm)</span>
            <input
              type="number"
              min="15"
              max="80"
              step="5"
              :value="Math.round(structuralConfig.defaultColumnWidth * 100)"
              @change="
                emit('updateStructuralConfig', {
                  defaultColumnWidth:
                    Math.max(15, parseFloat(($event.target as HTMLInputElement).value) || 25) / 100,
                })
              "
              class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Prof. defecto (cm)</span>
            <input
              type="number"
              min="15"
              max="80"
              step="5"
              :value="Math.round(structuralConfig.defaultColumnDepth * 100)"
              @change="
                emit('updateStructuralConfig', {
                  defaultColumnDepth:
                    Math.max(15, parseFloat(($event.target as HTMLInputElement).value) || 25) / 100,
                })
              "
              class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        <label class="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            :checked="structuralConfig.autoRecalculate"
            @change="
              emit('updateStructuralConfig', {
                autoRecalculate: ($event.target as HTMLInputElement).checked,
              })
            "
            class="rounded border-slate-300 accent-blue-600"
          />
          <span>Recalcular al agregar o mover secciones</span>
        </label>

        <button
          type="button"
          @click="emit('recalculateColumns')"
          class="w-full py-2 px-3 text-xs font-medium rounded-md border border-slate-200 text-slate-800 hover:bg-slate-50 transition-colors"
        >
          Regenerar columnas ahora
        </button>
      </div>

      <!-- Listado rápido de secciones y columnas -->
      <div class="pt-4 border-t border-slate-100 space-y-2.5">
        <h3 class="text-xs font-semibold text-slate-900">Secciones en el plano ({{ sections.length }})</h3>
        <div v-if="sections.length === 0" class="text-xs text-slate-400 py-2">
          Arrastra secciones desde el panel izquierdo hacia el terreno.
        </div>
        <div v-else class="space-y-1 max-h-40 overflow-y-auto pr-1">
          <button
            v-for="s in sections"
            :key="s.id"
            type="button"
            @click="emit('update:selected', { kind: 'section', id: s.id })"
            class="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs hover:bg-slate-50 border border-transparent hover:border-slate-200"
          >
            <span class="truncate text-slate-800 font-medium">{{ s.name }}</span>
            <span class="font-mono-num text-[11px] text-slate-500 shrink-0 ml-2">
              {{ s.width.toFixed(1) }}×{{ s.length.toFixed(1) }}m
            </span>
          </button>
        </div>
      </div>

      <div class="pt-3 border-t border-slate-100 space-y-2">
        <h3 class="text-xs font-semibold text-slate-900">Columnas ({{ columns.length }})</h3>
        <div class="space-y-1 max-h-40 overflow-y-auto pr-1">
          <button
            v-for="c in columns"
            :key="c.id"
            type="button"
            @click="emit('update:selected', { kind: 'column', id: c.id })"
            class="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs hover:bg-slate-50 border border-transparent hover:border-slate-200"
          >
            <span class="font-mono-num font-medium text-slate-800">
              {{ c.code }}
              <span class="text-slate-400 font-sans font-normal">
                · {{ c.origin === 'auto' ? 'Auto' : 'Manual' }}
              </span>
            </span>
            <span class="font-mono-num text-[11px] text-slate-500">
              {{ Math.round(c.width * 100) }}×{{ Math.round(c.depth * 100) }}cm
            </span>
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
