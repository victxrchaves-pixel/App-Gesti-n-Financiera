import { useState, type ReactNode } from 'react';
import { config } from '../config/neto.config';
import { db } from '../db/db';
import { useAjustes, useCuentas } from '../db/hooks';
import { crearCuenta, guardarAjustes, guardarPerfilNegocio } from '../db/repo';
import type { PerfilNegocio, TerritorioFiscal, TipoCliente } from '../db/types';
import { todayISO } from '../lib/dates';
import { perfilNegocio, retencionSugerida } from '../lib/facturas';
import {
  avisosFiscales,
  fiscalidadCliente,
  nombreImpuesto,
  paisFiscal,
  resumenFiscal,
  territorioFiscal,
  tiposCliente,
} from '../lib/fiscal';
import { establecerMoneda, formatMoney, paisDeRegion, simboloDe } from '../lib/money';
import { ir } from '../router';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Icon } from '../ui/Icon';
import { Opcion } from '../ui/Opcion';
import { Switch } from '../ui/Switch';
import { EXPLICA_AUTONOMO, Hecho, PasoAlta, ProgresoAlta } from './Onboarding';

const { irpf } = config.autonomo;
const { fiscal } = config;
type Paso = 'explica' | 'donde' | 'actividad' | 'renta' | 'impuesto' | 'clientes' | 'cuenta' | 'listo';
const ORDEN: Paso[] = ['explica', 'donde', 'actividad', 'renta', 'impuesto', 'clientes', 'cuenta', 'listo'];

type RegimenIVA = PerfilNegocio['regimenIVA'];
type RegimenIRPF = PerfilNegocio['regimenIRPF'];

const pct = (n: number) => `${n.toLocaleString('es-ES')} %`;
/** «21», «9,5» → número; null si no es un porcentaje válido. */
function leerPct(t: string, max: number): number | null {
  const v = Number(t.trim().replace(',', '.'));
  return t.trim() !== '' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 100) / 100 : null;
}

function CampoPct({
  id,
  etiqueta,
  valor,
  onChange,
  ayuda,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  onChange: (t: string) => void;
  ayuda?: ReactNode;
}) {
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
          value={valor}
          onChange={(e) => /^\d{0,3}([.,]\d{0,2})?$/.test(e.target.value) && onChange(e.target.value)}
        />
        <span aria-hidden="true">%</span>
      </div>
      {ayuda && <span className="field-hint">{ayuda}</span>}
    </div>
  );
}

/**
 * Primera vez en Negocio: se explica cómo funciona y se deja configurada su fiscalidad (dónde tributa,
 * actividad, renta, IVA, a quién factura) y su cuenta. Todo se puede cambiar después en Ajustes.
 */
