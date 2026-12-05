<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, Copy, Download, X } from 'lucide-vue-next';
import { downloadFloorplanJson, type FloorplanJsonExport } from '@/src/utils/jsonExporter';

const props = defineProps<{
  open: boolean;
  data: FloorplanJsonExport;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const copied = ref(false);
const formattedJson = computed(() => JSON.stringify(props.data, null, 2));

async function copyJson() {
  try {
    await navigator.clipboard.writeText(formattedJson.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    copied.value = false;
  }
}

function handleDownload() {
  const slug = (props.data.proyecto.nombre || 'plano-vivienda')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  downloadFloorplanJson(props.data, `${slug || 'plano-vivienda'}.json`);
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl flex flex-col max-h-[85vh]">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Exportar Plano en JSON</h2>
          <p class="text-xs text-slate-500">
            Incluye terreno, secciones, muros editados y columnas estructurales.
          </p>
        </div>
        <button
          type="button"
          @click="emit('close')"
          class="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="flex-1 overflow-auto p-4 bg-slate-50">
        <pre class="text-xs font-mono-num text-slate-800 leading-relaxed whitespace-pre">{{ formattedJson }}</pre>
      </div>

      <div class="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-white rounded-b-xl">
        <span class="text-xs font-mono-num text-slate-500">
          {{ data.resumen.totalSecciones }} secciones · {{ data.resumen.totalMuros }} muros · {{ data.resumen.totalColumnas }} columnas
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="copyJson"
            class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
          >
            <Check v-if="copied" class="w-3.5 h-3.5 text-emerald-600" />
            <Copy v-else class="w-3.5 h-3.5" />
            <span>{{ copied ? 'Copiado' : 'Copiar JSON' }}</span>
          </button>
          <button
            type="button"
            @click="handleDownload"
            class="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            <Download class="w-3.5 h-3.5" />
            <span>Descargar .json</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
