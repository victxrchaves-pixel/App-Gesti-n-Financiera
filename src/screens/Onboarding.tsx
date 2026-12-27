import { guardarMeta } from '../db/goals';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { aplicarPlanPorcentajes } from '../db/budgets';
import { db } from '../db/db';
import { guardarPagoFijo } from '../db/recurring';
import { completarInicio, crearCuenta, guardarAjustes, guardarPerfilNegocio } from '../db/repo';
import type { Categoria, PerfilUso, PrioridadNeto, UsoNeto } from '../db/types';
import { monthKey, todayISO } from '../lib/dates';
import { perfilNegocio, retencionSugerida } from '../lib/facturas';
import { iconoCategoria } from '../lib/iconos';
import { formatMoney, parseMoney } from '../lib/money';
import { accesoRapido, ordenWidgets, proximaFechaDia, quierePresupuesto, type Widget } from '../lib/personalizar';
import { limitesPlan, plantillaPorId, porcentajesIniciales, resumenPlan } from '../lib/planPorcentajes';
import { ir } from '../router';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Bienvenida } from '../ui/Bienvenida';
import { CategoryIcon } from '../ui/CategoryIcon';
import { BrandMark, Icon } from '../ui/Icon';
import { Opcion } from '../ui/Opcion';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { conGoogle, entrarConGoogle, seguirTrasGoogle } from '../lib/nube';
import { preferenciasAvisos } from '../lib/avisos';
import { comoLleganAvisos, estadoPermiso, pedirPermiso, type Permiso } from '../lib/notificaciones';
import { useCuenta } from '../ui/useCuenta';
import { useSync } from '../ui/useSync';

// Categorías con las que empieza la app, para enseñar el reparto antes de crearlas.
const CATEGORIAS_INICIALES: Categoria[] = config.categoriasIniciales.gasto.map((c, i) => ({
  id: c.nombre,
  nombre: c.nombre,
  tipo: 'gasto',
  color: c.color,
  orden: i,
}));
const PLANTILLAS = config.presupuestos.plantillas.map((p) => ({ valor: p.id, texto: p.nombre }));
const PAGOS_FIJOS = config.alta.pagosFijos;
const { irpf } = config.autonomo;

type Paso =
  | 'nombre'
  | 'usos'
  | 'autonomo'
  | 'negocio-explica'
  | 'negocio-datos'
  | 'prioridad'
  | 'cuentas'
  | 'fijos'
  | 'presupuesto'
  | 'meta'
  | 'avisos'
  | 'listo';

const WIDGET_TEXTO: Record<Widget, string> = {
  disponible: 'Disponible para gastar',
  gastado: 'Gastado este mes',
  ahorro: 'Tu ahorro',
  balance: 'Balance del mes',
};

/** Lo que hace el modo autónomo, en tres pasos, antes de pedir ningún dato. */
const EXPLICA_AUTONOMO = [
  {
    icono: 'negocio',
    titulo: 'Dos espacios, sin mezclar',
    texto: 'Personal y Negocio tienen sus propias cuentas e informes. Cambias de uno a otro arriba.',
  },
  {
    icono: 'facturas',
    titulo: 'Facturas, gastos e impuestos',
    texto:
      'Apunta las facturas que haces y los gastos del negocio. Neto calcula el IVA, la retención y lo que te tocará pagar cada trimestre.',
  },
  {
    icono: 'transferencia',
    titulo: 'Págate un sueldo',
    texto: 'Pasa dinero del negocio a lo personal con «Pagarme» y verás lo que te queda para vivir.',
  },
] as const;

/** Por qué paso va el alta, para la barra de progreso de cada paso. */
const ProgresoAlta = createContext({ indice: 0, total: 1 });

/**
 * Esqueleto de cada paso: arriba, fijos y flotando, volver, el progreso y «Saltar»; el título
 * grande y el contenido; abajo, fijo, un único botón. Sin `accion`, el paso avanza al elegir.
 */
function PasoAlta({
  titulo,
  texto,
  children,
  atras,
  accion,
  deshabilitada = false,
  saltar,
  onSubmit,
}: {
  titulo: string;
  texto?: ReactNode;
  children?: ReactNode;
  atras?: () => void;
  accion?: string;
  deshabilitada?: boolean;
  saltar?: () => void;
  onSubmit?: () => void;
}) {
  const { indice, total } = useContext(ProgresoAlta);
  return (
    <form
      className="alta-paso"
      onSubmit={(e) => {
        e.preventDefault();
        if (!deshabilitada && onSubmit) onSubmit();
      }}
    >
      <div className="alta-arriba">
        <div className="alta-arriba-fila">
          {atras ? (
            <button type="button" className="alta-volver" aria-label="Atrás" onClick={atras}>
              <Icon name="izquierda" size={20} />
            </button>
          ) : (
            <span className="alta-hueco" />
          )}
          <div
            className="alta-progreso"
            role="progressbar"
            aria-label="Progreso"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={indice + 1}
          >
            <span style={{ width: `${((indice + 1) / total) * 100}%` }} />
          </div>
          {saltar ? (
            <button type="button" className="alta-saltar" onClick={saltar}>
              Saltar
            </button>
          ) : (
            <span className="alta-hueco" />
          )}
        </div>
      </div>
      <h1 className="onboarding-title">{titulo}</h1>
      {texto && <p className="onboarding-text">{texto}</p>}
      {children}
      {accion && (
        <div className="modal-footer alta-pie">
          <button className="btn btn-primary btn-lg" type="submit" disabled={deshabilitada}>
            {accion}
          </button>
        </div>
      )}
    </form>
  );
}

