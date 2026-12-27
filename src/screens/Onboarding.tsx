import { guardarMeta } from '../db/goals';
import { useEffect, useState, type ReactNode } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { aplicarPlanPorcentajes } from '../db/budgets';
import { db } from '../db/db';
import { completarInicio, crearCuenta } from '../db/repo';
import type { Categoria, PerfilUso, PrioridadNeto, UsoNeto } from '../db/types';
import { monthKey, todayISO } from '../lib/dates';
import { iconoCategoria } from '../lib/iconos';
import { formatMoney } from '../lib/money';
import { accesoRapido, ordenWidgets, quierePresupuesto, type Widget } from '../lib/personalizar';
import { limitesPlan, plantillaPorId, porcentajesIniciales, resumenPlan } from '../lib/planPorcentajes';
import { ir } from '../router';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { CategoryIcon } from '../ui/CategoryIcon';
import { BrandMark, Icon } from '../ui/Icon';
import { Opcion } from '../ui/Opcion';
import { Segmented } from '../ui/Segmented';
import { conGoogle, entrarConGoogle, seguirTrasGoogle } from '../lib/nube';
import { LogoGoogle } from '../ui/CuentaFlujo';
import { marcarAvisoCuentaVisto } from '../ui/CuentaGlobal';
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

type Paso = 'nombre' | 'usos' | 'autonomo' | 'prioridad' | 'cuenta' | 'presupuesto' | 'listo';

const WIDGET_TEXTO: Record<Widget, string> = {
  disponible: 'Disponible para gastar',
  gastado: 'Gastado este mes',
  ahorro: 'Tu ahorro',
  balance: 'Balance del mes',
};

/** Esqueleto de cada paso: título grande arriba, contenido y la acción principal abajo. */
function PasoAlta({
  titulo,
  texto,
  children,
  atras,
  accion,
  deshabilitada = false,
  secundaria,
  onSubmit,
}: {
  titulo: string;
  texto?: ReactNode;
  children?: ReactNode;
  atras?: () => void;
  accion: string;
  deshabilitada?: boolean;
  secundaria?: { texto: string; onClick: () => void };
  onSubmit: () => void;
}) {
  return (
    <form
      className="alta-paso"
      onSubmit={(e) => {
        e.preventDefault();
        if (!deshabilitada) onSubmit();
      }}
    >
      <h1 className="onboarding-title">{titulo}</h1>
      {texto && <p className="onboarding-text">{texto}</p>}
      {children}
      <div className="modal-footer alta-pie">
        {secundaria && (
          <button type="button" className="btn btn-ghost left" onClick={secundaria.onClick}>
            {secundaria.texto}
          </button>
        )}
        {atras && (
          <button type="button" className="btn btn-ghost" onClick={atras}>
            Atrás
          </button>
        )}
        <button className="btn btn-primary btn-lg" type="submit" disabled={deshabilitada}>
          {accion}
        </button>
      </div>
    </form>
  );
}

