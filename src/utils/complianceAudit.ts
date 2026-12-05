import type {
  CountryCode,
  FloorSection,
  Point2D,
  StructuralColumn,
  WallSegment,
} from '@/src/types/floorplan';
import { isSectionInsideLot, sectionsOverlap } from '@/src/utils/lotGeometry';

export type ComplianceSeverity = 'cumple' | 'advertencia' | 'critico';

export interface TechnicalCheckResult {
  id: string;
  normRef: string;
  title: string;
  severity: ComplianceSeverity;
  finding: string;
  recommendation: string;
}

export interface FieldChecklistItem {
  id: string;
  group: string;
  label: string;
  normRef: string;
  riskIfMissing: 'critico' | 'moderado';
}

export function runPlanTechnicalAudit(params: {
  country: CountryCode;
  lotPolygon: Point2D[];
  lotArea: number;
  builtArea: number;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  maxSpan: number;
}): TechnicalCheckResult[] {
  const { country, lotPolygon, lotArea, builtArea, sections, walls, columns, maxSpan } = params;
  const results: TechnicalCheckResult[] = [];

  const normPrefix = country === 'PE' ? 'RNE' : 'NSR-10';

  // 1. Límites del terreno y superposiciones
  const outSections = sections.filter((s) => !isSectionInsideLot(s, lotPolygon));
  let overlapCount = 0;
  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      if (sectionsOverlap(sections[i], sections[j])) overlapCount += 1;
    }
  }

  results.push({
    id: 'lot-bounds',
    normRef: country === 'PE' ? 'RNE A.010 / A.020' : 'Norma Urbanística / NSR-10',
    title: 'Ocupación dentro de linderos y geometría sin solapes',
    severity: outSections.length > 0 ? 'critico' : overlapCount > 0 ? 'advertencia' : 'cumple',
    finding:
      outSections.length > 0
        ? `${outSections.length} sección(es) exceden los límites del terreno (${outSections.map((s) => s.name).join(', ')}).`
        : overlapCount > 0
          ? `Se detectaron ${overlapCount} superposición(es) entre secciones.`
          : 'Todas las secciones respetan el polígono del terreno y no se superponen.',
    recommendation:
      outSections.length > 0 || overlapCount > 0
        ? 'Reubica o ajusta las medidas en Etapa 1 para mantener la construcción dentro de los linderos.'
        : 'Mantener retiros reglamentarios verificados en escritura/parámetros urbanísticos.',
  });

  // 2. Área libre mínima
  const occupancyPct = lotArea > 0 ? (builtArea / lotArea) * 100 : 0;
  const freePct = Math.max(0, 100 - occupancyPct);
  results.push({
    id: 'free-area',
    normRef: country === 'PE' ? 'RNE A.020 (Área libre 30%)' : 'POT / NSR-10 Iluminación y Ventilación',
    title: 'Área libre para iluminación y ventilación natural',
    severity:
      builtArea === 0
        ? 'advertencia'
        : occupancyPct > 75
          ? 'critico'
          : occupancyPct > 70
            ? 'advertencia'
            : 'cumple',
    finding:
      builtArea === 0
        ? 'Aún no hay secciones construidas en el plano.'
        : `Ocupación en primer piso: ${occupancyPct.toFixed(1)}% · Área libre disponible: ${freePct.toFixed(1)}%.`,
    recommendation:
      occupancyPct > 70
        ? 'Considera reducir la ocupación o dejar patios interiores para garantizar iluminación y ventilación reglamentaria (mín. 30% recomendado en vivienda unifamiliar).'
        : 'El porcentaje de área libre permite ventilación cruzada e iluminación natural adecuada.',
  });

  // 3. Espesor de muros portantes
  const structuralWalls = walls.filter((w) => w.type !== 'partition');
  const thinStructural = structuralWalls.filter((w) => w.thickness < 0.145);
  results.push({
    id: 'wall-thickness',
    normRef: country === 'PE' ? 'RNE E.070 Art. 19' : 'NSR-10 Título D / E.3.3',
    title: 'Espesor mínimo en muros estructurales / portantes',
    severity:
      structuralWalls.length === 0
        ? 'advertencia'
        : thinStructural.length > 0
          ? 'critico'
          : 'cumple',
    finding:
      structuralWalls.length === 0
        ? 'No existen muros marcados como portantes o perimetrales.'
        : thinStructural.length > 0
          ? `${thinStructural.length} muro(s) estructural(es) tienen espesor menor a 15 cm.`
          : `Los ${structuralWalls.length} muros portantes cumplen con espesor ≥ 15 cm.`,
    recommendation:
      thinStructural.length > 0
        ? `En ${normPrefix}, los muros portantes de albañilería deben tener al menos 15 cm (o 25 cm en zonas sísmicas altas / edificios multifamiliares). Edita su espesor en Etapa 1.`
        : 'Verificar en obra la calidad del asentado y mortero según dosificación normativa.',
  });

  // 4. Confinamiento y luces máximas
  const longWalls = structuralWalls.filter((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 5.0);
  results.push({
    id: 'confinement-span',
    normRef: country === 'PE' ? 'RNE E.070 Art. 20 (Confinamiento)' : 'NSR-10 Título E.4 (Columnas de amarre)',
    title: 'Confinamiento sísmico y separación entre columnas',
    severity:
      columns.length < 4
        ? 'advertencia'
        : maxSpan > 5.0
          ? 'critico'
          : maxSpan > 4.5
            ? 'advertencia'
            : 'cumple',
    finding:
      `Configuración actual: ${columns.length} columnas con luz máxima de ${maxSpan.toFixed(2)} m (${longWalls.length} paños > 5.0 m subdivididos).`,
    recommendation:
      maxSpan > 4.5
        ? 'Se recomienda mantener luces entre columnas ≤ 4.50 m para albañilería confinada o diseñar vigas peraltadas si es sistema aporticado.'
        : 'La separación de columnas satisface criterios estándar de confinamiento.',
  });

  // 5. Aberturas críticas en muros portantes
  const wideOpenings = structuralWalls.filter((w) => {
    if (w.opening === 'none') return false;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    return len > 0 && w.openingWidth / len > 0.6;
  });
  results.push({
    id: 'wall-openings',
    normRef: country === 'PE' ? 'RNE E.070 (Vanos y dinteles)' : 'NSR-10 E.3.5 (Aberturas en muros)',
    title: 'Proporción de aberturas (puertas y ventanas) en muros portantes',
    severity: wideOpenings.length > 0 ? 'advertencia' : 'cumple',
    finding:
      wideOpenings.length > 0
        ? `${wideOpenings.length} muro(s) portante(s) tienen un vano que supera el 60% de su longitud.`
        : 'Las aberturas definidas mantienen rigidez lateral adecuada en los paños de muro.',
    recommendation:
      wideOpenings.length > 0
        ? 'Refuerza el borde de vanos amplios con columnetas de confinamiento y dintel continuo o reduce el ancho del vano.'
        : 'Incluir dinteles armados sobre todas las puertas y ventanas en planos constructivos.',
  });

  // 6. Dimensiones mínimas de ambientes
  const smallRooms = sections.filter((s) => {
    const minSide = Math.min(s.width, s.length);
    if (s.typeKey.includes('dormitorio')) return minSide < 2.4 || s.width * s.length < 6.0;
    if (s.typeKey === 'bano') return minSide < 1.2;
    if (s.typeKey === 'pasillo') return minSide < 0.9;
    return false;
  });
  results.push({
    id: 'room-dims',
    normRef: country === 'PE' ? 'RNE A.020 Cap. II' : 'Normativa Habitabilidad / NSR-10',
    title: 'Dimensiones mínimas de habitabilidad por ambiente',
    severity: smallRooms.length > 0 ? 'advertencia' : 'cumple',
    finding:
      smallRooms.length > 0
        ? `Ambientes con dimensión ajustada: ${smallRooms.map((s) => s.name).join(', ')}.`
        : 'Los ambientes cumplen con anchos mínimos funcionales para vivienda.',
    recommendation:
      smallRooms.length > 0
        ? 'Verifica que los dormitorios tengan lado mínimo ≥ 2.40 m, baños ≥ 1.20 m y pasillos ≥ 0.90 m.'
        : 'Distribución dimensional apta para mobiliario y circulación residencial.',
  });

  return results;
}

