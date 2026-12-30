/**
 * Subcategorías: un detalle opcional dentro de cada categoría de gasto («Comida › Café»), cada una
 * con su icono. Mientras la persona no edite las de una categoría, valen las de serie según el nombre
 * de la categoría; así funcionan también en cuentas creadas antes de que existieran.
 */
import type { Categoria, Movimiento, Subcategoria } from '../db/types';
import { ICONOS_VALIDOS, iconoCategoria, normalizarTexto, reconocerIcono } from './iconos';

type Fila = [id: string, nombre: string, icono: string];

const DE_SERIE: Record<string, Fila[]> = {
  casa: [
    ['alquiler', 'Alquiler o hipoteca', 'alquiler'],
    ['luz', 'Luz', 'luz'],
    ['agua', 'Agua', 'agua'],
    ['gas', 'Gas', 'gas'],
    ['internet', 'Internet y móvil', 'internet'],
    ['comunidad', 'Comunidad', 'comunidad'],
    ['muebles', 'Muebles y hogar', 'muebles'],
    ['reparaciones', 'Reparaciones', 'reparaciones'],
    ['limpieza', 'Limpieza', 'limpieza'],
    ['seguro', 'Seguro de hogar', 'seguros'],
  ],
  comida: [
    ['supermercado', 'Supermercado', 'supermercado'],
    ['restaurantes', 'Restaurantes', 'restaurante'],
    ['cafe', 'Café', 'cafe'],
    ['rapida', 'Comida rápida', 'pizza'],
    ['domicilio', 'A domicilio', 'domicilio'],
    ['bares', 'Bares y copas', 'bebidas'],
    ['panaderia', 'Panadería', 'panaderia'],
  ],
  transporte: [
    ['gasolina', 'Gasolina', 'gasolina'],
    ['publico', 'Transporte público', 'transporte'],
    ['taxi', 'Taxi y VTC', 'taxi'],
    ['parking', 'Parking y peajes', 'parking'],
    ['taller', 'Taller y mantenimiento', 'taller'],
    ['seguro', 'Seguro del coche', 'seguro-coche'],
    ['tren', 'Tren y avión', 'tren'],
    ['bici', 'Bici y patinete', 'bici'],
  ],
  ocio: [
    ['cine', 'Cine y series', 'cine'],
    ['conciertos', 'Conciertos y eventos', 'conciertos'],
    ['juegos', 'Videojuegos', 'juegos'],
    ['libros', 'Libros', 'libros'],
    ['deporte', 'Deporte y actividades', 'deporte'],
    ['viajes', 'Viajes', 'viajes'],
    ['alojamiento', 'Alojamiento', 'hotel'],
    ['aficiones', 'Aficiones', 'aficiones'],
  ],
  salud: [
    ['farmacia', 'Farmacia', 'farmacia'],
    ['medico', 'Médico', 'medico'],
    ['dentista', 'Dentista', 'dentista'],
    ['optica', 'Óptica', 'optica'],
    ['gimnasio', 'Gimnasio', 'gimnasio'],
    ['seguro', 'Seguro médico', 'seguro-medico'],
    ['psicologo', 'Psicólogo', 'psicologo'],
  ],
  ropa: [
    ['ropa', 'Ropa', 'ropa'],
    ['calzado', 'Calzado', 'calzado'],
    ['complementos', 'Complementos', 'complementos'],
    ['belleza', 'Belleza y cosmética', 'belleza'],
    ['peluqueria', 'Peluquería', 'peluqueria'],
  ],
  suscripciones: [
    ['streaming', 'Streaming', 'cine'],
    ['musica', 'Música', 'musica'],
    ['ia', 'IA y apps', 'ia'],
    ['nube', 'Nube y almacenamiento', 'nube'],
    ['prensa', 'Prensa', 'prensa'],
    ['software', 'Software', 'software'],
  ],
  otros: [
    ['regalos', 'Regalos', 'regalos'],
    ['mascotas', 'Mascotas', 'mascotas'],
    ['educacion', 'Educación', 'educacion'],
    ['donativos', 'Donativos', 'donaciones'],
    ['impuestos', 'Impuestos y tasas', 'impuestos'],
    ['comisiones', 'Comisiones del banco', 'comisiones'],
  ],
};

