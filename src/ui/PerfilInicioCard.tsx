import { config } from '../config/neto.config';
import { guardarAjustes } from '../db/repo';
import type { PerfilUso, PrioridadNeto, UsoNeto } from '../db/types';
import { Opcion } from './Opcion';

/** Ajustes › Tu Inicio: lo que se contó al crear la cuenta, para cambiarlo cuando se quiera. */
export function PerfilInicioCard({ perfil }: { perfil?: PerfilUso }) {
  const actual: PerfilUso = perfil ?? { usos: [], prioridad: null };
  const guardar = (cambios: Partial<PerfilUso>) => void guardarAjustes({ perfil: { ...actual, ...cambios } });
  const cambiarUso = (u: UsoNeto) =>
    guardar({ usos: actual.usos.includes(u) ? actual.usos.filter((x) => x !== u) : [...actual.usos, u] });
  return (
    <section className="card perfil-inicio">
      <div className="card-header">
        <div>
          <h2 className="card-title">Tu Inicio</h2>
          <div className="card-sub">Lo que más te importa sale lo primero y con acceso directo.</div>
        </div>
      </div>
      <h3 className="perfil-inicio-sub">Lo que más te importa</h3>
      <div className="alta-opciones alta-opciones-compactas" role="radiogroup" aria-label="Lo que más te importa">
        {config.alta.prioridades.map((p) => (
          <Opcion
            key={p.id}
            icono={p.icono}
            titulo={p.titulo}
            desc={p.desc}
            elegida={actual.prioridad === p.id}
            onClick={() => guardar({ prioridad: p.id as PrioridadNeto })}
          />
        ))}
      </div>
      <h3 className="perfil-inicio-sub">Para qué usas Neto</h3>
      <div className="alta-opciones alta-opciones-compactas" role="group" aria-label="Para qué usas Neto">
        {config.alta.usos.map((u) => (
          <Opcion
            key={u.id}
            icono={u.icono}
            titulo={u.titulo}
            desc={u.desc}
            elegida={actual.usos.includes(u.id)}
            onClick={() => cambiarUso(u.id)}
            multiple
          />
        ))}
      </div>
    </section>
  );
}
