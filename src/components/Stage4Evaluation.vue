<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ShieldAlert,
} from 'lucide-vue-next';
import type {
  CountryCode,
  AiAnalysisReport,
  FloorSection,
  Point2D,
  StructuralColumn,
  WallSegment,
} from '@/src/types/floorplan';
import {
  getFieldChecklist,
  runPlanTechnicalAudit,
} from '@/src/utils/complianceAudit';
import type { BudgetReport } from '@/src/utils/budgetCalculator';
import type { FloorplanJsonExport } from '@/src/utils/jsonExporter';

const props = defineProps<{
  country: CountryCode;
  projectName: string;
  floorplanData: FloorplanJsonExport;
  stage2Report: AiAnalysisReport | null;
  stage3Report: BudgetReport | null;
  lotPolygon: Point2D[];
  lotArea: number;
  builtArea: number;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  maxSpan: number;
}>();

const checkedFieldIds = ref<Set<string>>(new Set());

const technicalChecks = computed(() =>
  runPlanTechnicalAudit({
    country: props.country,
    lotPolygon: props.lotPolygon,
    lotArea: props.lotArea,
    builtArea: props.builtArea,
    sections: props.sections,
    walls: props.walls,
    columns: props.columns,
    maxSpan: props.maxSpan,
  })
);

const fieldChecklist = computed(() => getFieldChecklist(props.country));

