import { useDeslizarAtras } from '../ui/atras';
import { db } from '../db/db';
import { CuentaAjustes } from '../ui/CuentaAjustes';
import { etiquetaSuscripcion, SuscripcionAjustes } from '../ui/SuscripcionAjustes';
import { useSuscripcion } from '../ui/useSuscripcion';
import { nubeDisponible } from '../lib/nube';
import { newId } from '../lib/id';
import { iniciarGuia } from '../ui/Guia';
import { useEspacio } from '../ui/Espacio';
const revision = db.name + '.revision';
import { COLORES_UX, colorCategoriaSugerido } from '../lib/colors';
import { ColorPicker } from '../ui/ColorPicker';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { abrirPagina } from '../lib/compras';
import { Seguridad } from '../ui/Seguridad';
import { cifrar, descifrar, esCifrada } from '../lib/seguridad';
import { useAjustes, useCategorias, useMovimientos } from '../db/hooks';
import { simboloDe } from '../lib/money';
import { actualizarCategoria, borrarCategoria, borrarTodo, crearCategoria, guardarAjustes } from '../db/repo';
import type { Categoria, TipoCategoria } from '../db/types';
import { crearCopia, nombreArchivoCopia, restaurarCopia, resumenCopia, validarCopia } from '../lib/backup';
import { guardarArchivo } from '../lib/platform';
import { PageHeader } from '../layout/Shell';
import { ir } from '../router';
import { Icon, type IconName } from '../ui/Icon';
import { useCuenta } from '../ui/useCuenta';
import { CategoryIcon } from '../ui/CategoryIcon';
import { SubcategoriasAjustes } from '../ui/SubcategoriasAjustes';
import { CATALOGO_ICONOS, iconoCategoria } from '../lib/iconos';
import { useConfirm, useToast } from '../ui/Modal';
import { AvisosAjustes, useEstadoAvisos } from '../ui/AvisosAjustes';
import { Switch } from '../ui/Switch';
import { PerfilNegocioCard } from '../ui/PerfilNegocioCard';
import { FondoAjustes } from '../ui/FondoAjustes';
import { useEsMovil } from '../ui/hoja';
import { Segmented } from '../ui/Segmented';
import { PerfilInicioCard } from '../ui/PerfilInicioCard';
import { FotoPerfil, IdentidadNegocio } from '../ui/IdentidadAjustes';
import { Avatar, useIdentidad } from '../ui/Identidad';

const COLORES = [...config.paleta, config.colorOtros];