/** Las subcategorías de serie de una categoría según su nombre («Comida» → Supermercado, Café…). */
export function subcategoriasDeSerie(nombre: string): Subcategoria[] {
  return (DE_SERIE[normalizarTexto(nombre)] ?? []).map(([id, n, icono]) => ({ id, nombre: n, icono }));
}

/** Subcategorías vigentes de una categoría: las guardadas o, si nunca se editaron, las de serie. */
export function subcategoriasDe(c: Pick<Categoria, 'nombre' | 'tipo' | 'subcategorias'> | undefined): Subcategoria[] {
  if (!c) return [];
  if (Array.isArray(c.subcategorias)) return c.subcategorias;
  return c.tipo === 'gasto' ? subcategoriasDeSerie(c.nombre) : [];
}

export function subcategoriaDe(
  c: Pick<Categoria, 'nombre' | 'tipo' | 'subcategorias'> | undefined,
  id: string | null | undefined,
): Subcategoria | undefined {
  return id ? subcategoriasDe(c).find((s) => s.id === id) : undefined;
}

/** Icono de una subcategoría (el genérico si el guardado ya no existe en el catálogo). */
export function iconoSubcategoria(s: Pick<Subcategoria, 'icono'>): string {
  return ICONOS_VALIDOS.has(s.icono) ? s.icono : 'otros';
}

/** «Comida › Café», o solo «Comida» si no lleva subcategoría. */
export function nombreConSubcategoria(c: Categoria | undefined, subcategoriaId?: string): string | undefined {
  if (!c) return undefined;
  const s = subcategoriaDe(c, subcategoriaId);
  return s ? `${c.nombre} › ${s.nombre}` : c.nombre;
}

/** Nombre e icono de un presupuesto: los de su subcategoría si es de una, si no los de la categoría. */
export function aspectoPresupuesto(
  p: { subcategoriaId?: string },
  c: Categoria | undefined,
): { nombre: string; icono: string; deCategoria?: string } {
  const s = subcategoriaDe(c, p.subcategoriaId);
  if (s) return { nombre: s.nombre, icono: iconoSubcategoria(s), deCategoria: c?.nombre };
  return { nombre: c?.nombre ?? 'Categoría eliminada', icono: c ? iconoCategoria(c) : 'otros' };
}

/** Valida una lista de subcategorías antes de guardarla (o al restaurar una copia). */
export function validarSubcategorias(lista: unknown): string | null {
  if (!Array.isArray(lista)) return 'Las subcategorías no son válidas.';
  if (lista.length > 40) return 'Como mucho 40 subcategorías por categoría.';
  const ids = new Set<string>();
  const nombres = new Set<string>();
  for (const s of lista as Partial<Subcategoria>[]) {
    if (!s || typeof s.id !== 'string' || !s.id || typeof s.icono !== 'string' || typeof s.nombre !== 'string')
      return 'Las subcategorías no son válidas.';
    const nombre = s.nombre.trim();
    if (!nombre || nombre.length > 40) return 'Cada subcategoría necesita un nombre de hasta 40 letras.';
    if (ids.has(s.id) || nombres.has(normalizarTexto(nombre))) return 'Hay dos subcategorías con el mismo nombre.';
    ids.add(s.id);
    nombres.add(normalizarTexto(nombre));
  }
  return null;
}

/**
 * La subcategoría que se propone para un movimiento nuevo: la que tuvo la última vez el mismo concepto
 * en esa categoría o, si no, la que encaja con lo que dice el concepto («Starbucks» → Café).
 */
export function proponerSubcategoria(
  c: Categoria | undefined,
  nota: string,
  movimientos: Pick<Movimiento, 'categoriaId' | 'subcategoriaId' | 'nota'>[] = [],
): string | undefined {
  const lista = subcategoriasDe(c);
  if (!c || !lista.length) return undefined;
  const texto = normalizarTexto(nota);
  if (texto.length < 3) return undefined;
  const anterior = movimientos.find(
    (m) => m.categoriaId === c.id && m.subcategoriaId && normalizarTexto(m.nota) === texto,
  )?.subcategoriaId;
  if (anterior && lista.some((s) => s.id === anterior)) return anterior;
  const icono = reconocerIcono(nota);
  return icono ? lista.find((s) => s.icono === icono)?.id : undefined;
}
