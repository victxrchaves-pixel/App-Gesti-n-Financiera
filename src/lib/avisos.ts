import { config } from '../config/neto.config';
import type { Categoria, Cuenta, Factura, Movimiento, PagoFijo, PreferenciasAvisos, Presupuesto } from '../db/types';
import { clavePresupuesto, gastosPresupuesto, resumenPresupuestos } from './budgets';
import { aspectoPresupuesto } from './subcategorias';
import { addDays, monthKey } from './dates';
import { pendienteFactura } from './facturas';
import { formatMoney } from './money';
import { diasHasta, siguientePlazo } from './plazos';

/** Un aviso que Neto puede mandar: cuándo y qué dice. `clave` lo identifica para no repetirlo. */
export interface Aviso {
  clave: string;
  fecha: Date;
  titulo: string;
  cuerpo: string;
}

export const PREFERENCIAS_AVISOS: PreferenciasAvisos = {
  activos: false,
  pagos: true,
  diasAntes: config.avisos.diasAntes,
  presupuesto: true,
  facturas: true,
  impuestos: true,
  hora: config.avisos.hora,
};

export function preferenciasAvisos(p?: Partial<PreferenciasAvisos> | null): PreferenciasAvisos {
  return { ...PREFERENCIAS_AVISOS, ...(p ?? {}) };
}

/** «2026-03-05» a las `hora` en punto, en la hora local del dispositivo. */
function aLas(fecha: string, hora: number): Date {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(y, m - 1, d, hora, 0, 0, 0);
}

function cuandoPago(dias: number, nombre: string, ingreso: boolean): string {
  const verbo = ingreso ? 'entra' : 'se cobra';
  if (dias <= 0) return `Hoy ${verbo} ${nombre}`;
  if (dias === 1) return `Mañana ${verbo} ${nombre}`;
  return `${nombre} ${verbo} en ${dias} días`;
}

export interface DatosAvisos {
  preferencias: PreferenciasAvisos;
  ahora: Date;
  hoy: string;
  autonomo: boolean;
  pagosFijos: PagoFijo[];
  cuentas: Cuenta[];
  facturas: Factura[];
  presupuestos: Presupuesto[];
  movimientos: Movimiento[];
  categorias: Categoria[];
}

/** Hasta cuándo se preparan avisos por adelantado. */
const HORIZONTE_DIAS = 45;

/**
 * Los avisos de los próximos días según lo que la persona ha activado. Un aviso cuya hora ya pasó
 * hoy sale con la hora de ahora (se manda en cuanto se abre Neto); los de días anteriores se omiten.
 */
export function calcularAvisos(d: DatosAvisos): Aviso[] {
  const p = d.preferencias;
  if (!p.activos) return [];
  const limite = addDays(d.hoy, HORIZONTE_DIAS);
  const avisos: Aviso[] = [];
  const añadir = (clave: string, dia: string, titulo: string, cuerpo: string) => {
    if (dia < d.hoy || dia > limite) return;
    const fecha = aLas(dia, p.hora);
    avisos.push({ clave, fecha: fecha < d.ahora ? d.ahora : fecha, titulo, cuerpo });
  };
  const cuentas = new Map(d.cuentas.map((c) => [c.id, c]));

  if (p.pagos)
    for (const f of d.pagosFijos) {
      if (!f.activo || !f.proximaFecha || f.proximaFecha < d.hoy) continue;
      const dia = addDays(f.proximaFecha, -p.diasAntes);
      const dias = diasHasta(dia < d.hoy ? d.hoy : dia, f.proximaFecha);
      const cuenta = cuentas.get(f.cuentaId)?.nombre;
      añadir(
        `pago:${f.id}:${f.proximaFecha}`,
        dia < d.hoy ? d.hoy : dia,
        cuandoPago(dias, f.nombre, f.tipo === 'ingreso'),
        `${formatMoney(f.importe)}${cuenta ? ` · ${cuenta}` : ''}`,
      );
    }

  if (d.autonomo && p.facturas)
    for (const f of d.facturas) {
      const pendiente = pendienteFactura(f);
      if (pendiente <= 0 || !f.vencimiento) continue;
      añadir(
        `factura:${f.id}:${f.vencimiento}`,
        f.vencimiento,
        `Hoy vence la factura ${f.numero}`,
        `${f.clienteNombre || 'Sin cliente'} · ${formatMoney(pendiente)} por cobrar`,
      );
    }

  if (d.autonomo && p.impuestos) {
    const plazo = siguientePlazo(d.hoy);
    const trimestre = `${plazo.trimestre}T ${plazo.anio}`;
    for (const antes of [7, 1]) {
      const dia = addDays(plazo.fin, -antes);
      añadir(
        `impuestos:${plazo.anio}-${plazo.trimestre}:${antes}`,
        dia,
        antes === 1
          ? `Mañana acaba el plazo del IVA y el IRPF (${trimestre})`
          : `Quedan ${antes} días para el IVA y el IRPF (${trimestre})`,
        'Modelos 303 y 130. Cálculo orientativo, confírmalo con tu gestor.',
      );
    }
  }

  if (p.presupuesto) {
    const mes = monthKey(d.hoy);
    const delMes = d.presupuestos.filter((x) => x.mes === mes && x.limite > 0);
    if (delMes.length) {
      const gastos = gastosPresupuesto(d.movimientos, d.cuentas, mes, d.hoy);
      const cats = new Map(d.categorias.map((c) => [c.id, c]));
      const r = resumenPresupuestos(delMes, gastos);
      for (const f of [...r.filas, ...r.subfilas]) {
        const pct = (f.gastado / f.limite) * 100;
        const nombre = cats.has(f.categoriaId)
          ? aspectoPresupuesto(f, cats.get(f.categoriaId)).nombre
          : 'una categoría';
        if (f.gastado > f.limite)
          avisos.push({
            clave: `presupuesto:${clavePresupuesto(f)}:${mes}:superado`,
            fecha: d.ahora,
            titulo: `Te has pasado en ${nombre}`,
            cuerpo: `${formatMoney(f.gastado - f.limite)} por encima del límite de este mes.`,
          });
        else if (pct >= config.presupuestos.avisoPorcentaje)
          avisos.push({
            clave: `presupuesto:${clavePresupuesto(f)}:${mes}:cerca`,
            fecha: d.ahora,
            titulo: `${nombre}: llevas el ${Math.floor(pct)} % del presupuesto`,
            cuerpo: `Te quedan ${formatMoney(f.limite - f.gastado)} hasta fin de mes.`,
          });
      }
    }
  }

  return avisos.sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
}

/** Número estable (31 bits) para identificar un aviso en el sistema a partir de su clave. */
export function idAviso(clave: string): number {
  let h = 0;
  for (let i = 0; i < clave.length; i++) h = (Math.imul(31, h) + clave.charCodeAt(i)) | 0;
  return h & 0x7fffffff || 1;
}
