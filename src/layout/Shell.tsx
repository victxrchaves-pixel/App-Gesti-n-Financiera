import { Guia } from '../ui/Guia';
import { Buscar } from '../ui/Buscar';
import { Atajos } from '../ui/Atajos';
import { useRef, type ReactNode } from 'react';
import { useAjustes } from '../db/hooks';
import { esEscritorio, esMac } from '../lib/platform';
import { ir, useRuta, type Ruta } from '../router';
import { rutaAlCambiar, type Espacio } from '../lib/espacio';
import { Icon } from '../ui/Icon';
import { useHoja } from '../ui/hoja';
import { BarraTitulo } from './BarraTitulo';
import { Avatar, useIdentidad } from '../ui/Identidad';
import { ordenarMenu } from '../lib/personalizar';

type Seccion = { ruta: Ruta; texto: string };

/** Menú de cada espacio. Personal y Negocio no comparten pantallas (salvo Ajustes). */
const MENU: Record<Espacio, Seccion[]> = {
  personal: [
    { ruta: 'inicio', texto: 'Inicio' },
    { ruta: 'movimientos', texto: 'Movimientos' },
    { ruta: 'presupuestos', texto: 'Presupuestos' },
    { ruta: 'informes', texto: 'Informes' },
    { ruta: 'metas', texto: 'Metas' },
    { ruta: 'recurrentes', texto: 'Recurrentes' },
    { ruta: 'inversion', texto: 'Inversión' },
    { ruta: 'cuentas', texto: 'Cuentas' },
  ],
  negocio: [
    { ruta: 'negocio', texto: 'Inicio' },
    { ruta: 'facturas', texto: 'Facturas' },
    { ruta: 'contactos', texto: 'Contactos' },
    { ruta: 'agenda', texto: 'Calendario' },
    { ruta: 'gastos', texto: 'Gastos' },
    { ruta: 'negocio-informes', texto: 'Informes' },
    { ruta: 'impuestos', texto: 'Impuestos' },
    { ruta: 'negocio-movimientos', texto: 'Movimientos' },
    { ruta: 'suscripciones-negocio', texto: 'Suscripciones' },
    { ruta: 'negocio-cuentas', texto: 'Cuentas' },
  ],
};

/** En el móvil, cuatro accesos fijos abajo; el resto va en «Más». */
const DOCK: Record<Espacio, Seccion[]> = {
  personal: [
    { ruta: 'inicio', texto: 'Inicio' },
    { ruta: 'presupuestos', texto: 'Presupuestos' },
    { ruta: 'metas', texto: 'Metas' },
    { ruta: 'ajustes', texto: 'Ajustes' },
  ],
  negocio: [
    { ruta: 'negocio', texto: 'Inicio' },
    { ruta: 'facturas', texto: 'Facturas' },
    { ruta: 'negocio-movimientos', texto: 'Actividad' },
    { ruta: 'ajustes', texto: 'Ajustes' },
  ],
};

const activa = (e: Seccion, ruta: Ruta) => ruta === e.ruta || (e.ruta === 'recurrentes' && ruta === 'suscripciones');

/** Selector Personal / Negocio. Cambia de espacio llevando a la pantalla equivalente. */
function SelectorEspacio({ ruta, espacio, compacto = false }: { ruta: Ruta; espacio: Espacio; compacto?: boolean }) {
  const ajustes = useAjustes();
  // Un punto en «Negocio» mientras el negocio esté sin configurar.
  const pendiente = !!ajustes?.autonomo && !ajustes.negocio;
  const opciones: { valor: Espacio; texto: string }[] = [
    { valor: 'personal', texto: 'Personal' },
    { valor: 'negocio', texto: 'Negocio' },
  ];
  return (
    <div className={`space-switch${compacto ? ' is-compact' : ''}`} role="group" aria-label="Espacio">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={espacio === o.valor}
          onClick={() => espacio !== o.valor && ir(rutaAlCambiar(ruta, o.valor))}
        >
          <Icon name={o.valor} size={compacto ? 15 : 16} />
          <span>{o.texto}</span>
          {o.valor === 'negocio' && pendiente && (
            <i className="space-switch-punto" role="img" aria-label="Sin configurar" />
          )}
        </button>
      ))}
    </div>
  );
}

function Enlace({ ruta, texto, activa }: { ruta: Ruta; texto: string; activa: boolean }) {
  return (
    <a
      href={`#/${ruta}`}
      className={`nav-link${activa ? ' active' : ''}`}
      aria-current={activa ? 'page' : undefined}
      title={texto}
    >
      <Icon name={ruta} />
      <span>{texto}</span>
    </a>
  );
}