function Hecho({ children }: { children: ReactNode }) {
  return (
    <li>
      <Icon name="check" size={16} />
      <span>{children}</span>
    </li>
  );
}

export function Onboarding() {
  const [paso, setPaso] = useState<Paso>('nombre');
  const [nombre, setNombre] = useState('');
  const [usos, setUsos] = useState<UsoNeto[]>([]);
  const [autonomo, setAutonomo] = useState<boolean | null>(null);
  const [prioridad, setPrioridad] = useState<PrioridadNeto | null>(null);
  // Negocio
  const [actividad, setActividad] = useState<'profesional' | 'empresarial'>('profesional');
  const [nuevo, setNuevo] = useState(false);
  const cuota = useAmountField();
  // Cuentas
  const [cuenta, setCuenta] = useState('Cuenta principal');
  const saldo = useAmountField();
  const [conCuenta, setConCuenta] = useState(true);
  const [cuentaNegocio, setCuentaNegocio] = useState('Cuenta del negocio');
  const saldoNegocio = useAmountField();
  const [conCuentaNegocio, setConCuentaNegocio] = useState(true);
  // Pagos fijos: los elegidos, con su importe y el día del mes en que se cobran.
  const [fijos, setFijos] = useState<Record<string, { importe: string; dia: string }>>({});
  // Presupuesto y meta
  const ingreso = useAmountField();
  const [plantilla, setPlantilla] = useState<string>(config.presupuestos.plantillas[0].id);
  const [conPresupuesto, setConPresupuesto] = useState(false);
  const [objetivo, nombrar] = useState('');
  const cantidad = useAmountField();
  const aportacion = useAmountField();

  // Avisos
  const [avisos, setAvisos] = useState(() => preferenciasAvisos({ activos: false }));
  const [permisoAvisos, setPermisoAvisos] = useState<Permiso | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  useEffect(() => {
    void estadoPermiso().then(setPermisoAvisos);
  }, []);
  // Al elegir en un paso de una sola respuesta, se avanza solo tras un instante.
  const [avanzar, setAvanzar] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const cuentaNube = useCuenta();
  const sync = useSync();
  const conCuentaNube = !!cuentaNube.userId && cuentaNube.desbloqueada;
  // Con Google la cuenta es obligatoria; sin él (app de escritorio) se empieza en este dispositivo.
  const [empezado, setEmpezado] = useState(false);
  const [abriendoGoogle, setAbriendoGoogle] = useState(false);

  // El nombre de Google, para no volver a preguntarlo.
  const nombreGoogle = cuentaNube.nombre?.trim().split(/\s+/)[0] ?? '';
  useEffect(() => {
    if (nombreGoogle) setNombre((n) => n || nombreGoogle);
  }, [nombreGoogle]);

  const perfil: PerfilUso = { usos, prioridad };
  const conPasoFijos =
    conCuenta &&
    (usos.some((u) => u === 'recurrentes' || u === 'gastos' || u === 'presupuestos') ||
      prioridad === 'pagos' ||
      prioridad === 'gastar');
  const conPasoPresupuesto = !autonomo && quierePresupuesto(perfil);
  const conPasoMeta = usos.includes('ahorro') || prioridad === 'ahorrar';
  const orden: Paso[] = ['nombre', 'usos', 'autonomo'];
  if (autonomo) orden.push('negocio-explica', 'negocio-datos');
  orden.push('prioridad', 'cuentas');
  if (conPasoFijos) orden.push('fijos');
  if (conPasoPresupuesto) orden.push('presupuesto');
  if (conPasoMeta) orden.push('meta');
  if (permisoAvisos && permisoAvisos !== 'no-disponible') orden.push('avisos');
  orden.push('listo');
  const indice = orden.indexOf(paso);
  const anterior = () => {
    setError(null);
    setPaso(orden[Math.max(0, indice - 1)]);
  };
  const siguiente = () => {
    setError(null);
    setPaso(orden[Math.min(orden.length - 1, indice + 1)]);
  };
  useEffect(() => {
    if (!avanzar) return;
    const t = setTimeout(siguiente, 260);
    return () => clearTimeout(t);
  }, [avanzar]);
  const elegirY = (fn: () => void) => {
    fn();
    setAvanzar((n) => n + 1);
  };

  const porcentajes = porcentajesIniciales(plantillaPorId(plantilla), CATEGORIAS_INICIALES);
  const resumen = resumenPlan(ingreso.cents ?? 0, porcentajes);
  const retencion = retencionSugerida(perfilNegocio({ actividad, nuevoAutonomo: nuevo }), todayISO());
  const fijosElegidos = PAGOS_FIJOS.filter((p) => fijos[p.id]);
  const totalFijos = fijosElegidos
    .filter((p) => p.tipo === 'gasto')
    .reduce((s, p) => s + (parseMoney(fijos[p.id].importe) ?? 0), 0);

  // Si contó su nómina, el presupuesto parte de ella.
  const nominaTexto = fijos.nomina?.importe ?? '';
  useEffect(() => {
    if (paso === 'presupuesto' && nominaTexto) ingreso.setTexto((t) => t || nominaTexto);
  }, [paso]);

  const irAGoogle = async () => {
    setError(null);
    setAbriendoGoogle(true);
    try {
      const r = await entrarConGoogle();
      if (r === 'dentro') seguirTrasGoogle();
      if (r !== 'fuera') setAbriendoGoogle(false);
    } catch (e) {
      setError((e as Error).message);
      setAbriendoGoogle(false);
    }
  };

  const cambiarUso = (u: UsoNeto) => {
    setUsos((actual) => (actual.includes(u) ? actual.filter((x) => x !== u) : [...actual, u]));
    // Quien quiere llevar su negocio casi seguro es autónomo: se deja propuesto.
    if (u === 'negocio' && autonomo === null) setAutonomo(true);
  };

  const pasarDeNegocio = () => {
    if (cuota.texto !== '' && cuota.cents === null) return setError('Escribe la cuota como 1.234,56.');
    siguiente();
  };

  const pasarDeCuentas = (crearla: boolean) => {
    if (crearla) {
      if (!cuenta.trim()) return setError('Ponle un nombre a tu cuenta.');
      if (saldo.texto !== '' && saldo.cents === null) return setError('Escribe el saldo como 1.234,56.');
      if (autonomo && conCuentaNegocio) {
        if (!cuentaNegocio.trim()) return setError('Ponle un nombre a la cuenta del negocio.');
        if (saldoNegocio.texto !== '' && saldoNegocio.cents === null)
          return setError('Escribe el saldo del negocio como 1.234,56.');
      }
    }
    setConCuenta(crearla);
    setError(null);
    // Sin cuenta personal no hay dónde apuntar los pagos fijos: ese paso se salta.
    const despues = orden.slice(indice + 1).filter((p) => crearla || p !== 'fijos');
    setPaso(despues[0] ?? 'listo');
  };

  const cambiarFijo = (id: string) =>
    setFijos((actual) => {
      const copia = { ...actual };
      if (copia[id]) delete copia[id];
      else copia[id] = { importe: '', dia: id === 'nomina' ? '28' : '1' };
      return copia;
    });

  const pasarDeFijos = (con: boolean) => {
    if (!con) {
      setFijos({});
      return siguiente();
    }
    for (const p of fijosElegidos) {
      const f = fijos[p.id];
      const cents = parseMoney(f.importe);
      if (!cents || cents <= 0) return setError(`Escribe el importe de ${p.nombre.toLowerCase()}.`);
      const dia = Number(f.dia);
      if (!Number.isInteger(dia) || dia < 1 || dia > 31)
        return setError(`El día de ${p.nombre.toLowerCase()} va del 1 al 31.`);
    }
    siguiente();
  };

  const pasarDePresupuesto = (con: boolean) => {
    if (con && (!ingreso.cents || ingreso.cents <= 0)) return setError('Escribe cuánto ingresas al mes.');
    setConPresupuesto(con);
    siguiente();
  };

  const pasarDeMeta = (con: boolean) => {
    if (!con) {
      nombrar('');
      cantidad.setTexto('');
      aportacion.setTexto('');
      return siguiente();
    }
    if (!objetivo.trim()) return setError('Ponle un nombre a tu meta.');
    if (!cantidad.cents || cantidad.cents <= 0) return setError('Escribe cuánto quieres reunir.');
    if (aportacion.texto !== '' && aportacion.cents === null) return setError('Escribe la aportación como 1.234,56.');
    siguiente();
  };

  const pasarDeAvisos = async (con: boolean) => {
    if (!con) {
      setAvisos((a) => ({ ...a, activos: false }));
      return siguiente();
    }
    setPidiendo(true);
    const permiso = await pedirPermiso();
    setPidiendo(false);
    setPermisoAvisos(permiso);
    if (permiso !== 'concedido')
      return setError(
        permiso === 'denegado'
          ? 'Los avisos están bloqueados para Neto. Puedes activarlos en los ajustes del sistema o pulsar «Saltar».'
          : 'No se han activado los avisos. Vuelve a intentarlo o pulsa «Saltar».',
      );
    setAvisos((a) => ({ ...a, activos: true }));
    siguiente();
  };

  const terminar = async () => {
    setCreando(true);
    try {
      const hoy = todayISO();
      const presupuesto = conPasoPresupuesto && conPresupuesto;
      await db.transaction('rw', db.tables, async () => {
        await completarInicio({ nombre: nombre.trim(), autonomo: autonomo ?? false, perfil });
        await guardarAjustes({
          avisos: {
            ...avisos,
            facturas: avisos.facturas && !!autonomo,
            impuestos: avisos.impuestos && !!autonomo,
          },
        });
        if (autonomo)
          await guardarPerfilNegocio({
            actividad,
            nuevoAutonomo: actividad === 'profesional' && nuevo,
            cuotaMensual: cuota.cents ?? 0,
          });
        const personalId = conCuenta
          ? await crearCuenta({
              nombre: cuenta.trim(),
              tipo: 'banco',
              ambito: 'personal',
              saldoInicial: saldo.cents ?? 0,
            })
          : null;
        if (autonomo && conCuenta && conCuentaNegocio)
          await crearCuenta({
            nombre: cuentaNegocio.trim(),
            tipo: 'banco',
            ambito: 'negocio',
            saldoInicial: saldoNegocio.cents ?? 0,
          });
        if (personalId && conPasoFijos && fijosElegidos.length) {
          const categorias = await db.categorias.toArray();
          for (const p of fijosElegidos) {
            const categoria =
              categorias.find((c) => c.tipo === p.tipo && c.nombre === p.categoria) ??
              categorias.find((c) => c.tipo === p.tipo && c.nombre === config.categoriaPorDefecto[p.tipo]);
            if (!categoria) continue;
            const dia = Number(fijos[p.id].dia);
            await guardarPagoFijo({
              nombre: p.nombre,
              tipo: p.tipo,
              importe: parseMoney(fijos[p.id].importe)!,
              periodo: 'mensual',
              proximaFecha: proximaFechaDia(dia, hoy),
              diaCobro: dia,
              cuentaId: personalId,
              categoriaId: categoria.id,
              activo: true,
              nota: '',
            });
          }
        }
        if (presupuesto) {
          const categorias = await db.categorias.toArray();
          const limites = limitesPlan(ingreso.cents!, porcentajesIniciales(plantillaPorId(plantilla), categorias));
          await aplicarPlanPorcentajes(monthKey(hoy), limites);
        }
        if (conPasoMeta && objetivo.trim() && cantidad.cents)
          await guardarMeta({
            nombre: objetivo.trim(),
            objetivo: cantidad.cents,
            mensual: aportacion.cents ?? 0,
            inicial: 0,
            mesInicio: monthKey(hoy),
            activa: true,
            automatica: false,
            categoriaAhorro: 'otros',
          });
      });
      ir(autonomo ? 'negocio' : 'inicio');
    } catch (e) {
      setError((e as Error).message);
      setCreando(false);
    }
  };

  // Recién entrado en una cuenta con datos: se bajan y la app se abre sola al terminar.
  if (conCuentaNube && !sync.lista)
    return (
      <div className="onboarding">
        <div className="card onboarding-card onboarding-cargando" aria-live="polite">
          <span className="auth-spinner" aria-hidden="true" />
          <h1 className="onboarding-title">Trayendo tus datos…</h1>
          <p className="onboarding-text">Se descifran en este dispositivo. Tarda solo unos segundos.</p>
        </div>
      </div>
    );

  if (!conCuentaNube && (conGoogle || !empezado))
    return (
      <div className="onboarding">
        <Bienvenida
          conCuenta={conGoogle}
          abriendo={abriendoGoogle}
          error={error}
          onCuenta={() => void irAGoogle()}
          onEmpezar={() => setEmpezado(true)}
        />
      </div>
    );

  const errorVisible = error && (
    <div className="form-error" role="alert">
      {error}
    </div>
  );

  let contenido: ReactNode = null;
  if (paso === 'nombre')
    contenido = (
      <PasoAlta
        titulo="¿Cómo quieres que te llamemos?"
        texto={
          conCuentaNube
            ? 'Tu cuenta está lista. Ahora, unas preguntas rápidas para dejar Neto a tu medida.'
            : 'Unas preguntas rápidas para dejar Neto a tu medida. Son un par de minutos.'
        }
        accion="Continuar"
        deshabilitada={!nombre.trim()}
        onSubmit={siguiente}
      >
        <div className="field">
          <input
            id="ob-nombre"
            aria-label="Tu nombre"
            className="input input-lg"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            maxLength={40}
            autoComplete="given-name"
            placeholder="Tu nombre"
          />
        </div>
      </PasoAlta>
    );
  else if (paso === 'usos')
    contenido = (
      <PasoAlta
        titulo={`${nombre.trim() ? `${nombre.trim()}, ¿p` : '¿P'}ara qué quieres usar Neto?`}
        texto="Elige todas las que quieras. Lo que marques irá primero en tu Inicio y en el menú."
        atras={anterior}
        accion="Continuar"
        deshabilitada={usos.length === 0}
        onSubmit={siguiente}
      >
        <div className="alta-opciones" role="group" aria-label="Para qué quieres usar Neto">
          {config.alta.usos.map((u) => (
            <Opcion
              key={u.id}
              icono={u.icono}
              titulo={u.titulo}
              desc={u.desc}
              elegida={usos.includes(u.id)}
              onClick={() => cambiarUso(u.id)}
              multiple
            />
          ))}
        </div>
      </PasoAlta>
    );
  else if (paso === 'autonomo')
    contenido = (
      <PasoAlta
        titulo="¿Trabajas por tu cuenta?"
        texto="Si eres autónomo, Neto añade un espacio solo para tu negocio. Te contamos cómo funciona en el siguiente paso."
        atras={anterior}
      >
        <div className="alta-opciones alta-opciones-dos" role="radiogroup" aria-label="Trabajas por tu cuenta">
          <Opcion
            icono="negocio"
            titulo="Sí, soy autónomo"
            desc="Lo personal y el negocio, por separado"
            elegida={autonomo === true}
            onClick={() => elegirY(() => setAutonomo(true))}
          />
          <Opcion
            icono="personal"
            titulo="No, solo lo personal"
            desc="Cuentas, gastos y ahorro"
            elegida={autonomo === false}
            onClick={() => elegirY(() => setAutonomo(false))}
          />
        </div>
      </PasoAlta>
    );
  else if (paso === 'negocio-explica')
    contenido = (
      <PasoAlta
        titulo="Así funciona Neto para autónomos"
        texto="Tu dinero y el de tu negocio, separados pero en la misma app."
        atras={anterior}
        accion="Entendido"
        onSubmit={siguiente}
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
  else if (paso === 'negocio-datos')
    contenido = (
      <PasoAlta
        titulo="¿A qué te dedicas?"
        texto="Con esto Neto propone la retención de tus facturas y calcula tus impuestos. Puedes cambiarlo en Ajustes › Tu negocio."
        atras={anterior}
        accion="Continuar"
        saltar={siguiente}
        onSubmit={pasarDeNegocio}
      >
        <div className="alta-opciones alta-opciones-dos" role="radiogroup" aria-label="Tipo de actividad">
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
            <label className="field-label" htmlFor="ob-cuota">
              Cuota de autónomos al mes
            </label>
            <AmountInput
              id="ob-cuota"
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
  else if (paso === 'prioridad')
    contenido = (
      <PasoAlta
        titulo="¿Qué es lo que más te importa?"
        texto="Lo pondremos lo primero en tu Inicio. Podrás cambiarlo en Ajustes."
        atras={anterior}
      >
        <div className="alta-opciones" role="radiogroup" aria-label="Lo que más te importa">
          {config.alta.prioridades.map((p) => (
            <Opcion
              key={p.id}
              icono={p.icono}
              titulo={p.titulo}
              desc={p.desc}
              elegida={prioridad === p.id}
              onClick={() => elegirY(() => setPrioridad(p.id))}
            />
          ))}
        </div>
      </PasoAlta>
    );
  else if (paso === 'cuentas')
    contenido = (
      <PasoAlta
        titulo={autonomo ? '¿Cuánto tienes en tus cuentas?' : '¿Cuánto tienes en tu cuenta?'}
        texto={
          autonomo
            ? 'El saldo de hoy de tu cuenta del día a día y de la del negocio. Luego podrás añadir el resto.'
            : 'El saldo de hoy de la cuenta que más usas. Luego podrás añadir el resto: ahorro, efectivo…'
        }
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeCuentas(false)}
        onSubmit={() => pasarDeCuentas(true)}
      >
        <div className="alta-bloque">
          {autonomo && (
            <span className="alta-bloque-titulo">
              <span className="bv-icono" aria-hidden="true">
                <Icon name="personal" size={16} />
              </span>
              Personal
            </span>
          )}
          <div className="alta-cifra">
            <AmountInput
              id="ob-saldo"
              etiqueta="Saldo de hoy"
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
            <label className="field-label" htmlFor="ob-cuenta">
              Nombre de la cuenta
            </label>
            <input
              id="ob-cuenta"
              className="input"
              value={cuenta}
              onChange={(e) => {
                setCuenta(e.target.value);
                setError(null);
              }}
              maxLength={60}
            />
          </div>
        </div>
        {autonomo && (
          <div className="alta-bloque">
            <span className="alta-bloque-titulo">
              <span className="bv-icono" aria-hidden="true">
                <Icon name="negocio" size={16} />
              </span>
              Negocio
            </span>
            <div className="setting-row">
              <div className="setting-text">
                <div className="setting-title">Tengo una cuenta solo para el negocio</div>
                <div className="setting-desc">Si no, podrás crearla después en Negocio › Cuentas.</div>
              </div>
              <Switch activo={conCuentaNegocio} onChange={setConCuentaNegocio} etiqueta="Cuenta del negocio" />
            </div>
            {conCuentaNegocio && (
              <>
                <div className="alta-cifra">
                  <AmountInput
                    id="ob-saldo-negocio"
                    etiqueta="Saldo de hoy de la cuenta del negocio"
                    grande
                    texto={saldoNegocio.texto}
                    onChange={(t) => {
                      saldoNegocio.setTexto(t);
                      setError(null);
                    }}
                    permitirNegativo
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ob-cuenta-negocio">
                    Nombre de la cuenta
                  </label>
                  <input
                    id="ob-cuenta-negocio"
                    className="input"
                    value={cuentaNegocio}
                    onChange={(e) => {
                      setCuentaNegocio(e.target.value);
                      setError(null);
                    }}
                    maxLength={60}
                  />
                </div>
              </>
            )}
          </div>
        )}
        {errorVisible}
      </PasoAlta>
    );
  else if (paso === 'fijos')
    contenido = (
      <PasoAlta
        titulo="Tus pagos de cada mes"
        texto="Marca los que tienes y Neto te los recordará antes de cada cargo. Así sabrás de verdad cuánto te queda."
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeFijos(false)}
        onSubmit={() => pasarDeFijos(true)}
      >
        <div className="alta-chips" role="group" aria-label="Pagos de cada mes">
          {PAGOS_FIJOS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="alta-chip"
              aria-pressed={!!fijos[p.id]}
              onClick={() => {
                cambiarFijo(p.id);
                setError(null);
              }}
            >
              <Icon name={p.icono} size={18} />
              {p.nombre}
            </button>
          ))}
        </div>
        {fijosElegidos.length > 0 && (
          <div className="alta-fijos">
            {fijosElegidos.map((p) => (
              <div key={p.id} className="alta-fijo">
                <span className="bv-icono" aria-hidden="true">
                  <Icon name={p.icono} size={16} />
                </span>
                <span className="alta-fijo-nombre">{p.nombre}</span>
                <span className="alta-fijo-importe">
                  <AmountInput
                    id={`ob-fijo-${p.id}`}
                    etiqueta={`Importe de ${p.nombre}`}
                    texto={fijos[p.id].importe}
                    onChange={(t) => {
                      setFijos((a) => ({ ...a, [p.id]: { ...a[p.id], importe: t } }));
                      setError(null);
                    }}
                  />
                </span>
                <span className="input-wrap alta-fijo-dia">
                  <span className="alta-fijo-prefijo" aria-hidden="true">
                    Día
                  </span>
                  <input
                    className="input"
                    inputMode="numeric"
                    aria-label={`Día del mes de ${p.nombre}`}
                    value={fijos[p.id].dia}
                    onChange={(e) => {
                      const dia = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setFijos((a) => ({ ...a, [p.id]: { ...a[p.id], dia } }));
                      setError(null);
                    }}
                    placeholder="1"
                  />
                </span>
              </div>
            ))}
            <span className="field-hint">Importe y día del mes en que se cobra. Podrás cambiarlos en Recurrentes.</span>
          </div>
        )}
        {errorVisible}
      </PasoAlta>
    );
  else if (paso === 'presupuesto')
    contenido = (
      <PasoAlta
        titulo="Tu presupuesto en un minuto"
        texto="Dinos cuánto ingresas al mes y Neto repartirá un límite para cada categoría. Podrás cambiarlo cuando quieras en Presupuestos."
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDePresupuesto(false)}
        onSubmit={() => pasarDePresupuesto(true)}
      >
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="ob-ingreso">
              ¿Cuánto ingresas al mes?
            </label>
            <div className="alta-cifra">
              <AmountInput
                id="ob-ingreso"
                grande
                texto={ingreso.texto}
                onChange={(t) => {
                  ingreso.setTexto(t);
                  setError(null);
                }}
                autoFocus
              />
            </div>
            <span className="field-hint">
              {nominaTexto
                ? 'Partimos de tu nómina; cámbialo si tienes más ingresos.'
                : 'Tu nómina u otros ingresos, ya sin impuestos.'}
            </span>
          </div>
          <div className="field">
            <span className="field-label">Reparto</span>
            <Segmented opciones={PLANTILLAS} valor={plantilla} onChange={setPlantilla} block etiqueta="Reparto" />
            <span className="field-hint">
              {plantillaPorId(plantilla).resumen} · {plantillaPorId(plantilla).descripcion}
            </span>
          </div>
          {(ingreso.cents ?? 0) > 0 && (
            <div className="onboarding-plan">
              {CATEGORIAS_INICIALES.filter((c) => (porcentajes.get(c.id) ?? 0) > 0).map((c) => (
                <span key={c.id} className="onboarding-plan-item">
                  <CategoryIcon icono={iconoCategoria(c)} color={colorCategoria(c.color)} size={28} />
                  <span>{c.nombre}</span>
                  <b>{formatMoney(Math.round(((ingreso.cents ?? 0) * (porcentajes.get(c.id) ?? 0)) / 100))}</b>
                </span>
              ))}
              <span className="onboarding-plan-saving">
                Para ahorrar cada mes: <b>{formatMoney(resumen.ahorro)}</b>
              </span>
            </div>
          )}
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'meta')
    contenido = (
      <PasoAlta
        titulo="Tu primera meta"
        texto="¿Para qué quieres ahorrar? Neto te enseñará cuánto llevas y cuánto te falta."
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeMeta(false)}
        onSubmit={() => pasarDeMeta(true)}
      >
        <div className="alta-chips" role="group" aria-label="Ideas de meta">
          {config.alta.metas.map((m) => (
            <button
              key={m}
              type="button"
              className="alta-chip"
              aria-pressed={objetivo === m}
              onClick={() => {
                nombrar(m);
                setError(null);
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="ob-meta-nombre">
              Nombre
            </label>
            <input
              id="ob-meta-nombre"
              className="input"
              maxLength={70}
              value={objetivo}
              onChange={(e) => {
                nombrar(e.target.value);
                setError(null);
              }}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="ob-meta">
                Quiero reunir
              </label>
              <AmountInput
                id="ob-meta"
                texto={cantidad.texto}
                onChange={(t) => {
                  cantidad.setTexto(t);
                  setError(null);
                }}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ob-meta-mes">
                Aparto al mes
              </label>
              <AmountInput
                id="ob-meta-mes"
                texto={aportacion.texto}
                onChange={(t) => {
                  aportacion.setTexto(t);
                  setError(null);
                }}
              />
            </div>
          </div>
          {cantidad.cents && aportacion.cents ? (
            <span className="field-hint">Lo tendrás en unos {Math.ceil(cantidad.cents / aportacion.cents)} meses.</span>
          ) : null}
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'avisos') {
    const opciones = [
      {
        clave: 'pagos' as const,
        icono: 'recurrentes',
        titulo: 'Pagos de cada mes',
        desc: 'El día antes de cada cargo o cobro',
      },
      {
        clave: 'presupuesto' as const,
        icono: 'presupuestos',
        titulo: 'Presupuesto',
        desc: `Al llegar al ${config.presupuestos.avisoPorcentaje} % y si te pasas`,
      },
      ...(autonomo
        ? [
            { clave: 'facturas' as const, icono: 'facturas', titulo: 'Facturas por cobrar', desc: 'El día que vencen' },
            {
              clave: 'impuestos' as const,
              icono: 'impuestos',
              titulo: 'Impuestos del trimestre',
              desc: '7 días y 1 día antes del plazo',
            },
          ]
        : []),
    ];
    contenido = (
      <PasoAlta
        titulo="¿Te avisamos a tiempo?"
        texto="Para que ningún cargo te pille por sorpresa. Tú eliges qué avisos quieres."
        atras={anterior}
        accion={pidiendo ? 'Un momento…' : 'Activar avisos'}
        deshabilitada={pidiendo || !opciones.some((o) => avisos[o.clave])}
        saltar={() => void pasarDeAvisos(false)}
        onSubmit={() => void pasarDeAvisos(true)}
      >
        <div className="alta-noti" aria-hidden="true">
          <div className="alta-noti-tarjeta">
            <span className="alta-noti-app">
              <BrandMark size={14} />
            </span>
            <span className="alta-noti-texto">
              <span className="alta-noti-cabecera">
                <b>Neto</b>
                <small>ahora</small>
              </span>
              <b>Mañana se cobra Luz</b>
              <span>45,50 € · Cuenta principal</span>
            </span>
          </div>
          <div className="alta-noti-tarjeta alta-noti-detras">
            <span className="alta-noti-app">
              <BrandMark size={14} />
            </span>
            <span className="alta-noti-texto">
              <span className="alta-noti-cabecera">
                <b>Neto</b>
                <small>hace 2 h</small>
              </span>
              <b>{autonomo ? 'Hoy vence la factura 2026-024' : 'Comida: llevas el 85 % del presupuesto'}</b>
              <span>{autonomo ? 'Estudio Norte · 1.210,00 € por cobrar' : 'Te quedan 45,00 € hasta fin de mes.'}</span>
            </span>
          </div>
        </div>
        <div className="lista alta-noti-lista">
          {opciones.map((o) => (
            <div key={o.clave} className="lista-fila">
              <span className="lista-icono" aria-hidden="true">
                <Icon name={o.icono} size={17} />
              </span>
              <span className="lista-texto">
                <b>{o.titulo}</b>
                <small>{o.desc}</small>
              </span>
              <Switch
                activo={avisos[o.clave]}
                onChange={(v) => {
                  setAvisos((a) => ({ ...a, [o.clave]: v }));
                  setError(null);
                }}
                etiqueta={o.titulo}
              />
            </div>
          ))}
        </div>
        <p className="field-hint">{comoLleganAvisos()} Podrás cambiarlos en Ajustes › Notificaciones.</p>
        {errorVisible}
      </PasoAlta>
    );
  } else {
    // Vista previa de cómo quedará Inicio con lo que se ha contado.
    const widgets = ordenWidgets(perfil);
    const acceso = accesoRapido(perfil);
    contenido = (
      <PasoAlta
        titulo={`Todo listo${nombre.trim() ? `, ${nombre.trim()}` : ''}`}
        texto={
          autonomo
            ? 'Empezarás en tu espacio de negocio. Cambia a Personal con el selector de arriba.'
            : 'Así quedará tu Inicio. Puedes cambiarlo cuando quieras en Ajustes.'
        }
        atras={anterior}
        accion={creando ? 'Preparando…' : 'Empezar'}
        deshabilitada={creando}
        onSubmit={() => void terminar()}
      >
        <div className="alta-vista" aria-label="Vista previa de tu Inicio">
          <div className="alta-vista-hero">
            <span>Patrimonio</span>
            <b>{formatMoney(conCuenta ? (saldo.cents ?? 0) : 0)}</b>
            <span className="alta-vista-acciones" aria-hidden="true">
              {(['gasto', 'ingreso', 'transferencia', acceso.icono] as const).map((i) => (
                <span key={i} className={i === acceso.icono ? 'destacada' : undefined}>
                  <Icon name={i} size={16} />
                </span>
              ))}
            </span>
          </div>
          <div className="alta-vista-widgets">
            {widgets.map((w, i) => (
              <span key={w} className={i === 0 ? 'principal' : undefined}>
                {WIDGET_TEXTO[w]}
              </span>
            ))}
          </div>
        </div>
        <ul className="alta-resumen">
          <Hecho>
            Lo primero que verás: <b>{WIDGET_TEXTO[widgets[0]].toLowerCase()}</b>
          </Hecho>
          <Hecho>
            Acceso directo a <b>{acceso.texto}</b>
          </Hecho>
          {conCuenta && cuenta.trim() && (
            <Hecho>
              Tu cuenta <b>{cuenta.trim()}</b>
              {autonomo && conCuentaNegocio && cuentaNegocio.trim() && (
                <>
                  {' '}
                  y la del negocio, <b>{cuentaNegocio.trim()}</b>
                </>
              )}
            </Hecho>
          )}
          {conPasoFijos && fijosElegidos.length > 0 && (
            <Hecho>
              {fijosElegidos.length} pago{fijosElegidos.length === 1 ? '' : 's'} de cada mes
              {totalFijos > 0 && (
                <>
                  , <b>{formatMoney(totalFijos)}</b> en gastos fijos
                </>
              )}
            </Hecho>
          )}
          {conPasoPresupuesto && conPresupuesto && (
            <Hecho>
              Presupuesto repartido de <b>{formatMoney(ingreso.cents ?? 0)}</b> al mes
            </Hecho>
          )}
          {conPasoMeta && objetivo.trim() && cantidad.cents ? (
            <Hecho>
              Meta <b>{objetivo.trim()}</b> de {formatMoney(cantidad.cents)}
            </Hecho>
          ) : null}
          {avisos.activos && (
            <Hecho>
              <b>Avisos activados</b>, a las {avisos.hora}:00
            </Hecho>
          )}
          {autonomo && (
            <Hecho>
              Negocio {actividad} con facturas, gastos e impuestos
              {actividad === 'profesional' && <> · retención del {retencion} %</>}
            </Hecho>
          )}
        </ul>
        {autonomo && (
          <p className="alta-aviso">Después, añade tus datos fiscales y tu logotipo en Ajustes › Tu negocio.</p>
        )}
        {errorVisible}
      </PasoAlta>
    );
  }

  return (
    <div className="onboarding">
      <div className="alta">
        <ProgresoAlta.Provider value={{ indice, total: orden.length }}>
          <div className="alta-contenido" key={paso}>
            {contenido}
          </div>
        </ProgresoAlta.Provider>
      </div>
    </div>
  );
}
