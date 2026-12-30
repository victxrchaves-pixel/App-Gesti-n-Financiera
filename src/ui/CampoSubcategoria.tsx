import type { Categoria } from '../db/types';
import { subcategoriasDe } from '../lib/subcategorias';

/** Desplegable opcional con las subcategorías de una categoría; no aparece si la categoría no tiene. */
export function CampoSubcategoria({
  id,
  categoria,
  valor,
  onChange,
}: {
  id: string;
  categoria: Categoria | undefined;
  valor: string;
  onChange: (id: string) => void;
}) {
  const lista = subcategoriasDe(categoria);
  if (!lista.length) return null;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        Subcategoría <span className="field-optional">(opcional)</span>
      </label>
      <select
        id={id}
        className="select"
        value={lista.some((s) => s.id === valor) ? valor : ''}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Sin subcategoría</option>
        {lista.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </select>
    </div>
  );
}
