import { useState } from 'react';
import { colorCategoria } from '../config/neto.config';
import { guardarSubcategorias } from '../db/repo';
import type { Categoria, Subcategoria } from '../db/types';
import { CATALOGO_ICONOS, normalizarTexto, reconocerIcono } from '../lib/iconos';
import { newId } from '../lib/id';
import { contar } from '../lib/plural';
import { iconoSubcategoria, subcategoriasDe, subcategoriasDeSerie } from '../lib/subcategorias';
import { CategoryIcon } from './CategoryIcon';
import { Icon } from './Icon';
import { useConfirm, useToast } from './Modal';

const MAX = 40;

/** Una subcategoría en Ajustes: su icono (que abre el selector), su nombre editable y borrar. */
function FilaSub({
  s,
  color,
  usos,
  guardar,
  borrar,
}: {
  s: Subcategoria;
  color: string;
  usos: number;
  guardar: (cambios: Partial<Subcategoria>) => Promise<boolean>;
  borrar: () => void;
}) {
  const [nombre, setNombre] = useState(s.nombre);
  const [iconos, setIconos] = useState(false);
  const guardarNombre = async () => {
    const n = nombre.trim();
    if (n && n !== s.nombre && (await guardar({ nombre: n }))) return;
    setNombre(s.nombre);
  };
  return (
    <div>
      <div className="cat-row sub-row">
        <button
          type="button"
          className="cat-icon-btn"
          onClick={() => setIconos(!iconos)}
          aria-expanded={iconos}
          aria-label={`Cambiar icono de ${s.nombre}`}
          title="Cambiar icono"
        >
          <CategoryIcon icono={iconoSubcategoria(s)} color={color} size={30} />
        </button>
        <input
          className="input"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={() => void guardarNombre()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label="Nombre de la subcategoría"
          maxLength={40}
        />
        <span className="faint cat-uses">{usos} mov.</span>
        <button type="button" className="btn btn-ghost btn-icon" onClick={borrar} aria-label={`Borrar ${s.nombre}`}>
          <Icon name="papelera" size={18} />
        </button>
      </div>
      {iconos && (
        <div className="icon-picker" role="group" aria-label={`Icono de ${s.nombre}`}>
          {CATALOGO_ICONOS.flatMap((g) => g.iconos).map((i) => (
            <button
              key={i.id}
              type="button"
              className="icon-choice"
              aria-pressed={s.icono === i.id}
              aria-label={i.etiqueta}
              title={i.etiqueta}
              onClick={() => {
                void guardar({ icono: i.id });
                setIconos(false);
              }}
            >
              <Icon name={i.id} size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Las subcategorías de una categoría en Ajustes: se ven resumidas debajo de la categoría y, al tocar,
 * se despliegan para añadir, renombrar, cambiar el icono o borrar.
 */
export function SubcategoriasAjustes({ c, usos }: { c: Categoria; usos: Map<string, number> }) {
  const confirmar = useConfirm();
  const avisar = useToast();
  const [abierta, setAbierta] = useState(false);
  const [nueva, setNueva] = useState('');
  const lista = subcategoriasDe(c);
  const color = colorCategoria(c.color);
  const deSerie = subcategoriasDeSerie(c.nombre);
  const esDeSerie = !c.subcategorias;
  const usosDe = (id: string) => usos.get(`${c.id}|${id}`) ?? 0;

  const guardarLista = async (nuevaLista: Subcategoria[] | null) => {
    try {
      return await guardarSubcategorias(c.id, nuevaLista);
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudieron guardar las subcategorías.');
      return null;
    }
  };
  const cambiar = async (id: string, cambios: Partial<Subcategoria>) =>
    (await guardarLista(lista.map((x) => (x.id === id ? { ...x, ...cambios } : x)))) !== null;

  const borrar = async (s: Subcategoria) => {
    const n = usosDe(s.id);
    const ok = await confirmar({
      titulo: `Borrar «${s.nombre}»`,
      mensaje:
        (n > 0
          ? `${n === 1 ? 'Su movimiento se quedará' : `Sus ${n} movimientos se quedarán`} en «${c.nombre}» sin subcategoría.`
          : 'No tiene movimientos.') + ' Si tiene un límite de presupuesto, también se borrará.',
      confirmar: 'Borrar',
      peligro: true,
    });
    if (ok) await guardarLista(lista.filter((x) => x.id !== s.id));
  };

  const anadir = async () => {
    const n = nueva.trim();
    if (!n) return;
    if (lista.length >= MAX) return avisar(`Como mucho ${MAX} subcategorías por categoría.`);
    if (lista.some((x) => normalizarTexto(x.nombre) === normalizarTexto(n)))
      return avisar('Ya existe una subcategoría con ese nombre.');
    if ((await guardarLista([...lista, { id: newId(), nombre: n, icono: reconocerIcono(n) ?? 'otros' }])) !== null)
      setNueva('');
  };

  const restablecer = async () => {
    const quitadas = lista.filter((x) => !deSerie.some((d) => d.id === x.id));
    const movs = quitadas.reduce((s, x) => s + usosDe(x.id), 0);
    const ok = await confirmar({
      titulo: 'Volver a las subcategorías de serie',
      mensaje:
        `Se recuperan los nombres e iconos de serie de «${c.nombre}».` +
        (quitadas.length
          ? ` Se quitarán ${contar(quitadas.length, 'subcategoría tuya', 'subcategorías tuyas')}${movs ? ` y sus ${contar(movs, 'movimiento', 'movimientos')} se quedarán sin subcategoría` : ''}.`
          : ''),
      confirmar: 'Restablecer',
    });
    if (ok) await guardarLista(null);
  };

  const resumen = lista.length
    ? lista
        .slice(0, 2)
        .map((x) => x.nombre)
        .join(', ') + (lista.length > 2 ? ` y ${lista.length - 2} más` : '')
    : 'Sin subcategorías';

  return (
    <div className="subs-ajustes">
      <button
        type="button"
        className="subs-resumen"
        aria-expanded={abierta}
        onClick={() => setAbierta(!abierta)}
        aria-label={`Subcategorías de ${c.nombre}: ${lista.length ? resumen : 'ninguna'}`}
      >
        <span className="subs-resumen-texto">{resumen}</span>
        <span className={`informe-flecha${abierta ? ' abierta' : ''}`} aria-hidden="true">
          <Icon name="abajo" size={14} stroke={2} />
        </span>
      </button>
      {abierta && (
        <div className="subs-lista">
          {lista.map((s) => (
            <FilaSub
              key={s.id}
              s={s}
              color={color}
              usos={usosDe(s.id)}
              guardar={(cambios) => cambiar(s.id, cambios)}
              borrar={() => void borrar(s)}
            />
          ))}
          <form
            className="cat-row sub-row"
            onSubmit={(e) => {
              e.preventDefault();
              void anadir();
            }}
          >
            <span className="sub-row-hueco" />
            <input
              className="input"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              placeholder={`Nueva subcategoría de ${c.nombre}`}
              aria-label={`Nueva subcategoría de ${c.nombre}`}
              maxLength={40}
            />
            <button className="btn btn-secondary btn-sm" disabled={!nueva.trim()}>
              Añadir
            </button>
          </form>
          {!esDeSerie && deSerie.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm subs-restablecer" onClick={() => void restablecer()}>
              Volver a las de serie
            </button>
          )}
        </div>
      )}
    </div>
  );
}
