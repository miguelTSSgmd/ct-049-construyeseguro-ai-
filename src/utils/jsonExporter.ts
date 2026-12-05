import type {
  CountryCode,
  FloorSection,
  LotDimensions,
  LotShape,
  StructuralColumn,
  StructuralConfig,
  WallSegment,
} from '@/src/types/floorplan';
import { computePolygonArea, computePolygonPerimeter, getLotPolygon } from '@/src/utils/lotGeometry';

export interface FloorplanJsonExport {
  esquema: string;
  version: string;
  exportadoEn: string;
  unidad: 'metros';
  proyecto: {
    nombre: string;
    pais: string;
    codigoPais: CountryCode;
  };
  terreno: {
    forma: LotShape;
    medidas: LotDimensions;
    vertices: { x: number; y: number }[];
    areaM2: number;
    perimetroM: number;
  };
  secciones: Array<{
    id: string;
    tipo: string;
    nombre: string;
    categoria: string;
    x: number;
    y: number;
    anchoM: number;
    largoM: number;
    areaM2: number;
  }>;
  muros: Array<{
    id: string;
    seccionId: string | null;
    orientacion: string;
    etiqueta: string;
    inicio: { x: number; y: number };
    fin: { x: number; y: number };
    longitudM: number;
    espesorM: number;
    tipo: string;
    abertura: {
      tipo: string;
      anchoM: number;
      posicionRelativa: number;
    };
  }>;
  columnas: Array<{
    id: string;
    codigo: string;
    centro: { x: number; y: number };
    anchoM: number;
    profundidadM: number;
    forma: string;
    origen: 'automatico' | 'manual';
    bloqueada: boolean;
    eje: string | null;
  }>;
  configuracionEstructural: {
    luzMaximaM: number;
    seccionColumnaDefectoM: { ancho: number; profundidad: number; forma: string };
    toleranciaEjesM: number;
    recalculoAutomatico: boolean;
  };
  resumen: {
    areaTerrenoM2: number;
    areaConstruidaM2: number;
    porcentajeOcupacion: number;
    totalSecciones: number;
    totalMuros: number;
    longitudTotalMurosM: number;
    totalColumnas: number;
    columnasAutomaticas: number;
    columnasManuales: number;
  };
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildFloorplanJson(params: {
  projectName: string;
  country: CountryCode;
  lotShape: LotShape;
  lotDimensions: LotDimensions;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  structuralConfig: StructuralConfig;
}): FloorplanJsonExport {
  const { projectName, country, lotShape, lotDimensions, sections, walls, columns, structuralConfig } = params;
  const polygon = getLotPolygon(lotShape, lotDimensions);
  const lotArea = r2(computePolygonArea(polygon));
  const lotPerimeter = r2(computePolygonPerimeter(polygon));

  const builtArea = r2(sections.reduce((acc, s) => acc + s.width * s.length, 0));
  const occupancy = lotArea > 0 ? r2((builtArea / lotArea) * 100) : 0;

  let totalWallLength = 0;
  const mappedWalls = walls.map((w) => {
    const len = r2(Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
    totalWallLength += len;
    return {
      id: w.id,
      seccionId: w.sectionId,
      orientacion: w.orientation,
      etiqueta: w.label,
      inicio: { x: r2(w.x1), y: r2(w.y1) },
      fin: { x: r2(w.x2), y: r2(w.y2) },
      longitudM: len,
      espesorM: r2(w.thickness),
      tipo: w.type,
      abertura: {
        tipo: w.opening,
        anchoM: r2(w.openingWidth),
        posicionRelativa: r2(w.openingOffset),
      },
    };
  });

  const autoCols = columns.filter((c) => c.origin === 'auto').length;
  const manualCols = columns.filter((c) => c.origin === 'manual').length;

  return {
    esquema: 'construyeseguro-ai-plano-vivienda',
    version: '1.0',
    exportadoEn: new Date().toISOString(),
    unidad: 'metros',
    proyecto: {
      nombre: projectName || 'Vivienda Residencial',
      pais: country === 'CO' ? 'Colombia' : 'Perú',
      codigoPais: country,
    },
    terreno: {
      forma: lotShape,
      medidas: { ...lotDimensions },
      vertices: polygon.map((p) => ({ x: r2(p.x), y: r2(p.y) })),
      areaM2: lotArea,
      perimetroM: lotPerimeter,
    },
    secciones: sections.map((s) => ({
      id: s.id,
      tipo: s.typeKey,
      nombre: s.name,
      categoria: s.category,
      x: r2(s.x),
      y: r2(s.y),
      anchoM: r2(s.width),
      largoM: r2(s.length),
      areaM2: r2(s.width * s.length),
    })),
    muros: mappedWalls,
    columnas: columns.map((c) => ({
      id: c.id,
      codigo: c.code,
      centro: { x: r2(c.x), y: r2(c.y) },
      anchoM: r2(c.width),
      profundidadM: r2(c.depth),
      forma: c.shape,
      origen: c.origin === 'auto' ? 'automatico' : 'manual',
      bloqueada: c.locked,
      eje: c.axisX && c.axisY ? `${c.axisX}-${c.axisY}` : null,
    })),
    configuracionEstructural: {
      luzMaximaM: r2(structuralConfig.maxSpan),
      seccionColumnaDefectoM: {
        ancho: r2(structuralConfig.defaultColumnWidth),
        profundidad: r2(structuralConfig.defaultColumnDepth),
        forma: structuralConfig.defaultColumnShape,
      },
      toleranciaEjesM: r2(structuralConfig.snapAxisTolerance),
      recalculoAutomatico: structuralConfig.autoRecalculate,
    },
    resumen: {
      areaTerrenoM2: lotArea,
      areaConstruidaM2: builtArea,
      porcentajeOcupacion: occupancy,
      totalSecciones: sections.length,
      totalMuros: walls.length,
      longitudTotalMurosM: r2(totalWallLength),
      totalColumnas: columns.length,
      columnasAutomaticas: autoCols,
      columnasManuales: manualCols,
    },
  };
}

export function downloadFloorplanJson(data: FloorplanJsonExport, filename = 'plano-vivienda.json') {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
