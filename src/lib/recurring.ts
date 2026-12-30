import type { Categoria, PagoFijo, Suscripcion } from '../db/types';
import { subcategoriaDe } from './subcategorias';
export type Ficha = {
  id: string;
  origen: 'fijo' | 'suscripcion';
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  importe: number;
  periodo: Suscripcion['periodo'];
  proximaFecha: string;
  activo: boolean;
  categoria: string;
  categoriaId?: string;
  subcategoriaId?: string;
  /** Nombre de la subcategoría de un pago fijo, si la lleva. */
  subcategoria?: string;
  cuentaId?: string | null;
  automatico?: boolean;
  servicioId?: string | null;
};
export function fichasRecurrentes(fijos: PagoFijo[], subs: Suscripcion[], cats: Categoria[]): Ficha[] {
  return [
    ...fijos.map((f) => {
      const cat = cats.find((c) => c.id === f.categoriaId);
      return {
        ...f,
        origen: 'fijo' as const,
        categoria: cat?.nombre ?? 'Categoría',
        subcategoria: subcategoriaDe(cat, f.subcategoriaId)?.nombre,
      };
    }),
    ...subs
      .filter((s) => s.ambito === 'personal')
      .map((s) => ({ ...s, origen: 'suscripcion' as const, tipo: 'gasto' as const, activo: s.estado === 'activa' })),
  ];
}
export function recurrentesPendientes(fichas: Ficha[], hoy: string) {
  return fichas
    .filter((f) => f.activo && f.proximaFecha <= hoy)
    .sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha) || a.nombre.localeCompare(b.nombre));
}
