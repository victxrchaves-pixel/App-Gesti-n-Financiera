import { subcategoriaDe } from '../lib/subcategorias';
import { guardarMeta } from '../db/goals';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { aplicarPlanPorcentajes } from '../db/budgets';
import { db } from '../db/db';
import { guardarPagoFijo } from '../db/recurring';
import { completarInicio, crearCuenta, guardarAjustes, obtenerAjustes } from '../db/repo';
import type { Categoria, PerfilUso, PrioridadNeto, UsoNeto } from '../db/types';
import { monthKey, todayISO } from '../lib/dates';
import { iconoCategoria } from '../lib/iconos';
import { centsToInput, datosDeMoneda, formatMoney, monedaDeRegion, parseMoney } from '../lib/money';
import { accesoRapido, ordenWidgets, proximaFechaDia, type Widget } from '../lib/personalizar';
import { limitesConAhorro, plantillaPorId, porcentajesIniciales } from '../lib/planPorcentajes';
import { ir } from '../router';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Bienvenida } from '../ui/Bienvenida';
import { CategoryIcon } from '../ui/CategoryIcon';
import { BrandMark, Icon } from '../ui/Icon';
import { Opcion } from '../ui/Opcion';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { CuentaFlujo } from '../ui/CuentaFlujo';
import { preferenciasAvisos } from '../lib/avisos';
import { comoLleganAvisos, estadoPermiso, pedirPermiso, type Permiso } from '../lib/notificaciones';
import { useCuenta } from '../ui/useCuenta';
import { useSuscripcion } from '../ui/useSuscripcion';
import { hayOfertaAlCerrar, Planes, useOfertaAlCerrar } from '../ui/Planes';
import { comprobarSuscripcion } from '../lib/suscripcion';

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

type Paso =
  | 'nombre'
  | 'usos'
  | 'autonomo'
  | 'prioridad'
  | 'cuentas'
  | 'fijos'
  | 'presupuesto'
  | 'meta'
  | 'avisos'
  | 'listo'
  | 'suscripcion';

const WIDGET_TEXTO: Record<Widget, string> = {
  patrimonio: 'Tu patrimonio',
  disponible: 'Disponible para gastar',
  gastado: 'Gastado este mes',
  ahorro: 'Tu ahorro',
  balance: 'Balance del mes',
};

