/** Diferencias entre la app (Tauri: escritorio o iPhone) y el navegador. */

/** Neto va dentro de la app (Tauri), en el ordenador o en el iPhone. El nombre es anterior a la app de iPhone. */
export function esEscritorio(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** iPhone o iPad. El iPad se presenta como «Macintosh», pero tiene pantalla táctil. */
export function esIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** La app de Neto para iPhone. */
export function esAppIOS(): boolean {
  return esEscritorio() && esIOS();
}

/** Un Mac de verdad: el iPhone dice «like Mac OS X» y el iPad «Macintosh». */
export function esMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent) && !esIOS();
}

export interface OpcionesGuardar {
  /** Texto del filtro del diálogo, p. ej. "Copia de Neto". */
  descripcion: string;
  /** Extensión sin punto, p. ej. "json" o "csv". */
  extension: string;
  tipoMime: string;
}

/**
 * Guarda un archivo de texto. En el escritorio abre el diálogo "Guardar como" del sistema;
 * en el iPhone lo deja en Archivos › En mi iPhone › Neto; en el navegador lo descarga.
 * Devuelve false si la persona cancela.
 */
export async function guardarArchivo(nombre: string, contenido: string, opciones: OpcionesGuardar): Promise<boolean> {
  if (esEscritorio()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<boolean>('guardar_archivo', {
      nombre,
      contenido,
      descripcion: opciones.descripcion,
      extension: opciones.extension,
    });
  }
  const blob = new Blob([contenido], { type: opciones.tipoMime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
