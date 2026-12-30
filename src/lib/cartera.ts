import type { HistorialCartera, Inversion } from '../db/types';
import { valorInversion } from './investments';

/**
 * La cartera de inversiones dentro del patrimonio. Las inversiones son personales: suman en el
 * patrimonio de Personal, nunca en el dinero del negocio ni en lo que tienes para gastar.
 */
export function valorCartera(inversiones: Inversion[]): number {
  let total = 0;
  for (const i of inversiones) {
    try {
      total += valorInversion(i);
    } catch {
      // Una valoración imposible no tumba el patrimonio: esa posición no suma.
    }
  }
  return total;
}

export function costeCartera(inversiones: Inversion[]): number {
  return inversiones.reduce((s, i) => s + i.coste, 0);
}

/**
 * Valor de la cartera al acabar cada mes (YYYY-MM), contando solo las posiciones de hoy. Cada una
 * vale lo que valía según el último registro de ese mes; antes de apuntarla, lo que valía el día
 * que se apuntó. Así la evolución refleja lo que se mueve el mercado: apuntar lo que ya tenías no
 * es «ganar» ese dinero este mes.
 */
export function carteraAlCierre(
  historial: HistorialCartera[],
  inversiones: Inversion[],
  meses: string[],
  mesActual: string,
  actual: number,
) {
  const ordenado = [...historial].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const valorHoy = (i: Inversion) => valorCartera([i]);
  const primero = new Map<string, number>();
  for (const h of ordenado)
    for (const [id, v] of Object.entries(h.valores ?? {})) if (!primero.has(id)) primero.set(id, v);
  return meses.map((mes) => {
    if (mes >= mesActual) return actual;
    const alCierre = new Map<string, number>();
    for (const h of ordenado) {
      if (h.fecha.slice(0, 7) > mes) break;
      for (const [id, v] of Object.entries(h.valores ?? {})) alCierre.set(id, v);
    }
    return inversiones.reduce((s, i) => s + (alCierre.get(i.id) ?? primero.get(i.id) ?? valorHoy(i)), 0);
  });
}

/** Serie diaria del valor de la cartera para la mini gráfica, en euros por punto. */
export function serieCartera(historial: HistorialCartera[], desde: string, actual: number) {
  const porDia = new Map<string, number>();
  for (const h of historial) porDia.set(h.fecha.slice(0, 10), h.total);
  const puntos = [...porDia.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .filter(([fecha]) => fecha >= desde)
    .map(([fecha, total]) => ({ fecha, precioEUR: total / 100 }));
  const anterior = [...porDia.entries()]
    .filter(([f]) => f < desde)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .pop();
  if (anterior) puntos.unshift({ fecha: desde, precioEUR: anterior[1] / 100 });
  return puntos.length ? puntos : [{ fecha: desde, precioEUR: actual / 100 }];
}
