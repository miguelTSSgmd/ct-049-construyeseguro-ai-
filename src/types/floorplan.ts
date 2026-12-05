export type CountryCode = 'PE' | 'CO';

export type LotShape = 'rectangular' | 'l-shape' | 'trapezoid' | 'chamfer';

export type CornerPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface LotDimensions {
  width: number; // Frente / ancho total (m)
  length: number; // Fondo / largo total (m)
  cutoutWidth: number; // Ancho del recorte en terreno L (m)
  cutoutLength: number; // Largo del recorte en terreno L (m)
  lCorner: CornerPosition; // Esquina del recorte en terreno L
  backWidth: number; // Ancho posterior en terreno trapecio (m)
  backOffset: number; // Desplazamiento izquierdo del lado posterior en trapecio (m)
  chamferSize: number; // Tamaño del chaflán en esquina (m)
  chamferCorner: CornerPosition;
}

export interface Point2D {
  x: number;
  y: number;
}

export type SectionCategory = 'social' | 'privado' | 'servicio' | 'circulacion' | 'exterior';

export interface SectionTemplate {
  typeKey: string;
  name: string;
  category: SectionCategory;
  defaultWidth: number;
  defaultLength: number;
  color: string;
  stroke: string;
}

export interface FloorSection {
  id: string;
  typeKey: string;
  name: string;
  category: SectionCategory;
  x: number;
  y: number;
  width: number;
  length: number;
  color: string;
  stroke: string;
}

export type WallOrientation = 'north' | 'south' | 'east' | 'west' | 'custom';
export type WallType = 'structural' | 'partition' | 'perimeter';
export type WallOpening = 'none' | 'door' | 'window';

export interface WallSegment {
  id: string;
  sectionId: string | null;
  orientation: WallOrientation;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number; // metros (ej. 0.15, 0.20, 0.25)
  type: WallType;
  opening: WallOpening;
  openingWidth: number; // metros
  openingOffset: number; // 0..1 posición relativa en el muro
}

export type ColumnShape = 'square' | 'circle';
export type ColumnOrigin = 'auto' | 'manual';

export interface StructuralColumn {
  id: string;
  code: string;
  x: number;
  y: number;
  width: number; // metros (ej. 0.25)
  depth: number; // metros (ej. 0.25)
  shape: ColumnShape;
  origin: ColumnOrigin;
  locked: boolean;
  axisX?: string;
  axisY?: string;
}

export interface StructuralConfig {
  maxSpan: number; // Luz máxima entre columnas (m)
  defaultColumnWidth: number; // m
  defaultColumnDepth: number; // m
  defaultColumnShape: ColumnShape;
  snapAxisTolerance: number; // m
  autoRecalculate: boolean;
}

export type SelectedEntity =
  | { kind: 'section'; id: string }
  | { kind: 'wall'; id: string }
  | { kind: 'column'; id: string }
  | null;

export type CanvasTool = 'select' | 'pan' | 'draw-wall' | 'add-column';

export interface StructuralAxis {
  label: string;
  position: number;
}

export type WorkspaceStage = 'design' | 'ai' | 'budget' | 'evaluate';

export interface AiNormativeCheck {
  codigoNorma: string;
  criterio: string;
  estado: 'cumple' | 'observacion' | 'no_cumple';
  detalle: string;
}

export interface AiPlanAnalysis {
  resumenEjecutivo: string;
  normaPrincipal: string;
  evaluacionNormativa: AiNormativeCheck[];
  recomendacionesEstructurales: string[];
  recomendacionesArquitectonicas: string[];
}

export interface AiAnalysisReport {
  country: CountryCode;
  context: {
    floors: number;
    structuralSystem: string;
    seismicZone: string;
    soilType: string;
  };
  analysis: AiPlanAnalysis;
  analyzedAt: string;
}

