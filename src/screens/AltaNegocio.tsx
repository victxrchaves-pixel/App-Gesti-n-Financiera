import { useState } from 'react';
import { config } from '../config/neto.config';
import { db } from '../db/db';
import { useCuentas } from '../db/hooks';
import { crearCuenta, guardarPerfilNegocio } from '../db/repo';
import { todayISO } from '../lib/dates';
import { perfilNegocio, retencionSugerida } from '../lib/facturas';
import { formatMoney } from '../lib/money';
import { ir } from '../router';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Icon } from '../ui/Icon';
import { Opcion } from '../ui/Opcion';
import { Switch } from '../ui/Switch';
import { EXPLICA_AUTONOMO, Hecho, PasoAlta, ProgresoAlta } from './Onboarding';

const { irpf } = config.autonomo;
type Paso = 'explica' | 'actividad' | 'cuenta' | 'listo';
const ORDEN: Paso[] = ['explica', 'actividad', 'cuenta', 'listo'];

/**
 * Primera vez en Negocio: se explica cómo funciona y se configura (actividad, cuota y cuenta).
 * Hasta terminarlo, el espacio Negocio muestra esto en vez de su Inicio.
 */
export function AltaNegocio() {
  const cuentas = useCuentas();
  const yaTieneCuenta = cuentas.some((c) => c.ambito === 'negocio');
  const [paso, setPaso] = useState<Paso>('explica');
  const [actividad, setActividad] = useState<'profesional' | 'empresarial'>('profesional');
  const [nuevo, setNuevo] = useState(false);
  const cuota = useAmountField();
  const [conCuenta, setConCuenta] = useState<boolean | null>(null);
  const crearla = conCuenta ?? !yaTieneCuenta;
  const [nombre, setNombre] = useState('Cuenta del negocio');
  const saldo = useAmountField();
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const indice = ORDEN.indexOf(paso);
  const irA = (p: Paso) => {
    setError(null);
    setPaso(p);
  };
  const anterior = () => irA(ORDEN[Math.max(0, indice - 1)]);
  const retencion = retencionSugerida(perfilNegocio({ actividad, nuevoAutonomo: nuevo }), todayISO());
  const errorVisible = error && (
    <div className="form-error" role="alert">
      {error}
    </div>
  );

  const pasarDeActividad = () => {
    if (cuota.texto !== '' && cuota.cents === null) return setError('Escribe la cuota como 1.234,56.');
    irA('cuenta');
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
        await guardarPerfilNegocio({
          actividad,
          nuevoAutonomo: actividad === 'profesional' && nuevo,
          cuotaMensual: cuota.cents ?? 0,
        });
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
        texto="Tu dinero y el de tu negocio, separados pero en la misma app. Lo dejamos listo en un minuto."
        atras={() => ir('inicio')}
        accion="Configurar mi negocio"
        onSubmit={() => irA('actividad')}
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
  else if (paso === 'actividad')
    contenido = (
      <PasoAlta
        titulo="¿A qué te dedicas?"
        texto="Con esto Neto propone la retención de tus facturas y calcula tus impuestos. Puedes cambiarlo en Ajustes › Tu negocio."
        atras={anterior}
        accion="Continuar"
        onSubmit={pasarDeActividad}
      >
        <div className="alta-opciones" role="radiogroup" aria-label="Tipo de actividad">
          <Opcion
            icono="facturas"
            titulo="Profesional"
            desc="Diseño, consultoría, programación… Tus facturas llevan retención de IRPF."
            elegida={actividad === 'profesional'}
            onClick={() => setActividad('profesional')}
          />
          <Opcion
            icono="compras"
            titulo="Empresarial"
            desc="Comercio, hostelería, oficios… Normalmente sin retención."
            elegida={actividad === 'empresarial'}
            onClick={() => setActividad('empresarial')}
          />
        </div>
        <div className="modal-body">
          {actividad === 'profesional' && (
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
          )}
          <div className="field">
            <label className="field-label" htmlFor="an-cuota">
              Cuota de autónomos al mes
            </label>
            <AmountInput
              id="an-cuota"
              texto={cuota.texto}
              onChange={(t) => {
                cuota.setTexto(t);
                setError(null);
              }}
            />
            <span className="field-hint">
              Lo que pagas cada mes a la Seguridad Social. Si no lo sabes, déjalo vacío.
            </span>
          </div>
          <p className="alta-aviso">
            Tus facturas llevarán una retención del <b>{retencion} %</b>. Cálculo orientativo, confírmalo con tu gestor.
          </p>
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'cuenta')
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
                  onChange={(t) => {
                    saldo.setTexto(t);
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
  else
    contenido = (
      <PasoAlta
        titulo="Tu negocio está listo"
        texto="Ya puedes apuntar facturas y gastos. Neto irá calculando tus impuestos de cada trimestre."
        atras={anterior}
        accion={guardando ? 'Preparando…' : 'Ir a mi negocio'}
        deshabilitada={guardando}
        onSubmit={() => void terminar()}
      >
        <ul className="alta-resumen">
          <Hecho>
            Actividad <b>{actividad}</b>
            {actividad === 'profesional' && <> · retención del {retencion} %</>}
          </Hecho>
          {(cuota.cents ?? 0) > 0 && (
            <Hecho>
              Cuota de autónomos de <b>{formatMoney(cuota.cents!)}</b> al mes
            </Hecho>
          )}
          {crearla && (
            <Hecho>
              Cuenta <b>{nombre.trim()}</b> con {formatMoney(saldo.cents ?? 0)}
            </Hecho>
          )}
        </ul>
        <p className="alta-aviso">Después, añade tus datos fiscales y tu logotipo en Ajustes › Tu negocio.</p>
        {errorVisible}
      </PasoAlta>
    );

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
