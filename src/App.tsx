import { Arranque } from './ui/Carga';
import { esAppIOS } from './lib/platform';
import { Contactos } from './screens/Contactos';
import { Agenda } from './screens/Agenda';
import { demo } from './db/db';
import { Bloqueo } from './ui/Seguridad';
import { Informes } from './screens/Informes';
import { Recurrentes } from './screens/Recurrentes';
import { SavingsSync } from './ui/SavingsSync';
import { RecurringSync } from './ui/RecurringSync';
import { AvisosSync } from './ui/AvisosSync';
import { WidgetSync } from './ui/WidgetSync';
import { Metas } from './screens/Metas';
import { Theme } from './ui/Theme';
import { FondoApp } from './ui/FondoApp';
import { useAjustes } from './db/hooks';
import { Shell } from './layout/Shell';
import { esEscritorio, esMac } from './lib/platform';
import { ir, useRuta } from './router';
import { useEffect, useState } from 'react';
import { espacioDeRuta, RUTAS_NEGOCIO, type Espacio } from './lib/espacio';
import { EspacioContext, guardarEspacio, leerEspacioGuardado } from './ui/Espacio';
import { InicioNegocio } from './screens/InicioNegocio';
import { Suscripciones } from './screens/Suscripciones';
import { Inversiones } from './screens/Inversiones';
import { Presupuestos } from './screens/Presupuestos';
import { Ajustes } from './screens/Ajustes';
import { Cuentas } from './screens/Cuentas';
import { Inicio } from './screens/Inicio';
import { Movimientos } from './screens/Movimientos';
import { Onboarding } from './screens/Onboarding';
import { AltaNegocio } from './screens/AltaNegocio';
import { Facturas } from './screens/Facturas';
import { GastosNegocio } from './screens/GastosNegocio';
import { Impuestos } from './screens/Impuestos';
import { ConfirmProvider, ToastProvider } from './ui/Modal';
import { establecerMoneda, monedaDeRegion } from './lib/money';
import { cambiosActuales, cambiosDeCatalogo, establecerCambios } from './lib/cambio';
import { cargarCotizaciones } from './lib/quotes';
import { CuentaGlobal } from './ui/CuentaGlobal';
import { AvisoConexion, AvisoSuscripcion, PuertaCuenta } from './ui/PuertaCuenta';

if (esEscritorio() && esMac()) document.documentElement.classList.add('is-mac');

function Pantalla() {
  const ruta = useRuta();
  const ajustes = useAjustes();
  const [anterior, setAnterior] = useState<Espacio>(leerEspacioGuardado);
  // El espacio guardado al abrir Neto, antes de que la ruta inicial lo cambie.
  const [alAbrir] = useState<Espacio>(leerEspacioGuardado);
  const autonomo = ajustes?.autonomo ?? false;
  const espacio: Espacio = autonomo ? espacioDeRuta(ruta, anterior) : 'personal';

  // Cambios de divisa para las cuentas en otra moneda: los guardados valen al momento y se renuevan
  // con el catálogo de cotizaciones (BCE). Al llegar, se vuelve a pintar para que los totales cuadren.
  const [, setCambiosAl] = useState('');
  useEffect(() => {
    const control = new AbortController();
    cargarCotizaciones(control.signal)
      .then((q) => {
        const nuevos = cambiosDeCatalogo(q);
        if (!Object.keys(nuevos.actual).length || nuevos.fecha < cambiosActuales().fecha) return;
        establecerCambios(nuevos);
        setCambiosAl(nuevos.fecha);
      })
      .catch(() => undefined); // sin conexión: siguen los últimos guardados
    return () => control.abort();
  }, []);

  useEffect(() => {
    if (!ajustes || espacio === anterior) return;
    setAnterior(espacio);
    guardarEspacio(espacio);
  }, [ajustes, espacio, anterior]);

  // Al abrir Neto sin ruta, vuelve al espacio en el que estabas.
  useEffect(() => {
    if (autonomo && !window.location.hash.replace(/^#\/?/, '') && alAbrir === 'negocio') ir('negocio');
  }, [autonomo, alAbrir]);

  if (!ajustes) return <Arranque />; // abriendo la base de datos (milisegundos)
  // Antes de pintar nada: todos los importes salen en la moneda elegida. En el alta de una cuenta nueva,
  // la de la región del dispositivo (se guarda al terminarla); quien ya usaba Neto sigue en euros.
  establecerMoneda(ajustes.moneda ?? (ajustes.inicioCompletado ? null : monedaDeRegion()));
  if (!ajustes.inicioCompletado) {
    return (
      <>
        {esEscritorio() && esMac() && <div className="drag-strip" data-tauri-drag-region />}
        <Onboarding />
      </>
    );
  }
  const efectiva = RUTAS_NEGOCIO.includes(ruta) && !autonomo ? 'inicio' : ruta;
  // Primera vez en Negocio: antes de verlo, se configura.
  if (autonomo && !ajustes.negocio && RUTAS_NEGOCIO.includes(efectiva))
    return (
      <>
        {esEscritorio() && esMac() && <div className="drag-strip" data-tauri-drag-region />}
        <AltaNegocio />
      </>
    );
  return (
    <EspacioContext.Provider value={espacio}>
      <Shell ruta={efectiva} espacio={espacio} key={ajustes.moneda ?? 'EUR'}>
        {efectiva === 'inicio' && <Inicio />}
        {demo && (
          <div className="biz-line demo-note">
            Demo · Datos ficticios<a href="./">Salir de la demo</a>
          </div>
        )}
        {efectiva === 'contactos' && <Contactos />}
        {efectiva === 'agenda' && <Agenda />}
        {(efectiva === 'informes' || efectiva === 'negocio-informes') && (
          <Informes negocio={efectiva === 'negocio-informes'} />
        )}
        {efectiva === 'negocio' && <InicioNegocio />}
        {efectiva === 'movimientos' && <Movimientos />}
        {efectiva === 'negocio-movimientos' && <Movimientos key="negocio" />}
        {efectiva === 'cuentas' && <Cuentas />}
        {efectiva === 'negocio-cuentas' && <Cuentas key="negocio" />}
        {efectiva === 'recurrentes' && <Recurrentes />}
        {efectiva === 'suscripciones' && <Recurrentes soloSuscripciones />}
        {efectiva === 'suscripciones-negocio' && <Suscripciones ambito="negocio" />}
        {efectiva === 'inversion' && <Inversiones />}
        {efectiva === 'metas' && <Metas />}
        {efectiva === 'presupuestos' && <Presupuestos />}
        {efectiva === 'ajustes' && <Ajustes />}
        {efectiva === 'facturas' && <Facturas />}
        {efectiva === 'gastos' && <GastosNegocio />}
        {efectiva === 'impuestos' && <Impuestos />}
      </Shell>
    </EspacioContext.Provider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <Theme />
      <FondoApp />
      <SavingsSync />
      <RecurringSync />
      {!demo && <AvisosSync />}
      {!demo && esAppIOS() && <WidgetSync />}
      <ConfirmProvider>
        <Bloqueo>
          <PuertaCuenta>
            <Pantalla />
            <AvisoConexion />
            <AvisoSuscripcion />
          </PuertaCuenta>
          <CuentaGlobal />
        </Bloqueo>
      </ConfirmProvider>
    </ToastProvider>
  );
}
