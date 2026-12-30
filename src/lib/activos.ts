import type { Inversion } from '../db/types';
import type { Cotizacion } from './quotes';

/** Sin tildes ni mayúsculas: «telefonica» encuentra «Telefónica». */
export function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Ordena por lo bien que encaja: primero el símbolo exacto, luego lo que empieza igual y luego lo que lo contiene. */
export function buscarActivos(catalogo: Cotizacion[], consulta: string, tipo: Inversion['tipo'] | 'todo' = 'todo') {
  const q = normalizar(consulta);
  const delTipo = tipo === 'todo' ? catalogo : catalogo.filter((c) => c.tipo === tipo);
  if (!q) return [...delTipo].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const puntuados: [number, Cotizacion][] = [];
  for (const c of delTipo) {
    const simbolo = normalizar(c.simbolo);
    const nombre = normalizar(c.nombre);
    const palabras = nombre.split(/[\s().-]+/);
    let p = -1;
    if (simbolo === q) p = 0;
    else if (nombre === q) p = 1;
    else if (simbolo.startsWith(q)) p = 2;
    else if (nombre.startsWith(q)) p = 3;
    else if (palabras.some((w) => w.startsWith(q))) p = 4;
    else if (nombre.includes(q) || normalizar(c.id).includes(q)) p = 5;
    if (p >= 0) puntuados.push([p, c]);
  }
  return puntuados.sort((a, b) => a[0] - b[0] || a[1].nombre.localeCompare(b[1].nombre, 'es')).map(([, c]) => c);
}