function toggleFieldCheck(id: string) {
  const next = new Set(checkedFieldIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  checkedFieldIds.value = next;
}

const criticalCount = computed(
  () =>
    technicalChecks.value.filter((c) => c.severity === 'critico').length +
    fieldChecklist.value.filter(
      (f) => f.riskIfMissing === 'critico' && !checkedFieldIds.value.has(f.id)
    ).length
);

const warningCount = computed(
  () =>
    technicalChecks.value.filter((c) => c.severity === 'advertencia').length +
    fieldChecklist.value.filter(
      (f) => f.riskIfMissing === 'moderado' && !checkedFieldIds.value.has(f.id)
    ).length
);

const passedCount = computed(
  () =>
    technicalChecks.value.filter((c) => c.severity === 'cumple').length +
    fieldChecklist.value.filter((f) => checkedFieldIds.value.has(f.id)).length
);

function downloadEvaluationReport() {
  const report = {
    proyecto: props.projectName,
    pais: props.country === 'PE' ? 'Perú (RNE)' : 'Colombia (NSR-10)',
    fecha: new Date().toISOString(),
    resumenRiesgos: {
      criticos: criticalCount.value,
      advertencias: warningCount.value,
      cumplidos: passedCount.value,
    },
    auditoriaAutomaticaPlano: technicalChecks.value,
    verificacionCampo: fieldChecklist.value.map((f) => ({
      ...f,
      verificado: checkedFieldIds.value.has(f.id),
    })),
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `evaluacion-riesgos-${props.country.toLowerCase()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function downloadEvaluationPdf() {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  function writeBlock(
    text: string,
    options: { fontSize?: number; bold?: boolean; color?: [number, number, number]; gap?: number } = {}
  ) {
    const { fontSize = 10, bold = false, color = [51, 65, 85], gap = 2 } = options;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(text, contentWidth);
    const lineHeight = fontSize * 0.45;

    if (y + lines.length * lineHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }

    pdf.text(lines, margin, y);
    y += lines.length * lineHeight + gap;
  }

  function writeHeading(text: string) {
    writeBlock(text, { fontSize: 12, bold: true, color: [15, 23, 42], gap: 3 });
  }

  function parseColor(value: string, fallback: [number, number, number]): [number, number, number] {
    const match = value.match(/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
    return match
      ? [Number.parseInt(match[1], 16), Number.parseInt(match[2], 16), Number.parseInt(match[3], 16)]
      : fallback;
  }

  function formatMoney(amount: number) {
    const summary = props.stage3Report?.summary;
    if (!summary) return amount.toFixed(2);
    return `${summary.currencySymbol} ${new Intl.NumberFormat(summary.locale, {
      minimumFractionDigits: props.country === 'PE' ? 2 : 0,
      maximumFractionDigits: props.country === 'PE' ? 2 : 0,
    }).format(amount)}`;
  }

  writeBlock('Evaluación de construcción, riesgos y cumplimiento', {
    fontSize: 16,
    bold: true,
    color: [15, 23, 42],
    gap: 4,
  });
  writeBlock(`Proyecto: ${props.projectName || 'Sin nombre'}`, { bold: true });
  writeBlock(`País y normativa: ${props.country === 'PE' ? 'Perú (RNE)' : 'Colombia (NSR-10)'}`);
  writeBlock(`Fecha: ${new Date().toLocaleString(props.country === 'PE' ? 'es-PE' : 'es-CO')}`, { gap: 6 });

  writeHeading('Resumen de riesgos');
  writeBlock(`Riesgos críticos: ${criticalCount.value}   |   Observaciones: ${warningCount.value}   |   Controles cumplidos: ${passedCount.value}`, { gap: 6 });

  pdf.addPage();
  y = 18;
  writeHeading('1. Diseño arquitectónico');
  const floorplan = props.floorplanData;
  const vertices = floorplan.terreno.vertices;
  writeBlock(
    `Terreno: ${floorplan.terreno.forma} · ${floorplan.terreno.areaM2.toFixed(2)} m² · ${floorplan.terreno.perimetroM.toFixed(2)} m de perímetro`,
    { gap: 4 }
  );

  const minX = Math.min(...vertices.map((point) => point.x));
  const maxX = Math.max(...vertices.map((point) => point.x));
  const minY = Math.min(...vertices.map((point) => point.y));
  const maxY = Math.max(...vertices.map((point) => point.y));
  const lotWidth = Math.max(maxX - minX, 0.1);
  const lotLength = Math.max(maxY - minY, 0.1);
  const diagramWidth = contentWidth - 16;
  const diagramHeight = 112;
  const scale = Math.min(diagramWidth / lotWidth, diagramHeight / lotLength);
  const drawnWidth = lotWidth * scale;
  const drawnHeight = lotLength * scale;
  const diagramLeft = margin + (contentWidth - drawnWidth) / 2;
  const diagramTop = y + (diagramHeight - drawnHeight) / 2;
  const mapX = (x: number) => diagramLeft + (x - minX) * scale;
  const mapY = (yValue: number) => diagramTop + (maxY - yValue) * scale;

  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.7);
  for (let index = 0; index < vertices.length; index += 1) {
    const start = vertices[index];
    const end = vertices[(index + 1) % vertices.length];
    pdf.line(mapX(start.x), mapY(start.y), mapX(end.x), mapY(end.y));
  }

  for (const section of props.sections) {
    const x = mapX(section.x);
    const top = mapY(section.y + section.length);
    const width = section.width * scale;
    const height = section.length * scale;
    pdf.setDrawColor(...parseColor(section.stroke, [51, 65, 85]));
    pdf.setFillColor(...parseColor(section.color, [219, 234, 254]));
    pdf.setLineWidth(0.35);
    pdf.rect(x, top, width, height, 'FD');
    if (width > 12 && height > 6) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6);
      pdf.setTextColor(15, 23, 42);
      pdf.text(section.name, x + width / 2, top + height / 2, {
        align: 'center',
        maxWidth: width - 2,
      });
    }
  }

  for (const wall of props.walls) {
    pdf.setDrawColor(...(wall.type === 'partition' ? [100, 116, 139] : [30, 41, 59]));
    pdf.setLineWidth(Math.max(0.25, Math.min(1.1, wall.thickness * scale)));
    pdf.line(mapX(wall.x1), mapY(wall.y1), mapX(wall.x2), mapY(wall.y2));
  }

  for (const column of props.columns) {
    const centerX = mapX(column.x);
    const centerY = mapY(column.y);
    const width = Math.max(1.2, column.width * scale);
    const height = Math.max(1.2, column.depth * scale);
    pdf.setDrawColor(37, 99, 235);
    pdf.setFillColor(37, 99, 235);
    if (column.shape === 'circle') pdf.ellipse(centerX, centerY, width / 2, height / 2, 'F');
    else pdf.rect(centerX - width / 2, centerY - height / 2, width, height, 'F');
  }

  y = diagramTop + diagramHeight + 5;
  writeBlock('Plano esquemático · linderos, ambientes, muros y columnas (unidades en metros)', {
    fontSize: 8,
    color: [71, 85, 105],
    gap: 5,
  });
  writeHeading('Ambientes');
  for (const section of props.sections) {
    writeBlock(
      `${section.name} (${section.category}) · ${section.width.toFixed(2)} × ${section.length.toFixed(2)} m · ${(section.width * section.length).toFixed(2)} m² · ubicación (${section.x.toFixed(2)}, ${section.y.toFixed(2)})`,
      { fontSize: 9, gap: 2 }
    );
  }
  if (props.sections.length === 0) writeBlock('No hay ambientes definidos en el diseño.');

  writeHeading('Muros');
  for (const wall of props.walls) {
    const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
    writeBlock(
      `${wall.label} · ${wall.type} · ${length.toFixed(2)} m · espesor ${wall.thickness.toFixed(2)} m · abertura: ${wall.opening}${wall.opening === 'none' ? '' : ` (${wall.openingWidth.toFixed(2)} m)`}`,
      { fontSize: 9, gap: 2 }
    );
  }
  if (props.walls.length === 0) writeBlock('No hay muros definidos en el diseño.');

  writeHeading('Columnas');
  for (const column of props.columns) {
    writeBlock(
      `${column.code} · ${column.shape} ${column.width.toFixed(2)} × ${column.depth.toFixed(2)} m · centro (${column.x.toFixed(2)}, ${column.y.toFixed(2)}) · origen ${column.origin === 'auto' ? 'automático' : 'manual'}`,
      { fontSize: 9, gap: 2 }
    );
  }
  if (props.columns.length === 0) writeBlock('No hay columnas definidas en el diseño.');

  writeHeading('2. Resultado del análisis con IA');
  if (props.stage2Report) {
    const report = props.stage2Report;
    writeBlock(`Normativa: ${report.analysis.normaPrincipal} · País: ${report.country === 'PE' ? 'Perú' : 'Colombia'}`);
    writeBlock(`Parámetros: ${report.context.floors} piso(s) · ${report.context.structuralSystem} · ${report.context.seismicZone} · ${report.context.soilType}`);
    writeBlock(`Analizado: ${new Date(report.analyzedAt).toLocaleString(report.country === 'PE' ? 'es-PE' : 'es-CO')}`, { gap: 4 });
    writeBlock('Resumen ejecutivo', { bold: true, color: [30, 41, 59], gap: 1 });
    writeBlock(report.analysis.resumenEjecutivo, { gap: 4 });
    for (const item of report.analysis.evaluacionNormativa) {
      const status = item.estado === 'cumple' ? 'Cumple' : item.estado === 'no_cumple' ? 'No cumple' : 'Observación';
      writeBlock(`${item.codigoNorma} · ${item.criterio} · ${status}`, { bold: true, color: [30, 41, 59], gap: 1 });
      writeBlock(item.detalle, { gap: 3 });
    }
    writeBlock('Recomendaciones estructurales', { bold: true, color: [30, 41, 59], gap: 1 });
    for (const recommendation of report.analysis.recomendacionesEstructurales) {
      writeBlock(`• ${recommendation}`, { gap: 1 });
    }
    writeBlock('Recomendaciones arquitectónicas', { bold: true, color: [30, 41, 59], gap: 1 });
    for (const recommendation of report.analysis.recomendacionesArquitectonicas) {
      writeBlock(`• ${recommendation}`, { gap: 1 });
    }
  } else {
    writeBlock('El análisis de IA todavía no se ha ejecutado.');
  }

  writeHeading('3. Presupuesto, metrados y materiales');
  if (props.stage3Report) {
    const { settings, summary } = props.stage3Report;
    const finishLabels = { casco: 'Obra gris / casco', estandar: 'Estándar', superior: 'Superior' };
    const foundationLabels = { zapatas: 'Zapatas y cimiento corrido', platea: 'Platea de cimentación' };
    writeBlock(`Parámetros: ${settings.floors} piso(s) · altura ${settings.floorHeight.toFixed(2)} m · acabados ${finishLabels[settings.finishLevel]} · ${foundationLabels[settings.foundationType]} · imprevistos ${settings.contingencyPct}%`, { gap: 4 });
    writeBlock(`Costo directo: ${formatMoney(summary.directCost)} · Imprevistos: ${formatMoney(summary.contingencyCost)} · Total estimado: ${formatMoney(summary.totalCost)} · Costo por m²: ${formatMoney(summary.costPerSqm)}`, { bold: true, gap: 4 });
    writeBlock(`Área construida total: ${summary.totalBuiltArea.toFixed(2)} m²`, { gap: 4 });
    writeBlock('Partidas y metrados', { bold: true, color: [30, 41, 59], gap: 1 });
    for (const item of summary.items) {
      writeBlock(`${item.category} · ${item.name}`, { bold: true, color: [30, 41, 59], gap: 1 });
      writeBlock(`Metrado: ${item.quantity.toFixed(2)} ${item.unit} · Precio unitario: ${formatMoney(item.unitPrice)} · Subtotal: ${formatMoney(item.quantity * item.unitPrice)}`);
      writeBlock(`Criterio: ${item.formulaHint}`, { fontSize: 9, color: [71, 85, 105], gap: 3 });
    }
    const materials = summary.materials;
    writeBlock('Materiales estimados', { bold: true, color: [30, 41, 59], gap: 1 });
    writeBlock(`Concreto: ${materials.concreteM3.toFixed(2)} m³ · Acero: ${materials.steelKg.toLocaleString()} kg · ${materials.brickLabel}: ${materials.bricksCount.toLocaleString()} · Cemento: ${materials.cementBags} bolsas · Arena: ${materials.sandM3.toFixed(2)} m³ · Piedra/grava: ${materials.stoneM3.toFixed(2)} m³`);
  } else {
    writeBlock('El presupuesto todavía no está disponible.');
  }

  writeHeading('4. Auditoría automática de diseño y normativa');
  for (const check of technicalChecks.value) {
    const status = check.severity === 'cumple' ? 'Cumple' : check.severity === 'critico' ? 'Riesgo crítico' : 'Observación';
    writeBlock(`${check.normRef} | ${status}`, { bold: true, color: [30, 41, 59], gap: 1 });
    writeBlock(check.title, { bold: true, gap: 1 });
    writeBlock(`Hallazgo: ${check.finding}`, { gap: 1 });
    writeBlock(`Acción recomendada: ${check.recommendation}`, { gap: 4 });
  }

  writeHeading('5. Verificación técnica de ejecución en obra');
  for (const item of fieldChecklist.value) {
    const verified = checkedFieldIds.value.has(item.id);
    const status = verified ? 'Verificado' : item.riskIfMissing === 'critico' ? 'Pendiente (Crítico)' : 'Pendiente (Moderado)';
    writeBlock(`${item.group} | ${item.normRef} | ${status}`, { bold: true, color: [30, 41, 59], gap: 1 });
    writeBlock(item.label, { gap: 4 });
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Página ${page} de ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  const projectSlug = (props.projectName || 'vivienda')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  pdf.save(`informe-integral-${projectSlug || 'vivienda'}-${props.country.toLowerCase()}.pdf`);
}
</script>

<template>
  <div class="flex-1 overflow-y-auto bg-slate-50">
    <div class="max-w-6xl mx-auto p-6 space-y-6">
      <!-- Header -->
      <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2 text-xs text-slate-500">
            <span>Etapa 4</span>
            <span aria-hidden="true">·</span>
            <span>{{ country === 'PE' ? 'Reglamento Nacional de Edificaciones (RNE)' : 'Norma Sismo Resistente (NSR-10)' }}</span>
          </div>
          <h1 class="font-display text-xl font-semibold text-slate-900">
            Evaluación de Construcción, Riesgos y Cumplimiento Normativo
          </h1>
          <p class="text-xs text-slate-600">
            Diagnóstico automático de la geometría del plano combinado con requisitos obligatorios de ejecución en obra.
          </p>
        </div>

        <button
          type="button"
          @click="downloadEvaluationReport"
          class="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download class="w-3.5 h-3.5" />
          <span>Descargar Informe JSON</span>
        </button>
      </div>

      <!-- Risk Summary Strip -->
      <div class="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-xs text-slate-500">Riesgos Críticos</div>
            <div class="text-2xl font-semibold font-mono-num text-red-700 mt-0.5">{{ criticalCount }}</div>
          </div>
          <ShieldAlert class="w-5 h-5 text-red-600" />
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-xs text-slate-500">Observaciones / Moderados</div>
            <div class="text-2xl font-semibold font-mono-num text-amber-700 mt-0.5">{{ warningCount }}</div>
          </div>
          <AlertTriangle class="w-5 h-5 text-amber-600" />
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-xs text-slate-500">Controles Cumplidos</div>
            <div class="text-2xl font-semibold font-mono-num text-emerald-700 mt-0.5">{{ passedCount }}</div>
          </div>
          <CheckCircle2 class="w-5 h-5 text-emerald-600" />
        </div>
      </div>

      <!-- 1. Auditoría Geométrica Automática del Plano -->
      <section class="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-200">
          <h2 class="text-sm font-semibold text-slate-900">1. Auditoría Automática de Diseño y Normativa</h2>
        </div>
        <div class="divide-y divide-slate-100">
          <div
            v-for="check in technicalChecks"
            :key="check.id"
            class="px-5 py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
          >
            <div class="space-y-1 max-w-3xl">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="font-mono-num font-semibold text-slate-700">{{ check.normRef }}</span>
                <span class="text-slate-300" aria-hidden="true">·</span>
                <span class="font-semibold text-slate-900">{{ check.title }}</span>
              </div>
              <p class="text-xs text-slate-700">{{ check.finding }}</p>
              <p class="text-[11px] text-slate-500">Acción recomendada: {{ check.recommendation }}</p>
            </div>

            <div class="flex items-center gap-1.5 text-xs font-medium shrink-0">
              <CheckCircle2 v-if="check.severity === 'cumple'" class="w-4 h-4 text-emerald-600" />
              <ShieldAlert v-else-if="check.severity === 'critico'" class="w-4 h-4 text-red-600" />
              <AlertTriangle v-else class="w-4 h-4 text-amber-600" />
              <span
                :class="
                  check.severity === 'cumple'
                    ? 'text-emerald-700'
                    : check.severity === 'critico'
                      ? 'text-red-700'
                      : 'text-amber-700'
                "
              >
                {{
                  check.severity === 'cumple'
                    ? 'Cumple'
                    : check.severity === 'critico'
                      ? 'Riesgo crítico'
                      : 'Observación'
                }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Lista de Verificación de Obra y Mitigación de Riesgos -->
      <section class="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold text-slate-900">2. Verificación Técnica de Ejecución en Obra</h2>
            <p class="text-[11px] text-slate-500">
              Marca los requisitos validados por tu ingeniero o maestro de obra para actualizar la matriz de riesgos.
            </p>
          </div>
          <span class="text-xs font-mono-num text-slate-600">
            {{ checkedFieldIds.size }} / {{ fieldChecklist.length }} verificados
          </span>
        </div>

        <div class="divide-y divide-slate-100">
          <label
            v-for="item in fieldChecklist"
            :key="item.id"
            class="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/70 cursor-pointer"
          >
            <div class="flex items-start gap-3">
              <input
                type="checkbox"
                :checked="checkedFieldIds.has(item.id)"
                @change="toggleFieldCheck(item.id)"
                class="mt-0.5 rounded border-slate-300 accent-blue-600"
              />
              <div class="space-y-0.5">
                <div class="text-xs font-medium text-slate-900">{{ item.label }}</div>
                <div class="text-[11px] text-slate-500">
                  <span>{{ item.group }}</span>
                  <span aria-hidden="true"> · </span>
                  <span class="font-mono-num">{{ item.normRef }}</span>
                </div>
              </div>
            </div>

            <span
              class="text-[11px] font-medium shrink-0"
              :class="
                checkedFieldIds.has(item.id)
                  ? 'text-emerald-700'
                  : item.riskIfMissing === 'critico'
                    ? 'text-red-700'
                    : 'text-amber-700'
              "
            >
              {{
                checkedFieldIds.has(item.id)
                  ? 'Verificado'
                  : item.riskIfMissing === 'critico'
                    ? 'Pendiente (Crítico)'
                    : 'Pendiente (Moderado)'
              }}
            </span>
          </label>
        </div>
      </section>

      <div class="flex justify-end pb-2">
        <button
          type="button"
          @click="downloadEvaluationPdf"
          class="flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
        >
          <Download class="w-3.5 h-3.5" />
          <span>Descargar informe integral en PDF</span>
        </button>
      </div>
    </div>
  </div>
</template>
