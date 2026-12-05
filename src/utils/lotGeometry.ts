import type { FloorSection, LotDimensions, LotShape, Point2D } from '@/src/types/floorplan';

export interface LotEdge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  midX: number;
  midY: number;
  normalX: number;
  normalY: number;
}

export function getLotPolygon(shape: LotShape, dims: LotDimensions): Point2D[] {
  const w = Math.max(2, Number(dims.width) || 10);
  const l = Math.max(2, Number(dims.length) || 20);

  if (shape === 'rectangular') {
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: l },
      { x: 0, y: l },
    ];
  }

  if (shape === 'l-shape') {
    const cw = Math.min(Math.max(1, Number(dims.cutoutWidth) || 4), w - 1.5);
    const cl = Math.min(Math.max(1, Number(dims.cutoutLength) || 6), l - 1.5);

    switch (dims.lCorner) {
      case 'top-right':
        return [
          { x: 0, y: 0 },
          { x: w - cw, y: 0 },
          { x: w - cw, y: cl },
          { x: w, y: cl },
          { x: w, y: l },
          { x: 0, y: l },
        ];
      case 'top-left':
        return [
          { x: cw, y: 0 },
          { x: w, y: 0 },
          { x: w, y: l },
          { x: 0, y: l },
          { x: 0, y: cl },
          { x: cw, y: cl },
        ];
      case 'bottom-right':
        return [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: w, y: l - cl },
          { x: w - cw, y: l - cl },
          { x: w - cw, y: l },
          { x: 0, y: l },
        ];
      case 'bottom-left':
        return [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: w, y: l },
          { x: cw, y: l },
          { x: cw, y: l - cl },
          { x: 0, y: l - cl },
        ];
    }
  }

  if (shape === 'trapezoid') {
    const bw = Math.max(2, Number(dims.backWidth) || w * 0.75);
    const offset = Math.max(-w * 0.5, Math.min(w * 1.2, Number(dims.backOffset) || 0));
    return [
      { x: offset, y: 0 },
      { x: offset + bw, y: 0 },
      { x: w, y: l },
      { x: 0, y: l },
    ];
  }

  // chamfer (esquina en chaflán)
  const ch = Math.min(Math.max(0.5, Number(dims.chamferSize) || 3), Math.min(w, l) - 1);
  switch (dims.chamferCorner) {
    case 'top-right':
      return [
        { x: 0, y: 0 },
        { x: w - ch, y: 0 },
        { x: w, y: ch },
        { x: w, y: l },
        { x: 0, y: l },
      ];
    case 'top-left':
      return [
        { x: ch, y: 0 },
        { x: w, y: 0 },
        { x: w, y: l },
        { x: 0, y: l },
        { x: 0, y: ch },
      ];
    case 'bottom-right':
      return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: l - ch },
        { x: w - ch, y: l },
        { x: 0, y: l },
      ];
    case 'bottom-left':
      return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: l },
        { x: ch, y: l },
        { x: 0, y: l - ch },
      ];
  }
}

export function getPolygonBounds(pts: Point2D[]) {
  if (pts.length === 0) {
    return { minX: 0, minY: 0, maxX: 10, maxY: 20, width: 10, height: 20 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function computePolygonArea(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function computePolygonPerimeter(pts: Point2D[]): number {
  if (pts.length < 2) return 0;
  let perimeter = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    perimeter += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return perimeter;
}

export function getLotEdges(pts: Point2D[]): LotEdge[] {
  const edges: LotEdge[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    // Outward normal for clockwise polygon in SVG screen coordinates (Y down)
    const normalX = dy / len;
    const normalY = -dx / len;
    edges.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      length: len,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      normalX,
      normalY,
    });
  }
  return edges;
}

export function isPointInPolygon(pt: Point2D, polygon: Point2D[], tolerance = 0.02): boolean {
  // First check if point lies close to any edge
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq > 0) {
      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
      const projX = a.x + t * dx;
      const projY = a.y + t * dy;
      if (Math.hypot(pt.x - projX, pt.y - projY) <= tolerance) {
        return true;
      }
    }
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isSectionInsideLot(section: FloorSection, polygon: Point2D[]): boolean {
  const corners: Point2D[] = [
    { x: section.x, y: section.y },
    { x: section.x + section.width, y: section.y },
    { x: section.x + section.width, y: section.y + section.length },
    { x: section.x, y: section.y + section.length },
    { x: section.x + section.width / 2, y: section.y + section.length / 2 },
  ];
  return corners.every((c) => isPointInPolygon(c, polygon, 0.03));
}

export function sectionsOverlap(a: FloorSection, b: FloorSection, eps = 0.05): boolean {
  return (
    a.x < b.x + b.width - eps &&
    a.x + a.width > b.x + eps &&
    a.y < b.y + b.length - eps &&
    a.y + a.length > b.y + eps
  );
}
