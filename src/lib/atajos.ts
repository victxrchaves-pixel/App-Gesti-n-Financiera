/**
 * Abrir un formulario rápido (gasto, ingreso o mover dinero) desde fuera de la pantalla, p. ej. un
 * widget del iPhone. Si el botón «+» aún no está (Neto bloqueado con Face ID), espera a que aparezca.
 */
import type { TipoMovimiento } from '../db/types';

type Oyente = (tipo: TipoMovimiento) => void;
const oyentes = new Set<Oyente>();
let pendiente: TipoMovimiento | null = null;

export function pedirAtajo(tipo: TipoMovimiento) {
  if (oyentes.size) oyentes.forEach((f) => f(tipo));
  else pendiente = tipo;
}

export function escucharAtajos(f: Oyente): () => void {
  oyentes.add(f);
  if (pendiente) {
    const t = pendiente;
    pendiente = null;
    f(t);
  }
  return () => void oyentes.delete(f);
}
