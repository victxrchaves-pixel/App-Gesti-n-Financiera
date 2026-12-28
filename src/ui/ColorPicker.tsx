export function ColorPicker({
  etiqueta,
  valor,
  onChange,
  restablecer,
  textoRestablecer = 'Usar predeterminado',
}: {
  etiqueta: string;
  valor: string;
  onChange: (color: string) => void;
  restablecer?: () => void;
  textoRestablecer?: string;
}) {
  return (
    <div className="color-setting">
      <span>{etiqueta}</span>
      <div className="biz-actions" role="group" aria-label={etiqueta}>
        {['#52525B', '#3D9BFF', '#1FD1C1', '#9F7AFF', '#FF5A5F', '#FF8A3D'].map((col, i) => (
          <button
            type="button"
            className="neto-swatch"
            key={col}
            aria-label={['Grafito', 'Azul', 'Petróleo', 'Violeta', 'Coral', 'Ocre'][i]}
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
