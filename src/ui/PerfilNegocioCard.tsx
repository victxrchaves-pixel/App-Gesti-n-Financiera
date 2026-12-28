import { useEffect, useState } from 'react';
import { config } from '../config/neto.config';
import { guardarPerfilNegocio } from '../db/repo';
import type { PerfilNegocio, TerritorioFiscal, TipoCliente } from '../db/types';
import { perfilNegocio } from '../lib/facturas';
import {
  avisosFiscales,
  esEspana,
  fiscalidadCliente,
  nombreImpuesto,
  territorioFiscal,
  tiposCliente,
} from '../lib/fiscal';
import { afectacionVivienda } from '../lib/gastosNegocio';
import { todayISO } from '../lib/dates';
import { AmountInput, useAmountField } from './AmountInput';
import { useToast } from './Modal';
import { Segmented } from './Segmented';
import { Switch } from './Switch';

const ACTIVIDADES = [
  { valor: 'profesional', texto: 'Profesional' },
  { valor: 'empresarial', texto: 'Empresarial' },
] as const;
const IVA = [
  {
    valor: 'devengo',
    texto: 'General',
    ayuda: 'cuenta en el trimestre en que haces la factura, la hayas cobrado o no.',
  },
  {
    valor: 'caja',
    texto: 'Criterio de caja',
    ayuda: 'solo si lo pediste a Hacienda: cuenta cuando cobras la factura.',
  },
  { valor: 'recargo', texto: 'Recargo de equivalencia', ayuda: 'comercio minorista: no presentas sus declaraciones.' },
  { valor: 'exento', texto: 'Actividad exenta', ayuda: 'tus facturas no lo llevan y no deduces el de tus gastos.' },
  { valor: 'simplificado', texto: 'Régimen simplificado', ayuda: 'el de los módulos: se calcula con módulos fijos.' },
] as const;
const IRPF = [
  { valor: 'simplificada', texto: 'Estimación directa simplificada' },
  { valor: 'normal', texto: 'Estimación directa normal' },
  { valor: 'modulos', texto: 'Módulos (estimación objetiva)' },
] as const;

/** Campo de porcentaje que se guarda al salir de él. */
function CampoPct({
  id,
  etiqueta,
  valor,
  max,
  onGuardar,
  ayuda,
}: {
  id: string;
  etiqueta: string;
  valor: number;
  max: number;
  onGuardar: (v: number) => void;
  ayuda?: string;
}) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','));
  useEffect(() => setTexto(String(valor).replace('.', ',')), [valor]);
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="input-suffix">
        <input
          id={id}
          className="input num"
          inputMode="decimal"
          value={texto}
          onChange={(e) => /^\d{0,3}([.,]\d{0,2})?$/.test(e.target.value) && setTexto(e.target.value)}
          onBlur={() => {
            const v = Number(texto.replace(',', '.'));
            if (texto.trim() !== '' && Number.isFinite(v) && v >= 0 && v <= max) {
              if (v !== valor) onGuardar(Math.round(v * 100) / 100);
            } else setTexto(String(valor).replace('.', ','));
          }}
        />
        <span aria-hidden="true">%</span>
      </div>
      {ayuda && <span className="field-hint">{ayuda}</span>}
    </div>
  );
}

