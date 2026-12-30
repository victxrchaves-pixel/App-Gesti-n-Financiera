import { useState } from 'react';
import { colorCategoria } from '../config/neto.config';
import type { Categoria, Cuenta, Movimiento } from '../db/types';
import { iconoCategoria } from '../lib/iconos';
import { formatMoney } from '../lib/money';
import { gastoPorSubcategoria } from '../lib/stats';
import { iconoSubcategoria, subcategoriaDe } from '../lib/subcategorias';
import { CategoryIcon } from './CategoryIcon';
import { Icon } from './Icon';
import { TextoCifra } from './Panel';

const pct = (parte: number, total: number) =>
  total > 0 ? `${Math.round((parte / total) * 100).toLocaleString('es-ES')} %` : '';

/**
 * En qué se va el dinero del periodo: una fila por categoría y, al tocarla, su reparto por subcategorías
 * («Comida: Supermercado 60 %, Café 8 %…»).
 */
export function InformeCategorias({
  movimientos,
  cuentas,
  categorias,
  meses,
}: {
  movimientos: Movimiento[];
  cuentas: Cuenta[];
  categorias: Categoria[];
  meses: string[];
}) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const mapa = new Map(categorias.map((c) => [c.id, c]));
  const filas = gastoPorSubcategoria(movimientos, cuentas, meses);
  const total = filas.reduce((s, f) => s + f.importe, 0);
  if (!filas.length) return <div className="empty">Todavía no hay gastos en este periodo.</div>;
  return (
    <div className="list informe-categorias">
      {filas.map((f) => {
        const cat = f.categoriaId ? mapa.get(f.categoriaId) : undefined;
        const color = colorCategoria(cat?.color);
        const clave = f.categoriaId ?? '';
        const conDetalle = f.subcategorias.some((x) => x.subcategoriaId);
        const abiertaEsta = abierta === clave && conDetalle;
        return (
          <div key={clave} className="informe-categoria">
            <button
              type="button"
              className="list-row"
              aria-expanded={conDetalle ? abiertaEsta : undefined}
              disabled={!conDetalle}
              onClick={() => setAbierta(abiertaEsta ? null : clave)}
            >
              <CategoryIcon icono={cat ? iconoCategoria(cat) : 'otros'} color={color} size={38} />
              <span className="row-main">
                <div className="row-title">{cat?.nombre ?? 'Sin categoría'}</div>
                <div className="row-sub">{pct(f.importe, total)} del gasto</div>
              </span>
              <span className="row-amount">
                <TextoCifra texto={formatMoney(f.importe)} />
              </span>
              {conDetalle && (
                <span className={`informe-flecha${abiertaEsta ? ' abierta' : ''}`} aria-hidden="true">
                  <Icon name="abajo" size={16} stroke={2} />
                </span>
              )}
            </button>
            {abiertaEsta && (
              <div className="informe-subcategorias">
                {f.subcategorias.map((x) => {
                  const sub = subcategoriaDe(cat, x.subcategoriaId);
                  return (
                    <div className="informe-subcategoria" key={x.subcategoriaId ?? ''}>
                      <CategoryIcon icono={sub ? iconoSubcategoria(sub) : 'otros'} color={color} size={28} />
                      <span className="informe-sub-nombre">{sub?.nombre ?? 'Sin subcategoría'}</span>
                      <span className="informe-sub-pct">{pct(x.importe, f.importe)}</span>
                      <TextoCifra className="informe-sub-cifra" texto={formatMoney(x.importe)} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
