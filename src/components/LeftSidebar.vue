<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { GripVertical, Plus } from 'lucide-vue-next';
import type { CornerPosition, LotDimensions, LotShape, SectionTemplate } from '@/src/types/floorplan';
import { SECTION_CATALOG } from '@/src/utils/sectionCatalog';

const props = defineProps<{
  lotShape: LotShape;
  lotDimensions: LotDimensions;
  lotArea: number;
  lotPerimeter: number;
}>();

const emit = defineEmits<{
  (e: 'update:lotShape', value: LotShape): void;
  (e: 'update:lotDimension', key: keyof LotDimensions, value: number | CornerPosition): void;
  (e: 'dragStartTemplate', template: SectionTemplate, event: DragEvent): void;
  (e: 'quickAddTemplate', template: SectionTemplate): void;
}>();

const activeTab = ref<'terreno' | 'secciones'>('secciones');

const customSection = reactive({
  name: 'Ambiente Libre',
  width: 3.5,
  length: 3.0,
});

const customTemplate = computed<SectionTemplate>(() => ({
  typeKey: 'custom',
  name: customSection.name.trim() || 'Ambiente Libre',
  category: 'social',
  defaultWidth: Math.max(1, Number(customSection.width) || 3),
  defaultLength: Math.max(1, Number(customSection.length) || 3),
  color: '#F8FAFC',
  stroke: '#334155',
}));

const shapeOptions: { id: LotShape; label: string }[] = [
  { id: 'rectangular', label: 'Rectangular' },
  { id: 'l-shape', label: 'En L' },
  { id: 'trapezoid', label: 'Trapecio' },
  { id: 'chamfer', label: 'Chaflán' },
];

const cornerOptions: { id: CornerPosition; label: string }[] = [
  { id: 'top-right', label: 'Sup. Derecha' },
  { id: 'top-left', label: 'Sup. Izquierda' },
  { id: 'bottom-right', label: 'Inf. Derecha' },
  { id: 'bottom-left', label: 'Inf. Izquierda' },
];

function onNumericChange(key: keyof LotDimensions, e: Event) {
  const val = parseFloat((e.target as HTMLInputElement).value);
  if (!Number.isNaN(val)) {
    emit('update:lotDimension', key, val);
  }
}
</script>

