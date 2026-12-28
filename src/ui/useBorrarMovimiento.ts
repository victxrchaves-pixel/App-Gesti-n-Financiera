import { borrarMovimiento, vaALaPapelera } from '../db/repo';
import type { Movimiento } from '../db/types';
import { vibrar } from '../lib/haptica';
import { useConfirm, useToast } from './Modal';

/**
 * Borrar un movimiento desde la lista (deslizando la fila). Si va a la papelera se borra al momento,
 * como en Mail, porque se puede recuperar en Ajustes; si está vinculado a otra cosa, se pregunta antes.
 */
export function useBorrarMovimiento() {
  const confirmar = useConfirm();
  const avisar = useToast();
  return async (m: Movimiento) => {
    const recuperable = vaALaPapelera(m);
    if (
      !recuperable &&
      !(await confirmar({
        titulo: '¿Borrar este movimiento?',
        mensaje: 'Este registro vinculado no pasará a la papelera.',
        confirmar: 'Borrar',
        peligro: true,
      }))
    )
      return;
    try {
      await borrarMovimiento(m.id);
      if (recuperable) vibrar('fuerte');
      avisar(recuperable ? 'Movimiento borrado · Puedes recuperarlo en Ajustes' : 'Movimiento borrado');
    } catch (e) {
      vibrar('error');
      avisar(e instanceof Error ? e.message : 'No se pudo borrar.');
    }
  };
}
