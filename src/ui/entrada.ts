import { useEffect, useRef, useState } from 'react';

/**
 * Animaciones de entrada que se ven una sola vez por sesión: la primera vez que aparece una
 * gráfica o una cifra en una pantalla. Volver a Inicio diez veces al día no repite el número
 * contando ni la línea dibujándose, que estorbaría al leer el dato.
 */
/** Cuándo se vio por primera vez cada clave. */
const vistas = new Map<string, number>();
/**
 * Lo que aparece poco después de lo primero (los datos llegan de la base de datos un instante más
 * tarde, y las barras de una lista no se montan todas a la vez) también entra con animación.
 */
const VENTANA = 900;

export function sinMovimiento(): boolean {
  return (
    typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** La clave por defecto es la pantalla: cada gráfica se dibuja la primera vez que se abre su pantalla. */
function claveDe(nombre: string) {
  return `${nombre}@${typeof location === 'undefined' ? '' : location.hash.split('?')[0]}`;
}

/** Cierto solo en el primer montaje de esta clave durante la sesión, y nunca con movimiento reducido. */
export function usePrimeraVez(nombre: string): boolean {
  // Se anota al montar, no al crear el estado: en modo estricto React lo crea dos veces.
  const [primera] = useState(() => {
    const vista = vistas.get(claveDe(nombre));
    return (vista === undefined || performance.now() - vista < VENTANA) && !sinMovimiento();
  });
  useEffect(() => {
    const clave = claveDe(nombre);
    if (!vistas.has(clave)) vistas.set(clave, performance.now());
  }, [nombre]);
  return primera;
}

/** Curva de salida fuerte (la misma que --ease-out): arranca rápido y se posa. */
export const salida = (t: number) => 1 - Math.pow(1 - t, 4);

/** Duración del recuento al aparecer y al cambiar el valor. */
export const DURACION_RECUENTO = 650;
export const DURACION_CAMBIO = 380;

/**
 * Importe que cuenta hasta su valor: desde cero la primera vez que se ve en la sesión y desde el
 * valor anterior cuando cambia (al apuntar un gasto, el patrimonio baja hasta la cifra nueva).
 * Devuelve céntimos enteros; con movimiento reducido devuelve el valor tal cual.
 */
export function useCifraAnimada(cents: number, nombre: string): number {
  const primera = usePrimeraVez(nombre);
  const [mostrado, setMostrado] = useState(() => (primera ? 0 : cents));
  // Lo que se ve ahora mismo: si llega otro valor a media cuenta, sigue desde aquí, sin saltos.
  const visto = useRef(primera ? 0 : cents);
  const recuento = useRef(primera);

  useEffect(() => {
    const desde = visto.current;
    if (desde === cents) return;
    // Pasar de 0 a la cifra es casi siempre que los datos acaban de llegar: solo se cuenta la
    // primera vez que se ve. En las siguientes visitas la cifra aparece ya puesta.
    if (sinMovimiento() || (desde === 0 && !recuento.current)) {
      visto.current = cents;
      setMostrado(cents);
      return;
    }
    const duracion = recuento.current ? DURACION_RECUENTO : DURACION_CAMBIO;
    const inicio = performance.now();
    let marco = 0;
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracion);
      const valor = Math.round(desde + (cents - desde) * salida(t));
      visto.current = valor;
      setMostrado(valor);
      if (t < 1) marco = requestAnimationFrame(paso);
      else recuento.current = false;
    };
    marco = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(marco);
  }, [cents]);

  return mostrado;
}