export function Shell({ ruta, espacio, children }: { ruta: Ruta; espacio: Espacio; children: ReactNode }) {
  const ajustes = useAjustes();
  const autonomo = ajustes?.autonomo ?? false;
  const menu = useRef<HTMLDialogElement>(null);
  const { cerrarAnimado: cerrarMenu } = useHoja(menu, () => menu.current?.close());
  const dock = DOCK[espacio].slice(0, 3);
  // Lo que se eligió en el alta va primero en el menú personal; lo demás sigue ahí, detrás.
  const menuEspacio = espacio === 'personal' ? ordenarMenu(MENU.personal, ajustes?.perfil) : MENU.negocio;
  const resto = [...menuEspacio, DOCK[espacio][3]].filter((e) => !dock.some((d) => d.ruta === e.ruta));
  const masActiva = !dock.some((d) => activa(d, ruta));
  return (
    <div className="shell" data-espacio={espacio}>
      <a
        className="skip-link"
        href="#contenido"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('contenido')?.focus();
        }}
      >
        Saltar al contenido
      </a>
      {esEscritorio() && esMac() && <div className="drag-strip" data-tauri-drag-region />}
      <nav className="sidebar" aria-label="Secciones">
        <Identidad espacio={espacio} size={32} className="brand" />
        {autonomo && <SelectorEspacio ruta={ruta} espacio={espacio} />}
        <Buscar menu={menuEspacio} negocio={espacio === 'negocio'} />
        {menuEspacio.map((e) => (
          <Enlace key={e.ruta} {...e} activa={activa(e, ruta)} />
        ))}
        <div className="sidebar-spacer" />
        <Enlace ruta="ajustes" texto="Ajustes" activa={ruta === 'ajustes'} />
      </nav>
      <main id="contenido" className={`main scene-${ruta}`} key={ruta} tabIndex={-1}>
        <div className="mobile-brand">
          <Identidad espacio={espacio} size={30} className="mobile-identidad" />
          {autonomo ? (
            <SelectorEspacio ruta={ruta} espacio={espacio} compacto />
          ) : (
            <span className="mobile-context">Tu dinero, en orden.</span>
          )}
        </div>
        <div className="page">
          <Guia key={ruta} ruta={ruta} />
          {children}
        </div>
      </main>
      <BarraTitulo ruta={ruta} />
      <nav className="mobile-dock" aria-label="Navegación principal">
        {dock.slice(0, 2).map((e) => (
          <Enlace key={e.ruta} {...e} activa={activa(e, ruta)} />
        ))}
        <Atajos negocio={espacio === 'negocio'} />
        <Enlace {...dock[2]} activa={activa(dock[2], ruta)} />
        <button
          type="button"
          className={`nav-link${masActiva ? ' active' : ''}`}
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          <Icon name="otra" />
          <span>Más</span>
        </button>
      </nav>
      <dialog
        ref={menu}
        className="mobile-menu"
        onCancel={(e) => {
          e.preventDefault();
          cerrarMenu();
        }}
        aria-labelledby="menu-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) cerrarMenu();
        }}
      >
        <div className="card-header">
          <h2 id="menu-title" className="card-title">
            {espacio === 'negocio' ? 'Más del negocio' : 'Explora Neto'}
          </h2>
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Cerrar menú" onClick={cerrarMenu}>
            <Icon name="cerrar" size={18} />
          </button>
        </div>
        <nav
          aria-label="Más secciones"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) cerrarMenu();
          }}
        >
          {resto.map((e) => (
            <Enlace key={e.ruta} {...e} activa={activa(e, ruta)} />
          ))}
        </nav>
      </dialog>
    </div>
  );
}

export function PageHeader({
  titulo,
  subtitulo,
  acciones,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  acciones?: ReactNode;
}) {
  const ruta = useRuta();
  return (
    <header className="page-header">
      <div className="page-heading">
        <span className="scene-identity" aria-hidden="true">
          <Icon name={ruta} size={25} />
        </span>
        <div className="page-heading-copy">
          <h1 className="page-title">{titulo}</h1>
          {subtitulo && <div className="page-subtitle">{subtitulo}</div>}
        </div>
      </div>
      {acciones && <div className="page-actions">{acciones}</div>}
    </header>
  );
}

/** Arriba a la izquierda: tu foto y tu nombre, o el logotipo y el nombre del negocio. Lleva a editarlos. */
function Identidad({ espacio, size, className }: { espacio: Espacio; size: number; className: string }) {
  const { nombre, foto, forma } = useIdentidad(espacio);
  return (
    <button
      type="button"
      className={`identidad ${className}`}
      title={espacio === 'negocio' ? 'Nombre y logotipo del negocio' : 'Tu perfil'}
      onClick={() => {
        window.location.hash = `#/ajustes?s=${espacio === 'negocio' ? 'negocio' : 'perfil'}`;
      }}
    >
      <span className="brand-mark">
        <Avatar foto={foto} nombre={nombre} forma={forma} size={size} />
      </span>
      <span className="identidad-nombre">{nombre}</span>
    </button>
  );
}
