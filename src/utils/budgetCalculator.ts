import type {
  CountryCode,
  FloorSection,
  StructuralColumn,
  WallSegment,
} from '@/src/types/floorplan';

export type FinishLevel = 'casco' | 'estandar' | 'superior';
export type FoundationType = 'zapatas' | 'platea';

export interface BudgetSettings {
  floors: number;
  floorHeight: number; // metros (ej. 2.60)
  finishLevel: FinishLevel;
  foundationType: FoundationType;
  contingencyPct: number; // % imprevistos / gastos generales
}

export interface BudgetLineItem {
  id: string;
  category: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  formulaHint: string;
}

export interface MaterialEstimates {
  concreteM3: number;
  steelKg: number;
  bricksCount: number;
  brickLabel: string;
  cementBags: number;
  sandM3: number;
  stoneM3: number;
}

export interface BudgetSummary {
  currencyCode: 'PEN' | 'COP';
  currencySymbol: string;
  locale: string;
  items: BudgetLineItem[];
  materials: MaterialEstimates;
  directCost: number;
  contingencyCost: number;
  totalCost: number;
  costPerSqm: number;
  totalBuiltArea: number;
}

export interface BudgetReport {
  settings: BudgetSettings;
  summary: BudgetSummary;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getDefaultUnitPrices(country: CountryCode, finish: FinishLevel): Record<string, number> {
  const finishMult = finish === 'casco' ? 0.45 : finish === 'superior' ? 1.45 : 1.0;

  if (country === 'PE') {
    // Precios referenciales en Soles (S/) - Perú
    return {
      excavacion: 65,
      cimentacion_concreto: 410,
      columnas_concreto: 540,
      acero_estructural: 6.2,
      encofrado: 58,
      muros_albanileria: 92,
      losa_entrepiso: 235,
      tarrajeo_pintura: Math.round(48 * finishMult),
      pisos_contrapiso: Math.round(95 * finishMult),
      carpinteria_vanos: Math.round(520 * finishMult),
      instalaciones_sanitarias: Math.round(320 * (finish === 'casco' ? 0.7 : finishMult)),
      instalaciones_electricas: Math.round(145 * (finish === 'casco' ? 0.7 : finishMult)),
    };
  }

  // Precios referenciales en Pesos Colombianos (COP $) - Colombia
  return {
    excavacion: 68000,
    cimentacion_concreto: 590000,
    columnas_concreto: 780000,
    acero_estructural: 6800,
    encofrado: 64000,
    muros_albanileria: 112000,
    losa_entrepiso: 295000,
    tarrajeo_pintura: Math.round(56000 * finishMult),
    pisos_contrapiso: Math.round(115000 * finishMult),
    carpinteria_vanos: Math.round(680000 * finishMult),
    instalaciones_sanitarias: Math.round(390000 * (finish === 'casco' ? 0.7 : finishMult)),
    instalaciones_electricas: Math.round(175000 * (finish === 'casco' ? 0.7 : finishMult)),
  };
}

export function calculateFloorplanBudget(params: {
  country: CountryCode;
  sections: FloorSection[];
  walls: WallSegment[];
  columns: StructuralColumn[];
  settings: BudgetSettings;
  customPrices?: Record<string, number>;
}): BudgetSummary {
  const { country, sections, walls, columns, settings, customPrices } = params;
  const floors = Math.max(1, settings.floors);
  const floorHeight = Math.max(2.1, settings.floorHeight);

  const builtAreaPerFloor = sections.reduce((acc, s) => acc + s.width * s.length, 0);
  const totalBuiltArea = r2(builtAreaPerFloor * floors);

  // Longitudes y áreas netas de muros
  let totalWallLen = 0;
  let structuralWallLen = 0;
  let netWallAreaPerFloor = 0;
  let doorCount = 0;
  let windowArea = 0;

  for (const w of walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    totalWallLen += len;
    if (w.type !== 'partition') structuralWallLen += len;

    let openingArea = 0;
    if (w.opening === 'door') {
      doorCount += 1;
      openingArea = Math.min(len, w.openingWidth) * 2.1;
    } else if (w.opening === 'window') {
      const winA = Math.min(len, w.openingWidth) * 1.2;
      windowArea += winA;
      openingArea = winA;
    }
    netWallAreaPerFloor += Math.max(0, len * floorHeight - openingArea);
  }

  const netWallAreaTotal = r2(netWallAreaPerFloor * floors);

  // Columnas: volumen de concreto y área de encofrado
  const colConcretePerFloor = columns.reduce(
    (acc, c) =>
      acc +
      (c.shape === 'circle'
        ? Math.PI * Math.pow(Math.max(c.width, c.depth) / 2, 2) * floorHeight
        : c.width * c.depth * floorHeight),
    0
  );
  const colFormworkPerFloor = columns.reduce(
    (acc, c) =>
      acc +
      (c.shape === 'circle'
        ? Math.PI * Math.max(c.width, c.depth) * floorHeight
        : 2 * (c.width + c.depth) * floorHeight),
    0
  );
  const totalColConcrete = r2(colConcretePerFloor * floors);
  const totalColFormwork = r2(colFormworkPerFloor * floors);

  // Cimentación
  const footingCount = Math.max(columns.length, 4);
  const footingVol = footingCount * (floors >= 2 ? 1.2 * 1.2 * 0.5 : 1.0 * 1.0 * 0.45);
  const trenchVol = structuralWallLen * 0.45 * 0.7;
  const excavationVol =
    settings.foundationType === 'platea'
      ? r2(builtAreaPerFloor * 0.45)
      : r2(footingVol * 1.6 + trenchVol * 1.15);
  const foundationConcreteVol =
    settings.foundationType === 'platea'
      ? r2(builtAreaPerFloor * 0.25)
      : r2(footingVol + structuralWallLen * 0.4 * 0.55);

  // Vigas y losa de entrepiso/techo
  const slabAreaTotal = r2(builtAreaPerFloor * floors);
  const slabConcreteM3 = slabAreaTotal * 0.12; // losa aligerada equivalente
  const beamsConcreteM3 = totalWallLen * 0.2 * 0.3 * floors;

  // Acero corrugado estimado (cuantías típicas: cimentación 45 kg/m³, columnas 115 kg/m³, vigas/losas 85 kg/m³)
  const totalSteelKg = Math.round(
    foundationConcreteVol * 45 +
      totalColConcrete * 115 +
      (slabConcreteM3 + beamsConcreteM3) * 85
  );

  // Revestimientos y acabados
  const plasterAndPaintArea = r2((netWallAreaTotal * 2 + slabAreaTotal) * (settings.finishLevel === 'casco' ? 0.5 : 1));
  const flooringArea = r2(totalBuiltArea);
  const totalOpeningsCount = Math.max(1, doorCount + Math.round(windowArea / 1.5)) * floors;

  // Puntos sanitarios y eléctricos estimados por secciones
  const wetRooms = sections.filter((s) => ['bano', 'cocina', 'lavanderia'].includes(s.typeKey)).length;
  const sanitaryPoints = Math.max(4, wetRooms * 4) * floors;
  const electricalPoints = Math.max(8, sections.length * 5) * floors;

  const defaults = getDefaultUnitPrices(country, settings.finishLevel);
  const price = (id: string) => customPrices?.[id] ?? defaults[id] ?? 0;

  const items: BudgetLineItem[] = [
    {
      id: 'excavacion',
      category: 'Obras Preliminares y Movimiento de Tierras',
      name:
        settings.foundationType === 'platea'
          ? 'Excavación masiva para platea de cimentación'
          : 'Excavación de zanjas y zapatas de cimentación',
      unit: 'm³',
      quantity: excavationVol,
      unitPrice: price('excavacion'),
      formulaHint: 'Calculado desde zapatas bajo columnas y cimientos de muros portantes',
    },
    {
      id: 'cimentacion_concreto',
      category: 'Estructura y Concreto Armado',
      name:
        settings.foundationType === 'platea'
          ? 'Concreto estructural en platea de cimentación'
          : 'Concreto en zapatas y cimientos corridos',
      unit: 'm³',
      quantity: foundationConcreteVol,
      unitPrice: price('cimentacion_concreto'),
      formulaHint: `${columns.length} apoyos de columna + ${r2(structuralWallLen)} m de muro portante`,
    },
    {
      id: 'columnas_concreto',
      category: 'Estructura y Concreto Armado',
      name: 'Concreto en columnas estructurales (f’c = 210 kg/cm² / 3000 psi)',
      unit: 'm³',
      quantity: totalColConcrete,
      unitPrice: price('columnas_concreto'),
      formulaHint: `${columns.length} columnas × ${floorHeight.toFixed(2)} m altura × ${floors} piso(s)`,
    },
    {
      id: 'encofrado',
      category: 'Estructura y Concreto Armado',
      name: 'Encofrado y desencofrado de columnas',
      unit: 'm²',
      quantity: totalColFormwork,
      unitPrice: price('encofrado'),
      formulaHint: 'Perímetro total de caras de columnas × altura libre',
    },
    {
      id: 'acero_estructural',
      category: 'Estructura y Concreto Armado',
      name: 'Acero corrugado fy = 4200 kg/cm² (cimentación, columnas y vigas)',
      unit: 'kg',
      quantity: totalSteelKg,
      unitPrice: price('acero_estructural'),
      formulaHint: 'Cuantía estimada según volumen estructural por nivel',
    },
    {
      id: 'muros_albanileria',
      category: 'Albañilería / Mampostería',
      name:
        country === 'PE'
          ? 'Muros de ladrillo King Kong 18 huecos asentado de soga'
          : 'Muros en bloque estructural / ladrillo tolete',
      unit: 'm²',
      quantity: netWallAreaTotal,
      unitPrice: price('muros_albanileria'),
      formulaHint: `${r2(totalWallLen)} m de muros descontando puertas y ventanas`,
    },
    {
      id: 'losa_entrepiso',
      category: 'Estructura y Concreto Armado',
      name:
        country === 'PE'
          ? 'Losa aligerada e = 20 cm (incluye vigas y ladrillo de techo)'
          : 'Placa de entrepiso / cubierta aligerada (incluye vigas)',
      unit: 'm²',
      quantity: slabAreaTotal,
      unitPrice: price('losa_entrepiso'),
      formulaHint: 'Área construida total por número de pisos',
    },
    {
      id: 'tarrajeo_pintura',
      category: 'Revestimientos y Acabados',
      name:
        country === 'PE'
          ? 'Tarrajeo frotachado y pintura en muros y cielorraso'
          : 'Pañete, estuco y pintura en muros y placa',
      unit: 'm²',
      quantity: plasterAndPaintArea,
      unitPrice: price('tarrajeo_pintura'),
      formulaHint: 'Ambas caras de muros netos + superficie de techo',
    },
    {
      id: 'pisos_contrapiso',
      category: 'Revestimientos y Acabados',
      name: 'Falso piso / contrapiso y revestimiento cerámico o porcelanato',
      unit: 'm²',
      quantity: flooringArea,
      unitPrice: price('pisos_contrapiso'),
      formulaHint: `${sections.length} secciones diseñadas × ${floors} piso(s)`,
    },
    {
      id: 'carpinteria_vanos',
      category: 'Carpintería y Vanos',
      name: 'Puertas de madera y ventanas con vidrio templado/aluminio',
      unit: 'und',
      quantity: totalOpeningsCount,
      unitPrice: price('carpinteria_vanos'),
      formulaHint: 'Estimado según vanos de puerta y ventana definidos en muros',
    },
    {
      id: 'instalaciones_sanitarias',
      category: 'Instalaciones',
      name: 'Salidas de agua fría, desagüe y ventilación sanitaria',
      unit: 'pto',
      quantity: sanitaryPoints,
      unitPrice: price('instalaciones_sanitarias'),
      formulaHint: 'Estimado según baños, cocina y lavandería del plano',
    },
    {
      id: 'instalaciones_electricas',
      category: 'Instalaciones',
      name: 'Puntos eléctricos (luminarias, tomacorrientes y tablero)',
      unit: 'pto',
      quantity: electricalPoints,
      unitPrice: price('instalaciones_electricas'),
      formulaHint: 'Distribución promedio por ambiente proyectado',
    },
  ];

  // Resumen de insumos físicos
  const concreteM3 = r2(foundationConcreteVol + totalColConcrete + slabConcreteM3 + beamsConcreteM3);
  const bricksPerSqm = country === 'PE' ? 38 : 13.5; // King Kong ~38 und/m2, Bloque ~13.5 und/m2
  const bricksCount = Math.ceil(netWallAreaTotal * bricksPerSqm * 1.05);
  const cementBags = Math.ceil(concreteM3 * 8.5 + netWallAreaTotal * 0.35);
  const sandM3 = r2(concreteM3 * 0.55 + netWallAreaTotal * 0.03);
  const stoneM3 = r2(concreteM3 * 0.8);

  const directCost = items.reduce((acc, it) => acc + it.quantity * it.unitPrice, 0);
  const contingencyCost = directCost * (settings.contingencyPct / 100);
  const totalCost = directCost + contingencyCost;
  const costPerSqm = totalBuiltArea > 0 ? totalCost / totalBuiltArea : 0;

  return {
    currencyCode: country === 'PE' ? 'PEN' : 'COP',
    currencySymbol: country === 'PE' ? 'S/' : '$',
    locale: country === 'PE' ? 'es-PE' : 'es-CO',
    items,
    materials: {
      concreteM3,
      steelKg: totalSteelKg,
      bricksCount,
      brickLabel: country === 'PE' ? 'Ladrillos King Kong 18H (incl. 5% desp.)' : 'Bloques / Ladrillos (incl. 5% desp.)',
      cementBags,
      sandM3,
      stoneM3,
    },
    directCost,
    contingencyCost,
    totalCost,
    costPerSqm,
    totalBuiltArea,
  };
}