/** Datos fiscales que usan Facturas, Gastos e Impuestos. Cada cambio se guarda al momento. */
export function PerfilNegocioCard({ perfil: guardado }: { perfil?: PerfilNegocio }) {
  const avisar = useToast();
  const perfil = perfilNegocio(guardado);
  const cuota = useAmountField(perfil.cuotaMensual || undefined);
  const [reserva, setReserva] = useState(String(perfil.reservaIRPF));
  useEffect(() => setReserva(String(perfil.reservaIRPF)), [perfil.reservaIRPF]);
  const [metros, setMetros] = useState({
    vivienda: perfil.metrosVivienda ? String(perfil.metrosVivienda) : '',
    trabajo: perfil.metrosTrabajo ? String(perfil.metrosTrabajo) : '',
  });
  // Sin sincronizar desde la base: al guardar un campo no se borra lo que se escribe en el otro.
  const guardarMetros = () => {
    const leer = (t: string) => (t.trim() ? Number(t.replace(',', '.')) : null);
    const v = leer(metros.vivienda);
    const t = leer(metros.trabajo);
    if (v === (perfil.metrosVivienda ?? null) && t === (perfil.metrosTrabajo ?? null)) return;
    void guardar({ metrosVivienda: v, metrosTrabajo: t });
  };
  const afectacion = afectacionVivienda(perfil);

  const guardar = async (cambios: Partial<PerfilNegocio>) => {
    try {
      await guardarPerfilNegocio(cambios);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  };

  const espana = esEspana(perfil);
  const imp = nombreImpuesto(perfil);
  const territorio = territorioFiscal(perfil.territorio);
  const retencion = fiscalidadCliente(perfil, 'nacional-empresa', todayISO()).retencion;
  const opcionesIVA = IVA.filter(
    (o) =>
      o.valor === perfil.regimenIVA ||
      (perfil.regimenIRPF === 'modulos' ? o.valor !== 'devengo' && o.valor !== 'caja' : o.valor !== 'simplificado'),
  ).filter((o) => o.valor !== 'recargo' || perfil.actividad === 'empresarial' || perfil.regimenIVA === 'recargo');
  const ayudaIVA = IVA.find((o) => o.valor === perfil.regimenIVA)?.ayuda;
  const tipos = [...new Set([...territorio.tipos, perfil.ivaPorDefecto ?? territorio.general])];
  const avisos = avisosFiscales(perfil);

  return (
    <section className="card business-profile" aria-labelledby="tu-negocio">
      <div className="card-header">
        <h2 className="card-title" id="tu-negocio">
          Tu negocio
        </h2>
      </div>
      <p className="muted">
        Con estos datos Neto propone la retención de tus facturas y calcula tus impuestos. Neto no emite facturas:
        registra las que haces con tu programa de facturación.
      </p>

      <div className="field-row">
        <div className="field">
          <label className="field-label" htmlFor="pn-pais">
            País donde tributas
          </label>
          <select
            id="pn-pais"
            className="input"
            value={perfil.pais ?? 'ES'}
            onChange={(e) => void guardar({ pais: e.target.value })}
          >
            {config.fiscal.paises.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </div>
        {espana && (
          <div className="field">
            <label className="field-label" htmlFor="pn-territorio">
              Territorio
            </label>
            <select
              id="pn-territorio"
              className="input"
              value={perfil.territorio ?? 'comun'}
              onChange={(e) => {
                const t = territorioFiscal(e.target.value as TerritorioFiscal);
                void guardar({ territorio: t.id as TerritorioFiscal, ivaPorDefecto: t.general });
              }}
            >
              {config.fiscal.territorios.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre} ({t.impuesto})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="field">
        <span className="field-label">Tipo de actividad</span>
        <Segmented
          opciones={ACTIVIDADES}
          valor={perfil.actividad}
          onChange={(actividad) => void guardar({ actividad })}
          block
          etiqueta="Tipo de actividad"
        />
        <span className="field-hint">
          {perfil.actividad === 'profesional'
            ? 'Diseño, consultoría, programación… Tus facturas a empresas y autónomos llevan retención de IRPF.'
            : 'Comercio, hostelería, oficios… Tus facturas normalmente no llevan retención.'}
        </span>
      </div>

      {espana && (
        <div className="setting-row">
          <div className="setting-text">
            <div className="setting-title">Nuevo autónomo</div>
            <div className="setting-desc">
              Retención del {config.autonomo.irpf.retencionNuevoAutonomo} % el año de alta y los{' '}
              {config.autonomo.irpf.aniosRetencionReducida} siguientes.
            </div>
          </div>
          <Switch
            activo={perfil.nuevoAutonomo}
            onChange={(nuevoAutonomo) => void guardar({ nuevoAutonomo })}
            etiqueta="Nuevo autónomo"
          />
        </div>
      )}

      <div className="field-row">
        <div className="field">
          <label className="field-label" htmlFor="pn-alta">
            Fecha de alta en Hacienda
          </label>
          <input
            id="pn-alta"
            type="date"
            className="input"
            value={perfil.fechaAlta ?? ''}
            max={todayISO()}
            onChange={(e) => void guardar({ fechaAlta: e.target.value || null })}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="pn-cuota">
            {espana ? 'Cuota de autónomos al mes' : 'Cotización social al mes'}
          </label>
          <AmountInput id="pn-cuota" texto={cuota.texto} onChange={cuota.setTexto} />
          <span className="field-hint">Lo que te cobra la Seguridad Social. Cuenta como gasto del negocio.</span>
        </div>
      </div>
      {cuota.texto !== '' && cuota.cents === null && (
        <div className="form-error" role="alert">
          Escribe la cuota como 1.234,56.
        </div>
      )}
      {cuota.cents !== null && cuota.cents !== perfil.cuotaMensual && (
        <div className="business-profile-save">
          <button className="btn btn-secondary btn-sm" onClick={() => void guardar({ cuotaMensual: cuota.cents ?? 0 })}>
            Guardar cuota
          </button>
        </div>
      )}

      {espana ? (
        <>
          <div className="field">
            <label className="field-label" htmlFor="pn-irpf">
              Régimen de IRPF
            </label>
            <select
              id="pn-irpf"
              className="input"
              value={perfil.regimenIRPF}
              onChange={(e) => {
                const regimenIRPF = e.target.value as PerfilNegocio['regimenIRPF'];
                const cambios: Partial<PerfilNegocio> = { regimenIRPF };
                if (regimenIRPF === 'modulos' && ['devengo', 'caja'].includes(perfil.regimenIVA))
                  cambios.regimenIVA = 'simplificado';
                if (regimenIRPF !== 'modulos' && perfil.regimenIVA === 'simplificado') cambios.regimenIVA = 'devengo';
                void guardar(cambios);
              }}
            >
              {IRPF.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
            <span className="field-hint">
              {perfil.regimenIRPF === 'simplificada'
                ? 'El más común. Permite deducir un 5 % de gastos de difícil justificación, con un máximo de 2.000 € al año.'
                : perfil.regimenIRPF === 'normal'
                  ? 'Obligatorio si facturas más de 600.000 € al año o si lo elegiste.'
                  : 'Pagas por módulos fijos de tu actividad (modelo 131), no por tu beneficio real.'}
            </span>
          </div>

          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="pn-iva">
                Régimen de {imp}
              </label>
              <select
                id="pn-iva"
                className="input"
                value={perfil.regimenIVA}
                onChange={(e) => void guardar({ regimenIVA: e.target.value as PerfilNegocio['regimenIVA'] })}
              >
                {opcionesIVA.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.texto}
                  </option>
                ))}
              </select>
              {ayudaIVA && (
                <span className="field-hint">
                  {imp}: {ayudaIVA}
                </span>
              )}
            </div>
            {perfil.regimenIVA !== 'exento' && (
              <div className="field">
                <label className="field-label" htmlFor="pn-tipo">
                  {imp} habitual
                </label>
                <select
                  id="pn-tipo"
                  className="input"
                  value={perfil.ivaPorDefecto ?? territorio.general}
                  onChange={(e) => void guardar({ ivaPorDefecto: Number(e.target.value) })}
                >
                  {tipos.map((t) => (
                    <option key={t} value={t}>
                      {t.toLocaleString('es-ES')} %
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <label className="field-label" htmlFor="pn-nombre-imp">
              Impuesto de tus facturas
            </label>
            <input
              id="pn-nombre-imp"
              className="input"
              defaultValue={perfil.nombreImpuesto ?? 'IVA'}
              maxLength={20}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== perfil.nombreImpuesto) void guardar({ nombreImpuesto: v });
              }}
            />
          </div>
          <div className="field-row">
            <CampoPct
              id="pn-tipo-otro"
              etiqueta="Tipo habitual"
              valor={perfil.ivaPorDefecto ?? 0}
              max={100}
              onGuardar={(ivaPorDefecto) => void guardar({ ivaPorDefecto })}
            />
            <CampoPct
              id="pn-retencion-otro"
              etiqueta="Retención a empresas"
              valor={perfil.retencionPorDefecto ?? 0}
              max={50}
              onGuardar={(retencionPorDefecto) => void guardar({ retencionPorDefecto })}
            />
          </div>
        </>
      )}

      <div className="field">
        <label className="field-label" htmlFor="pn-cliente">
          A quién facturas sobre todo
        </label>
        <select
          id="pn-cliente"
          className="input"
          value={perfil.clientePorDefecto ?? 'nacional-empresa'}
          onChange={(e) => void guardar({ clientePorDefecto: e.target.value as TipoCliente })}
        >
          {tiposCliente(perfil).map((t) => (
            <option key={t.id} value={t.id}>
              {t.titulo}
            </option>
          ))}
        </select>
        <span className="field-hint">Se usa en las facturas nuevas. Cada cliente puede tener el suyo.</span>
      </div>

      {espana && (
        <div className="setting-row">
          <div className="setting-text">
            <div className="setting-title">Estoy en el ROI</div>
            <div className="setting-desc">
              Registro de operadores intracomunitarios: para facturar sin IVA a empresas de la UE (modelo 349).
            </div>
          </div>
          <Switch activo={perfil.roi ?? false} onChange={(roi) => void guardar({ roi })} etiqueta="Estoy en el ROI" />
        </div>
      )}

      <div className="field">
        <span className="field-label">Trabajo desde casa</span>
        <div className="field-row">
          <div className="field">
            <label className="field-hint" htmlFor="pn-m-vivienda">
              Metros de la vivienda
            </label>
            <div className="input-suffix">
              <input
                id="pn-m-vivienda"
                className="input num"
                inputMode="decimal"
                value={metros.vivienda}
                onChange={(e) =>
                  /^\d{0,5}([.,]\d?)?$/.test(e.target.value) && setMetros({ ...metros, vivienda: e.target.value })
                }
                onBlur={guardarMetros}
              />
              <span aria-hidden="true">m²</span>
            </div>
          </div>
          <div className="field">
            <label className="field-hint" htmlFor="pn-m-trabajo">
              Metros donde trabajas
            </label>
            <div className="input-suffix">
              <input
                id="pn-m-trabajo"
                className="input num"
                inputMode="decimal"
                value={metros.trabajo}
                onChange={(e) =>
                  /^\d{0,5}([.,]\d?)?$/.test(e.target.value) && setMetros({ ...metros, trabajo: e.target.value })
                }
                onBlur={guardarMetros}
              />
              <span aria-hidden="true">m²</span>
            </div>
          </div>
        </div>
        <span className="field-hint">
          {afectacion > 0
            ? `Trabajas en el ${afectacion.toLocaleString('es-ES')} % de tu casa: de la luz, el agua y el internet puedes deducir el 30 % de esa parte, un ${(Math.round(30 * afectacion) / 100).toLocaleString('es-ES')} %.`
            : 'Si trabajas en casa, de la luz, el agua y el internet puedes deducir el 30 % de la parte que usas para trabajar. Déjalo vacío si no trabajas en casa.'}
        </span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="pn-reserva">
          Reserva para el IRPF
        </label>
        <div className="input-suffix">
          <input
            id="pn-reserva"
            className="input num"
            inputMode="decimal"
            value={reserva}
            onChange={(e) => /^\d{0,2}([.,]\d?)?$/.test(e.target.value) && setReserva(e.target.value)}
            onBlur={() => {
              const v = Number(reserva.replace(',', '.'));
              if (Number.isFinite(v) && v !== perfil.reservaIRPF) void guardar({ reservaIRPF: v });
              else setReserva(String(perfil.reservaIRPF));
            }}
          />
          <span aria-hidden="true">%</span>
        </div>
        <span className="field-hint">
          Parte de tu beneficio que Neto aparta para Hacienda. El pago trimestral es del{' '}
          {config.autonomo.irpf.pagoFraccionado} %, pero en la declaración anual suele salir algo más.
        </span>
      </div>

      <p className="business-profile-summary">
        Retención que Neto propondrá hoy a empresas{espana ? '' : ' de tu país'}:{' '}
        <strong>{retencion.toLocaleString('es-ES')} %</strong>
      </p>
      {avisos.map((a) => (
        <p className="field-hint" key={a}>
          {a}
        </p>
      ))}
      <p className="field-hint">Cálculo orientativo, confírmalo con tu gestor.</p>
    </section>
  );
}
