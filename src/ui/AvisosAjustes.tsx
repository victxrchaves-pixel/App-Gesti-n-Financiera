import { useEffect, useState } from 'react';
import { config } from '../config/neto.config';
import { guardarAjustes } from '../db/repo';
import type { Ajustes, PreferenciasAvisos } from '../db/types';
import { preferenciasAvisos } from '../lib/avisos';
import { avisoDePrueba, comoLleganAvisos, estadoPermiso, pedirPermiso, type Permiso } from '../lib/notificaciones';
import { Icon } from './Icon';
import { Switch } from './Switch';
import { useToast } from './Modal';

/** Texto corto del estado de los avisos, para la fila de la lista de Ajustes. */
export function useEstadoAvisos(ajustes: Ajustes | undefined): string {
  const [permiso, setPermiso] = useState<Permiso | null>(null);
  useEffect(() => {
    void estadoPermiso().then(setPermiso);
  }, [ajustes?.avisos?.activos]);
  if (permiso === 'no-disponible') return 'No disponibles';
  return preferenciasAvisos(ajustes?.avisos).activos && permiso === 'concedido' ? 'Activadas' : 'Desactivadas';
}

/** Ajustes › Notificaciones: activarlas, elegir cuáles y a qué hora. */
export function AvisosAjustes({ ajustes }: { ajustes: Ajustes }) {
  const toast = useToast();
  const p = preferenciasAvisos(ajustes.avisos);
  const [permiso, setPermiso] = useState<Permiso | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  useEffect(() => {
    const leer = () => void estadoPermiso().then(setPermiso);
    leer();
    // Al volver de los ajustes del sistema, se vuelve a mirar el permiso.
    window.addEventListener('focus', leer);
    return () => window.removeEventListener('focus', leer);
  }, []);

  const guardar = (cambios: Partial<PreferenciasAvisos>) => void guardarAjustes({ avisos: { ...p, ...cambios } });
  const activas = p.activos && permiso === 'concedido';

  const activar = async (v: boolean) => {
    if (!v) return guardar({ activos: false });
    setPidiendo(true);
    const r = await pedirPermiso();
    setPidiendo(false);
    setPermiso(r);
    if (r === 'concedido') guardar({ activos: true });
    else if (r === 'denegado') toast('Los avisos están bloqueados para Neto en los ajustes del sistema.');
  };

  const filas: { clave: keyof PreferenciasAvisos; icono: string; titulo: string; desc: string; solo?: boolean }[] = [
    {
      clave: 'pagos',
      icono: 'recurrentes',
      titulo: 'Pagos de cada mes',
      desc: 'Recibos y cobros fijos',
    },
    {
      clave: 'presupuesto',
      icono: 'presupuestos',
      titulo: 'Presupuesto',
      desc: `Al llegar al ${config.presupuestos.avisoPorcentaje} % y si te pasas`,
    },
    { clave: 'facturas', icono: 'facturas', titulo: 'Facturas por cobrar', desc: 'El día que vencen', solo: true },
    {
      clave: 'impuestos',
      icono: 'impuestos',
      titulo: 'Impuestos del trimestre',
      desc: '7 días y 1 día antes del plazo',
      solo: true,
    },
  ];

  return (
    <>
      <section className="lista-grupo">
        <div className="lista">
          <div className="lista-fila">
            <span className="lista-icono" aria-hidden="true">
              <Icon name="avisos" size={17} />
            </span>
            <span className="lista-texto">
              <b>Notificaciones</b>
              <small>{activas ? 'Activadas' : 'Desactivadas'}</small>
            </span>
            <Switch
              activo={activas}
              onChange={(v) => {
                if (!pidiendo) void activar(v);
              }}
              etiqueta="Notificaciones"
            />
          </div>
        </div>
        <p className="lista-pie">
          {permiso === 'no-disponible'
            ? 'Este navegador no permite notificaciones. En la app de iPhone y en la del ordenador sí.'
            : permiso === 'denegado'
              ? 'Están bloqueadas para Neto. Actívalas en los ajustes del sistema (o del navegador) y vuelve aquí.'
              : `${comoLleganAvisos()} Se preparan en este dispositivo: nada sale de él.`}
        </p>
      </section>

      <section className={`lista-grupo${activas ? '' : ' lista-apagada'}`} aria-disabled={!activas}>
        <h2 className="lista-grupo-titulo">Qué te avisamos</h2>
        <div className="lista">
          {filas
            .filter((f) => !f.solo || ajustes.autonomo)
            .map((f) => (
              <div key={f.clave} className="lista-fila">
                <span className="lista-icono" aria-hidden="true">
                  <Icon name={f.icono} size={17} />
                </span>
                <span className="lista-texto">
                  <b>{f.titulo}</b>
                  <small>{f.desc}</small>
                </span>
                <Switch
                  activo={p[f.clave] as boolean}
                  onChange={(v) => guardar({ [f.clave]: v })}
                  etiqueta={f.titulo}
                />
              </div>
            ))}
        </div>
      </section>

      <section className={`lista-grupo${activas ? '' : ' lista-apagada'}`} aria-disabled={!activas}>
        <h2 className="lista-grupo-titulo">Cuándo</h2>
        <div className="lista">
          <label className="lista-fila">
            <span className="lista-icono" aria-hidden="true">
              <Icon name="recurrentes" size={17} />
            </span>
            <span className="lista-texto">Aviso de pagos</span>
            <select
              className="lista-select"
              value={p.diasAntes}
              onChange={(e) => guardar({ diasAntes: Number(e.target.value) })}
            >
              {config.avisos.dias.map((d) => (
                <option key={d} value={d}>
                  {d === 0 ? 'El mismo día' : d === 1 ? '1 día antes' : `${d} días antes`}
                </option>
              ))}
            </select>
          </label>
          <label className="lista-fila">
            <span className="lista-icono" aria-hidden="true">
              <Icon name="agenda" size={17} />
            </span>
            <span className="lista-texto">Hora</span>
            <select className="lista-select" value={p.hora} onChange={(e) => guardar({ hora: Number(e.target.value) })}>
              {[...new Set([...config.avisos.horas, p.hora])]
                .sort((a, b) => a - b)
                .map((h) => (
                  <option key={h} value={h}>
                    {`${String(h).padStart(2, '0')}:00`}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <p className="lista-pie">Los avisos de presupuesto llegan en cuanto pasa, no a una hora fija.</p>
      </section>

      {activas && (
        <button type="button" className="btn btn-ghost ajustes-prueba" onClick={() => void avisoDePrueba()}>
          Enviar un aviso de prueba
        </button>
      )}
    </>
  );
}
