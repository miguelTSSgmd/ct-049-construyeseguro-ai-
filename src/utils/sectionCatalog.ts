import type { FloorSection, SectionTemplate, WallSegment } from '@/src/types/floorplan';

export const SECTION_CATALOG: SectionTemplate[] = [
  {
    typeKey: 'sala',
    name: 'Sala / Estar',
    category: 'social',
    defaultWidth: 4.5,
    defaultLength: 4.0,
    color: '#EFF6FF',
    stroke: '#3B82F6',
  },
  {
    typeKey: 'comedor',
    name: 'Comedor',
    category: 'social',
    defaultWidth: 3.5,
    defaultLength: 3.5,
    color: '#F0F9FF',
    stroke: '#0284C7',
  },
  {
    typeKey: 'cocina',
    name: 'Cocina',
    category: 'servicio',
    defaultWidth: 3.5,
    defaultLength: 3.0,
    color: '#FFFBEB',
    stroke: '#D97706',
  },
  {
    typeKey: 'dormitorio-principal',
    name: 'Dormitorio Principal',
    category: 'privado',
    defaultWidth: 4.0,
    defaultLength: 4.0,
    color: '#F5F3FF',
    stroke: '#7C3AED',
  },
  {
    typeKey: 'dormitorio',
    name: 'Dormitorio',
    category: 'privado',
    defaultWidth: 3.25,
    defaultLength: 3.25,
    color: '#EEF2FF',
    stroke: '#4F46E5',
  },
  {
    typeKey: 'bano',
    name: 'Baño Completo',
    category: 'servicio',
    defaultWidth: 2.25,
    defaultLength: 2.5,
    color: '#ECFEFF',
    stroke: '#0891B2',
  },
  {
    typeKey: 'estudio',
    name: 'Estudio / Oficina',
    category: 'privado',
    defaultWidth: 3.0,
    defaultLength: 3.0,
    color: '#F8FAFC',
    stroke: '#475569',
  },
  {
    typeKey: 'lavanderia',
    name: 'Lavandería',
    category: 'servicio',
    defaultWidth: 2.5,
    defaultLength: 2.25,
    color: '#F0FDFA',
    stroke: '#0D9488',
  },
  {
    typeKey: 'cochera',
    name: 'Cochera / Garaje',
    category: 'exterior',
    defaultWidth: 3.5,
    defaultLength: 5.5,
    color: '#F1F5F9',
    stroke: '#64748B',
  },
  {
    typeKey: 'terraza',
    name: 'Terraza / Patio',
    category: 'exterior',
    defaultWidth: 4.0,
    defaultLength: 3.0,
    color: '#F0FDF4',
    stroke: '#16A34A',
  },
  {
    typeKey: 'pasillo',
    name: 'Pasillo / Hall',
    category: 'circulacion',
    defaultWidth: 1.5,
    defaultLength: 4.0,
    color: '#FAFAFA',
    stroke: '#71717A',
  },
];

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

export function createWallsForSection(section: FloorSection): WallSegment[] {
  const { id, x, y, width, length } = section;
  return [
    {
      id: nextId('w'),
      sectionId: id,
      orientation: 'north',
      label: `Muro Norte · ${section.name}`,
      x1: x,
      y1: y,
      x2: x + width,
      y2: y,
      thickness: 0.15,
      type: 'structural',
      opening: 'none',
      openingWidth: 0.9,
      openingOffset: 0.5,
    },
    {
      id: nextId('w'),
      sectionId: id,
      orientation: 'east',
      label: `Muro Este · ${section.name}`,
      x1: x + width,
      y1: y,
      x2: x + width,
      y2: y + length,
      thickness: 0.15,
      type: 'structural',
      opening: 'none',
      openingWidth: 0.9,
      openingOffset: 0.5,
    },
    {
      id: nextId('w'),
      sectionId: id,
      orientation: 'south',
      label: `Muro Sur · ${section.name}`,
      x1: x,
      y1: y + length,
      x2: x + width,
      y2: y + length,
      thickness: 0.15,
      type: 'structural',
      opening: 'door',
      openingWidth: 0.9,
      openingOffset: 0.5,
    },
    {
      id: nextId('w'),
      sectionId: id,
      orientation: 'west',
      label: `Muro Oeste · ${section.name}`,
      x1: x,
      y1: y,
      x2: x,
      y2: y + length,
      thickness: 0.15,
      type: 'structural',
      opening: 'none',
      openingWidth: 1.2,
      openingOffset: 0.5,
    },
  ];
}

export function syncSectionWalls(section: FloorSection, existingWalls: WallSegment[]): WallSegment[] {
  const { id, x, y, width, length, name } = section;
  return existingWalls.map((w) => {
    if (w.sectionId !== id) return w;
    switch (w.orientation) {
      case 'north':
        return { ...w, label: `Muro Norte · ${name}`, x1: x, y1: y, x2: x + width, y2: y };
      case 'south':
        return { ...w, label: `Muro Sur · ${name}`, x1: x, y1: y + length, x2: x + width, y2: y + length };
      case 'east':
        return { ...w, label: `Muro Este · ${name}`, x1: x + width, y1: y, x2: x + width, y2: y + length };
      case 'west':
        return { ...w, label: `Muro Oeste · ${name}`, x1: x, y1: y, x2: x, y2: y + length };
      default:
        return w;
    }
  });
}