function FilaCategoria({
  c,
  usos,
  usosSub,
  onBorrar,
}: {
  c: Categoria;
  usos: number;
  usosSub: Map<string, number>;
  onBorrar: () => void;
}) {
  const [nombre, setNombre] = useState(c.nombre);
  const [abierta, setAbierta] = useState(false);
  const guardarNombre = () => {
    const n = nombre.trim();
    if (n && n !== c.nombre) void actualizarCategoria(c.id, { nombre: n });
    else setNombre(c.nombre);
  };
  return (
    <div>
      <div className="cat-row">
        <button
          className="cat-icon-btn"
          onClick={() => setAbierta(!abierta)}
          aria-expanded={abierta}
          aria-label={`Cambiar icono y color de ${c.nombre}`}
          title="Cambiar icono y color"
        >
          <CategoryIcon icono={iconoCategoria(c)} color={colorCategoria(c.color)} size={36} />
        </button>
        <input
          className="input"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={guardarNombre}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label="Nombre de la categoría"
          maxLength={40}
        />
        <span className="faint cat-uses">{usos} mov.</span>
        <button className="btn btn-ghost btn-icon" onClick={onBorrar} aria-label={`Borrar ${c.nombre}`}>
          <Icon name="papelera" size={18} />
        </button>
      </div>
      <SubcategoriasAjustes c={c} usos={usosSub} />
      {abierta && (
        <div className="swatches" style={{ padding: '4px 0 10px 36px' }}>
          <ColorPicker
            etiqueta={`Color de ${c.nombre}`}
            valor={colorCategoria(c.color)}
            onChange={(color) => {
              void actualizarCategoria(c.id, { color });
            }}
            restablecer={() => {
              void actualizarCategoria(c.id, { color: colorCategoriaSugerido(c.nombre) });
            }}
            textoRestablecer="Color sugerido"
          />
          {COLORES.map((col) => (
            <button
              key={col}
              className="swatch"
              style={{ background: col }}
              aria-pressed={col === colorCategoria(c.color)}
              aria-label={`Color ${col}`}
              onClick={() => {
                void actualizarCategoria(c.id, { color: col });
                setAbierta(false);
              }}
            />
          ))}
        </div>
      )}
      {abierta && (
        <div className="icon-picker" role="group" aria-label={`Icono de ${c.nombre}`}>
          <button
            type="button"
            className="icon-choice icon-choice-auto"
            aria-pressed={!c.icono}
            onClick={() => void actualizarCategoria(c.id, { icono: null })}
            title="Elegir según el nombre"
          >
            Automático
          </button>
          {CATALOGO_ICONOS.flatMap((g) => g.iconos).map((i) => (
            <button
              key={i.id}
              type="button"
              className="icon-choice"
              aria-pressed={c.icono === i.id}
              aria-label={i.etiqueta}
              title={i.etiqueta}
              onClick={() => void actualizarCategoria(c.id, { icono: i.id })}
            >
              <Icon name={i.id} size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function BloqueCategorias({
  tipo,
  categorias,
  usos,
}: {
  tipo: TipoCategoria;
  categorias: Categoria[];
  usos: Map<string, number>;
}) {
  const confirmar = useConfirm();
  const avisar = useToast();
  const [nueva, setNueva] = useState('');
  const lista = categorias.filter((c) => c.tipo === tipo);
  const destino = config.categoriaPorDefecto[tipo];

  const borrar = async (c: Categoria) => {
    if (lista.length <= 1) return avisar('Tiene que quedar al menos una categoría.');
    const n = usos.get(c.id) ?? 0;
    const ok = await confirmar({
      titulo: `Borrar «${c.nombre}»`,
      mensaje:
        (n > 0
          ? `${n === 1 ? 'Su movimiento pasará' : `Sus ${n} movimientos pasarán`} a «${c.nombre === destino ? lista.find((x) => x.id !== c.id)?.nombre : destino}».`
          : 'No tiene movimientos.') +
        ' Si tiene presupuestos, sus límites también se trasladarán a la categoría de destino y se sumarán a los que ya existan en cada mes.',
      confirmar: 'Borrar',
      peligro: true,
    });
    if (ok) {
      try {
        await borrarCategoria(c.id);
      } catch (error) {
        avisar(error instanceof Error ? error.message : 'No se pudo borrar la categoría.');
      }
    }
  };

  const anadir = async () => {
    const n = nueva.trim();
    if (!n) return;
    if (lista.some((c) => c.nombre.toLowerCase() === n.toLowerCase()))
      return avisar('Ya existe una categoría con ese nombre.');
    const color = COLORES.find((col) => !lista.some((c) => colorCategoria(c.color) === col)) ?? config.colorOtros;
    await crearCategoria(n, tipo, color);
    setNueva('');
  };

  return (
    <div>
      <h3 className="field-label" style={{ marginBottom: 6 }}>
        {tipo === 'gasto' ? 'Gastos' : 'Ingresos'}
      </h3>
      {lista.map((c) => (
        <FilaCategoria key={c.id} c={c} usos={usos.get(c.id) ?? 0} usosSub={usos} onBorrar={() => void borrar(c)} />
      ))}
      <form
        className="cat-row"
        onSubmit={(e) => {
          e.preventDefault();
          void anadir();
        }}
      >
        <span style={{ width: 26 }} />
        <input
          className="input"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          placeholder="Nueva categoría"
          maxLength={40}
        />
        <button className="btn btn-secondary btn-sm" type="submit" disabled={!nueva.trim()}>
          Añadir
        </button>
      </form>
    </div>
  );
}

type Seccion =
  | 'perfil'
  | 'suscripcion'
  | 'negocio'
  | 'inicio'
  | 'avisos'
  | 'fondo'
  | 'apariencia'
  | 'categorias'
  | 'seguridad'
  | 'copia'
  | 'datos';
const SECCIONES: Seccion[] = [
  'perfil',
  'suscripcion',
  'negocio',
  'inicio',
  'avisos',
  'fondo',
  'apariencia',
  'categorias',
  'seguridad',
  'copia',
  'datos',
];

function leerSeccion(): Seccion | null {
  const s = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('s') as Seccion | null;
  return s && SECCIONES.includes(s) ? s : null;
}

/** La sección abierta va en la dirección (#/ajustes?s=…), así el gesto de volver del móvil funciona. */
function useSeccion() {
  const [seccion, setSeccion] = useState(leerSeccion);
  useEffect(() => {
    const on = () => setSeccion(leerSeccion());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    document.querySelector('.main')?.scrollTo(0, 0);
  }, [seccion]);
  return seccion;
}

let desdeLista = false;
function abrir(s: Seccion) {
  desdeLista = true;
  window.location.hash = `#/ajustes?s=${s}`;
}
function volver() {
  if (desdeLista) {
    desdeLista = false;
    window.history.back();
  } else ir('ajustes');
}

/** Grupo de filas como los de los ajustes del iPhone: título pequeño, filas juntas y una nota debajo. */
function Grupo({ titulo, pie, children }: { titulo?: string; pie?: string; children: ReactNode }) {
  return (
    <section className="lista-grupo">
      {titulo && <h2 className="lista-grupo-titulo">{titulo}</h2>}
      <div className="lista">{children}</div>
      {pie && <p className="lista-pie">{pie}</p>}
    </section>
  );
}

function Fila({
  icono,
  titulo,
  valor,
  onClick,
  children,
}: {
  icono: IconName;
  titulo: string;
  valor?: string;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const contenido = (
    <>
      <span className="lista-icono" aria-hidden="true">
        <Icon name={icono} size={17} />
      </span>
      <span className="lista-texto">{titulo}</span>
      {valor && <span className="lista-valor">{valor}</span>}
      {children}
      {onClick && (
        <span className="lista-flecha" aria-hidden="true">
          <Icon name="derecha" size={16} />
        </span>
      )}
    </>
  );
  return onClick ? (
    <button type="button" className="lista-fila" onClick={onClick}>
      {contenido}
    </button>
  ) : (
    <div className="lista-fila">{contenido}</div>
  );
}

export function Ajustes() {
  const espacio = useEspacio();
  const seccion = useSeccion();
  const esMovil = useEsMovil();
  // En una subpágina, deslizar desde el borde izquierdo vuelve a la lista de Ajustes.
  useDeslizarAtras(volver, !!seccion);
  const cuenta = useCuenta();
  const suscripcion = useSuscripcion();
  // La demo no tiene cuenta ni suscripción.
  const conSuscripcion = nubeDisponible && !!cuenta.userId;
  const yo = useIdentidad('personal');
  const ajustes = useAjustes();
  const estadoAvisos = useEstadoAvisos(ajustes);
  const categorias = useCategorias();
  const movimientos = useMovimientos();
  const confirmar = useConfirm();
  const avisar = useToast();
  const [clave, escribir] = useState(''),
    [segunda, repetir] = useState('');
  const archivo = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState<string | null>(null);

  const usos = new Map<string, number>();
  for (const m of movimientos)
    for (const id of new Set(m.reparto?.map((p) => p.categoriaId) ?? (m.categoriaId ? [m.categoriaId] : [])))
      usos.set(id, (usos.get(id) ?? 0) + 1);
  // Y por subcategoría, con la clave «categoría|subcategoría».
  for (const m of movimientos)
    if (m.categoriaId && m.subcategoriaId && !m.reparto?.length) {
      const clave = `${m.categoriaId}|${m.subcategoriaId}`;
      usos.set(clave, (usos.get(clave) ?? 0) + 1);
    }

  if (!ajustes) return null;

  const cambiarAutonomo = async (v: boolean) => {
    if (!v) {
      const ok = await confirmar({
        titulo: 'Desactivar el modo autónomo',
        mensaje:
          'Dejarás de ver Facturas, Gastos e Impuestos. No se borra nada: si lo vuelves a activar, todo seguirá ahí.',
        confirmar: 'Desactivar',
      });
      if (!ok) return;
    }
    await guardarAjustes({ autonomo: v });
    avisar(v ? 'Modo autónomo activado' : 'Modo autónomo desactivado');
  };

  const exportar = async () => {
    try {
      if (clave && (clave.length < 12 || segunda !== clave))
        return avisar('Usa al menos 12 caracteres y repite la misma contraseña.');
      const copia = { ...(await crearCopia()), revision: newId(), anterior: localStorage.getItem(revision) };
      const ok = await guardarArchivo(
        nombreArchivoCopia(),
        JSON.stringify(clave ? await cifrar(copia, clave) : copia, null, 2),
        {
          descripcion: 'Copia de Neto',
          extension: 'json',
          tipoMime: 'application/json',
        },
      );
      if (ok) {
        localStorage.setItem(revision, copia.revision);
        await guardarAjustes({ ultimaCopiaEn: copia.exportadaEn });
        escribir('');
        repetir('');
        avisar('Copia de seguridad guardada');
      }
    } catch (e) {
      avisar(`No se pudo guardar la copia: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const restaurar = async (f: File) => {
    let json: unknown;
    try {
      json = JSON.parse(await f.text());
    } catch {
      return avisar('El archivo no se puede leer. ¿Es una copia de Neto?');
    }
    if (esCifrada(json)) {
      if (!clave) return avisar('Escribe la contraseña y vuelve a elegir la copia.');
      try {
        json = await descifrar(json, clave);
        escribir('');
        repetir('');
      } catch {
        return avisar('Contraseña incorrecta o copia dañada.');
      }
    }
    const r = validarCopia(json);
    if (!r.ok) {
      await confirmar({ titulo: 'No se puede restaurar', mensaje: r.error, confirmar: 'Entendido' });
      return;
    }
    const local = localStorage.getItem(revision);
    const meta = json as { revision?: string; anterior?: string };
    const distinta = local && meta.revision && meta.revision !== local && meta.anterior !== local;
    const fecha = r.copia.exportadaEn
      ? new Date(r.copia.exportadaEn).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })
      : 'fecha desconocida';
    const ok = await confirmar({
      titulo: 'Restaurar copia',
      mensaje: (
        <>
          {distinta && (
            <p>Esta copia no continúa la última versión de este dispositivo. Los cambios no se combinarán.</p>
          )}
          Copia del {fecha} con {resumenCopia(r.copia)}.<br />
          <br />
          <strong>Se sustituirán todos los datos actuales.</strong> Si quieres conservarlos, haz antes una copia.
        </>
      ),
      confirmar: 'Restaurar',
      peligro: true,
    });
    if (!ok) return;
    await restaurarCopia(r.copia);
    if (typeof meta.revision === 'string' && meta.revision.length === 36) localStorage.setItem(revision, meta.revision);
    else localStorage.removeItem(revision);
    if (Number.isFinite(Date.parse(r.copia.exportadaEn))) await guardarAjustes({ ultimaCopiaEn: r.copia.exportadaEn });
    avisar('Copia restaurada');
  };

  const borrar = async () => {
    const ok = await confirmar({
      titulo: 'Borrar todos los datos',
      mensaje:
        'Se borrarán tus cuentas, movimientos y ajustes de tu cuenta, también en tus otros dispositivos. No se puede deshacer. Si tienes dudas, haz antes una copia de seguridad.',
      confirmar: 'Borrar todo',
      peligro: true,
    });
    if (!ok) return;
    await borrarTodo();
    ir('inicio');
  };

  const pinActivo = !!localStorage.getItem('neto.pin.' + db.name);
  const prioridad = config.alta.prioridades.find((p) => p.id === ajustes.perfil?.prioridad);
  const TEMAS = { claro: 'Claro', oscuro: 'Oscuro', sistema: 'Automático' } as const;

  if (seccion) {
    const titulos: Record<Seccion, string> = {
      perfil: 'Tu perfil',
      suscripcion: 'Suscripción',
      negocio: 'Tu negocio',
      inicio: 'Tu Inicio',
      avisos: 'Notificaciones',
      fondo: 'Fondo y modo oscuro',
      apariencia: 'Apariencia y colores',
      categorias: 'Categorías',
      seguridad: 'Seguridad y recuperación',
      copia: 'Copia de seguridad',
      datos: 'Borrar datos',
    };
    return (
      <>
        <header className="page-header ajustes-cabecera">
          <button type="button" className="ajustes-volver" onClick={volver}>
            <Icon name="izquierda" size={20} />
            Ajustes
          </button>
          <h1 className="page-title">{titulos[seccion]}</h1>
        </header>
        <div className="stack ajustes-sub">
          {seccion === 'perfil' && (
            <>
              <section className="card">
                <FotoPerfil />
                <div className="field" style={{ maxWidth: 360, marginTop: 18 }}>
                  <label className="field-label" htmlFor="aj-nombre">
                    Tu nombre
                  </label>
                  <input
                    id="aj-nombre"
                    className="input"
                    value={nombre ?? ajustes.nombre}
                    maxLength={40}
                    onChange={(e) => setNombre(e.target.value)}
                    onBlur={() => {
                      if (nombre !== null) {
                        void guardarAjustes({ nombre: nombre.trim() });
                        setNombre(null);
                      }
                    }}
                  />
                  <span className="field-hint">Para saludarte en Inicio.</span>
                </div>
              </section>

              <CuentaAjustes />
            </>
          )}
          {seccion === 'suscripcion' && <SuscripcionAjustes />}
          {seccion === 'negocio' && (
            <>
              <IdentidadNegocio />
              <PerfilNegocioCard perfil={ajustes.negocio} />
            </>
          )}
          {seccion === 'inicio' && <PerfilInicioCard perfil={ajustes.perfil} ordenResumen={ajustes.ordenResumen} />}
          {seccion === 'avisos' && <AvisosAjustes ajustes={ajustes} />}
          {seccion === 'fondo' && <FondoAjustes ajustes={ajustes} />}
          {seccion === 'seguridad' && <Seguridad />}
          {seccion === 'apariencia' && (
            <>
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Apariencia y colores</h2>
                </div>
                <p className="muted">
                  Colores para entender los datos: ingresos en verde, gastos en rojo y categorías diferenciadas.
                  Personaliza lo que quieras; cada elección se guarda en este navegador y en tus copias de seguridad.
                </p>
                <div className="stack">
                  <ColorPicker
                    etiqueta="Color de destaque"
                    valor={ajustes.colorAcento ?? '#444444'}
                    onChange={(colorAcento) => {
                      void guardarAjustes({ colorAcento });
                    }}
                    restablecer={() => {
                      void guardarAjustes({ colorAcento: null });
                    }}
                    textoRestablecer="Sin destaque de color"
                  />
                  <ColorPicker
                    etiqueta="Gráfico de ingresos"
                    valor={ajustes.colorIngresos ?? COLORES_UX.ingreso}
                    onChange={(colorIngresos) => {
                      void guardarAjustes({ colorIngresos });
                    }}
                    restablecer={() => {
                      void guardarAjustes({ colorIngresos: null });
                    }}
                  />
                  <ColorPicker
                    etiqueta="Gráfico de gastos"
                    valor={ajustes.colorGastos ?? COLORES_UX.gasto}
                    onChange={(colorGastos) => {
                      void guardarAjustes({ colorGastos });
                    }}
                    restablecer={() => {
                      void guardarAjustes({ colorGastos: null });
                    }}
                  />
                  <ColorPicker
                    etiqueta="Gráfico de inversiones"
                    valor={ajustes.colorInversiones ?? COLORES_UX.inversion}
                    onChange={(colorInversiones) => {
                      void guardarAjustes({ colorInversiones });
                    }}
                    restablecer={() => {
                      void guardarAjustes({ colorInversiones: null });
                    }}
                  />
                </div>
                <p className="field-hint">
                  El destaque se aplica a la navegación, tarjetas y controles. Los colores claros se oscurecen en textos
                  y trazos para conservar el contraste. Los presupuestos se personalizan al crearlos o editarlos.
                </p>
              </section>
            </>
          )}
          {seccion === 'categorias' && (
            <>
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Categorías</h2>
                </div>
                <div className="grid grid-2" style={{ gap: 32 }}>
                  <BloqueCategorias tipo="gasto" categorias={categorias} usos={usos} />
                  <BloqueCategorias tipo="ingreso" categorias={categorias} usos={usos} />
                </div>
              </section>
            </>
          )}
          {seccion === 'copia' && (
            <>
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Copia de seguridad</h2>
                </div>
                <p className="muted" style={{ margin: '0 0 18px', maxWidth: 620 }}>
                  Tus datos se guardan cifrados en tu cuenta. Si quieres, guarda además una copia en un archivo (por
                  ejemplo, en un disco externo).
                </p>
                <div className="biz-stack">
                  <label className="field">
                    Contraseña de la copia · opcional
                    <input
                      className="input"
                      type="password"
                      autoComplete="new-password"
                      value={clave}
                      onChange={(e) => escribir(e.target.value)}
                    />
                  </label>
                  {clave && (
                    <label className="field">
                      Repetir para guardar
                      <input
                        className="input"
                        type="password"
                        autoComplete="new-password"
                        value={segunda}
                        onChange={(e) => repetir(e.target.value)}
                      />
                    </label>
                  )}
                  <small>
                    Para cifrar usa 12 caracteres o más. Para restaurar, escribe la contraseña antes de elegir el
                    archivo. No se puede recuperar.
                  </small>
                </div>
                <p className="backup-last">
                  Última copia:{' '}
                  {ajustes.ultimaCopiaEn
                    ? new Date(ajustes.ultimaCopiaEn).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })
                    : 'Todavía no has guardado una copia'}
                </p>
                <div className="page-actions">
                  <button className="btn btn-primary" onClick={() => void exportar()}>
                    <Icon name="descargar" size={16} stroke={2} />
                    {clave ? 'Guardar copia cifrada' : 'Guardar copia sin cifrar'}
                  </button>
                  <button className="btn btn-secondary" onClick={() => archivo.current?.click()}>
                    <Icon name="subir" size={16} stroke={2} />
                    Restaurar copia
                  </button>
                  <input
                    ref={archivo}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void restaurar(f);
                    }}
                  />
                </div>
              </section>
            </>
          )}
          {seccion === 'datos' && (
            <>
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Datos</h2>
                </div>
                <div className="stack" style={{ gap: 18 }}>
                  <div className="setting-row">
                    <div className="setting-text">
                      <div className="setting-title">Borrar todos los datos</div>
                      <div className="setting-desc">Deja Neto como recién instalada.</div>
                    </div>
                    <button className="btn btn-danger" onClick={() => void borrar()}>
                      Borrar todo
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </>
    );
  }

  const grupos = (
    <>
      <Grupo
        titulo="General"
        pie="El modo autónomo añade un espacio Negocio, separado del personal, con sus cuentas, facturas, gastos e impuestos. No se borra nada al desactivarlo."
      >
        <Fila icono="negocio" titulo="Modo autónomo">
          <Switch activo={ajustes.autonomo} onChange={(v) => void cambiarAutonomo(v)} etiqueta="Modo autónomo" />
        </Fila>
        {conSuscripcion && (
          <Fila
            icono="escudo"
            titulo="Suscripción"
            valor={etiquetaSuscripcion(suscripcion)}
            onClick={() => abrir('suscripcion')}
          />
        )}
        <Fila icono="inicio" titulo="Tu Inicio" valor={prioridad?.titulo} onClick={() => abrir('inicio')} />
        <Fila icono="avisos" titulo="Notificaciones" valor={estadoAvisos} onClick={() => abrir('avisos')} />
        <label className="lista-fila">
          <span className="lista-icono" aria-hidden="true">
            <Icon name="efectivo" size={17} />
          </span>
          <span className="lista-texto">Moneda</span>
          <select
            className="lista-select"
            aria-label="Moneda"
            value={ajustes.moneda ?? 'EUR'}
            onChange={(e) => void guardarAjustes({ moneda: e.target.value })}
          >
            {config.fiscal.monedas.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.nombre} ({simboloDe(m.codigo)})
              </option>
            ))}
          </select>
        </label>
      </Grupo>

      <Grupo titulo="Apariencia">
        <Fila icono="montana" titulo="Fondo" valor={TEMAS[ajustes.tema ?? 'sistema']} onClick={() => abrir('fondo')} />
        <Fila icono="diseno" titulo="Colores" onClick={() => abrir('apariencia')} />
        <Fila
          icono="presupuestos"
          titulo="Categorías"
          valor={String(categorias.length)}
          onClick={() => abrir('categorias')}
        />
      </Grupo>

      <Grupo titulo="Privacidad y datos">
        <Fila
          icono="escudo"
          titulo="Seguridad"
          valor={pinActivo ? 'PIN activado' : undefined}
          onClick={() => abrir('seguridad')}
        />
        <Fila
          icono="descargar"
          titulo="Copia de seguridad"
          valor={
            ajustes.ultimaCopiaEn
              ? new Date(ajustes.ultimaCopiaEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
              : 'Nunca'
          }
          onClick={() => abrir('copia')}
        />
        <Fila icono="papelera" titulo="Borrar datos" onClick={() => abrir('datos')} />
      </Grupo>

      <Grupo titulo="Ayuda">
        <Fila icono="check" titulo="Ver la guía de Neto" onClick={() => iniciarGuia(espacio)} />
        <Fila icono="contactos" titulo="Ayuda y soporte" onClick={() => void abrirPagina(config.suscripcion.soporte)} />
        <Fila
          icono="escudo"
          titulo="Política de privacidad"
          onClick={() => void abrirPagina(config.suscripcion.privacidad)}
        />
      </Grupo>
    </>
  );
  const copia = ajustes.ultimaCopiaEn
    ? new Date(ajustes.ultimaCopiaEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
    : 'Nunca';

  const cimaEstado = (
    <>
      <section className="cuentas-cima ajustes-cima" aria-label="Tu perfil">
        <button type="button" className="ajustes-perfil" onClick={() => abrir('perfil')}>
          <Avatar foto={yo.foto} nombre={yo.nombre} size={64} />
          <span className="ajustes-perfil-texto">
            <b>{ajustes.nombre.trim() || 'Tu nombre'}</b>
            <small>{cuenta.email ?? 'Tu cuenta'}</small>
          </span>
          <span className="ajustes-perfil-editar">Editar</span>
        </button>
        {ajustes.autonomo && (
          <button type="button" className="ajustes-negocio" onClick={() => abrir('negocio')}>
            <Icon name="negocio" size={15} />
            Ajustes del negocio
            <Icon name="derecha" size={14} />
          </button>
        )}
        <div className="ajustes-tema">
          <Segmented
            opciones={
              [
                { valor: 'claro', texto: 'Claro' },
                { valor: 'oscuro', texto: 'Oscuro' },
                { valor: 'sistema', texto: 'Automático' },
              ] as const
            }
            valor={ajustes.tema ?? 'sistema'}
            onChange={(tema) => void guardarAjustes({ tema })}
            block
            etiqueta="Apariencia"
          />
        </div>
      </section>
      <section className="cuentas-mes ajustes-estado" aria-label="Estado">
        <button type="button" onClick={() => abrir('copia')}>
          <span>Última copia</span>
          <b>{copia}</b>
        </button>
        <button type="button" onClick={() => abrir('seguridad')}>
          <span>Bloqueo</span>
          <b>{pinActivo ? 'Activado' : 'Sin bloqueo'}</b>
        </button>
      </section>
    </>
  );
  const hoja = (
    <section className="cuentas-hoja ajustes-hoja">
      <div className="ajustes-lista">{grupos}</div>
    </section>
  );

  if (esMovil)
    return (
      <>
        <PageHeader titulo="Ajustes" />
        {cimaEstado}
        {hoja}
      </>
    );
  // En el ordenador, tu perfil, el tema y el estado a la izquierda; los grupos de ajustes a la derecha.
  return (
    <>
      <PageHeader titulo="Ajustes" />
      <div className="cuentas-escena ajustes-escena">
        <div className="cuentas-lado">{cimaEstado}</div>
        <div className="cuentas-cuerpo">{hoja}</div>
      </div>
    </>
  );
}
