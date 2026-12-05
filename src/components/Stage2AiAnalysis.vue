<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-vue-next';
import type { AiAnalysisReport, AiPlanAnalysis, CountryCode } from '@/src/types/floorplan';
import type { FloorplanJsonExport } from '@/src/utils/jsonExporter';

const props = defineProps<{
  country: CountryCode;
  floorplanData: FloorplanJsonExport;
}>();

const emit = defineEmits<{
  'analysis-complete': [report: AiAnalysisReport];
}>();

const contextForm = reactive({
  floors: 2,
  structuralSystem: 'Albañilería confinada',
  seismicZone: 'Zona 4 (Costa / Lima)',
  soilType: 'Suelo intermedio (S2)',
});

watch(
  () => props.country,
  (c) => {
    if (c === 'PE') {
      contextForm.seismicZone = 'Zona 4 (Costa / Lima)';
      contextForm.soilType = 'Suelo intermedio (S2)';
    } else {
      contextForm.seismicZone = 'Amenaza Sísmica Alta (Bogotá / Cali / Eje Cafetero)';
      contextForm.soilType = 'Perfil de suelo C / D';
    }
  },
  { immediate: true }
);

const seismicOptions = computed(() =>
  props.country === 'PE'
    ? [
        'Zona 4 (Costa / Lima / Arequipa litoral)',
        'Zona 3 (Sierra / Cusco / Cajamarca)',
        'Zona 2 (Selva alta / Huánuco / San Martín)',
        'Zona 1 (Selva baja / Loreto / Ucayali)',
      ]
    : [
        'Amenaza Sísmica Alta (Cali / Eje Cafetero / Bucaramanga)',
        'Amenaza Sísmica Intermedia (Bogotá / Medellín)',
        'Amenaza Sísmica Baja (Barranquilla / Cartagena)',
      ]
);

const loading = ref(false);
const errorMsg = ref<string | null>(null);
const analysis = ref<AiPlanAnalysis | null>(null);
const lastAnalyzedAt = ref<string | null>(null);

async function runAnalysis() {
  loading.value = true;
  errorMsg.value = null;
  try {
    const res = await fetch('/api/analyze-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        country: props.country,
        buildingContext: {
          floors: contextForm.floors,
          structuralSystem: contextForm.structuralSystem,
          seismicZone: contextForm.seismicZone,
          soilType: contextForm.soilType,
        },
        floorplan: props.floorplanData,
      }),
    });

    const payload = await res.json();
    if (!res.ok || !payload.ok) {
      throw new Error(payload.error || `Error del servidor (${res.status})`);
    }
    const result = payload.analysis as AiPlanAnalysis;
    const analyzedAt = new Date().toISOString();
    analysis.value = result;
    lastAnalyzedAt.value = new Date(analyzedAt).toLocaleTimeString();
    emit('analysis-complete', {
      country: props.country,
      context: { ...contextForm },
      analysis: result,
      analyzedAt,
    });
  } catch (err: unknown) {
    errorMsg.value =
      err instanceof Error ? err.message : 'No se pudo completar el análisis con IA.';
  } finally {
    loading.value = false;
  }
}

function statusLabel(estado: string): string {
  if (estado === 'cumple') return 'Cumple';
  if (estado === 'no_cumple') return 'No cumple';
  return 'Observación';
}
</script>

