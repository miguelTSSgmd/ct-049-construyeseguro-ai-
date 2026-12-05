import type {
  Point2D,
  StructuralAxis,
  StructuralColumn,
  StructuralConfig,
  WallSegment,
} from '@/src/types/floorplan';
import { nextId } from '@/src/utils/sectionCatalog';

const EPS = 1e-4;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function segmentIntersection(a: WallSegment, b: WallSegment): Point2D | null {
  const x1 = a.x1;
  const y1 = a.y1;
  const x2 = a.x2;
  const y2 = a.y2;
  const x3 = b.x1;
  const y3 = b.y1;
  const x4 = b.x2;
  const y4 = b.y2;

  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-6) return null; // Paralelos o colineales

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

  const tol = 0.03;
  if (t >= -tol && t <= 1 + tol && u >= -tol && u <= 1 + tol) {
    const clampedT = Math.max(0, Math.min(1, t));
    return {
      x: x1 + clampedT * (x2 - x1),
      y: y1 + clampedT * (y2 - y1),
    };
  }
  return null;
}

function clusterPoints(points: Point2D[], tolerance: number): Point2D[] {
  const clusters: { sumX: number; sumY: number; count: number; cx: number; cy: number }[] = [];

  for (const pt of points) {
    let matched = false;
    for (const c of clusters) {
      if (Math.hypot(pt.x - c.cx, pt.y - c.cy) <= tolerance) {
        c.sumX += pt.x;
        c.sumY += pt.y;
        c.count += 1;
        c.cx = c.sumX / c.count;
        c.cy = c.sumY / c.count;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ sumX: pt.x, sumY: pt.y, count: 1, cx: pt.x, cy: pt.y });
    }
  }

  return clusters.map((c) => ({ x: round2(c.cx), y: round2(c.cy) }));
}

