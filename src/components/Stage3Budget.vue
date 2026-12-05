<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Download, RotateCcw } from 'lucide-vue-next';
import type {
  CountryCode,
  FloorSection,
  StructuralColumn,
  WallSegment,
} from '@/src/types/floorplan';
import {
  calculateFloorplanBudget,
  getDefaultUnitPrices,
  type BudgetSettings,
  type BudgetReport,
  type FinishLevel,
  type FoundationType,
} from '@/src/utils/budgetCalculator';

const props = defineProps<{
  country: CountryCode;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
}>();

const emit = defineEmits<{
  'budget-report-update': [report: BudgetReport];
}>();

const settings = reactive<BudgetSettings>({
  floors: 1,
  floorHeight: 2.6,
  finishLevel: 'estandar',
  foundationType: 'zapatas',
  contingencyPct: 10,
});

const customPrices = ref<Record<string, number>>({});

// Reiniciar precios personalizados si cambia el país o el nivel de acabados
watch(
  () => [props.country, settings.finishLevel] as const,
  () => {
    customPrices.value = {};
  }
);

const budget = computed(() =>
  calculateFloorplanBudget({
    country: props.country,
    sections: props.sections,
    walls: props.walls,
    columns: props.columns,
    settings,
    customPrices: customPrices.value,
  })
);

watch(
  budget,
  (summary) => emit('budget-report-update', { settings: { ...settings }, summary }),
  { immediate: true }
);

function formatMoney(amount: number): string {
  const formatted = new Intl.NumberFormat(budget.value.locale, {
    minimumFractionDigits: props.country === 'PE' ? 2 : 0,
    maximumFractionDigits: props.country === 'PE' ? 2 : 0,
  }).format(amount);
  return `${budget.value.currencySymbol} ${formatted}`;
}

function updateUnitPrice(id: string, e: Event) {
  const val = parseFloat((e.target as HTMLInputElement).value);
  if (!Number.isNaN(val) && val >= 0) {
    customPrices.value = { ...customPrices.value, [id]: val };
  }
}

function resetPrices() {
  customPrices.value = {};
}