export function getFieldChecklist(country: CountryCode): FieldChecklistItem[] {
  if (country === 'PE') {
    return [
      {
        id: 'pe-ems',
        group: 'Suelos y Cimentación',
        label: 'Estudio de Mecánica de Suelos (EMS) o verificación de capacidad portante',
        normRef: 'RNE E.050',
        riskIfMissing: 'critico',
      },
      {
        id: 'pe-concreto',
        group: 'Calidad de Materiales',
        label: 'Concreto estructural f’c ≥ 210 kg/cm² en columnas, vigas y losas (probetas)',
        normRef: 'RNE E.060',
        riskIfMissing: 'critico',
      },
      {
        id: 'pe-ladrillo',
        group: 'Calidad de Materiales',
        label: 'Ladrillo sólido industrial (King Kong 18H, máx. 30% vacíos) en muros portantes',
        normRef: 'RNE E.070',
        riskIfMissing: 'critico',
      },
      {
        id: 'pe-dentado',
        group: 'Confinamiento Sísmico',
        label: 'Conexión dentada o mechas de anclaje entre albañilería y columnas de amarre',
        normRef: 'RNE E.070 Art. 11',
        riskIfMissing: 'moderado',
      },
      {
        id: 'pe-licencia',
        group: 'Gestión y Seguridad',
        label: 'Licencia de Edificación municipal y plan de seguridad en obra (G.050)',
        normRef: 'Ley 29090 / RNE G.050',
        riskIfMissing: 'moderado',
      },
    ];
  }

  return [
    {
      id: 'co-suelos',
      group: 'Suelos y Cimentación',
      label: 'Estudio geotécnico o verificación de estabilidad de suelos según Título H / E.2',
      normRef: 'NSR-10 Título H / E.2',
      riskIfMissing: 'critico',
    },
    {
      id: 'co-concreto',
      group: 'Calidad de Materiales',
      label: 'Concreto f’c ≥ 21 MPa (3000 psi) en elementos de confinamiento y pórticos',
      normRef: 'NSR-10 Título C',
      riskIfMissing: 'critico',
    },
    {
      id: 'co-mamposteria',
      group: 'Calidad de Materiales',
      label: 'Unidades de mampostería certificadas (NTC 4076 / 4205) para muros confinados',
      normRef: 'NSR-10 Título D / E.3',
      riskIfMissing: 'critico',
    },
    {
      id: 'co-diafragma',
      group: 'Confinamiento Sísmico',
      label: 'Viga de amarre continua en todos los muros confinados y nivel de cubierta',
      normRef: 'NSR-10 E.4.4',
      riskIfMissing: 'moderado',
    },
    {
      id: 'co-curaduria',
      group: 'Gestión y Seguridad',
      label: 'Licencia de construcción ante Curaduría Urbana y SST (Resolución 0312)',
      normRef: 'Decreto 1077 / SST',
      riskIfMissing: 'moderado',
    },
  ];
}
