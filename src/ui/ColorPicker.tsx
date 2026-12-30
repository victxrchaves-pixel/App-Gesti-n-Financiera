import { PALETA } from '../lib/colors';

/** Colores para el destaque y los gráficos: intensos, porque van sobre negro o como trazo sobre blanco. */
export const COLORES_TEMA: readonly { color: string; nombre: string }[] = [
  { color: '#52525B', nombre: 'Grafito' },
  { color: '#3D9BFF', nombre: 'Azul' },
  { color: '#1FD1C1', nombre: 'Petróleo' },
  { color: '#FF5A5F', nombre: 'Coral' },
  { color: '#FF8A3D', nombre: 'Ocre' },
];

export function ColorPicker({
  etiqueta,
  valor,
  onChange,
  restablecer,
  textoRestablecer = 'Usar predeterminado',
  colores = PALETA,
}: {
  etiqueta: string;
  valor: string;
  onChange: (color: string) => void;
  restablecer?: () => void;
  textoRestablecer?: string;
  /** Por defecto, la paleta de categorías, cuentas y metas. */
  colores?: readonly { color: string; nombre: string }[];
}) {
  return (
    <div className="color-setting">
      <span>{etiqueta}</span>
      <div className="biz-actions" role="group" aria-label={etiqueta}>
        {colores.map(({ color: col, nombre }) => (
          <button
            type="button"
            className="neto-swatch"
            key={col}
            aria-label={nombre}
            aria-pressed={valor.toLowerCase() === col.toLowerCase()}
            style={{ background: col }}
            onClick={() => onChange(col)}
          />
        ))}
        {restablecer && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={restablecer}>
            {textoRestablecer}
          </button>
        )}
      </div>
    </div>
  );
}