export function AltaNegocio() {
  const ajustes = useAjustes();
  const cuentas = useCuentas();
  const yaTieneCuenta = cuentas.some((c) => c.ambito === 'negocio');
  const [paso, setPaso] = useState<Paso>('explica');

  // Dónde
  // El país de la región del dispositivo como propuesta; se cambia en el primer paso.
  const [pais, setPais] = useState(() => paisDeRegion() ?? 'ES');
  const [territorio, setTerritorio] = useState<TerritorioFiscal>('comun');
  const [moneda, setMoneda] = useState<string | null>(null);
  const monedaFinal = moneda ?? (ajustes?.moneda && pais === 'ES' ? ajustes.moneda : paisFiscal(pais).moneda);
  const espana = pais === 'ES';
  // Los importes de estas pantallas ya salen en la moneda elegida.
  establecerMoneda(monedaFinal);

  // Actividad
  const [actividad, setActividad] = useState<'profesional' | 'empresarial'>('profesional');
  const [nuevo, setNuevo] = useState(false);
  const [fechaAlta, setFechaAlta] = useState('');
  const cuota = useAmountField();

  // Renta e impuesto
  const [regimenIRPF, setRegimenIRPF] = useState<RegimenIRPF>('simplificada');
  const [regimenIVA, setRegimenIVA] = useState<RegimenIVA>('devengo');
  const [reserva, setReserva] = useState(String(irpf.reservaPorDefecto));
  const [tipoIVA, setTipoIVA] = useState<number | null>(null);
  const [nombreImp, setNombreImp] = useState('IVA');
  const [tipoOtro, setTipoOtro] = useState('');
  const [retencionOtro, setRetencionOtro] = useState('0');

  // Clientes
  const [cliente, setCliente] = useState<TipoCliente>('nacional-empresa');
  const [roi, setRoi] = useState(false);

  // Cuenta
  const [conCuenta, setConCuenta] = useState<boolean | null>(null);
  const crearla = conCuenta ?? !yaTieneCuenta;
  const [nombre, setNombre] = useState('Cuenta del negocio');
  const saldo = useAmountField();

  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const t = territorioFiscal(territorio);
  const tipoHabitual = tipoIVA ?? t.general;
  const perfil: PerfilNegocio = perfilNegocio({
    pais,
    territorio: espana ? territorio : undefined,
    actividad,
    nuevoAutonomo: espana && actividad === 'profesional' && nuevo,
    fechaAlta: espana && nuevo && fechaAlta ? fechaAlta : null,
    cuotaMensual: cuota.cents ?? 0,
    regimenIRPF: espana ? regimenIRPF : 'simplificada',
    regimenIVA: espana ? regimenIVA : 'devengo',
    reservaIRPF: leerPct(reserva, 60) ?? irpf.reservaPorDefecto,
    ivaPorDefecto: espana ? (regimenIVA === 'exento' ? 0 : tipoHabitual) : (leerPct(tipoOtro, 100) ?? 0),
    nombreImpuesto: espana ? undefined : nombreImp.trim() || 'IVA',
    retencionPorDefecto: espana ? undefined : (leerPct(retencionOtro, 50) ?? 0),
    clientePorDefecto: cliente,
    roi: espana ? roi : undefined,
  });
  const imp = nombreImpuesto(perfil);

  const indice = ORDEN.indexOf(paso);
  const irA = (p: Paso) => {
    setError(null);
    setPaso(p);
  };
  const anterior = () => irA(ORDEN[Math.max(0, indice - 1)]);
  const errorVisible = error && (
    <div className="form-error" role="alert">
      {error}
    </div>
  );

  const cambiarPais = (p: string) => {
    setPais(p);
    setMoneda(null);
    // Fuera de España no hay clientes «de la UE» distintos de los extranjeros.
    if (p !== 'ES' && (cliente === 'ue-empresa' || cliente === 'ue-particular') && !paisFiscal(p).ue)
      setCliente('extranjero');
  };
  const cambiarIRPF = (r: RegimenIRPF) => {
    setRegimenIRPF(r);
    if (r === 'modulos' && regimenIVA === 'devengo') setRegimenIVA('simplificado');
    if (r !== 'modulos' && regimenIVA === 'simplificado') setRegimenIVA('devengo');
  };
  const cambiarActividad = (a: 'profesional' | 'empresarial') => {
    setActividad(a);
    if (a === 'profesional' && regimenIVA === 'recargo') setRegimenIVA('devengo');
  };

  const pasarDeActividad = () => {
    if (cuota.texto !== '' && cuota.cents === null) return setError('Escribe la cuota como 1.234,56.');
    if (espana && nuevo && fechaAlta > todayISO()) return setError('La fecha de alta no puede ser futura.');
    irA('renta');
  };
  const pasarDeRenta = () => {
    if (leerPct(reserva, 60) === null) return setError('La reserva tiene que estar entre 0 % y 60 %.');
    irA('impuesto');
  };
  const pasarDeImpuesto = () => {
    if (!espana) {
      if (!nombreImp.trim()) return setError('Escribe cómo se llama el impuesto en tu país.');
      if (leerPct(tipoOtro, 100) === null) return setError('Escribe el tipo del impuesto, por ejemplo 16 o 0.');
      if (leerPct(retencionOtro, 50) === null) return setError('La retención tiene que estar entre 0 % y 50 %.');
    }
    irA('clientes');
  };
  const pasarDeCuenta = (con: boolean) => {
    if (con) {
      if (!nombre.trim()) return setError('Ponle un nombre a la cuenta del negocio.');
      if (saldo.texto !== '' && saldo.cents === null) return setError('Escribe el saldo como 1.234,56.');
    }
    setConCuenta(con);
    irA('listo');
  };

  const terminar = async () => {
    setGuardando(true);
    try {
      await db.transaction('rw', db.tables, async () => {
        await guardarPerfilNegocio(perfil);
        if (monedaFinal !== (ajustes?.moneda ?? 'EUR')) await guardarAjustes({ moneda: monedaFinal });
        if (crearla)
          await crearCuenta({
            nombre: nombre.trim(),
            tipo: 'banco',
            ambito: 'negocio',
            saldoInicial: saldo.cents ?? 0,
          });
      });
      ir('negocio');
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  };

  let contenido;
  if (paso === 'explica')
    contenido = (
      <PasoAlta
        titulo="Así funciona Neto para autónomos"
        texto="Tu dinero y el de tu negocio, separados pero en la misma app. Vamos a dejar bien configurados tus impuestos: son unas pocas preguntas."
        atras={() => ir('inicio')}
        accion="Configurar mi negocio"
        onSubmit={() => irA('donde')}
      >
        <ol className="alta-pasos">
          {EXPLICA_AUTONOMO.map((e, i) => (
            <li key={e.titulo}>
              <span className="alta-pasos-icono" aria-hidden="true">
                <Icon name={e.icono} size={22} />
                <i>{i + 1}</i>
              </span>
              <span>
                <b>{e.titulo}</b>
                {e.texto}
              </span>
            </li>
          ))}
        </ol>
        <p className="alta-aviso">Cálculo orientativo, confírmalo con tu gestor.</p>
      </PasoAlta>
    );
  else if (paso === 'donde')
    contenido = (
      <PasoAlta
        titulo="¿Dónde tributas?"
        texto="El país donde estás dado de alta como autónomo. Decide qué impuestos llevan tus facturas."
        atras={anterior}
        accion="Continuar"
        onSubmit={() => irA('actividad')}
      >
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="an-pais">
              País
            </label>
            <select id="an-pais" className="input" value={pais} onChange={(e) => cambiarPais(e.target.value)}>
              {fiscal.paises.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          {espana && (
            <div className="field">
              <label className="field-label" htmlFor="an-territorio">
                Territorio
              </label>
              <select
                id="an-territorio"
                className="input"
                value={territorio}
                onChange={(e) => {
                  setTerritorio(e.target.value as TerritorioFiscal);
                  setTipoIVA(null);
                }}
              >
                {fiscal.territorios.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
              <span className="field-hint">
                {territorio === 'canarias'
                  ? 'En Canarias no hay IVA: tus facturas llevan IGIC.'
                  : territorio === 'ceuta-melilla'
                    ? 'En Ceuta y Melilla no hay IVA: tus facturas llevan IPSI.'
                    : territorio === 'pais-vasco' || territorio === 'navarra'
                      ? 'Tu Hacienda es la foral: los tipos son los mismos, pero los modelos y plazos pueden cambiar.'
                      : 'IVA general del 21 %, con tipos reducidos del 10 % y el 4 %.'}
              </span>
            </div>
          )}
          <div className="field">
            <label className="field-label" htmlFor="an-moneda">
              Moneda
            </label>
            <select id="an-moneda" className="input" value={monedaFinal} onChange={(e) => setMoneda(e.target.value)}>
              {fiscal.monedas.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nombre} ({simboloDe(m.codigo)})
                </option>
              ))}
            </select>
            <span className="field-hint">Todos los importes de Neto se mostrarán en esta moneda.</span>
          </div>
          {!espana && (
            <p className="alta-aviso">
              Neto conoce a fondo los impuestos de España. Para tu país te preguntaremos los tipos y los usará para tus
              cálculos; confírmalos con tu asesor.
            </p>
          )}
        </div>
      </PasoAlta>
    );
  else if (paso === 'actividad')
    contenido = (
      <PasoAlta
        titulo="¿A qué te dedicas?"
        texto="Si das servicios o vendes productos cambia la retención y los regímenes que puedes tener."
        atras={anterior}
        accion="Continuar"
        onSubmit={pasarDeActividad}
      >
        <div className="alta-opciones" role="radiogroup" aria-label="Tipo de actividad">
          <Opcion
            icono="facturas"
            titulo="Profesional"
            desc={
              espana
                ? 'Diseño, consultoría, programación… Tus facturas a empresas llevan retención de IRPF.'
                : 'Servicios: diseño, consultoría, programación, formación…'
            }
            elegida={actividad === 'profesional'}
            onClick={() => cambiarActividad('profesional')}
          />
          <Opcion
            icono="compras"
            titulo="Empresarial"
            desc={
              espana
                ? 'Comercio, hostelería, oficios… Normalmente sin retención.'
                : 'Venta de productos, comercio, hostelería, oficios…'
            }
            elegida={actividad === 'empresarial'}
            onClick={() => cambiarActividad('empresarial')}
          />
        </div>
        <div className="modal-body">
          {espana && actividad === 'profesional' && (
            <>
              <div className="setting-row">
                <div className="setting-text">
                  <div className="setting-title">Empecé hace poco</div>
                  <div className="setting-desc">
                    Retención del {irpf.retencionNuevoAutonomo} % el año de alta y los {irpf.aniosRetencionReducida}{' '}
                    siguientes, en vez del {irpf.retencion} %.
                  </div>
                </div>
                <Switch activo={nuevo} onChange={setNuevo} etiqueta="Nuevo autónomo" />
              </div>
              {nuevo && (
                <div className="field">
                  <label className="field-label" htmlFor="an-alta">
                    Fecha de alta en Hacienda
                  </label>
                  <input
                    id="an-alta"
                    type="date"
                    className="input"
                    value={fechaAlta}
                    max={todayISO()}
                    onChange={(e) => setFechaAlta(e.target.value)}
                  />
                  <span className="field-hint">Así Neto sabe cuándo vuelves a la retención general.</span>
                </div>
              )}
            </>
          )}
          <div className="field">
            <label className="field-label" htmlFor="an-cuota">
              {espana ? 'Cuota de autónomos al mes' : 'Cotización social al mes'}
            </label>
            <AmountInput
              id="an-cuota"
              texto={cuota.texto}
              onChange={(v) => {
                cuota.setTexto(v);
                setError(null);
              }}
            />
            <span className="field-hint">
              {espana
                ? 'Lo que pagas cada mes a la Seguridad Social. Si no lo sabes, déjalo vacío.'
                : 'Si pagas una cuota fija como autónomo. Si no, déjalo vacío.'}
            </span>
          </div>
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'renta')
    contenido = (
      <PasoAlta
        titulo={espana ? 'Tu IRPF' : 'Tu impuesto sobre la renta'}
        texto={
          espana
            ? '¿Cómo calculas el IRPF de tu actividad? Si no lo sabes, casi seguro es la estimación directa simplificada.'
            : 'Neto apartará esta parte de tu beneficio para que el impuesto anual no te pille sin dinero.'
        }
        atras={anterior}
        accion="Continuar"
        onSubmit={pasarDeRenta}
      >
        {espana && (
          <div className="alta-opciones" role="radiogroup" aria-label="Régimen de IRPF">
            <Opcion
              icono="impuestos"
              titulo="Estimación directa simplificada"
              desc="La más común. Pagas por tu beneficio real (modelo 130) y deduces un 5 % de gastos difíciles de justificar."
              elegida={regimenIRPF === 'simplificada'}
              onClick={() => cambiarIRPF('simplificada')}
            />
            <Opcion
              icono="informes"
              titulo="Estimación directa normal"
              desc="Obligatoria si facturas más de 600.000 € al año, o si la elegiste. También por beneficio real."
              elegida={regimenIRPF === 'normal'}
              onClick={() => cambiarIRPF('normal')}
            />
            <Opcion
              icono="cuota"
              titulo="Módulos (estimación objetiva)"
              desc="Pagas según unos módulos fijos de tu actividad (modelo 131), no por lo que ganas. Solo ciertas actividades."
              elegida={regimenIRPF === 'modulos'}
              onClick={() => cambiarIRPF('modulos')}
            />
          </div>
        )}
        <div className="modal-body">
          <CampoPct
            id="an-reserva"
            etiqueta={espana ? 'Reserva para el IRPF' : 'Reserva para la renta'}
            valor={reserva}
            onChange={(v) => {
              setReserva(v);
              setError(null);
            }}
            ayuda={
              espana
                ? `Parte de tu beneficio que Neto aparta. El pago trimestral es del ${irpf.pagoFraccionado} %, pero en la renta suele salir algo más.`
                : 'Si no sabes cuánto, un 20 % suele ser prudente.'
            }
          />
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'impuesto')
    contenido = espana ? (
      <PasoAlta
        titulo={`Tu ${imp}`}
        texto={`¿En qué régimen de ${imp} estás? Si no lo sabes, es el general.`}
        atras={anterior}
        accion="Continuar"
        onSubmit={pasarDeImpuesto}
      >
        <div className="alta-opciones" role="radiogroup" aria-label={`Régimen de ${imp}`}>
          {regimenIRPF === 'modulos' ? (
            <Opcion
              icono="cuota"
              titulo="Régimen simplificado"
              desc={`El de los módulos: el ${imp} también se calcula con módulos fijos.`}
              elegida={regimenIVA === 'simplificado'}
              onClick={() => setRegimenIVA('simplificado')}
            />
          ) : (
            <Opcion
              icono="facturas"
              titulo="General"
              desc={`Lo habitual: cobras ${imp} en tus facturas, restas el de tus gastos y pagas la diferencia cada trimestre.`}
              elegida={regimenIVA === 'devengo'}
              onClick={() => setRegimenIVA('devengo')}
            />
          )}
          {regimenIRPF !== 'modulos' && (
            <Opcion
              icono="cobrar"
              titulo="Criterio de caja"
              desc={`Como el general, pero el ${imp} cuenta cuando cobras la factura, no cuando la haces. Hay que pedirlo.`}
              elegida={regimenIVA === 'caja'}
              onClick={() => setRegimenIVA('caja')}
            />
          )}
          {actividad === 'empresarial' && (
            <Opcion
              icono="compras"
              titulo="Recargo de equivalencia"
              desc={`Comercio minorista: tus proveedores te cobran un recargo y tú no presentas declaraciones de ${imp}.`}
              elegida={regimenIVA === 'recargo'}
              onClick={() => setRegimenIVA('recargo')}
            />
          )}
          <Opcion
            icono="escudo"
            titulo="Actividad exenta"
            desc={`Sanidad, enseñanza, seguros… Tus facturas no llevan ${imp} y no presentas sus declaraciones.`}
            elegida={regimenIVA === 'exento'}
            onClick={() => setRegimenIVA('exento')}
          />
        </div>
        {regimenIVA !== 'exento' && (
          <div className="modal-body">
            <div className="field">
              <label className="field-label" htmlFor="an-tipo">
                {imp} habitual de tus facturas
              </label>
              <select
                id="an-tipo"
                className="input"
                value={tipoHabitual}
                onChange={(e) => setTipoIVA(Number(e.target.value))}
              >
                {t.tipos.map((x) => (
                  <option key={x} value={x}>
                    {pct(x)}
                    {x === t.general ? ' · general' : ''}
                  </option>
                ))}
              </select>
              <span className="field-hint">Lo pondrá Neto en cada factura; puedes cambiarlo en cada una.</span>
            </div>
          </div>
        )}
      </PasoAlta>
    ) : (
      <PasoAlta
        titulo="Tus impuestos en las facturas"
        texto="El impuesto que añades a tus facturas en tu país (IVA, IGV, GST, sales tax…) y la retención que te aplican, si existe."
        atras={anterior}
        accion="Continuar"
        onSubmit={pasarDeImpuesto}
      >
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="an-nombre-imp">
              Nombre del impuesto
            </label>
            <input
              id="an-nombre-imp"
              className="input"
              value={nombreImp}
              maxLength={20}
              onChange={(e) => {
                setNombreImp(e.target.value);
                setError(null);
              }}
            />
          </div>
          <CampoPct
            id="an-tipo-otro"
            etiqueta="Tipo habitual"
            valor={tipoOtro}
            onChange={(v) => {
              setTipoOtro(v);
              setError(null);
            }}
            ayuda="Pon 0 si no cobras impuesto en tus facturas."
          />
          <CampoPct
            id="an-retencion-otro"
            etiqueta="Retención en facturas a empresas"
            valor={retencionOtro}
            onChange={(v) => {
              setRetencionOtro(v);
              setError(null);
            }}
            ayuda="La parte que una empresa de tu país te descuenta y paga por ti. Si no hay, déjalo en 0."
          />
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'clientes') {
    const ejemplo = fiscalidadCliente(perfil, cliente, todayISO());
    contenido = (
      <PasoAlta
        titulo="¿A quién facturas sobre todo?"
        texto="Neto lo usará en cada factura nueva. Si un cliente es distinto, lo cambias en su ficha."
        atras={anterior}
        accion="Continuar"
        onSubmit={() => irA('cuenta')}
      >
        <div className="alta-opciones" role="radiogroup" aria-label="A quién facturas">
          {tiposCliente(perfil).map((c) => (
            <Opcion
              key={c.id}
              icono={c.id.startsWith('nacional') ? 'clientes' : 'avion'}
              titulo={c.titulo}
              desc={c.desc}
              elegida={cliente === c.id}
              onClick={() => setCliente(c.id)}
            />
          ))}
        </div>
        <div className="modal-body">
          {espana && (
            <div className="setting-row">
              <div className="setting-text">
                <div className="setting-title">Estoy en el ROI</div>
                <div className="setting-desc">
                  Registro de operadores intracomunitarios. Lo necesitas para facturar sin IVA a empresas de la UE y
                  presentar el modelo 349.
                </div>
              </div>
              <Switch activo={roi} onChange={setRoi} etiqueta="Estoy en el ROI" />
            </div>
          )}
          <div className="alta-fiscal">
            <span className="alta-fiscal-titulo">Así saldrán tus facturas</span>
            <span>
              {imp} <b>{pct(ejemplo.impuesto)}</b> · Retención <b>{pct(ejemplo.retencion)}</b>
            </span>
            {ejemplo.mencion && <span className="alta-fiscal-nota">Con la mención: «{ejemplo.mencion}»</span>}
            {cliente === 'ue-empresa' && espana && !roi && (
              <span className="alta-fiscal-nota">Sin el ROI, la factura a una empresa de la UE lleva IVA.</span>
            )}
          </div>
          <p className="alta-aviso">Cálculo orientativo, confírmalo con tu gestor.</p>
        </div>
      </PasoAlta>
    );
  } else if (paso === 'cuenta')
    contenido = (
      <PasoAlta
        titulo="La cuenta de tu negocio"
        texto="Donde cobras tus facturas y pagas los gastos del negocio. Si no tienes una aparte, sáltalo."
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeCuenta(false)}
        onSubmit={() => pasarDeCuenta(true)}
      >
        {yaTieneCuenta && (
          <p className="alta-aviso">Ya tienes una cuenta de negocio. Añade otra solo si la necesitas.</p>
        )}
        <div className="alta-bloque">
          <div className="setting-row">
            <div className="setting-text">
              <div className="setting-title">Tengo una cuenta solo para el negocio</div>
              <div className="setting-desc">Si no, podrás crearla después en Negocio › Cuentas.</div>
            </div>
            <Switch activo={crearla} onChange={setConCuenta} etiqueta="Cuenta del negocio" />
          </div>
          {crearla && (
            <>
              <div className="alta-cifra">
                <AmountInput
                  id="an-saldo"
                  etiqueta="Saldo de hoy de la cuenta del negocio"
                  grande
                  texto={saldo.texto}
                  onChange={(v) => {
                    saldo.setTexto(v);
                    setError(null);
                  }}
                  permitirNegativo
                  autoFocus
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="an-nombre">
                  Nombre de la cuenta
                </label>
                <input
                  id="an-nombre"
                  className="input"
                  value={nombre}
                  onChange={(e) => {
                    setNombre(e.target.value);
                    setError(null);
                  }}
                  maxLength={60}
                />
              </div>
            </>
          )}
        </div>
        {errorVisible}
      </PasoAlta>
    );
  else {
    const retencion = espana ? retencionSugerida(perfil, todayISO()) : (perfil.retencionPorDefecto ?? 0);
    const avisos = avisosFiscales(perfil);
    contenido = (
      <PasoAlta
        titulo="Tu negocio está listo"
        texto="Revisa que todo esté bien. Puedes cambiar cualquier cosa después en Ajustes › Tu negocio."
        atras={anterior}
        accion={guardando ? 'Preparando…' : 'Ir a mi negocio'}
        deshabilitada={guardando}
        onSubmit={() => void terminar()}
      >
        <ul className="alta-resumen">
          <Hecho>
            Tributas en <b>{espana ? t.nombre : paisFiscal(pais).nombre}</b>
          </Hecho>
          <Hecho>
            Importes en <b>{fiscal.monedas.find((m) => m.codigo === monedaFinal)?.nombre ?? monedaFinal}</b> (
            {simboloDe(monedaFinal)})
          </Hecho>
          <Hecho>
            Actividad <b>{actividad}</b> · retención del {pct(retencion)} a empresas
          </Hecho>
          {resumenFiscal(perfil).map((r) => (
            <Hecho key={r}>{r}</Hecho>
          ))}
          <Hecho>
            Facturas sobre todo a{' '}
            <b>
              {tiposCliente(perfil)
                .find((c) => c.id === cliente)
                ?.titulo.replace(/^./, (x) => x.toLowerCase())}
            </b>
          </Hecho>
          {(cuota.cents ?? 0) > 0 && (
            <Hecho>
              Cuota de <b>{formatMoney(cuota.cents!)}</b> al mes
            </Hecho>
          )}
          {crearla && (
            <Hecho>
              Cuenta <b>{nombre.trim()}</b> con {formatMoney(saldo.cents ?? 0)}
            </Hecho>
          )}
        </ul>
        {avisos.map((a) => (
          <p className="alta-aviso" key={a}>
            {a}
          </p>
        ))}
        <p className="alta-aviso">Cálculo orientativo, confírmalo con tu gestor.</p>
        {errorVisible}
      </PasoAlta>
    );
  }

  return (
    <div className="onboarding">
      <div className="alta">
        <ProgresoAlta.Provider value={{ indice, total: ORDEN.length }}>
          <div className="alta-contenido" key={paso}>
            {contenido}
          </div>
        </ProgresoAlta.Provider>
      </div>
    </div>
  );
}