function indexToAxisLetter(idx: number): string {
  let result = '';
  let n = idx;
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function computeStructuralAxes(
  columns: StructuralColumn[],
  tolerance = 0.25
): { xAxes: StructuralAxis[]; yAxes: StructuralAxis[] } {
  const cluster1D = (values: number[]): number[] => {
    const sorted = [...values].sort((a, b) => a - b);
    const groups: number[][] = [];
    for (const v of sorted) {
      const last = groups[groups.length - 1];
      if (last && Math.abs(v - last[0]) <= tolerance) {
        last.push(v);
      } else {
        groups.push([v]);
      }
    }
    return groups.map((g) => round2(g.reduce((acc, v) => acc + v, 0) / g.length));
  };

  const xPositions = cluster1D(columns.map((c) => c.x));
  const yPositions = cluster1D(columns.map((c) => c.y));

  return {
    xAxes: xPositions.map((pos, i) => ({ label: indexToAxisLetter(i), position: pos })),
    yAxes: yPositions.map((pos, i) => ({ label: String(i + 1), position: pos })),
  };
}

/**
 * Algoritmo automático de generación de columnas estructurales:
 * 1. Conserva columnas manuales y columnas automáticas fijadas (locked) por el usuario.
 * 2. Extrae nodos de extremos e intersecciones (en L, T o cruz) de muros estructurales y perimetrales.
 * 3. Fusiona nodos cercanos (esquinas compartidas entre secciones adyacentes) para evitar duplicados.
 * 4. Subdivide luces de muros que excedan `config.maxSpan` insertando columnas intermedias equidistantes.
 * 5. Calcula y asigna ejes estructurales ortogonales (A, B, C... / 1, 2, 3...).
 */
export function recalculateStructuralColumns(
  walls: WallSegment[],
  existingColumns: StructuralColumn[],
  config: StructuralConfig
): { columns: StructuralColumn[]; xAxes: StructuralAxis[]; yAxes: StructuralAxis[] } {
  const preserved = existingColumns.filter((c) => c.origin === 'manual' || c.locked);

  // Considerar muros estructurales y perimetrales (si todos son tabiques, no forzar columnas salvo esquinas si no hay estructurales)
  const structuralWalls = walls.filter((w) => w.type !== 'partition');
  const activeWalls = structuralWalls.length > 0 ? structuralWalls : walls;

  if (activeWalls.length === 0) {
    const axes = computeStructuralAxes(preserved, config.snapAxisTolerance);
    return { columns: preserved, ...axes };
  }

  // Paso 1: Extraer extremos de muros
  const rawNodes: Point2D[] = [];
  for (const w of activeWalls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (len < EPS) continue;
    rawNodes.push({ x: w.x1, y: w.y1 });
    rawNodes.push({ x: w.x2, y: w.y2 });
  }

  // Paso 2: Extraer intersecciones y uniones en T entre pares de muros
  for (let i = 0; i < activeWalls.length; i++) {
    for (let j = i + 1; j < activeWalls.length; j++) {
      const inter = segmentIntersection(activeWalls[i], activeWalls[j]);
      if (inter) {
        rawNodes.push(inter);
      }
    }
  }

  // Paso 3: Fusionar nodos coincidentes / esquinas compartidas
  const mergeTolerance = Math.min(0.35, Math.max(0.12, config.snapAxisTolerance * 0.75));
  const cornerNodes = clusterPoints(rawNodes, mergeTolerance);

  // Paso 4: Subdivisión de luces mayores a `maxSpan`
  const maxSpan = Math.max(2.0, config.maxSpan || 4.5);
  const intermediateNodes: Point2D[] = [];

  for (const w of activeWalls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    if (len > maxSpan + 0.05) {
      const spans = Math.ceil(len / maxSpan);
      for (let k = 1; k < spans; k++) {
        const t = k / spans;
        const pt = { x: round2(w.x1 + dx * t), y: round2(w.y1 + dy * t) };
        const nearCorner = cornerNodes.some((cn) => Math.hypot(cn.x - pt.x, cn.y - pt.y) < 0.45);
        const nearInter = intermediateNodes.some(
          (inNode) => Math.hypot(inNode.x - pt.x, inNode.y - pt.y) < 0.45
        );
        if (!nearCorner && !nearInter) {
          intermediateNodes.push(pt);
        }
      }
    }
  }

  const candidateNodes = [...cornerNodes, ...intermediateNodes];

  // Paso 5: Filtrar candidatos que ya estén cubiertos por columnas preservadas (manuales o fijadas)
  const autoColumns: StructuralColumn[] = [];
  for (const node of candidateNodes) {
    const alreadyCovered = preserved.some(
      (col) => Math.hypot(col.x - node.x, col.y - node.y) < 0.35
    );
    if (!alreadyCovered) {
      autoColumns.push({
        id: nextId('col'),
        code: '',
        x: node.x,
        y: node.y,
        width: config.defaultColumnWidth,
        depth: config.defaultColumnDepth,
        shape: config.defaultColumnShape,
        origin: 'auto',
        locked: false,
      });
    }
  }

  const allColumns = [...preserved, ...autoColumns];

  // Ordenar espacialmente (arriba a abajo, izquierda a derecha) para asignar códigos limpios C-01, C-02...
  allColumns.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 0.25) return a.y - b.y;
    return a.x - b.x;
  });

  const axes = computeStructuralAxes(allColumns, config.snapAxisTolerance);

  const findNearestAxis = (val: number, list: StructuralAxis[]): string | undefined => {
    let best: StructuralAxis | undefined;
    let bestDist = Infinity;
    for (const ax of list) {
      const d = Math.abs(ax.position - val);
      if (d < bestDist && d <= config.snapAxisTolerance + 0.05) {
        bestDist = d;
        best = ax;
      }
    }
    return best?.label;
  };

  const taggedColumns = allColumns.map((col, idx) => ({
    ...col,
    code: `C-${String(idx + 1).padStart(2, '0')}`,
    axisX: findNearestAxis(col.x, axes.xAxes),
    axisY: findNearestAxis(col.y, axes.yAxes),
  }));

  return {
    columns: taggedColumns,
    xAxes: axes.xAxes,
    yAxes: axes.yAxes,
  };
}
