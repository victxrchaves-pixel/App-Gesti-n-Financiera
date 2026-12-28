import { ElegirArchivo } from './ElegirArchivo';
import { useState } from 'react';
import { useAjustes, useClientes, useFacturas, useHoy } from '../db/hooks';
import { guardarAjustes } from '../db/repo';
import { clave, resolver, renovar, siguiente } from '../db/comercial';
import type { Cliente, Emisor, Factura, Oferta } from '../db/types';
import { pendienteFactura, totalesFactura } from '../lib/facturas';
import { formatMoney } from '../lib/money';
import { shortDate } from '../lib/dates';
import { Modal, useToast, useConfirm } from './Modal';
import { FacturaForm } from './FacturaForm';
const importe = (f: Factura | Oferta) => formatMoney(totalesFactura(f.lineas, f.retencion).total);
export function Envio({ f, cliente, aviso = false }: { f: Factura | Oferta; cliente?: Cliente; aviso?: boolean }) {
  const a = useAjustes(),
    avisar = useToast();
  const tipo = 'estado' in f ? 'Presupuesto' : 'Factura',
    asunto = (aviso ? 'Recordatorio de pago · ' : '') + tipo + ' ' + f.numero;
  const texto =
    'Hola, ' +
    f.clienteNombre +
    '.\n\n' +
    (aviso ? 'Queda pendiente el pago de la factura ' + f.numero : 'Te envío el documento ' + f.numero) +
    ' por ' +
    (aviso && 'cobradaEn' in f ? formatMoney(pendienteFactura(f)) : importe(f)) +
    '. ' +
    (tipo === 'Factura' ? 'Vencimiento' : 'Validez') +
    ': ' +
    f.vencimiento.split('-').reverse().join('/') +
    '.\n\nGracias,\n' +
    (a?.emisor?.nombre || a?.nombre || '');
  const correo = cliente?.email || '';
  const descargar = async (compartir = false) => {
    try {
      const { documento } = await import('../lib/documento');
      const pdf = documento(f, a?.emisor, cliente),
        nombre = tipo + '-' + f.numero.replace(/[^\w-]/g, '-') + '.pdf';
      if (compartir) {
        const files = [new File([pdf.output('blob')], nombre, { type: 'application/pdf' })];
        if (navigator.canShare?.({ files })) {
          await navigator.share({ files, title: asunto, text: texto });
          return;
        }
        avisar('Adjunta el PDF descargado desde tu aplicación de correo.');
      }
      pdf.save(nombre);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') avisar('No se pudo preparar el PDF.');
    }
  };
  return (
    <div className="biz-actions">
      {!aviso && (
        <>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => descargar()}>
            Descargar PDF
          </button>
          {typeof navigator.share === 'function' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => descargar(true)}>
              Compartir PDF
            </button>
          )}
        </>
      )}
      <a
        className="btn btn-secondary btn-sm"
        href={
          'mailto:' +
          encodeURIComponent(correo).replace('%40', '@') +
          '?subject=' +
          encodeURIComponent(asunto) +
          '&body=' +
          encodeURIComponent(texto)
        }
      >
        {aviso ? 'Recordar pago' : 'Preparar correo'}
      </a>
      {!aviso && <small>Adjunta el PDF al borrador de correo antes de enviarlo.</small>}
    </div>
  );
}
function Perfil({ cerrar }: { cerrar: () => void }) {
  const a = useAjustes(),
    avisar = useToast();
  const [e, set] = useState<Emisor>(
    a?.emisor ?? { nombre: a?.nombre ?? '', nif: '', direccion: '', email: '', serie: '', color: '#252832' },
  );
  const [cargando, cargar] = useState(false);
  return (
    <Modal titulo="Datos de facturación" onClose={cerrar}>
      <form
        className="modal-body"
        onSubmit={async (ev) => {
          ev.preventDefault();
          try {
            await guardarAjustes({ emisor: e });
            cerrar();
            avisar('Datos guardados');
          } catch {
            avisar('No se han guardado los datos.');
          }
        }}
      >
        {(
          [
            ['nombre', 'Nombre fiscal'],
            ['nif', 'NIF'],
            ['direccion', 'Domicilio fiscal'],
            ['email', 'Correo electrónico'],
            ['serie', 'Serie de facturas · opcional'],
          ] as const
        ).map(([k, t]) => (
          <label key={k} className="field">
            {t}
            <input
              className="input"
              type={k === 'email' ? 'email' : 'text'}
              maxLength={k === 'serie' ? 10 : 150}
              pattern={k === 'serie' ? '[A-Z0-9]*' : undefined}
              value={e[k]}
              onChange={(ev) => set({ ...e, [k]: k === 'serie' ? ev.target.value.toUpperCase() : ev.target.value })}
            />
          </label>
        ))}
        <small>
          {e.serie
            ? e.serie + '-' + new Date().getFullYear() + '-001 · numeración anual'
            : 'Sin serie se mantiene la numeración habitual.'}
        </small>
        <label className="field">
          Color del PDF
          <select className="select" value={e.color} onChange={(ev) => set({ ...e, color: ev.target.value })}>
            <option value="#252832">Grafito</option>
            <option value="#105778">Océano</option>
            <option value="#63488e">Lavanda</option>
          </select>
        </label>
        <div className="field">
          <span className="field-label">Logotipo</span>
          <ElegirArchivo
            id="comercial-logo"
            icono="subir"
            titulo={e.logo ? 'Cambiar logotipo' : 'Subir logotipo'}
            detalle="PNG o JPG de hasta 1 MB"
            aceptar="image/png,image/jpeg"
            ocupado={cargando}
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              if (file.size > 1000000 || !['image/png', 'image/jpeg'].includes(file.type))
                return avisar('Usa un PNG o JPG de hasta 1 MB.');
              cargar(true);
              try {
                const img = await createImageBitmap(file),
                  canvas = document.createElement('canvas'),
                  scale = Math.min(1, 600 / img.width, 300 / img.height);
                canvas.width = Math.max(1, img.width * scale);
                canvas.height = Math.max(1, img.height * scale);
                canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
                img.close();
                const logo = canvas.toDataURL();
                set((x) => ({ ...x, logo }));
              } catch {
                avisar('Imagen no válida');
              } finally {
                cargar(false);
              }
            }}
          />
        </div>
        {e.logo && (
          <div className="biz-line">
            <img width={100} alt="Logotipo" src={e.logo} />
            <button type="button" className="btn btn-secondary" onClick={() => set({ ...e, logo: undefined })}>
              Quitar logo
            </button>
          </div>
        )}
        <button disabled={cargando} className="btn btn-primary">
          Guardar datos
        </button>
      </form>
    </Modal>
  );
}
export function Comercial() {
  const a = useAjustes(),
    fs = useFacturas(),
    cs = useClientes(),
    hoy = useHoy(),
    avisar = useToast(),
    confirmar = useConfirm();
  const [modal, ver] = useState(''),
    [pestana, cambiar] = useState('');
  const ofertas = a?.ofertas ?? [],
    mensuales = fs.filter((f) => f.mensual),
    vencidas = fs.filter((f) => pendienteFactura(f) > 0 && f.vencimiento < hoy);
  const ejecutar = async (fn: () => Promise<string | undefined>, msg: string) => {
    try {
      const n = await fn();
      avisar(n ? 'Factura ' + n + ' registrada' : msg);
    } catch (e) {
      avisar((e as Error).message);
    }
  };
  return (
    <div className="card biz-stack biz-commercial">
      <div className="biz-line">
        <div className="biz-actions">
          {['Presupuestos', 'Recurrentes', 'Vencidas'].map((t, i) => (
            <button
              className={'btn btn-sm ' + (pestana === t ? 'btn-primary' : 'btn-secondary')}
              key={t}
              onClick={() => cambiar(pestana === t ? '' : t)}
            >
              {t} · {[ofertas, mensuales, vencidas][i].length}
            </button>
          ))}
        </div>
        <button className="text-link" onClick={() => ver('perfil')}>
          Datos y diseño del PDF
        </button>
      </div>
      {pestana === 'Presupuestos' && (
        <>
          <div className="biz-line">
            <small>Solo los presupuestos convertidos cuentan como ventas.</small>
            <button className="btn btn-primary btn-sm" onClick={() => ver('nuevo')}>
              Nuevo presupuesto
            </button>
          </div>
          {ofertas.map((o) => (
            <div key={o.id} className="biz-stack biz-item">
              <div className="biz-line">
                <b>
                  {o.numero} · {o.clienteNombre}
                </b>
                <strong>{importe(o)}</strong>
                <small>
                  {o.estado} {o.factura}
                </small>
              </div>
              <div className="biz-actions">
                {(['Aceptado', 'Rechazado', 'Facturado'] as const).map(
                  (s) =>
                    o.estado !== 'Facturado' &&
                    o.estado !== s &&
                    (s !== 'Facturado' || o.estado === 'Aceptado') && (
                      <button
                        key={s}
                        className="btn btn-secondary btn-sm"
                        onClick={async () => {
                          if (
                            s === 'Facturado' &&
                            !(await confirmar({
                              titulo: 'Convertir en factura',
                              mensaje: o.numero + ' · ' + importe(o) + ' con fecha de hoy.',
                              confirmar: 'Convertir',
                            }))
                          )
                            return;
                          await ejecutar(() => resolver(o.id, s), 'Estado actualizado');
                        }}
                      >
                        {s === 'Facturado' ? 'Convertir en factura' : s === 'Aceptado' ? 'Aceptar' : 'Rechazar'}
                      </button>
                    ),
                )}
              </div>
              <Envio f={o} cliente={cs.find((c) => clave(c.nombre) === clave(o.clienteNombre))} />
            </div>
          ))}
        </>
      )}
      {pestana === 'Recurrentes' && (
        <>
          <small>Marca «Repetir cada mes» en una factura. Revisa y confirma cada nueva emisión.</small>
          {mensuales.map((f) => (
            <div key={f.id} className="biz-line">
              <span>
                {f.clienteNombre} · {importe(f)} · {shortDate(siguiente(f.fecha, f.diaMensual))}
              </span>
              <button
                className="btn btn-secondary"
                disabled={siguiente(f.fecha, f.diaMensual) > hoy}
                onClick={() => ejecutar(() => renovar(f), 'Renovada')}
              >
                Emitir siguiente
              </button>
            </div>
          ))}
        </>
      )}
      {pestana === 'Vencidas' &&
        (!vencidas.length ? (
          <small>No hay cobros vencidos.</small>
        ) : (
          vencidas.map((f) => (
            <div className="biz-line" key={f.id}>
              <span>
                {f.numero} · {f.clienteNombre} · {formatMoney(pendienteFactura(f))} · {shortDate(f.vencimiento)}
              </span>
              <Envio f={f} cliente={cs.find((c) => c.id === f.clienteId)} aviso />
            </div>
          ))
        ))}
      {modal === 'perfil' && <Perfil cerrar={() => ver('')} />}
      {modal === 'nuevo' && (
        <FacturaForm
          oferta
          onClose={() => {
            ver('');
            cambiar('Presupuestos');
          }}
        />
      )}
    </div>
  );
}
