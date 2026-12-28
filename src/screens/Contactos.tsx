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
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Segmented';
import { useEsMovil } from '../ui/hoja';
import type { ReactNode } from 'react';
import { Cifra } from '../ui/Panel';
import { estadoFactura } from '../lib/facturas';
const nuevo = (nombre = ''): Cliente => ({ id: '', nombre, nif: '', creadoEn: new Date().toISOString() });
export function Contactos() {
  const clientes = useClientes(),
    gastos = useGastosNegocio(),
    facturas = useFacturas(),
    a = useAjustes(),
    hoy = useHoy(),
    avisar = useToast(),
    confirmar = useConfirm(),
    movil = useEsMovil();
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
  // En el ordenador siempre hay una ficha abierta al lado; en el móvil se abre como hoja al tocar.
  const c = lista.find((c) => clave(c.nombre) === seleccion) ?? (movil ? undefined : lista[0]);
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
  const vencidasSinCobrar = pendientes.filter((f) => f.vencimiento < hoy).length;
  // Cómo paga este cliente, sin frases vacías del tipo «0 de 0».
  const notaCobros = [
    pagadas
      ? tarde === 0
        ? pagadas === 1
          ? 'Pagó a tiempo'
          : `Pagó a tiempo las ${pagadas}`
        : `${tarde} de ${pagadas} ${pagadas === 1 ? 'cobro llegó' : 'cobros llegaron'} tarde${tarde >= 2 && tarde * 2 >= pagadas ? ': suele retrasarse' : ''}`
      : '',
    vencidasSinCobrar
      ? vencidasSinCobrar === 1
        ? '1 vencida sin cobrar'
        : `${vencidasSinCobrar} vencidas sin cobrar`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const abrirFicha = (v: Cliente) => {
    origen(v.nombre);
    fallo('');
    editar(v);
  };
  const ficha: ReactNode = c && (
    <section className={movil ? 'biz-stack biz-ficha' : 'card biz-stack biz-ficha'}>
      {!movil && (
        <div className="biz-line">
          <h2 className="page-title">{c.nombre}</h2>
          <button className="btn btn-secondary btn-sm" onClick={() => abrirFicha(c)}>
            Editar ficha
          </button>
        </div>
      )}
      <div className="muted">
        {[c.nif, c.direccion, c.telefono, c.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
      </div>
      {(!prov || movil) && (
        <div className="biz-actions">
          {!prov && (
            <>
              <button className="btn btn-primary btn-sm" onClick={() => crear('factura')}>
                Nueva factura
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => crear('oferta')}>
                {movil ? 'Presupuesto' : 'Nuevo presupuesto'}
              </button>
            </>
          )}
          {/* En la hoja del móvil el nombre ya va en el título: «Editar» se une a las demás acciones. */}
          {movil && (
            <button className="btn btn-secondary btn-sm" onClick={() => abrirFicha(c)}>
              <Icon name="editar" size={15} />
              Editar
            </button>
          )}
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
            Margen sin IVA · {euros(ventas)} de ventas menos {euros(costes)} en costes asignados. No incluye gastos
            generales.
          </small>
          {notaCobros && <div className="biz-note">{notaCobros}</div>}
          <h3 className="card-title">Facturas y cobros</h3>
          {fs.map((f) => (
            <div className="biz-invoice" key={f.id}>
              <button type="button" className="biz-invoice-main" onClick={() => abrir(f)}>
                <span>
                  <b>{f.numero}</b>
                  <small>
                    {shortDate(f.fecha)} ·{' '}
                    {f.rectifica
                      ? 'Rectificativa'
                      : f.anuladaPor
                        ? 'Rectificada'
                        : f.cobradaEn
                          ? `Cobrada el ${shortDate(f.cobradaEn)}`
                          : f.vencimiento < hoy
                            ? `Vencida el ${shortDate(f.vencimiento)}`
                            : `Vence el ${shortDate(f.vencimiento)}`}
                  </small>
                  {f.parciales?.map((p, i) => (
                    <small key={i}>
                      Anticipo {shortDate(p.fecha)} · {euros(p.importe)}
                    </small>
                  ))}
                </span>
                <strong>{euros(total(f).total)}</strong>
              </button>
              {!f.rectifica && !f.anuladaPor && !f.cobradaEn && (
                <div className="biz-actions">
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => cobrar(f)}>
                    <Icon name="check" size={15} />
                    Cobrar
                  </button>
                  <Envio f={f} cliente={c} aviso />
                </div>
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
  );
  const modales = (
    <>
      {movil && c && !edit && !alta && !factura && !cobro && (
        <Modal titulo={c.nombre} onClose={() => elegir('')}>
          <div className="modal-body">{ficha}</div>
        </Modal>
      )}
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
  const cambiarTipo = (v: string) => {
    tipo(v === 'proveedores');
    buscar('');
    elegir('');
  };

  if (movil) {
    const anio = hoy.slice(0, 4);
    const inicial = (n: string) => (n.trim()[0] ?? '?').toLocaleUpperCase('es-ES');
    // Por cliente: lo facturado, lo que debe y si algo está vencido.
    const deCliente = (x: Cliente) => {
      const suyas = facturas.filter((f) => f.clienteId === x.id);
      const debe = suyas.filter((f) => pendienteFactura(f) > 0);
      return {
        facturado: suyas.reduce((n, f) => n + total(f).total, 0),
        debe: pendienteTotal(debe),
        vencida: debe.some((f) => estadoFactura(f, hoy) === 'vencida'),
        n: suyas.length,
      };
    };
    const deProveedor = (x: Cliente) => {
      const suyos = gastos.filter((g) => clave(g.proveedor) === clave(x.nombre));
      return { total: suyos.reduce((n, g) => n + g.base + g.cuotaIVA, 0), n: suyos.length };
    };
    const conDatos = lista.map((x) => ({ x, cli: deCliente(x), pro: deProveedor(x) }));
    const deben = conDatos.filter((d) => d.cli.debe > 0).sort((a, b) => b.cli.debe - a.cli.debe);
    const alDia = conDatos.filter((d) => !(d.cli.debe > 0));
    const pendientesTodas = facturas.filter((f) => pendienteFactura(f) > 0);
    const vencidasTodas = pendientesTodas.filter((f) => estadoFactura(f, hoy) === 'vencida');
    const delAnio = facturas.filter((f) => f.fecha.startsWith(anio));
    const gastosAnio = gastos.filter((g) => g.fecha.startsWith(anio));
    const conDeuda = new Set(pendientesTodas.map((f) => f.clienteId)).size;
    const fila = (d: (typeof conDatos)[number]) => (
      <button key={d.x.nombre} type="button" className="contacto-fila" onClick={() => elegir(clave(d.x.nombre))}>
        <span className="contacto-inicial" aria-hidden="true">
          {inicial(d.x.nombre)}
        </span>
        <span className="contacto-texto">
          <b>{d.x.nombre}</b>
          <small>
            {prov
              ? d.pro.n
                ? `${d.pro.n} ${d.pro.n === 1 ? 'gasto' : 'gastos'}`
                : 'Sin gastos'
              : d.cli.debe > 0
                ? d.cli.vencida
                  ? 'Tiene facturas vencidas'
                  : 'Pendiente de cobro'
                : d.cli.n
                  ? `${d.cli.n} ${d.cli.n === 1 ? 'factura' : 'facturas'} · al día`
                  : d.x.email || d.x.nif || 'Completar ficha'}
          </small>
        </span>
        <span className="contacto-cifras">
          <Cifra
            className={`contacto-cifra${!prov && d.cli.vencida ? ' expense-text' : ''}`}
            cents={prov ? d.pro.total : d.cli.debe > 0 ? d.cli.debe : d.cli.facturado}
          />
          <small>{prov ? 'en gastos' : d.cli.debe > 0 ? 'te debe' : 'facturado'}</small>
        </span>
      </button>
    );
    const cabeza = (titulo: string, n: number, cents?: number) => (
      <h2 className="recur-grupo">
        <span>
          {titulo} <small>{n}</small>
        </span>
        {cents !== undefined && <Cifra className="recur-grupo-cifra" cents={cents} />}
      </h2>
    );
    return (
      <>
        <PageHeader
          titulo="Contactos"
          acciones={
            <button
              type="button"
              className="cuentas-nueva"
              aria-label={prov ? 'Nuevo proveedor' : 'Nuevo cliente'}
              onClick={() => abrirFicha(nuevo())}
            >
              <Icon name="mas" size={20} />
            </button>
          }
        />
        <section className="cuentas-cima" aria-label={prov ? 'Proveedores' : 'Clientes'}>
          <div className="cuentas-cima-fila">
            <span>{prov ? `Gastado con proveedores en ${anio}` : 'Te deben tus clientes'}</span>
          </div>
          <div className="cuentas-cima-fila cuentas-cima-cifras">
            <Cifra
              className="cuentas-cifra"
              cents={prov ? gastosAnio.reduce((n, g) => n + g.base + g.cuotaIVA, 0) : pendienteTotal(pendientesTodas)}
            />
          </div>
          <p className="neg-nota">
            {prov ? (
              `${proveedores.size} ${proveedores.size === 1 ? 'proveedor' : 'proveedores'}`
            ) : conDeuda === 0 ? (
              'Nadie te debe nada.'
            ) : (
              <>
                {conDeuda} {conDeuda === 1 ? 'cliente con facturas pendientes' : 'clientes con facturas pendientes'}
                {vencidasTodas.length > 0 && (
                  <>
                    {' · '}
                    <span className="facturas-vencidas">
                      {vencidasTodas.length} {vencidasTodas.length === 1 ? 'vencida' : 'vencidas'}
                    </span>
                  </>
                )}
              </>
            )}
          </p>
          <div className="informes-periodo">
            <Segmented
              block
              etiqueta="Tipo de contacto"
              opciones={[
                { valor: 'clientes', texto: 'Clientes' },
                { valor: 'proveedores', texto: 'Proveedores' },
              ]}
              valor={prov ? 'proveedores' : 'clientes'}
              onChange={cambiarTipo}
            />
          </div>
        </section>

        <section className="cuentas-mes" aria-label={`Resumen de ${anio}`}>
          {prov ? (
            <>
              <div>
                <span>Sin IVA</span>
                <Cifra className="cuentas-mes-cifra" cents={gastosAnio.reduce((n, g) => n + g.base, 0)} />
              </div>
              <div>
                <span>IVA soportado</span>
                <Cifra className="cuentas-mes-cifra" cents={gastosAnio.reduce((n, g) => n + g.cuotaIVA, 0)} />
              </div>
            </>
          ) : (
            <>
              <div>
                <span>Facturado en {anio}</span>
                <Cifra className="cuentas-mes-cifra" cents={delAnio.reduce((n, f) => n + total(f).total, 0)} />
              </div>
              <div>
                <span>Vencido</span>
                <Cifra className="cuentas-mes-cifra" cents={pendienteTotal(vencidasTodas)} />
              </div>
            </>
          )}
        </section>

        <section className="cuentas-hoja contactos-hoja" aria-label={prov ? 'Proveedores' : 'Clientes'}>
          <div className="movs-buscar">
            <input
              type="search"
              className="input input-search"
              placeholder="Nombre, NIF o correo"
              aria-label="Buscar contactos"
              value={busca}
              onChange={(e) => buscar(e.target.value)}
              enterKeyHint="search"
            />
          </div>
          {lista.length === 0 ? (
            <div className="cuentas-vacio">
              <strong>
                {busca ? 'Ningún contacto coincide' : prov ? 'Aún no tienes proveedores' : 'Aún no tienes clientes'}
              </strong>
              {!busca && (
                <span>
                  {prov
                    ? 'Aparecen solos cuando apuntas un gasto del negocio, o puedes crearlos con +.'
                    : 'Crea su ficha con + o al hacer una factura: verás lo que te debe y cómo paga.'}
                </span>
              )}
            </div>
          ) : prov ? (
            <section className="recur-seccion" aria-label="Proveedores">
              {cabeza('Proveedores', conDatos.length)}
              <div className="contactos-filas">{conDatos.map(fila)}</div>
            </section>
          ) : (
            <>
              {deben.length > 0 && (
                <section className="recur-seccion" aria-label="Te deben">
                  {cabeza(
                    'Te deben',
                    deben.length,
                    deben.reduce((n, d) => n + d.cli.debe, 0),
                  )}
                  <div className="contactos-filas">{deben.map(fila)}</div>
                </section>
              )}
              {alDia.length > 0 && (
                <section className="recur-seccion" aria-label="Al día">
                  {cabeza('Al día', alDia.length)}
                  <div className="contactos-filas">{alDia.map(fila)}</div>
                </section>
              )}
            </>
          )}
        </section>
        {modales}
      </>
    );
  }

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
          <Segmented
            block
            etiqueta="Tipo de contacto"
            opciones={[
              { valor: 'clientes', texto: 'Clientes' },
              { valor: 'proveedores', texto: 'Proveedores' },
            ]}
            valor={prov ? 'proveedores' : 'clientes'}
            onChange={cambiarTipo}
          />
          <input
            type="search"
            className="input"
            placeholder="Nombre, NIF o correo"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
          />
          <div className="biz-people">
            {lista.map((x) => (
              <button
                key={x.nombre}
                className="biz-person"
                aria-pressed={!movil && x === c}
                onClick={() => elegir(clave(x.nombre))}
              >
                <span>
                  <b>{x.nombre}</b>
                  <small>{x.email || x.nif || 'Completar ficha'}</small>
                </span>
                <Icon name="derecha" size={18} />
              </button>
            ))}
          </div>
          {!lista.length && <p>No hay contactos que mostrar.</p>}
        </section>
        {!movil && ficha}
      </div>
      {modales}
    </>
  );
}
