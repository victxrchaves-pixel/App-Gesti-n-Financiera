import { todayISO } from '../lib/dates';
import { colorCategoria } from '../config/neto.config';
import type { Categoria, Cuenta, Movimiento } from '../db/types';
import { datosDeMoneda, formatMoney } from '../lib/money';
import { monedaDeCuenta } from '../lib/cambio';
import { TextoCifra } from './Panel';
import { CategoryIcon } from './CategoryIcon';
import { iconoCategoria, reconocerIcono } from '../lib/iconos';
import { reconocerMarca } from '../lib/marcas';
import { MarcaIcon } from './MarcaIcon';
import { iconoSubcategoria, subcategoriaDe } from '../lib/subcategorias';

export function MovimientoRow({
  m,
  categorias,
  cuentas,
  onClick,
}: {
  m: Movimiento;
  categorias: Map<string, Categoria>;
  cuentas: Map<string, Cuenta>;
  onClick?: () => void;
}) {
  const cat = m.categoriaId ? categorias.get(m.categoriaId) : undefined;
  const cuenta = cuentas.get(m.cuentaId);
  const destino = m.cuentaDestinoId ? cuentas.get(m.cuentaDestinoId) : undefined;
  const nombreCuenta = (c: Cuenta | undefined) =>
    c?.cuentaPadreId
      ? `${cuentas.get(c.cuentaPadreId)?.nombre ?? 'Ahorro'} · ${c.nombre.replace(/^(Ahorro|Meta) · /, '')}`
      : c?.nombre;
  const esTransfer = m.tipo === 'transferencia';
  // En una cuenta en otra moneda se ve lo que se pagó («$20.00») y, al lado, lo que fue en la principal.
  const moneda = m.importeCuenta !== undefined ? monedaDeCuenta(cuenta) : undefined;
  const cifra = m.importeCuenta ?? m.importe;
  const subcat = m.reparto?.length ? undefined : subcategoriaDe(cat, m.subcategoriaId);
  const titulo = m.nota || (esTransfer ? 'Transferencia' : (subcat?.nombre ?? cat?.nombre ?? 'Sin categoría'));
  const sub = esTransfer
    ? `${nombreCuenta(cuenta) ?? '—'} → ${nombreCuenta(destino) ?? '—'}`
    : [
        m.devolucionDe
          ? 'Devolución'
          : m.reparto?.length
            ? 'Varias categorías'
            : m.nota
              ? (subcat?.nombre ?? cat?.nombre)
              : subcat
                ? cat?.nombre
                : null,
        nombreCuenta(cuenta),
      ]
        .filter(Boolean)
        .join(' · ');
  const catIcono = cat ?? (m.reparto?.length ? categorias.get(m.reparto[0].categoriaId) : undefined);
  const color = esTransfer ? 'var(--text-2)' : colorCategoria(catIcono?.color);
  // El concepto manda si se reconoce («Gimnasio» lleva mancuerna aunque la categoría sea Salud).
  const icono = esTransfer
    ? 'transferencia'
    : m.devolucionDe
      ? 'devolucion'
      : (reconocerIcono(m.nota) ??
        (subcat
          ? iconoSubcategoria(subcat)
          : catIcono
            ? iconoCategoria(catIcono)
            : m.tipo === 'ingreso'
              ? 'ingreso-extra'
              : 'otros'));

  // Si el concepto nombra una marca («Netflix», «Mercadona», «Bizum a Ana»), va su logotipo.
  const marca = esTransfer || m.devolucionDe ? null : reconocerMarca(m.nota);

  return (
    <button type="button" className="list-row" onClick={onClick}>
      {marca ? <MarcaIcon marca={marca} /> : <CategoryIcon icono={icono} color={color} />}
      <span className="row-main">
        <div className="row-title">{titulo}</div>
        <div className="row-sub">
          {sub}
          {moneda && ` · ${formatMoney(m.importe)}`}
          {m.importeDestino !== undefined &&
            ` · llegan ${formatMoney(m.importeDestino, { moneda: monedaDeCuenta(destino) })}`}
          {cuenta?.eliminada ? ' · Cuenta eliminada' : ''}
          {m.fecha > todayISO() ? ' · Corregir fecha futura' : ''}
        </div>
      </span>
      <span
        className={`row-amount${m.tipo === 'ingreso' ? ' positive' : m.tipo === 'gasto' ? ' expense-text' : ''}${esTransfer ? ' faint' : ''}`}
      >
        <TextoCifra
          texto={formatMoney(m.tipo === 'gasto' ? -Math.abs(cifra) : Math.abs(cifra), {
            signo: m.tipo === 'ingreso' ? 'siempre' : 'auto',
            moneda,
          })}
          decimal={datosDeMoneda(moneda).decimal}
        />
      </span>
    </button>
  );
}