<template>
  <aside class="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col h-full select-none">
    <!-- Segmented Switch -->
    <div class="p-3 border-b border-slate-200">
      <div class="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          @click="activeTab = 'terreno'"
          :class="[
            'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap',
            activeTab === 'terreno'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900',
          ]"
        >
          Terreno
        </button>
        <button
          type="button"
          @click="activeTab = 'secciones'"
          :class="[
            'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap',
            activeTab === 'secciones'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900',
          ]"
        >
          Secciones
        </button>
      </div>
    </div>

    <!-- Tab 1: Terreno -->
    <div v-if="activeTab === 'terreno'" class="flex-1 overflow-y-auto p-4 space-y-5">
      <div>
        <h2 class="text-xs font-semibold text-slate-900 mb-2.5">Forma del Terreno</h2>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="opt in shapeOptions"
            :key="opt.id"
            type="button"
            @click="emit('update:lotShape', opt.id)"
            :class="[
              'flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-lg border text-xs font-medium transition-colors',
              lotShape === opt.id
                ? 'border-blue-600 bg-blue-50/60 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            ]"
          >
            <!-- Mini geometric SVG preview -->
            <svg viewBox="0 0 36 28" class="w-8 h-6">
              <polygon
                v-if="opt.id === 'rectangular'"
                points="4,4 32,4 32,24 4,24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
              <polygon
                v-else-if="opt.id === 'l-shape'"
                points="4,4 20,4 20,13 32,13 32,24 4,24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
              <polygon
                v-else-if="opt.id === 'trapezoid'"
                points="9,4 27,4 32,24 4,24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
              <polygon
                v-else
                points="4,4 32,4 32,16 24,24 4,24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
            </svg>
            <span class="whitespace-nowrap">{{ opt.label }}</span>
          </button>
        </div>
      </div>

      <div class="pt-3 border-t border-slate-100 space-y-3">
        <h2 class="text-xs font-semibold text-slate-900">Medidas Principales (m)</h2>

        <div class="grid grid-cols-2 gap-2.5">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Frente / Ancho</span>
            <input
              type="number"
              min="2"
              max="100"
              step="0.5"
              :value="lotDimensions.width"
              @input="onNumericChange('width', $event)"
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Fondo / Largo</span>
            <input
              type="number"
              min="2"
              max="100"
              step="0.5"
              :value="lotDimensions.length"
              @input="onNumericChange('length', $event)"
              class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>

        <!-- En L parameters -->
        <template v-if="lotShape === 'l-shape'">
          <div class="grid grid-cols-2 gap-2.5">
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Ancho recorte</span>
              <input
                type="number"
                min="1"
                :max="lotDimensions.width - 1.5"
                step="0.5"
                :value="lotDimensions.cutoutWidth"
                @input="onNumericChange('cutoutWidth', $event)"
                class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Largo recorte</span>
              <input
                type="number"
                min="1"
                :max="lotDimensions.length - 1.5"
                step="0.5"
                :value="lotDimensions.cutoutLength"
                @input="onNumericChange('cutoutLength', $event)"
                class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
          </div>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-1">Esquina del recorte</span>
            <select
              :value="lotDimensions.lCorner"
              @change="
                emit(
                  'update:lotDimension',
                  'lCorner',
                  ($event.target as HTMLSelectElement).value as CornerPosition
                )
              "
              class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
            >
              <option v-for="c in cornerOptions" :key="c.id" :value="c.id">
                {{ c.label }}
              </option>
            </select>
          </label>
        </template>

        <!-- Trapecio parameters -->
        <template v-if="lotShape === 'trapezoid'">
          <div class="grid grid-cols-2 gap-2.5">
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Ancho posterior</span>
              <input
                type="number"
                min="2"
                max="100"
                step="0.5"
                :value="lotDimensions.backWidth"
                @input="onNumericChange('backWidth', $event)"
                class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Desfase lateral</span>
              <input
                type="number"
                min="-10"
                max="20"
                step="0.5"
                :value="lotDimensions.backOffset"
                @input="onNumericChange('backOffset', $event)"
                class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
          </div>
        </template>

        <!-- Chaflan parameters -->
        <template v-if="lotShape === 'chamfer'">
          <div class="grid grid-cols-2 gap-2.5">
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Medida chaflán</span>
              <input
                type="number"
                min="0.5"
                :max="Math.min(lotDimensions.width, lotDimensions.length) - 1"
                step="0.5"
                :value="lotDimensions.chamferSize"
                @input="onNumericChange('chamferSize', $event)"
                class="w-full px-2.5 py-1.5 text-sm font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </label>
            <label class="block">
              <span class="block text-[11px] text-slate-500 mb-1">Esquina</span>
              <select
                :value="lotDimensions.chamferCorner"
                @change="
                  emit(
                    'update:lotDimension',
                    'chamferCorner',
                    ($event.target as HTMLSelectElement).value as CornerPosition
                  )
                "
                class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
              >
                <option v-for="c in cornerOptions" :key="c.id" :value="c.id">
                  {{ c.label }}
                </option>
              </select>
            </label>
          </div>
        </template>
      </div>

      <!-- Lot Metrics -->
      <div class="pt-3 border-t border-slate-100 space-y-2">
        <div class="flex items-center justify-between text-xs">
          <span class="text-slate-500">Área total</span>
          <span class="font-mono-num font-semibold text-slate-900">{{ lotArea.toFixed(2) }} m²</span>
        </div>
        <div class="flex items-center justify-between text-xs">
          <span class="text-slate-500">Perímetro</span>
          <span class="font-mono-num font-medium text-slate-700">{{ lotPerimeter.toFixed(2) }} m</span>
        </div>
      </div>
    </div>

    <!-- Tab 2: Secciones (Drag & Drop) -->
    <div v-else class="flex-1 overflow-y-auto p-3.5 space-y-4">
      <p class="text-[11px] leading-relaxed text-slate-500">
        Arrastra una sección hacia el plano o pulsa el botón para insertarla. Las columnas estructurales se calculan automáticamente.
      </p>

      <div class="space-y-1.5">
        <div
          v-for="item in SECTION_CATALOG"
          :key="item.typeKey"
          draggable="true"
          @dragstart="emit('dragStartTemplate', item, $event)"
          class="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/30 cursor-grab active:cursor-grabbing transition-colors"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <GripVertical class="w-3.5 h-3.5 text-slate-400 shrink-0 group-hover:text-blue-500" />
            <span
              class="w-3 h-3 rounded-xs border shrink-0"
              :style="{ backgroundColor: item.color, borderColor: item.stroke }"
            />
            <div class="min-w-0">
              <div class="text-xs font-medium text-slate-800 truncate">{{ item.name }}</div>
              <div class="text-[11px] font-mono-num text-slate-500">
                {{ item.defaultWidth.toFixed(2) }} × {{ item.defaultLength.toFixed(2) }} m
              </div>
            </div>
          </div>

          <button
            type="button"
            title="Añadir al centro del terreno"
            @click.stop="emit('quickAddTemplate', item)"
            class="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors shrink-0"
          >
            <Plus class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- Sección Personalizada -->
      <div class="pt-3 border-t border-slate-200 space-y-2.5">
        <h3 class="text-xs font-semibold text-slate-900">Sección Personalizada</h3>
        <input
          v-model="customSection.name"
          type="text"
          placeholder="Nombre de sección"
          class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
        />
        <div class="grid grid-cols-2 gap-2">
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-0.5">Ancho (m)</span>
            <input
              v-model.number="customSection.width"
              type="number"
              min="1"
              max="30"
              step="0.25"
              class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
          <label class="block">
            <span class="block text-[11px] text-slate-500 mb-0.5">Largo (m)</span>
            <input
              v-model.number="customSection.length"
              type="number"
              min="1"
              max="30"
              step="0.25"
              class="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </label>
        </div>
        <div
          draggable="true"
          @dragstart="emit('dragStartTemplate', customTemplate, $event)"
          class="flex items-center justify-between px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:border-blue-500 hover:bg-blue-50/40 cursor-grab active:cursor-grabbing text-xs font-medium text-slate-700"
        >
          <span class="flex items-center gap-1.5 truncate">
            <GripVertical class="w-3.5 h-3.5 text-slate-400 shrink-0" />
            Arrastrar "{{ customTemplate.name }}"
          </span>
          <button
            type="button"
            @click.stop="emit('quickAddTemplate', customTemplate)"
            class="px-2 py-0.5 text-[11px] bg-white border border-slate-200 rounded text-slate-700 hover:border-blue-500 hover:text-blue-600 shrink-0"
          >
            Añadir
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
