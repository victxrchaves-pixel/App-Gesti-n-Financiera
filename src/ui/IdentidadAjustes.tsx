import { useRef, useState } from 'react';
import { useAjustes } from '../db/hooks';
import { guardarAjustes } from '../db/repo';
import type { Emisor } from '../db/types';
import { Avatar, fotoCuadrada, logoReducido, useIdentidad } from './Identidad';
import { useToast } from './Modal';
import { useCuenta } from './useCuenta';

/** Botón que abre el selector de imágenes y pasa el archivo elegido. */
function ElegirImagen({ texto, aceptar, alElegir }: { texto: string; aceptar: string; alElegir: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => input.current?.click()}>
        {texto}
      </button>
      <input
        ref={input}
        type="file"
        accept={aceptar}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) alElegir(f);
        }}
      />
    </>
  );
}

/** Foto de perfil: la que subas tú o, si no, la de tu cuenta de Google. */
export function FotoPerfil() {
  const ajustes = useAjustes();
  const cuenta = useCuenta();
  const { nombre, foto } = useIdentidad('personal');
  const avisar = useToast();
  const [ocupado, setOcupado] = useState(false);
  if (!ajustes) return null;
  const propia = !!ajustes.foto;
  return (
    <div className="identidad-editar">
      <Avatar foto={foto} nombre={nombre} size={64} />
      <div className="identidad-editar-texto">
        <b>Foto de perfil</b>
        <small>
          {propia
            ? 'Sale arriba a la izquierda y en Ajustes.'
            : cuenta.foto
              ? 'Ahora usas la de tu cuenta de Google.'
              : 'Sin foto se muestra tu inicial.'}
        </small>
        <div className="identidad-editar-acciones">
          <ElegirImagen
            texto={propia ? 'Cambiar foto' : 'Subir foto'}
            aceptar="image/png,image/jpeg,image/webp"
            alElegir={async (f) => {
              if (ocupado) return;
              setOcupado(true);
              try {
                await guardarAjustes({ foto: await fotoCuadrada(f) });
              } catch (e) {
                avisar(e instanceof Error ? e.message : 'No se pudo usar esa imagen.');
              } finally {
                setOcupado(false);
              }
            }}
          />
          {propia && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void guardarAjustes({ foto: undefined })}
            >
              Quitar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const emisorVacio = (nombre: string): Emisor => ({
  nombre,
  nif: '',
  direccion: '',
  email: '',
  serie: '',
  color: '#252832',
});

/** Nombre y logotipo del negocio: salen arriba a la izquierda en Negocio y en tus facturas. */
export function IdentidadNegocio() {
  const ajustes = useAjustes();
  const { nombre, foto } = useIdentidad('negocio');
  const avisar = useToast();
  const [texto, setTexto] = useState<string | null>(null);
  if (!ajustes) return null;
  const emisor = ajustes.emisor ?? emisorVacio('');
  const guardar = (cambios: Partial<Emisor>) => guardarAjustes({ emisor: { ...emisor, ...cambios } });
  return (
    <section className="card">
      <div className="identidad-editar">
        <Avatar foto={foto} nombre={nombre} forma="logo" size={64} />
        <div className="identidad-editar-texto">
          <b>Logotipo</b>
          <small>Sale arriba a la izquierda en Negocio y en tus facturas. PNG o JPG hasta 1 MB.</small>
          <div className="identidad-editar-acciones">
            <ElegirImagen
              texto={emisor.logo ? 'Cambiar logotipo' : 'Subir logotipo'}
              aceptar="image/png,image/jpeg"
              alElegir={async (f) => {
                try {
                  await guardar({ logo: await logoReducido(f) });
                } catch (e) {
                  avisar(e instanceof Error ? e.message : 'No se pudo usar esa imagen.');
                }
              }}
            />
            {emisor.logo && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void guardar({ logo: undefined })}>
                Quitar
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="field" style={{ maxWidth: 360, marginTop: 18 }}>
        <label className="field-label" htmlFor="aj-negocio-nombre">
          Nombre del negocio
        </label>
        <input
          id="aj-negocio-nombre"
          className="input"
          value={texto ?? emisor.nombre}
          maxLength={60}
          placeholder="Tu nombre o el de tu marca"
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => {
            if (texto !== null) {
              void guardar({ nombre: texto.trim() });
              setTexto(null);
            }
          }}
        />
        <span className="field-hint">También es el nombre que aparece en tus facturas.</span>
      </div>
    </section>
  );
}