export function Onboarding() {
  const [paso, setPaso] = useState<Paso>('nombre');
  const [nombre, setNombre] = useState('');
  const [usos, setUsos] = useState<UsoNeto[]>([]);
  const [autonomo, setAutonomo] = useState<boolean | null>(null);
  const [prioridad, setPrioridad] = useState<PrioridadNeto | null>(null);
  const [cuenta, setCuenta] = useState('Cuenta principal');
  const [objetivo, nombrar] = useState(''),
    cantidad = useAmountField();
  const saldo = useAmountField();
  const [conCuenta, setConCuenta] = useState(true);
  const ingreso = useAmountField();
  const [plantilla, setPlantilla] = useState<string>(config.presupuestos.plantillas[0].id);
  const [conPresupuesto, setConPresupuesto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const cuentaNube = useCuenta();
  const sync = useSync();
  const conCuentaNube = !!cuentaNube.userId && cuentaNube.desbloqueada;
  // Sin cuenta: la bienvenida ofrece primero entrar con Google; «Usar sin cuenta» sigue como siempre.
  const [sinCuenta, setSinCuenta] = useState(!conGoogle);
  const [abriendoGoogle, setAbriendoGoogle] = useState(false);

  // El nombre de Google, para no volver a preguntarlo.
  const nombreGoogle = cuentaNube.nombre?.trim().split(/\s+/)[0] ?? '';
  useEffect(() => {
    if (nombreGoogle) setNombre((n) => n || nombreGoogle);
  }, [nombreGoogle]);

  const perfil: PerfilUso = { usos, prioridad };
  const conPasoPresupuesto = !autonomo && quierePresupuesto(perfil);
  const orden: Paso[] = ['nombre', 'usos', 'autonomo', 'prioridad', 'cuenta'];
  if (conPasoPresupuesto) orden.push('presupuesto');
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

  const porcentajes = porcentajesIniciales(plantillaPorId(plantilla), CATEGORIAS_INICIALES);
  const resumen = resumenPlan(ingreso.cents ?? 0, porcentajes);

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

  const pasarDeCuenta = (crearla: boolean) => {
    if (crearla && saldo.texto !== '' && saldo.cents === null) return setError('Escribe el saldo como 1.234,56.');
    if (crearla && !cuenta.trim()) return setError('Ponle un nombre a la cuenta.');
    setConCuenta(crearla);
    siguiente();
  };

  const pasarDePresupuesto = (con: boolean) => {
    if (con && (!ingreso.cents || ingreso.cents <= 0)) return setError('Escribe cuánto ingresas al mes.');
    if ((objetivo.trim() || cantidad.texto) && (!objetivo.trim() || !cantidad.cents || cantidad.cents <= 0))
      return setError('Revisa el nombre y el importe de la meta.');
    setConPresupuesto(con);
    siguiente();
  };

  const terminar = async () => {
    setCreando(true);
    try {
      const presupuesto = conPasoPresupuesto && conPresupuesto;
      await db.transaction('rw', db.tables, async () => {
        await completarInicio({ nombre: nombre.trim(), autonomo: autonomo ?? false, perfil });
        if (conCuenta)
          await crearCuenta({
            nombre: cuenta.trim(),
            tipo: 'banco',
            ambito: autonomo ? 'negocio' : 'personal',
            saldoInicial: saldo.cents ?? 0,
          });
        if (presupuesto) {
          const categorias = await db.categorias.toArray();
          const limites = limitesPlan(ingreso.cents!, porcentajesIniciales(plantillaPorId(plantilla), categorias));
          await aplicarPlanPorcentajes(monthKey(todayISO()), limites);
        }
        if (conPasoPresupuesto && objetivo.trim())
          await guardarMeta({
            nombre: objetivo.trim(),
            objetivo: cantidad.cents!,
            mensual: 0,
            inicial: 0,
            mesInicio: monthKey(todayISO()),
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

  if (paso === 'nombre' && !sinCuenta && !conCuentaNube)
    return (
      <div className="onboarding">
        <div className="card onboarding-card onboarding-bienvenida">
          <div className="brand-mark" style={{ width: 52, height: 52, borderRadius: 14, marginTop: 28 }}>
            <BrandMark size={40} />
          </div>
          <h1 className="onboarding-title">Te damos la bienvenida a Neto</h1>
          <p className="onboarding-text">
            Tus cuentas, tus gastos y tus ahorros, claros y en un solo sitio. Entra con Google y tenlos al día en el
            móvil y en el ordenador.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg onboarding-google"
            disabled={abriendoGoogle}
            onClick={() => void irAGoogle()}
          >
            <LogoGoogle />
            {abriendoGoogle ? 'Abriendo Google…' : 'Continuar con Google'}
          </button>
          <p className="onboarding-nota">
            Tus datos se cifran en tu dispositivo con una contraseña que solo tú conoces.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="onboarding-otras">
            <button
              type="button"
              className="auth-link"
              onClick={() => {
                setSinCuenta(true);
                // Ha dicho que sin cuenta: no se le vuelve a ofrecer nada más terminar.
                marcarAvisoCuentaVisto();
              }}
            >
              Usar sin cuenta en este dispositivo
            </button>
            <span className="onboarding-demos">
              <a href="?demo=negocio#/inicio">Probar Personal</a>
              <a href="?demo=negocio#/negocio">Probar Negocio</a>
            </span>
          </div>
        </div>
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
        titulo={conCuentaNube ? 'Tu cuenta está lista' : '¿Cómo te llamas?'}
        texto={
          conCuentaNube
            ? 'Ahora cuéntanos un poco de ti para preparar tu Neto. Son cuatro preguntas.'
            : 'Te haremos cuatro preguntas para preparar Neto a tu medida. Todo se guarda en este dispositivo.'
        }
        accion="Continuar"
        deshabilitada={!nombre.trim()}
        onSubmit={siguiente}
      >
        <div className="field">
          <label className="field-label" htmlFor="ob-nombre">
            {conCuentaNube ? '¿Cómo quieres que te llamemos?' : 'Tu nombre'}
          </label>
          <input
            id="ob-nombre"
            className="input input-lg"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            maxLength={40}
            placeholder="Tu nombre"
          />
        </div>
      </PasoAlta>
    );
  else if (paso === 'usos')
    contenido = (
      <PasoAlta
        titulo={`${nombre.trim() ? `${nombre.trim()}, ¿p` : '¿P'}ara qué quieres usar Neto?`}
        texto="Elige todo lo que quieras. Así sabremos qué enseñarte primero."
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
        texto="Si eres autónomo, Neto separa lo personal del negocio y te ayuda con facturas e impuestos."
        atras={anterior}
        accion="Continuar"
        deshabilitada={autonomo === null}
        onSubmit={siguiente}
      >
        <div className="alta-opciones alta-opciones-dos" role="radiogroup" aria-label="Trabajas por tu cuenta">
          <Opcion
            icono="negocio"
            titulo="Sí, soy autónomo"
            desc="Finanzas personales y modo negocio"
            elegida={autonomo === true}
            onClick={() => setAutonomo(true)}
          />
          <Opcion
            icono="personal"
            titulo="No, solo lo personal"
            desc="Cuentas, gastos y ahorro"
            elegida={autonomo === false}
            onClick={() => setAutonomo(false)}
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
        accion="Continuar"
        deshabilitada={prioridad === null}
        onSubmit={siguiente}
      >
        <div className="alta-opciones" role="radiogroup" aria-label="Lo que más te importa">
          {config.alta.prioridades.map((p) => (
            <Opcion
              key={p.id}
              icono={p.icono}
              titulo={p.titulo}
              desc={p.desc}
              elegida={prioridad === p.id}
              onClick={() => setPrioridad(p.id)}
            />
          ))}
        </div>
      </PasoAlta>
    );
  else if (paso === 'cuenta')
    contenido = (
      <PasoAlta
        titulo="Tu primera cuenta"
        texto="Empieza por la cuenta que más usas. Luego podrás añadir el resto: ahorro, efectivo…"
        atras={anterior}
        accion="Continuar"
        secundaria={{ texto: 'Ahora no', onClick: () => pasarDeCuenta(false) }}
        onSubmit={() => pasarDeCuenta(true)}
      >
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="ob-cuenta">
              Nombre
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
          <div className="field">
            <label className="field-label" htmlFor="ob-saldo">
              ¿Cuánto tienes hoy?
            </label>
            <AmountInput
              id="ob-saldo"
              texto={saldo.texto}
              onChange={(t) => {
                saldo.setTexto(t);
                setError(null);
              }}
              permitirNegativo
              autoFocus
            />
          </div>
          {errorVisible}
        </div>
      </PasoAlta>
    );
  else if (paso === 'presupuesto')
    contenido = (
      <PasoAlta
        titulo="Tu presupuesto en un minuto"
        texto="Dinos cuánto ingresas al mes y Neto repartirá un límite para cada categoría. Podrás cambiarlo cuando quieras en Presupuestos."
        atras={anterior}
        accion="Continuar"
        secundaria={{ texto: 'Ahora no', onClick: () => pasarDePresupuesto(false) }}
        onSubmit={() => pasarDePresupuesto(true)}
      >
        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="ob-ingreso">
              ¿Cuánto ingresas al mes?
            </label>
            <AmountInput
              id="ob-ingreso"
              texto={ingreso.texto}
              onChange={(t) => {
                ingreso.setTexto(t);
                setError(null);
              }}
              autoFocus
            />
            <span className="field-hint">Tu nómina u otros ingresos habituales, ya sin impuestos.</span>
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
        <details className="biz-note" open={usos.includes('ahorro') || prioridad === 'ahorrar'}>
          <summary>Primera meta de ahorro · opcional</summary>
          <label className="field">
            Nombre
            <input className="input" maxLength={70} value={objetivo} onChange={(e) => nombrar(e.target.value)} />
          </label>
          <label className="field">
            Objetivo
            <AmountInput id="ob-meta" texto={cantidad.texto} onChange={cantidad.setTexto} />
          </label>
        </details>
      </PasoAlta>
    );
  else {
    // Vista previa de cómo quedará Inicio con lo que se ha contado.
    const widgets = ordenWidgets(perfil);
    const acceso = accesoRapido(perfil);
    contenido = (
      <PasoAlta
        titulo={`Tu Neto está listo${nombre.trim() ? `, ${nombre.trim()}` : ''}`}
        texto={
          autonomo
            ? 'Hemos preparado tu Inicio y tu espacio de negocio. Añade tus datos fiscales y tu logotipo en Facturas.'
            : 'Así quedará tu Inicio. Puedes cambiarlo cuando quieras en Ajustes.'
        }
        atras={anterior}
        accion={creando ? 'Preparando…' : autonomo ? 'Entrar en Neto' : 'Empezar'}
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
          <li>
            <Icon name="check" size={16} />
            <span>
              Lo primero que verás: <b>{WIDGET_TEXTO[widgets[0]].toLowerCase()}</b>
            </span>
          </li>
          <li>
            <Icon name="check" size={16} />
            <span>
              Acceso directo a <b>{acceso.texto}</b>
            </span>
          </li>
          {conCuenta && cuenta.trim() && (
            <li>
              <Icon name="check" size={16} />
              <span>
                Tu cuenta <b>{cuenta.trim()}</b>
              </span>
            </li>
          )}
          {conPasoPresupuesto && conPresupuesto && (
            <li>
              <Icon name="check" size={16} />
              <span>
                Presupuesto repartido de <b>{formatMoney(ingreso.cents ?? 0)}</b> al mes
              </span>
            </li>
          )}
          {autonomo && (
            <li>
              <Icon name="check" size={16} />
              <span>Modo negocio con facturas, gastos e impuestos</span>
            </li>
          )}
        </ul>
        {errorVisible}
      </PasoAlta>
    );
  }

  return (
    <div className="onboarding">
      <div className="card onboarding-card alta">
        <div
          className="alta-progreso"
          role="progressbar"
          aria-label="Progreso"
          aria-valuemin={1}
          aria-valuemax={orden.length}
          aria-valuenow={indice + 1}
        >
          <span style={{ width: `${((indice + 1) / orden.length) * 100}%` }} />
        </div>
        <div className="alta-contenido" key={paso}>
          {contenido}
        </div>
      </div>
    </div>
  );
}
