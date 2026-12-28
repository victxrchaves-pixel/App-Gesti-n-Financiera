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
        {['#3F3F46', '#2563EB', '#0D9488', '#7C3AED', '#DC2626', '#EA580C'].map((col, i) => (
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
