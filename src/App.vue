<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Calculator,
  Compass,
  Download,
  House,
  Redo2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-vue-next';
import LeftSidebar from '@/src/components/LeftSidebar.vue';
import FloorplanCanvas from '@/src/components/FloorplanCanvas.vue';
import RightInspector from '@/src/components/RightInspector.vue';
import JsonModal from '@/src/components/JsonModal.vue';
import CountrySelector from '@/src/components/CountrySelector.vue';
import Stage2AiAnalysis from '@/src/components/Stage2AiAnalysis.vue';
import Stage3Budget from '@/src/components/Stage3Budget.vue';
import Stage4Evaluation from '@/src/components/Stage4Evaluation.vue';
import { useFloorplan } from '@/src/composables/useFloorplan';
import type {
  AiAnalysisReport,
  CornerPosition,
  LotDimensions,
  SectionTemplate,
  StructuralConfig,
  WorkspaceStage,
} from '@/src/types/floorplan';
import type { BudgetReport } from '@/src/utils/budgetCalculator';

const fp = useFloorplan();

const activeStage = ref<WorkspaceStage>('design');
const draggingTemplate = ref<SectionTemplate | null>(null);
const jsonModalOpen = ref(false);
const importError = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const canvasRef = ref<InstanceType<typeof FloorplanCanvas> | null>(null);

const stages: {
  id: WorkspaceStage;
  stepLabel: string;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'design',
    stepLabel: 'Etapa 1',
    title: 'Diseña tu vivienda',
    subtitle: 'Planos, medidas y ambientes',
  },
  {
    id: 'ai',
    stepLabel: 'Etapa 2',
    title: 'Analiza con IA',
    subtitle: 'Normativas y recomendaciones',
  },
  {
    id: 'budget',
    stepLabel: 'Etapa 3',
    title: 'Calcula tu presupuesto',
    subtitle: 'Metrados, materiales y costos',
  },
  {
    id: 'evaluate',
    stepLabel: 'Etapa 4',
    title: 'Evalúa tu construcción',
    subtitle: 'Riesgos y cumplimiento normativo',
  },
];

const exportedJson = computed(() => fp.exportJsonData());
const stage2Report = ref<AiAnalysisReport | null>(null);
const stage3Report = ref<BudgetReport | null>(null);

function handleStage2Report(report: AiAnalysisReport) {
  stage2Report.value = report;
}

function handleStage3Report(report: BudgetReport) {
  stage3Report.value = report;
}

function handleDragStartTemplate(template: SectionTemplate, event: DragEvent) {
  draggingTemplate.value = template;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('application/json', JSON.stringify(template));
  }
}

function handleDropTemplate(template: SectionTemplate, worldX: number, worldY: number) {
  fp.addSectionAt(template, worldX, worldY, true);
  draggingTemplate.value = null;
}

function handleQuickAddTemplate(template: SectionTemplate) {
  const b = fp.lotBounds.value;
  const offset = (fp.sections.value.length % 4) * 0.5;
  fp.addSectionAt(template, b.minX + b.width / 2 + offset, b.minY + b.length / 2 + offset, true);
}

function handleLotDimensionUpdate(key: keyof LotDimensions, value: number | CornerPosition) {
  fp.pushHistory();
  (fp.lotDimensions as Record<string, unknown>)[key] = value;
}

function handleStructuralConfigUpdate(patch: Partial<StructuralConfig>) {
  Object.assign(fp.structuralConfig, patch);
  fp.recalculateColumns(true);
}

function triggerImport() {
  importError.value = null;
  fileInputRef.value?.click();
}

function handleImportFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const res = fp.importJsonData(parsed);
      if (!res.ok) {
        importError.value = res.error ?? 'Error al importar JSON.';
      } else {
        canvasRef.value?.fitToLot();
      }
    } catch {
      importError.value = 'El archivo seleccionado no es un JSON válido.';
    } finally {
      input.value = '';
    }
  };
  reader.readAsText(file);
}
</script>