function exportCsv() {
  const headers = ['Partida', 'Categoria', 'Unidad', 'Metrado', 'Precio Unitario', 'Subtotal'];
  const rows = budget.value.items.map((it) => [
    `"${it.name.replace(/"/g, '""')}"`,
    `"${it.category}"`,
    it.unit,
    it.quantity.toFixed(2),
    it.unitPrice.toFixed(2),
    (it.quantity * it.unitPrice).toFixed(2),
  ]);
  rows.push(['"Costo Directo"', '', '', '', '', budget.value.directCost.toFixed(2)]);
  rows.push([
    `"Gastos Generales e Imprevistos (${settings.contingencyPct}%)"`,
    '',
    '',
    '',
    '',
    budget.value.contingencyCost.toFixed(2),
  ]);
  rows.push(['"Total Estimado"', '', budget.value.currencyCode, '', '', budget.value.totalCost.toFixed(2)]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `presupuesto-${props.country.toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const hasCustomPrices = computed(() => Object.keys(customPrices.value).length > 0);
const defaultPricesPreview = computed(() => getDefaultUnitPrices(props.country, settings.finishLevel));
</script>

<template>
  <div class="flex-1 overflow-y-auto bg-slate-50">
    <div class="max-w-6xl mx-auto p-6 space-y-6">
      <!-- Header -->
      <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2 text-xs text-slate-500">
            <span>Etapa 3</span>
            <span aria-hidden="true">·</span>
            <span>{{ country === 'PE' ? 'Precios referenciales Perú (Soles PEN)' : 'Precios referenciales Colombia (Pesos COP)' }}</span>
          </div>
          <h1 class="font-display text-xl font-semibold text-slate-900">
            Presupuesto, Metrados y Materiales
          </h1>
          <p class="text-xs text-slate-600">
            Metrados calculados automáticamente desde las medidas de tu plano. Puedes editar cualquier precio unitario en la tabla.
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            v-if="hasCustomPrices"
            type="button"
            @click="resetPrices"
            class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            <span>Restablecer precios</span>
          </button>
          <button
            type="button"
            @click="exportCsv"
            class="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Download class="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      <!-- Parámetros de cálculo -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Niveles / Pisos</span>
          <input
            v-model.number="settings.floors"
            type="number"
            min="1"
            max="4"
            step="1"
            class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Altura libre (m)</span>
          <input
            v-model.number="settings.floorHeight"
            type="number"
            min="2.1"
            max="4.0"
            step="0.05"
            class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Nivel de acabados</span>
          <select
            v-model="settings.finishLevel"
            @change="settings.finishLevel = ($event.target as HTMLSelectElement).value as FinishLevel"
            class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="casco">Obra gris / Casco</option>
            <option value="estandar">Acabado estándar</option>
            <option value="superior">Acabado superior</option>
          </select>
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Cimentación</span>
          <select
            v-model="settings.foundationType"
            @change="settings.foundationType = ($event.target as HTMLSelectElement).value as FoundationType"
            class="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="zapatas">Zapatas + cimiento corrido</option>
            <option value="platea">Platea de cimentación</option>
          </select>
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Imprevistos (%)</span>
          <input
            v-model.number="settings.contingencyPct"
            type="number"
            min="0"
            max="30"
            step="1"
            class="w-full px-2.5 py-1.5 text-xs font-mono-num border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>
      </div>

      <!-- KPI Strip (Clean hairline dividers, no card clutter) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div class="p-4 space-y-1">
          <div class="text-xs text-slate-500">Presupuesto Total Estimado</div>
          <div class="text-xl font-semibold font-mono-num text-slate-900">
            {{ formatMoney(budget.totalCost) }}
          </div>
          <div class="text-[11px] text-slate-500">Incluye {{ settings.contingencyPct }}% gastos generales</div>
        </div>
        <div class="p-4 space-y-1">
          <div class="text-xs text-slate-500">Costo por m² construido</div>
          <div class="text-xl font-semibold font-mono-num text-slate-900">
            {{ formatMoney(budget.costPerSqm) }}
          </div>
          <div class="text-[11px] font-mono-num text-slate-500">
            Área total: {{ budget.totalBuiltArea.toFixed(2) }} m²
          </div>
        </div>
        <div class="p-4 space-y-1">
          <div class="text-xs text-slate-500">Concreto y Acero</div>
          <div class="text-base font-semibold font-mono-num text-slate-900">
            {{ budget.materials.concreteM3.toFixed(1) }} m³ · {{ budget.materials.steelKg.toLocaleString() }} kg
          </div>
          <div class="text-[11px] text-slate-500">Cimentación, columnas y losas</div>
        </div>
        <div class="p-4 space-y-1">
          <div class="text-xs text-slate-500">Unidades y Cemento</div>
          <div class="text-base font-semibold font-mono-num text-slate-900">
            {{ budget.materials.bricksCount.toLocaleString() }} und · {{ budget.materials.cementBags }} bls
          </div>
          <div class="text-[11px] text-slate-500 truncate">{{ budget.materials.brickLabel }}</div>
        </div>
      </div>

      <!-- Tabla de Metrados y Costos -->
      <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 class="text-sm font-semibold text-slate-900">Detalle de Partidas y Metrados</h2>
          <span class="text-xs font-mono-num text-slate-500">
            {{ budget.items.length }} partidas · Moneda: {{ budget.currencyCode }}
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th class="py-2.5 px-4">Partida</th>
                <th class="py-2.5 px-3 text-center">Und</th>
                <th class="py-2.5 px-3 text-right">Metrado</th>
                <th class="py-2.5 px-3 text-right">Precio Unit. ({{ budget.currencySymbol }})</th>
                <th class="py-2.5 px-4 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 text-xs">
              <tr v-for="it in budget.items" :key="it.id" class="hover:bg-slate-50/60">
                <td class="py-2.5 px-4">
                  <div class="font-medium text-slate-900">{{ it.name }}</div>
                  <div class="text-[11px] text-slate-500">{{ it.category }} · {{ it.formulaHint }}</div>
                </td>
                <td class="py-2.5 px-3 text-center font-mono-num text-slate-600">{{ it.unit }}</td>
                <td class="py-2.5 px-3 text-right font-mono-num font-medium text-slate-900">
                  {{ it.quantity.toFixed(2) }}
                </td>
                <td class="py-2.5 px-3 text-right">
                  <input
                    type="number"
                    min="0"
                    :step="country === 'PE' ? 1 : 500"
                    :value="it.unitPrice"
                    :placeholder="String(defaultPricesPreview[it.id] ?? 0)"
                    @change="updateUnitPrice(it.id, $event)"
                    class="w-28 px-2 py-1 text-right font-mono-num text-xs border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                  />
                </td>
                <td class="py-2.5 px-4 text-right font-mono-num font-semibold text-slate-900">
                  {{ formatMoney(it.quantity * it.unitPrice) }}
                </td>
              </tr>
            </tbody>
            <tfoot class="border-t border-slate-200 bg-slate-50/70 text-xs">
              <tr>
                <td colspan="4" class="py-2.5 px-4 text-right text-slate-600">Costo Directo</td>
                <td class="py-2.5 px-4 text-right font-mono-num font-medium text-slate-900">
                  {{ formatMoney(budget.directCost) }}
                </td>
              </tr>
              <tr>
                <td colspan="4" class="py-2 px-4 text-right text-slate-600">
                  Gastos Generales e Imprevistos ({{ settings.contingencyPct }}%)
                </td>
                <td class="py-2 px-4 text-right font-mono-num font-medium text-slate-900">
                  {{ formatMoney(budget.contingencyCost) }}
                </td>
              </tr>
              <tr class="border-t border-slate-200">
                <td colspan="4" class="py-3 px-4 text-right font-semibold text-slate-900">
                  Total Presupuesto Estimado
                </td>
                <td class="py-3 px-4 text-right font-mono-num text-sm font-bold text-blue-700">
                  {{ formatMoney(budget.totalCost) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- Resumen de materiales agregados -->
      <div class="bg-white border border-slate-200 rounded-xl p-5">
        <h2 class="text-sm font-semibold text-slate-900 mb-3">Requerimiento Estimado de Insumos Básicos</h2>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <div class="text-slate-500">Cemento (42.5 / 50 kg)</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.cementBags }} bolsas</div>
          </div>
          <div>
            <div class="text-slate-500">Acero corrugado</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.steelKg.toLocaleString() }} kg</div>
          </div>
          <div>
            <div class="text-slate-500">Arena gruesa / fina</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.sandM3.toFixed(1) }} m³</div>
          </div>
          <div>
            <div class="text-slate-500">Piedra chancada / grava</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.stoneM3.toFixed(1) }} m³</div>
          </div>
          <div>
            <div class="text-slate-500">Concreto total</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.concreteM3.toFixed(1) }} m³</div>
          </div>
          <div>
            <div class="text-slate-500">Unidades de albañilería</div>
            <div class="font-mono-num font-semibold text-slate-900 mt-0.5">{{ budget.materials.bricksCount.toLocaleString() }} und</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
