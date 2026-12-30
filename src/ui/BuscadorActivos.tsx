import { useMemo, useState } from 'react';
import { config } from '../config/neto.config';
import type { Inversion } from '../db/types';
import { formatPrecio } from '../lib/money';
import type { Cotizacion } from '../lib/quotes';
import { buscarActivos } from '../lib/activos';
import { Icon } from './Icon';
import { InversionIcon } from './InversionIcon';

const ICONO_TIPO: Record<string, string> = {
  cripto: 'cripto',
  divisa: 'efectivo',
  accion: 'inversion',
  fondo: 'presupuestos',
  otra: 'otros',
};
const FILTROS: { id: Inversion['tipo'] | 'todo'; texto: string }[] = [
  { id: 'todo', texto: 'Todo' },
  { id: 'accion', texto: 'Acciones' },
  { id: 'fondo', texto: 'Fondos y ETF' },
  { id: 'cripto', texto: 'Cripto' },
  { id: 'divisa', texto: 'Divisas' },
];
/** Cuántos resultados se enseñan a la vez: el resto aparece al afinar la búsqueda. */
const MAX_RESULTADOS = 40;

/**
 * Elegir el activo de una inversión buscando por nombre o símbolo, en lugar de recorrer una lista
 * de cientos. Si no está, «Otra inversión» deja poner el precio a mano.
 */
export function BuscadorActivos({
  cotizaciones,
  onElegir,
  onManual,
}: {
  cotizaciones: Cotizacion[];
  onElegir: (q: Cotizacion) => void;
  onManual: () => void;
}) {
  const [consulta, setConsulta] = useState('');
  const [tipo, setTipo] = useState<Inversion['tipo'] | 'todo'>('todo');
  const resultados = useMemo(() => buscarActivos(cotizaciones, consulta, tipo), [cotizaciones, consulta, tipo]);
  const visibles = resultados.slice(0, MAX_RESULTADOS);
  return (
    <div className="activos">
      <input
        id="inv-asset"
        className="input input-search"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={consulta}
        onChange={(e) => setConsulta(e.target.value)}
        placeholder="Apple, Santander, BTC, MSCI World…"
        aria-describedby="inv-asset-ayuda"
        data-autofocus
      />
      <div className="chips activos-filtros" role="group" aria-label="Tipo de activo">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" className="chip" aria-pressed={tipo === f.id} onClick={() => setTipo(f.id)}>
            {f.texto}
          </button>
        ))}
      </div>
      <ul className="activos-lista" aria-label="Resultados">
        {visibles.map((q) => (
          <li key={q.id}>
            <button type="button" className="activos-fila" onClick={() => onElegir(q)}>
              <InversionIcon
                inversion={{ activoId: q.id, nombre: q.nombre, tipo: q.tipo }}
                icono={ICONO_TIPO[q.tipo] ?? 'otros'}
                color="#71717a"
                size={34}
              />
              <span className="activos-texto">
                <span className="activos-nombre">{q.nombre}</span>
                <span className="activos-sub">
                  {q.simbolo} · {config.inversiones.tipos.find((t) => t.id === q.tipo)?.nombre}
                </span>
              </span>
              <span className="activos-precio">{formatPrecio(q.precioEUR)}</span>
            </button>
          </li>
        ))}
        {resultados.length === 0 && (
          <li className="activos-vacio">
            {cotizaciones.length === 0
              ? 'Cargando el catálogo de precios…'
              : `No encontramos «${consulta.trim()}». Puedes añadirla con su precio a mano.`}
          </li>
        )}
        {resultados.length > MAX_RESULTADOS && (
          <li className="activos-vacio">
            Y {resultados.length - MAX_RESULTADOS} más. Escribe para afinar la búsqueda.
          </li>
        )}
        <li>
          <button type="button" className="activos-fila" onClick={onManual}>
            <span className="activos-manual" aria-hidden="true">
              <Icon name="mas" size={18} />
            </span>
            <span className="activos-texto">
              <span className="activos-nombre">Otra inversión</span>
              <span className="activos-sub">Un piso, un plan de pensiones… con su precio a mano</span>
            </span>
          </button>
        </li>
      </ul>
      <span id="inv-asset-ayuda" className="field-hint">
        {cotizaciones.length} activos con precio actualizado varias veces al día.
      </span>
    </div>
  );
}
