import type { Categoria, Cuenta, Factura, GastoNegocio, Movimiento } from '../db/types';
import { partesMovimiento } from './movements';
import { subcategoriaDe } from './subcategorias';
import { anticipos, totalesFactura } from './facturas';
import { categoriaGasto, cifrasGasto, gastoIRPFEnPeriodo } from './gastosNegocio';

/**
 * CSV para abrir en Excel o Numbers en español y pasárselo al gestor: separado por punto y coma,
 * con coma decimal, fechas dd/mm/aaaa y marca UTF-8 para que salgan bien las tildes.
 */
const SEP = ';';
const celda = (v: string | number) => {
  const t = String(v);
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const fila = (valores: (string | number)[]) => valores.map(celda).join(SEP);
/** Céntimos a «1234,56» (sin separador de miles, para que la hoja lo lea como número). */
export const importeCSV = (cents: number) =>
  (cents < 0 ? '-' : '') + (Math.abs(cents) / 100).toFixed(2).replace('.', ',');
export const fechaCSV = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const pctCSV = (n: number) => String(n).replace('.', ',');
const documento = (lineas: string[]) => '﻿' + lineas.join('\r\n') + '\r\n';

/** Libro de facturas emitidas: una línea por cada tipo de IVA de cada factura. */
export function csvFacturas(facturas: readonly Factura[], nifs: Map<string, string>): string {
  const lineas = [
    fila([
      'Número',
      'Fecha',
      'Cliente',
      'NIF',
      'Concepto',
      'Base imponible',
      'Tipo IVA',
      'Cuota IVA',
      'Retención %',
      'Retención',
      'Total factura',
      'Cobrada el',
    ]),
  ];
  for (const f of [...facturas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero.localeCompare(b.numero))) {
    const t = totalesFactura(f.lineas, f.retencion);
    const concepto = f.lineas
      .map((l) => l.concepto)
      .filter(Boolean)
      .join(' · ');
    t.porTipo.forEach((tipo, i) => {
      const primera = i === 0;
      lineas.push(
        fila([
          f.numero,
          fechaCSV(f.fecha),
          f.clienteNombre,
          (f.clienteId && nifs.get(f.clienteId)) || '',
          concepto,
          importeCSV(tipo.base),
          pctCSV(tipo.tipo),
          importeCSV(tipo.cuota),
          primera ? pctCSV(f.retencion) : '',
          // La retención va sobre la base total: se pone en la primera línea de la factura.
          primera ? importeCSV(t.retencion) : '',
          primera ? importeCSV(t.total) : '',
          primera && !f.rectifica && f.cobradaEn ? fechaCSV(f.cobradaEn) : '',
        ]),
      );
    });
  }
  return documento(lineas);
}

/** Libro de gastos con lo deducible de cada uno; el gasto en el IRPF es el del periodo exportado. */
export function csvGastos(
  gastos: readonly GastoNegocio[],
  cuentas: Map<string, Pick<Cuenta, 'nombre'>>,
  desde: string,
  hasta: string,
): string {
  const lineas = [
    fila([
      'Fecha',
      'Proveedor',
      'Nº factura',
      'Concepto',
      'Categoría',
      'Base imponible',
      'Tipo IVA',
      'Cuota IVA',
      'Total',
      '% IVA deducible',
      'IVA deducible',
      '% IRPF deducible',
      'Gasto IRPF del periodo',
      'Amortización anual %',
      'Pagado desde',
    ]),
  ];
  for (const g of [...gastos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const c = cifrasGasto(g);
    lineas.push(
      fila([
        fechaCSV(g.fecha),
        g.proveedor,
        g.numero,
        g.concepto,
        categoriaGasto(g.categoria).nombre,
        importeCSV(g.base),
        pctCSV(g.tipoIVA),
        importeCSV(g.cuotaIVA),
        importeCSV(c.total),
        pctCSV(g.deducibleIVA),
        importeCSV(c.ivaDeducible),
        pctCSV(g.deducibleIRPF),
        importeCSV(gastoIRPFEnPeriodo(g, desde, hasta)),
        g.amortizacion ? pctCSV(g.amortizacion) : '',
        (g.cuentaId && cuentas.get(g.cuentaId)?.nombre) || '',
      ]),
    );
  }
  return documento(lineas);
}
export function csvCobros(fs: readonly Factura[], desde: string, hasta: string) {
  const filas = [fila(['Factura', 'Cliente', 'Fecha', 'Importe', 'Tipo'])];
  for (const f of fs) {
    const anotar = (fecha: string, importe: number, tipo: string) => {
      if (fecha >= desde && fecha <= hasta)
        filas.push(fila([f.numero, f.clienteNombre, fechaCSV(fecha), importeCSV(importe), tipo]));
    };
    for (const c of f.parciales ?? []) anotar(c.fecha, c.importe, 'Parcial');
    if (f.cobradaEn && (!f.rectifica || f.movimientoId)) {
      const original = f.rectifica ? fs.find((x) => x.id === f.rectifica) : undefined;
      const importe =
        original && !original.cobradaEn
          ? -anticipos(original)
          : totalesFactura(f.lineas, f.retencion).total - anticipos(f);
      anotar(f.cobradaEn, importe, f.rectifica ? 'Devolución' : 'Liquidación');
    }
  }
  return filas.join('\r\n');
}

/** Texto escrito por el usuario o el banco: si empieza como una fórmula, la hoja lo leerá como texto. */
const texto = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
const TIPOS_MOVIMIENTO = { gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Transferencia' } as const;

/**
 * Movimientos personales para una hoja de cálculo, con su categoría y subcategoría. Un gasto repartido
 * entre categorías sale en una línea por parte, para que las sumas por categoría cuadren.
 */
export function csvMovimientos(
  movimientos: readonly Movimiento[],
  categorias: ReadonlyMap<string, Categoria>,
  cuentas: ReadonlyMap<string, Cuenta>,
): string {
  const lineas = [
    fila(['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Subcategoría', 'Cuenta', 'Cuenta destino', 'Importe']),
  ];
  const ordenados = [...movimientos].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn) || a.id.localeCompare(b.id),
  );
  for (const m of ordenados) {
    const signo = m.tipo === 'gasto' ? -1 : 1;
    const partes = m.tipo === 'transferencia' ? [{ categoriaId: undefined, importe: m.importe }] : partesMovimiento(m);
    for (const p of partes) {
      const cat = p.categoriaId ? categorias.get(p.categoriaId) : undefined;
      const sub = m.reparto?.length ? undefined : subcategoriaDe(cat, m.subcategoriaId);
      lineas.push(
        fila([
          fechaCSV(m.fecha),
          TIPOS_MOVIMIENTO[m.tipo],
          texto(m.nota),
          texto(cat?.nombre ?? ''),
          texto(sub?.nombre ?? ''),
          texto(cuentas.get(m.cuentaId)?.nombre ?? ''),
          texto((m.cuentaDestinoId && cuentas.get(m.cuentaDestinoId)?.nombre) || ''),
          importeCSV(p.importe * signo),
        ]),
      );
    }
  }
  return documento(lineas);
}