<template>
  <div class="h-screen w-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
    <!-- Top Bar (3-zone contract) -->
    <header class="h-14 shrink-0 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-8">
      <!-- Zone 1: Single-line Wordmark -->
      <div class="flex items-center gap-2 shrink-0">
        <House class="w-5 h-5 text-blue-600" aria-hidden="true" />
        <span class="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          ConstruyeSeguro AI
        </span>
      </div>

      <!-- Zone 2: Concise workspace links/actions -->
      <nav class="flex items-center gap-5 text-xs font-medium text-slate-600">
        <button
          type="button"
          :disabled="fp.undoStack.value.length === 0"
          @click="fp.undo"
          class="flex items-center gap-1.5 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
        >
          <Undo2 class="w-3.5 h-3.5" />
          <span>Deshacer</span>
        </button>
        <button
          type="button"
          :disabled="fp.redoStack.value.length === 0"
          @click="fp.redo"
          class="flex items-center gap-1.5 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
        >
          <Redo2 class="w-3.5 h-3.5" />
          <span>Rehacer</span>
        </button>
        <button
          type="button"
          @click="triggerImport"
          class="flex items-center gap-1.5 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <Upload class="w-3.5 h-3.5" />
          <span>Importar JSON</span>
        </button>
        <button
          type="button"
          @click="fp.clearPlan"
          class="flex items-center gap-1.5 hover:text-red-700 whitespace-nowrap shrink-0"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>Limpiar plano</span>
        </button>
      </nav>

      <!-- Zone 3: Primary CTA & Country Selector -->
      <div class="flex items-center gap-3 shrink-0">
        <button
          type="button"
          @click="jsonModalOpen = true"
          class="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download class="w-3.5 h-3.5" />
          <span>Exportar JSON</span>
        </button>
        <CountrySelector v-model="fp.country.value" />
      </div>
    </header>

    <!-- Workspace 4-Stage Navigation Bar -->
    <nav
      aria-label="Etapas del proyecto"
      class="shrink-0 bg-white border-b border-slate-200 px-5 py-2 flex items-center gap-2 overflow-x-auto"
    >
      <button
        v-for="st in stages"
        :key="st.id"
        type="button"
        @click="activeStage = st.id"
        :class="[
          'flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0',
          activeStage === st.id
            ? 'border-blue-600 bg-blue-50/70 text-blue-900'
            : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
        ]"
      >
        <Compass
          v-if="st.id === 'design'"
          class="w-4 h-4 shrink-0"
          :class="activeStage === st.id ? 'text-blue-600' : 'text-slate-400'"
        />
        <Sparkles
          v-else-if="st.id === 'ai'"
          class="w-4 h-4 shrink-0"
          :class="activeStage === st.id ? 'text-blue-600' : 'text-slate-400'"
        />
        <Calculator
          v-else-if="st.id === 'budget'"
          class="w-4 h-4 shrink-0"
          :class="activeStage === st.id ? 'text-blue-600' : 'text-slate-400'"
        />
        <ShieldCheck
          v-else
          class="w-4 h-4 shrink-0"
          :class="activeStage === st.id ? 'text-blue-600' : 'text-slate-400'"
        />
        <div class="leading-tight">
          <div class="text-xs font-semibold">
            {{ st.stepLabel }}: {{ st.title }}
          </div>
          <div class="text-[11px] text-slate-500">{{ st.subtitle }}</div>
        </div>
      </button>
    </nav>

    <!-- Import Error Alert -->
    <div
      v-if="importError"
      class="bg-red-50 border-b border-red-200 px-5 py-2 text-xs text-red-800 flex items-center justify-between"
    >
      <span>{{ importError }}</span>
      <button type="button" @click="importError = null" class="underline">Cerrar</button>
    </div>

    <!-- Main Workspace -->
    <main class="flex-1 flex min-h-0 overflow-hidden">
      <!-- Etapa 1: Diseña tu vivienda -->
      <div v-show="activeStage === 'design'" class="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar
        :lot-shape="fp.lotShape.value"
        :lot-dimensions="fp.lotDimensions"
        :lot-area="fp.lotArea.value"
        :lot-perimeter="fp.lotPerimeter.value"
        @update:lot-shape="
          (val) => {
            fp.pushHistory();
            fp.lotShape.value = val;
          }
        "
        @update:lot-dimension="handleLotDimensionUpdate"
        @drag-start-template="handleDragStartTemplate"
        @quick-add-template="handleQuickAddTemplate"
      />

      <FloorplanCanvas
        ref="canvasRef"
        :lot-polygon="fp.lotPolygon.value"
        :lot-bounds="fp.lotBounds.value"
        :lot-edges="fp.lotEdges.value"
        :sections="fp.sections.value"
        :walls="fp.walls.value"
        :columns="fp.columns.value"
        :x-axes="fp.xAxes.value"
        :y-axes="fp.yAxes.value"
        :selected="fp.selected.value"
        :active-tool="fp.activeTool.value"
        :grid-snap="fp.gridSnap.value"
        :show-axes="fp.showAxes.value"
        :show-dimensions="fp.showDimensions.value"
        :show-grid="fp.showGrid.value"
        :out-of-bounds-ids="fp.outOfBoundsSectionIds.value"
        :overlapping-ids="fp.overlappingSectionIds.value"
        :dragging-template="draggingTemplate"
        @update:selected="(val) => (fp.selected.value = val)"
        @update:active-tool="(val) => (fp.activeTool.value = val)"
        @update:grid-snap="(val) => (fp.gridSnap.value = val)"
        @update:show-axes="(val) => (fp.showAxes.value = val)"
        @update:show-dimensions="(val) => (fp.showDimensions.value = val)"
        @update:show-grid="(val) => (fp.showGrid.value = val)"
        @drop-template="handleDropTemplate"
        @move-section="fp.updateSectionPosition"
        @resize-section="fp.updateSectionGeometry"
        @resize-wall-length="fp.resizeWallLength"
        @add-custom-wall="fp.addCustomWall"
        @add-manual-column="fp.addManualColumn"
        @move-column="(id, x, y, rec) => fp.updateColumn(id, { x, y }, rec)"
        @push-history="fp.pushHistory"
        @recalculate-columns="fp.recalculateColumns(true)"
      />

      <RightInspector
        :project-name="fp.projectName.value"
        :lot-area="fp.lotArea.value"
        :built-area="fp.builtArea.value"
        :occupancy-pct="fp.occupancyPct.value"
        :sections="fp.sections.value"
        :walls="fp.walls.value"
        :columns="fp.columns.value"
        :structural-config="fp.structuralConfig"
        :selected="fp.selected.value"
        :selected-section="fp.selectedSection.value"
        :selected-wall="fp.selectedWall.value"
        :selected-column="fp.selectedColumn.value"
        :out-of-bounds-ids="fp.outOfBoundsSectionIds.value"
        :overlapping-ids="fp.overlappingSectionIds.value"
        @update:project-name="(val) => (fp.projectName.value = val)"
        @update:selected="(val) => (fp.selected.value = val)"
        @update-section-geometry="(id, patch) => fp.updateSectionGeometry(id, patch)"
        @duplicate-section="fp.duplicateSection"
        @delete-section="fp.deleteSection"
        @restore-section-walls="fp.restoreSectionWalls"
        @update-wall="(id, patch) => fp.updateWall(id, patch)"
        @resize-wall-length="fp.resizeWallLength"
        @delete-wall="fp.deleteWall"
        @update-column="(id, patch) => fp.updateColumn(id, patch)"
        @delete-column="fp.deleteColumn"
        @update-structural-config="handleStructuralConfigUpdate"
        @recalculate-columns="fp.recalculateColumns(true)"
      />
      </div>

      <!-- Etapa 2: Analiza con IA -->
      <Stage2AiAnalysis
        v-show="activeStage === 'ai'"
        :country="fp.country.value"
        :floorplan-data="exportedJson"
        @analysis-complete="handleStage2Report"
      />

      <!-- Etapa 3: Calcula tu presupuesto -->
      <Stage3Budget
        v-show="activeStage === 'budget'"
        :country="fp.country.value"
        :sections="fp.sections.value"
        :walls="fp.walls.value"
        :columns="fp.columns.value"
        @budget-report-update="handleStage3Report"
      />

      <!-- Etapa 4: Evalúa tu construcción -->
      <Stage4Evaluation
        v-if="activeStage === 'evaluate'"
        :country="fp.country.value"
        :project-name="fp.projectName.value"
        :floorplan-data="exportedJson"
        :stage2-report="stage2Report"
        :stage3-report="stage3Report"
        :lot-polygon="fp.lotPolygon.value"
        :lot-area="fp.lotArea.value"
        :built-area="fp.builtArea.value"
        :sections="fp.sections.value"
        :walls="fp.walls.value"
        :columns="fp.columns.value"
        :max-span="fp.structuralConfig.maxSpan"
      />
    </main>

    <!-- Hidden JSON Import Input -->
    <input
      ref="fileInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="handleImportFile"
    />

    <!-- Export JSON Modal -->
    <JsonModal
      :open="jsonModalOpen"
      :data="exportedJson"
      @close="jsonModalOpen = false"
    />
  </div>
</template>
