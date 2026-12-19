import { pendienteFactura, pendienteTotal } from '../lib/facturas';
import { useState } from 'react';
import { useClientes, useFacturas, useAjustes, useGastosNegocio, useHoy } from '../db/hooks';
import { borrarContacto, clave, contacto } from '../db/comercial';
import type { Cliente, Factura } from '../db/types';
import { PageHeader } from '../layout/Shell';
import { Modal, useConfirm, useToast } from '../ui/Modal';
import { formatMoney as euros } from '../lib/money';
import { totalesFactura } from '../lib/facturas';
import { shortDate } from '../lib/dates';
import { FacturaForm } from '../ui/FacturaForm';
import { CobroForm } from '../ui/CobroForm';
import { Envio } from '../ui/Comercial';
const nuevo = (nombre = ''): Cliente => ({ id: '', nombre, nif: '', creadoEn: new Date().toISOString() });
export function Contactos() {
  const clientes = useClientes(),
    gastos = useGastosNegocio(),
    facturas = useFacturas(),
    a = useAjustes(),
    hoy = useHoy(),
    avisar = useToast(),
    confirmar = useConfirm();
  const [alta, crear] = useState<'factura' | 'oferta'>(),
    [anterior, origen] = useState('');
  const [prov, tipo] = useState(false),
    [busca, buscar] = useState(''),
    [edit, editar] = useState<Cliente>(),
    [seleccion, elegir] = useState(''),
    [error, fallo] = useState('');
  const [factura, abrir] = useState<Factura>(),
    [cobro, cobrar] = useState<Factura>();
  const proveedores = new Map((a?.proveedores ?? []).map((c) => [clave(c.nombre), c]));
  for (const g of gastos)
    if (!proveedores.has(clave(g.proveedor))) proveedores.set(clave(g.proveedor), nuevo(g.proveedor));
  const lista = (prov ? [...proveedores.values()] : [...clientes])
    .filter((c) => clave([c.nombre, c.nif, c.email].join(' ')).includes(clave(busca)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  const c = lista.find((c) => clave(c.nombre) === seleccion) ?? lista[0];
  const fs = facturas.filter((f) => c && f.clienteId === c.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const gs = gastos
    .filter((g) => c && (prov ? clave(g.proveedor) === clave(c.nombre) : g.clienteCoste === c.id))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const total = (f: Factura) => totalesFactura(f.lineas, f.retencion);
  const pagadas = fs.filter((f) => f.cobradaEn && !f.rectifica).length,
    pendientes = fs.filter((f) => pendienteFactura(f) > 0),
    tarde = fs.filter((f) => f.cobradaEn && f.cobradaEn > f.vencimiento).length;
  const ventas = fs.reduce((s, f) => s + total(f).base, 0),
    costes = gs.reduce((s, g) => s + g.base, 0);
  const abrirFicha = (v: Cliente) => {
    origen(v.nombre);
    fallo('');
    editar(v);
  };
  return (
    <>
      <PageHeader
        titulo="Contactos"
        subtitulo="Clientes, proveedores y actividad comercial"
        acciones={
          <button className="btn btn-primary" onClick={() => abrirFicha(nuevo())}>
            Nuevo {prov ? 'proveedor' : 'cliente'}
          </button>
        }
      />
      <div className="biz-layout">
        <section className="card biz-stack">
          <div className="biz-line">
            {['Clientes', 'Proveedores'].map((t, i) => (
              <button
                key={t}
                className={'btn btn-sm ' + (prov === !!i ? 'btn-primary' : 'btn-secondary')}
                onClick={() => {
                  tipo(!!i);
                  buscar('');
                  elegir('');
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="input"
            placeholder="Nombre, NIF o correo"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
          />
          {lista.map((x) => (
            <button
              key={x.nombre}
              className="biz-person"
              aria-pressed={x === c}
              onClick={() => elegir(clave(x.nombre))}
            >
              <b>{x.nombre}</b>
              <small>{x.email || x.nif || 'Completar ficha'}</small>
            </button>
          ))}
          {!lista.length && <p>No hay contactos que mostrar.</p>}
        </section>
        {c && (
          <section className="card biz-stack">
            <div className="biz-line">
              <h2 className="page-title">{c.nombre}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => abrirFicha(c)}>
                Editar ficha
              </button>
            </div>
            <div className="muted">
              {[c.nif, c.direccion, c.telefono, c.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
            </div>
            {!prov && (
              <div className="biz-actions">
                <button className="btn btn-primary btn-sm" onClick={() => crear('factura')}>
                  Nueva factura
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => crear('oferta')}>
                  Nuevo presupuesto
                </button>
              </div>
            )}
            <div className="biz-stats">
              {(prov
                ? [
                    ['Total en gastos', gs.reduce((s, g) => s + g.base + g.cuotaIVA, 0)],
                    ['En cuenta', gs.reduce((s, g) => s + (g.movimientoId ? g.base + g.cuotaIVA : 0), 0)],
                  ]
                : [
                    ['Facturado', fs.reduce((s, f) => s + total(f).total, 0)],
                    ['Por cobrar', pendienteTotal(pendientes)],
                    ['Margen directo', ventas - costes],
                  ]
              ).map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{euros(Number(v))}</strong>
                </div>
              ))}
            </div>
            {!prov && (
              <>
                <small>
                  Margen sin IVA · {euros(ventas)} de ventas menos {euros(costes)} en costes asignados. No incluye
                  gastos generales.
                </small>
                <div className="biz-note">
                  {tarde >= 2 && tarde * 2 >= pagadas ? 'Retrasos frecuentes · ' : ''}
                  {tarde} de {pagadas} cobros fuera de plazo · Vencidas sin cobrar ·{' '}
                  {pendientes.filter((f) => f.vencimiento < hoy).length}
                </div>
                <h3 className="card-title">Facturas y cobros</h3>
                {fs.map((f) => (
                  <div className="biz-line biz-item" key={f.id}>
                    <button className="text-link" onClick={() => abrir(f)}>
                      {f.numero} · {shortDate(f.fecha)}
                    </button>
                    <strong>{euros(total(f).total)}</strong>
                    {f.parciales?.map((p, i) => (
                      <small key={i}>
                        Anticipo {shortDate(p.fecha)} · {euros(p.importe)}
                      </small>
                    ))}
                    {f.rectifica ? (
                      'Rectificativa'
                    ) : f.anuladaPor ? (
                      'Rectificada'
                    ) : f.cobradaEn ? (
                      <small>Cobrada el {shortDate(f.cobradaEn)}</small>
                    ) : (
                      <>
                        <button className="btn btn-sm btn-secondary" onClick={() => cobrar(f)}>
                          Cobrar
                        </button>
                        <Envio f={f} cliente={c} aviso />
                      </>
                    )}
                  </div>
                ))}
                {!fs.length && <a href="#/facturas">Ir a Facturas</a>}
              </>
            )}
            <h3 className="card-title">{prov ? 'Gastos y pagos' : 'Costes asignados'}</h3>
            {gs.map((g) => (
              <div key={g.id} className="biz-line biz-item">
                <span>
                  {shortDate(g.fecha)} · {g.concepto || g.proveedor} {g.numero}
                </span>
                <b>{euros(g.base + (prov ? g.cuotaIVA : 0))}</b>
                {prov && <small>{g.movimientoId ? 'Pago en cuenta' : 'Sin apunte bancario'}</small>}
              </div>
            ))}
            {!gs.length && <a href="#/gastos">Registrar gastos</a>}
          </section>
        )}
      </div>
      {edit && (
        <Modal titulo={prov ? 'Ficha de proveedor' : 'Ficha de cliente'} onClose={() => editar(undefined)}>
          <form
            className="modal-body"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await contacto(edit, prov, anterior);
                buscar('');
                elegir(clave(edit.nombre));
                editar(undefined);
                avisar('Ficha guardada');
              } catch (e) {
                fallo((e as Error).message);
              }
            }}
          >
            {(
              [
                ['nombre', 'Nombre o razón social'],
                ['nif', 'NIF'],
                ['direccion', 'Domicilio fiscal'],
                ['email', 'Correo electrónico'],
                ['telefono', 'Teléfono'],
              ] as const
            ).map(([k, t]) => (
              <label className="field" key={k}>
                {t}
                <input
                  className="input"
                  type={k === 'email' ? 'email' : 'text'}
                  required={k === 'nombre'}
                  maxLength={140}
                  value={edit[k] ?? ''}
                  onChange={(e) => editar({ ...edit, [k]: e.target.value })}
                />
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <div className="biz-actions">
              <button className="btn btn-primary">Guardar ficha</button>
              {/* Solo fichas guardadas: un proveedor que solo sale de tus gastos no tiene ficha que borrar. */}
              {edit.id && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={async () => {
                    const ok = await confirmar({
                      titulo: 'Borrar ' + (prov ? 'proveedor' : 'cliente'),
                      mensaje: prov
                        ? 'Se borra la ficha. Sus gastos se conservan con el mismo nombre.'
                        : 'Solo se pueden borrar clientes sin facturas. Sus costes asignados pasarán a gasto general.',
                      confirmar: 'Borrar',
                      peligro: true,
                    });
                    if (!ok) return;
                    try {
                      await borrarContacto(edit, prov);
                      elegir('');
                      editar(undefined);
                      avisar('Ficha borrada');
                    } catch (e) {
                      fallo((e as Error).message);
                    }
                  }}
                >
                  Borrar
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
      {alta && c && <FacturaForm inicial={c} oferta={alta === 'oferta'} onClose={() => crear(undefined)} />}
      {factura && <FacturaForm factura={factura} onClose={() => abrir(undefined)} />}
      {cobro && <CobroForm factura={cobro} onClose={() => cobrar(undefined)} />}
    </>
  );
}