<template>
  <div class="flex-1 overflow-y-auto bg-slate-50">
    <div class="max-w-6xl mx-auto p-6 space-y-6">
      <!-- Header & Action Strip -->
      <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2 text-xs text-slate-500">
            <span>Etapa 2</span>
            <span aria-hidden="true">·</span>
            <span>{{ country === 'PE' ? 'Normativa Perú (RNE E.030 / E.070 / A.020)' : 'Normativa Colombia (NSR-10 Títulos A, C, D, E)' }}</span>
          </div>
          <h1 class="font-display text-xl font-semibold text-slate-900">
            Análisis Normativo y Recomendaciones con IA
          </h1>
          <p class="text-xs text-slate-600">
            Evalúa las dimensiones, muros, columnas y distribución de tu plano actual frente al reglamento de {{ country === 'PE' ? 'Perú' : 'Colombia' }}.
          </p>
        </div>

        <button
          type="button"
          :disabled="loading || floorplanData.resumen.totalSecciones === 0"
          @click="runAnalysis"
          class="flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
        >
          <Loader2 v-if="loading" class="w-4 h-4 animate-spin" />
          <RefreshCw v-else-if="analysis" class="w-4 h-4" />
          <Sparkles v-else class="w-4 h-4" />
          <span>{{ loading ? 'Analizando plano...' : analysis ? 'Volver a analizar' : 'Analizar plano con IA' }}</span>
        </button>
      </div>

      <!-- Parámetros constructivos + Datos del plano -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Niveles / Pisos proyectados</span>
          <select
            v-model.number="contextForm.floors"
            class="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
          >
            <option :value="1">1 piso</option>
            <option :value="2">2 pisos</option>
            <option :value="3">3 pisos</option>
            <option :value="4">4 pisos</option>
          </select>
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Sistema estructural</span>
          <select
            v-model="contextForm.structuralSystem"
            class="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="Albañilería confinada">Albañilería confinada</option>
            <option value="Pórticos de concreto armado">Pórticos de concreto armado</option>
            <option value="Sistema dual (muros + pórticos)">Sistema dual (muros + pórticos)</option>
          </select>
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Zona sísmica</span>
          <select
            v-model="contextForm.seismicZone"
            class="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
          >
            <option v-for="z in seismicOptions" :key="z" :value="z">{{ z }}</option>
          </select>
        </label>

        <label class="block">
          <span class="block text-[11px] font-medium text-slate-500 mb-1">Tipo de suelo</span>
          <input
            v-model="contextForm.soilType"
            type="text"
            class="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
          />
        </label>

        <div class="lg:col-span-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <span>
            Terreno:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.areaTerrenoM2.toFixed(2) }} m²</strong>
          </span>
          <span>
            Área construida:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.areaConstruidaM2.toFixed(2) }} m²</strong>
          </span>
          <span>
            Ocupación:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.porcentajeOcupacion.toFixed(1) }}%</strong>
          </span>
          <span>
            Secciones:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.totalSecciones }}</strong>
          </span>
          <span>
            Muros:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.totalMuros }}</strong>
          </span>
          <span>
            Columnas:
            <strong class="font-mono-num text-slate-900">{{ floorplanData.resumen.totalColumnas }}</strong>
          </span>
          <span v-if="lastAnalyzedAt" class="ml-auto text-[11px] font-mono-num text-slate-400">
            Último análisis: {{ lastAnalyzedAt }}
          </span>
        </div>
      </div>

      <!-- Error state -->
      <div
        v-if="errorMsg"
        class="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-4 text-xs text-red-900"
      >
        <div class="flex items-start gap-2.5">
          <ShieldAlert class="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p class="font-semibold">No se pudo ejecutar el análisis con IA</p>
            <p class="mt-0.5 text-red-800">{{ errorMsg }}</p>
          </div>
        </div>
        <button
          type="button"
          @click="runAnalysis"
          class="px-3 py-1.5 bg-white border border-red-300 rounded-md text-xs font-medium text-red-800 hover:bg-red-100 shrink-0"
        >
          Reintentar
        </button>
      </div>

      <!-- Loading state -->
      <div
        v-if="loading"
        class="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3"
      >
        <Loader2 class="w-7 h-7 text-blue-600 animate-spin mx-auto" />
        <p class="text-sm font-medium text-slate-900">
          Evaluando el plano bajo normativa de {{ country === 'PE' ? 'Perú (RNE)' : 'Colombia (NSR-10)' }}...
        </p>
        <p class="text-xs text-slate-500">
          Revisando áreas mínimas, espesor de muros portantes, luces estructurales y distribución espacial.
        </p>
      </div>

      <!-- Empty state -->
      <div
        v-else-if="!analysis"
        class="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3"
      >
        <p class="text-sm font-semibold text-slate-900">
          {{ floorplanData.resumen.totalSecciones === 0 ? 'Agrega al menos una sección en Etapa 1 para analizar' : 'Listo para analizar tu vivienda con IA' }}
        </p>
        <p class="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
          Al iniciar el análisis, enviaremos las medidas exactas de tu terreno, secciones, muros y columnas para obtener una revisión normativa detallada según {{ country === 'PE' ? 'el Reglamento Nacional de Edificaciones (RNE)' : 'la Norma Sismo Resistente (NSR-10)' }}.
        </p>
      </div>

      <!-- Analysis Results -->
      <template v-else>
        <!-- Resumen Ejecutivo -->
        <section class="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span>Resumen Ejecutivo</span>
            <span class="font-medium text-slate-700">{{ analysis.normaPrincipal }}</span>
          </div>
          <p class="text-sm text-slate-800 leading-relaxed">
            {{ analysis.resumenEjecutivo }}
          </p>
        </section>

        <!-- Tabla de Revisión Normativa -->
        <section class="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div class="px-5 py-3.5 border-b border-slate-200">
            <h2 class="text-sm font-semibold text-slate-900">Revisión Normativa Detallada</h2>
          </div>
          <div class="divide-y divide-slate-100">
            <div
              v-for="(item, idx) in analysis.evaluacionNormativa"
              :key="idx"
              class="px-5 py-3.5 flex flex-col md:flex-row md:items-start justify-between gap-3"
            >
              <div class="space-y-1 max-w-3xl">
                <div class="flex items-center gap-2 text-xs">
                  <span class="font-mono-num font-semibold text-slate-700">{{ item.codigoNorma }}</span>
                  <span class="text-slate-300" aria-hidden="true">·</span>
                  <span class="font-semibold text-slate-900">{{ item.criterio }}</span>
                </div>
                <p class="text-xs text-slate-600 leading-relaxed">{{ item.detalle }}</p>
              </div>
              <div class="flex items-center gap-1.5 text-xs font-medium shrink-0">
                <CheckCircle2
                  v-if="item.estado === 'cumple'"
                  class="w-4 h-4 text-emerald-600"
                />
                <ShieldAlert
                  v-else-if="item.estado === 'no_cumple'"
                  class="w-4 h-4 text-red-600"
                />
                <AlertTriangle v-else class="w-4 h-4 text-amber-600" />
                <span
                  :class="
                    item.estado === 'cumple'
                      ? 'text-emerald-700'
                      : item.estado === 'no_cumple'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  "
                >
                  {{ statusLabel(item.estado) }}
                </span>
              </div>
            </div>
          </div>
        </section>

        <!-- Recomendaciones Estructurales & Arquitectónicas -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section class="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 class="text-sm font-semibold text-slate-900">Recomendaciones Estructurales</h2>
            <ul class="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <li
                v-for="(rec, idx) in analysis.recomendacionesEstructurales"
                :key="idx"
                class="flex items-start gap-2.5"
              >
                <span class="font-mono-num text-slate-400 shrink-0">{{ String(idx + 1).padStart(2, '0') }}.</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
          </section>

          <section class="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 class="text-sm font-semibold text-slate-900">Recomendaciones Arquitectónicas</h2>
            <ul class="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <li
                v-for="(rec, idx) in analysis.recomendacionesArquitectonicas"
                :key="idx"
                class="flex items-start gap-2.5"
              >
                <span class="font-mono-num text-slate-400 shrink-0">{{ String(idx + 1).padStart(2, '0') }}.</span>
                <span>{{ rec }}</span>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </div>
  </div>
</template>