/** Lo que hace el modo autónomo, en tres pasos, antes de pedir ningún dato. */
export const EXPLICA_AUTONOMO = [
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
export const ProgresoAlta = createContext({ indice: 0, total: 1 });

/**
 * Esqueleto de cada paso: arriba, fijos y flotando, volver, el progreso y «Saltar»; el título
 * grande y el contenido; abajo, fijo, un único botón. Sin `accion`, el paso avanza al elegir.
 */
export function PasoAlta({
  titulo,
  texto,
  children,
  atras,
  accion,
  deshabilitada = false,
  saltar,
  cerrar,
  onSubmit,
}: {
  /** Sin título, el paso empieza directamente con su contenido (los planes llevan su propia portada). */
  titulo?: string;
  texto?: ReactNode;
  children?: ReactNode;
  atras?: () => void;
  accion?: string;
  deshabilitada?: boolean;
  saltar?: () => void;
  /** Una X arriba a la derecha, en lugar de «Saltar». */
  cerrar?: () => void;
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
          {cerrar ? (
            <button type="button" className="alta-volver alta-cerrar" aria-label="Cerrar" onClick={cerrar}>
              <Icon name="cerrar" size={20} />
            </button>
          ) : saltar ? (
            <button type="button" className="alta-saltar" onClick={saltar}>
              Saltar
            </button>
          ) : (
            <span className="alta-hueco" />
          )}
        </div>
      </div>
      {titulo && <h1 className="onboarding-title">{titulo}</h1>}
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

export function Hecho({ children }: { children: ReactNode }) {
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
  // Cuentas
  const [cuenta, setCuenta] = useState('Cuenta principal');
  const saldo = useAmountField();
  const [conCuenta, setConCuenta] = useState(true);
  // Pagos fijos: los elegidos, con su importe y el día del mes en que se cobran.
  const [fijos, setFijos] = useState<Record<string, { importe: string; dia: string }>>({});
  // Presupuesto y meta
  const ingreso = useAmountField();
  const [plantilla, setPlantilla] = useState<string>(config.presupuestos.plantillas[0].id);
  const [conPresupuesto, setConPresupuesto] = useState(false);
  const [objetivo, nombrar] = useState('');
  const cantidad = useAmountField();
  const aportacion = useAmountField();

  const [limitesEditados, setLimitesEditados] = useState<Record<string, string>>({});
  // Lo que quiere ahorrar al mes, en euros o en porcentaje. null: lo que deja el reparto.
  const [ahorroTexto, setAhorroTexto] = useState<string | null>(null);
  const [ahorroModo, setAhorroModo] = useState<'euros' | 'porcentaje'>('euros');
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
  const conCuentaNube = !!cuentaNube.userId && cuentaNube.desbloqueada;
  // Sin suscripción no se puede guardar nada: los planes van justo antes de empezar.
  const suscripcion = useSuscripcion();
  // Cerrar los planes abre la oferta una vez; quien dice que no se queda en los planes.
  const { alCerrar: cerrarPlanes, oferta: ofertaPlanes } = useOfertaAlCerrar({
    onListo: () => void terminar(),
    activo: paso === 'suscripcion',
  });
  const sinSuscripcion = suscripcion.cargada && !suscripcion.acceso;
  // La cuenta es obligatoria: los datos solo se guardan en ella.
  const [entrando, setEntrando] = useState(false);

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
  // Los presupuestos son del dinero personal: el paso sale a todos (con «Saltar»).
  const conPasoPresupuesto = true;
  const conPasoMeta = usos.includes('ahorro') || prioridad === 'ahorrar';
  const orden: Paso[] = ['nombre', 'usos', 'autonomo'];
  orden.push('prioridad', 'cuentas');
  if (conPasoFijos) orden.push('fijos');
  if (conPasoPresupuesto) orden.push('presupuesto');
  if (conPasoMeta) orden.push('meta');
  if (permisoAvisos && permisoAvisos !== 'no-disponible') orden.push('avisos');
  orden.push('listo');
  if (sinSuscripcion || paso === 'suscripcion') orden.push('suscripcion');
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
  const ingresoMes = ingreso.cents ?? 0;
  // Lo que quiere ahorrar, en céntimos (null: sin elegir o sin poder leerlo).
  const ahorroElegido = (() => {
    if (ahorroTexto === null || !ahorroTexto.trim()) return null;
    if (ahorroModo === 'euros') return parseMoney(ahorroTexto);
    const n = Number(ahorroTexto.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round((ingresoMes * n) / 100) : null;
  })();
  const editadosCents = new Map(
    Object.entries(limitesEditados).map(([id, t]) => [id, parseMoney(t) ?? 0] as [string, number]),
  );
  const sugeridos = limitesConAhorro(ingresoMes, porcentajes, editadosCents, ahorroElegido);
  // Límite de cada categoría: el sugerido (por el reparto y el ahorro), o el que haya escrito la persona.
  const sugerido = (c: Categoria) => sugeridos.get(c.id) ?? 0;
  const categoriasPlan = CATEGORIAS_INICIALES.filter(
    (c) => (porcentajes.get(c.id) ?? 0) > 0 || c.id in limitesEditados,
  );
  const limiteDe = (c: Categoria) => (c.id in limitesEditados ? (parseMoney(limitesEditados[c.id]) ?? 0) : sugerido(c));
  const totalLimites = categoriasPlan.reduce((t, c) => t + Math.max(0, limiteDe(c)), 0);
  const ahorroReal = ingresoMes - totalLimites;
  const pctTexto = (cents: number) =>
    ingresoMes > 0 ? String(Math.round((cents / ingresoMes) * 1000) / 10).replace('.', ',') : '0';
  const ahorroMostrado =
    ahorroTexto ?? (ahorroModo === 'euros' ? centsToInput(Math.max(0, ahorroReal)) : pctTexto(Math.max(0, ahorroReal)));
  const cambiarModoAhorro = (modo: 'euros' | 'porcentaje') => {
    if (modo === ahorroModo) return;
    // Lo escrito se pasa a la otra unidad; sin escribir, se muestra lo que deja el reparto.
    if (ahorroTexto !== null && ahorroElegido !== null)
      setAhorroTexto(modo === 'euros' ? centsToInput(ahorroElegido) : pctTexto(ahorroElegido));
    else setAhorroTexto(null);
    setAhorroModo(modo);
  };
  const fijosElegidos = PAGOS_FIJOS.filter((p) => fijos[p.id]);
  const totalFijos = fijosElegidos
    .filter((p) => p.tipo === 'gasto')
    .reduce((s, p) => s + (parseMoney(fijos[p.id].importe) ?? 0), 0);

  const cambiarUso = (u: UsoNeto) => {
    setUsos((actual) => (actual.includes(u) ? actual.filter((x) => x !== u) : [...actual, u]));
    // Quien quiere llevar su negocio casi seguro es autónomo: se deja propuesto.
    if (u === 'negocio' && autonomo === null) setAutonomo(true);
  };

  const pasarDeCuentas = (crearla: boolean) => {
    if (crearla) {
      if (!cuenta.trim()) return setError('Ponle un nombre a tu cuenta.');
      if (saldo.texto !== '' && saldo.cents === null) return setError('Escribe el saldo como 1.234,56.');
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
      else copia[id] = { importe: '', dia: '1' };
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
    if (con && Object.values(limitesEditados).some((t) => t.trim() && parseMoney(t) === null))
      return setError('Revisa los límites: hay alguno que no es un importe.');
    if (con && ahorroTexto !== null && ahorroTexto.trim() && ahorroElegido === null)
      return setError(
        ahorroModo === 'euros' ? 'Escribe el ahorro como 1.234,56.' : 'El porcentaje de ahorro va del 0 al 100.',
      );
    if (con && ahorroElegido !== null && ahorroElegido > ingresoMes)
      return setError('No puedes ahorrar más de lo que ingresas.');
    if (con && totalLimites <= 0) return setError('Pon un límite al menos a una categoría.');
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

  /** «Empezar»: con suscripción (o cortesía) se guarda todo; sin ella, primero los planes. */
  const empezar = async () => {
    if (sinSuscripcion) return siguiente();
    if (!suscripcion.cargada && cuentaNube.userId) {
      setCreando(true);
      const acceso = await comprobarSuscripcion();
      setCreando(false);
      if (!acceso) return setPaso('suscripcion');
    }
    await terminar();
  };

  const terminar = async () => {
    setCreando(true);
    try {
      const hoy = todayISO();
      const presupuesto = conPasoPresupuesto && conPresupuesto;
      await db.transaction('rw', db.tables, async () => {
        // La moneda de su región, si no eligió otra: la que ha visto durante el alta.
        const moneda = (await obtenerAjustes()).moneda ?? monedaDeRegion() ?? undefined;
        await completarInicio({ nombre: nombre.trim(), autonomo: autonomo ?? false, perfil });
        await guardarAjustes({
          ...(moneda ? { moneda } : {}),
          avisos: {
            ...avisos,
            facturas: avisos.facturas && !!autonomo,
            impuestos: avisos.impuestos && !!autonomo,
          },
        });
        const personalId = conCuenta
          ? await crearCuenta({
              nombre: cuenta.trim(),
              tipo: 'banco',
              ambito: 'personal',
              saldoInicial: saldo.cents ?? 0,
            })
          : null;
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
              subcategoriaId: subcategoriaDe(categoria, p.subcategoria)?.id,
              activo: true,
              nota: '',
            });
          }
        }
        if (presupuesto) {
          const categorias = await db.categorias.toArray();
          const limites = categoriasPlan
            .map((c) => ({
              categoriaId: categorias.find((x) => x.tipo === 'gasto' && x.nombre === c.nombre)?.id ?? '',
              limite: limiteDe(c),
            }))
            .filter((l) => l.categoriaId && l.limite > 0);
          if (limites.length) await aplicarPlanPorcentajes(monthKey(hoy), limites);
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
      ir('inicio');
    } catch (e) {
      setError((e as Error).message);
      setCreando(false);
    }
  };

  // Neto siempre va con cuenta: sin ella no se empieza.
  if (!conCuentaNube)
    return (
      <div className="onboarding">
        <Bienvenida abriendo={false} error={error} onCuenta={() => setEntrando(true)} />
        {entrando && <CuentaFlujo onClose={() => setEntrando(false)} />}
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
        texto="Tu cuenta está lista. Ahora, unas preguntas rápidas para dejar Neto a tu medida."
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
        texto="Si eres autónomo, Neto añade un espacio solo para tu negocio. Lo configuras después, cuando entres en él."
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
        titulo="¿Cuánto tienes en tu cuenta?"
        texto={
          autonomo
            ? 'El saldo de hoy de tu cuenta personal, la del día a día. La del negocio la añadirás al configurar tu negocio.'
            : 'El saldo de hoy de la cuenta que más usas. Luego podrás añadir el resto: ahorro, efectivo…'
        }
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeCuentas(false)}
        onSubmit={() => pasarDeCuentas(true)}
      >
        <div className="alta-bloque">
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
        {errorVisible}
      </PasoAlta>
    );
  else if (paso === 'fijos')
    contenido = (
      <PasoAlta
        titulo="Tus gastos recurrentes"
        texto="Marca los que tienes y Neto te los recordará antes de cada cargo. Así sabrás de verdad cuánto te queda."
        atras={anterior}
        accion="Continuar"
        saltar={() => pasarDeFijos(false)}
        onSubmit={() => pasarDeFijos(true)}
      >
        <div className="alta-chips" role="group" aria-label="Gastos recurrentes">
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
        titulo={autonomo ? 'Tus presupuestos personales' : 'Tus presupuestos del mes'}
        texto={`Dinos cuánto ingresas al mes y Neto te propone un límite para cada categoría. Cámbialos a tu gusto: cada mes empezarán igual.${autonomo ? ' Son solo para tu dinero personal, no el del negocio.' : ''}`}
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
            <span className="field-hint">Tu sueldo u otros ingresos, ya sin impuestos.</span>
          </div>
          <div className="field">
            <span className="field-label">Reparto</span>
            <Segmented
              opciones={PLANTILLAS}
              valor={plantilla}
              onChange={(v) => {
                setPlantilla(v);
                setLimitesEditados({});
                setAhorroTexto(null);
              }}
              block
              etiqueta="Reparto"
            />
            <span className="field-hint">
              {plantillaPorId(plantilla).resumen} · {plantillaPorId(plantilla).descripcion}
            </span>
          </div>
          {ingresoMes > 0 && (
            <div className="field">
              <label className="field-label" htmlFor="ob-ahorro">
                ¿Cuánto quieres ahorrar al mes?
              </label>
              <div className="alta-ahorro">
                {ahorroModo === 'euros' ? (
                  <AmountInput
                    id="ob-ahorro"
                    texto={ahorroMostrado}
                    onChange={(t) => {
                      setAhorroTexto(t);
                      setError(null);
                    }}
                  />
                ) : (
                  <div className="input-wrap">
                    <input
                      id="ob-ahorro"
                      className="input num"
                      inputMode="decimal"
                      value={ahorroMostrado}
                      onChange={(e) => {
                        if (/^[\d.,]*$/.test(e.target.value)) setAhorroTexto(e.target.value);
                        setError(null);
                      }}
                      placeholder="20"
                    />
                    <span className="suffix">%</span>
                  </div>
                )}
                <div className="alta-ahorro-unidad" role="group" aria-label="Ahorro en">
                  <button
                    type="button"
                    aria-pressed={ahorroModo === 'euros'}
                    onClick={() => cambiarModoAhorro('euros')}
                  >
                    {datosDeMoneda().simbolo}
                  </button>
                  <button
                    type="button"
                    aria-pressed={ahorroModo === 'porcentaje'}
                    onClick={() => cambiarModoAhorro('porcentaje')}
                  >
                    %
                  </button>
                </div>
              </div>
              <span className="field-hint">
                {ahorroModo === 'euros'
                  ? `El ${pctTexto(Math.max(0, ahorroReal))} % de lo que ingresas.`
                  : `${formatMoney(Math.max(0, ahorroReal))} al mes.`}{' '}
                Los límites se ajustan solos.
              </span>
            </div>
          )}
          {(ingreso.cents ?? 0) > 0 && (
            <div className="alta-limites">
              <span className="field-label">Límite al mes por categoría</span>
              <div className="lista">
                {categoriasPlan.map((c) => (
                  <label key={c.id} className="lista-fila alta-limite">
                    <CategoryIcon icono={iconoCategoria(c)} color={colorCategoria(c.color)} size={30} />
                    <span className="lista-texto">{c.nombre}</span>
                    <AmountInput
                      id={`ob-limite-${c.id}`}
                      etiqueta={`Límite de ${c.nombre}`}
                      texto={c.id in limitesEditados ? limitesEditados[c.id] : centsToInput(sugerido(c))}
                      onChange={(t) => {
                        setLimitesEditados((l) => ({ ...l, [c.id]: t }));
                        setError(null);
                      }}
                    />
                  </label>
                ))}
              </div>
              <p className={`alta-limites-resto${totalLimites > (ingreso.cents ?? 0) ? ' negativo' : ''}`}>
                {totalLimites > (ingreso.cents ?? 0) ? (
                  <>
                    Los límites suman <b>{formatMoney(totalLimites - (ingreso.cents ?? 0))}</b> más de lo que ingresas.
                  </>
                ) : (
                  <>
                    Te quedan para ahorrar cada mes: <b>{formatMoney((ingreso.cents ?? 0) - totalLimites)}</b>
                  </>
                )}
              </p>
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
  } else if (paso === 'suscripcion') {
    contenido = (
      <PasoAlta atras={anterior} cerrar={hayOfertaAlCerrar() ? cerrarPlanes : undefined}>
        <Planes onListo={() => void terminar()} />
        {errorVisible}
        {ofertaPlanes}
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
            ? 'Así quedará tu Inicio personal. Arriba tendrás el botón para pasar a Negocio.'
            : 'Así quedará tu Inicio. Puedes cambiarlo cuando quieras en Ajustes.'
        }
        atras={anterior}
        accion={creando ? 'Preparando…' : sinSuscripcion ? 'Continuar' : 'Empezar'}
        deshabilitada={creando}
        onSubmit={() => void empezar()}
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
            </Hecho>
          )}
          {conPasoFijos && fijosElegidos.length > 0 && (
            <Hecho>
              {fijosElegidos.length} gasto{fijosElegidos.length === 1 ? '' : 's'} recurrente
              {fijosElegidos.length === 1 ? '' : 's'}
              {totalFijos > 0 && (
                <>
                  , <b>{formatMoney(totalFijos)}</b> en gastos fijos
                </>
              )}
            </Hecho>
          )}
          {conPasoPresupuesto && conPresupuesto && (
            <Hecho>
              Presupuestos de <b>{formatMoney(totalLimites)}</b> al mes en{' '}
              {categoriasPlan.filter((c) => limiteDe(c) > 0).length} categorías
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
              <b>Espacio Negocio</b> activado: lo verás arriba
            </Hecho>
          )}
        </ul>
        {autonomo && (
          <p className="alta-aviso">
            Tu negocio lo configuras cuando entres en Negocio por primera vez: te lo explicamos paso a paso.
          </p>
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
