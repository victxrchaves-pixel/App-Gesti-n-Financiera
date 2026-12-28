import { config } from '../config/neto.config';
import type { PerfilNegocio, TerritorioFiscal, TipoCliente } from '../db/types';
import { retencionSugerida } from './facturas';

/**
 * Reglas fiscales del negocio según dónde tributa y a quién factura. Todo es orientativo: Neto lo
 * propone y la persona lo puede cambiar en cada factura.
 */

const { fiscal } = config;

export const esEspana = (p: Pick<PerfilNegocio, 'pais'>) => (p.pais ?? 'ES') === 'ES';

export function paisFiscal(codigo?: string) {
  return fiscal.paises.find((x) => x.codigo === (codigo ?? 'ES')) ?? fiscal.paises[fiscal.paises.length - 1];
}
export const enLaUE = (codigo?: string) => paisFiscal(codigo).ue;

export function territorioFiscal(id?: TerritorioFiscal) {
  return fiscal.territorios.find((t) => t.id === (id ?? 'comun')) ?? fiscal.territorios[0];
}

/** Nombre del impuesto indirecto: IVA, IGIC, IPSI o el que se haya puesto fuera de España. */
export function nombreImpuesto(p: Pick<PerfilNegocio, 'pais' | 'territorio' | 'nombreImpuesto'>): string {
  if (!esEspana(p)) return p.nombreImpuesto?.trim() || fiscal.otroPais.impuesto;
  return territorioFiscal(p.territorio).impuesto;
}

/** Tipos del impuesto que se pueden elegir en una factura. */
export function tiposImpuesto(p: Pick<PerfilNegocio, 'pais' | 'territorio' | 'ivaPorDefecto'>): number[] {
  const base: number[] = esEspana(p) ? [...territorioFiscal(p.territorio).tipos] : [0];
  if (p.ivaPorDefecto !== undefined && !base.includes(p.ivaPorDefecto)) base.unshift(p.ivaPorDefecto);
  return base;
}

/** Tipo habitual del impuesto en las facturas. */
export function impuestoPorDefecto(p: PerfilNegocio): number {
  if (p.regimenIVA === 'exento') return 0;
  if (p.ivaPorDefecto !== undefined) return p.ivaPorDefecto;
  return esEspana(p) ? territorioFiscal(p.territorio).general : fiscal.otroPais.tipo;
}

export interface TipoClienteInfo {
  id: TipoCliente;
  titulo: string;
  desc: string;
}

/** Tipos de cliente con textos para el país donde tributa la persona. */
export function tiposCliente(p: Pick<PerfilNegocio, 'pais'>): TipoClienteInfo[] {
  const pais = paisFiscal(p.pais);
  const nacional = esEspana(p) ? 'España' : pais.codigo === 'XX' ? 'tu país' : pais.nombre;
  const lista: TipoClienteInfo[] = [
    { id: 'nacional-empresa', titulo: `Empresas y autónomos de ${nacional}`, desc: 'Lo más habitual' },
    { id: 'nacional-particular', titulo: `Particulares de ${nacional}`, desc: 'Personas que no son empresa' },
  ];
  if (pais.ue)
    lista.push(
      { id: 'ue-empresa', titulo: 'Empresas de otros países de la UE', desc: 'Con número de IVA europeo' },
      { id: 'ue-particular', titulo: 'Particulares de otros países de la UE', desc: 'Sin número de IVA' },
    );
  lista.push({
    id: 'extranjero',
    titulo: pais.ue ? 'Clientes de fuera de la UE' : 'Clientes de otros países',
    desc: pais.ue ? 'Estados Unidos, Reino Unido, Suiza, Latinoamérica…' : 'Fuera de tu país',
  });
  return lista;
}

export interface Fiscalidad {
  /** Tipo del impuesto indirecto, en %. */
  impuesto: number;
  /** Retención de IRPF (o la que corresponda), en %. */
  retencion: number;
  /** Frase que debe llevar la factura cuando no lleva impuesto, o null. */
  mencion: string | null;
}

/** Impuesto, retención y mención legal de una factura según a quién va. */
export function fiscalidadCliente(perfil: PerfilNegocio, tipo: TipoCliente, fecha: string): Fiscalidad {
  const imp = nombreImpuesto(perfil);
  const general = impuestoPorDefecto(perfil);

  if (!esEspana(perfil)) {
    const nacional = tipo === 'nacional-empresa' || tipo === 'nacional-particular';
    return {
      impuesto: nacional ? general : 0,
      retencion: tipo === 'nacional-empresa' ? (perfil.retencionPorDefecto ?? 0) : 0,
      mencion: null,
    };
  }

  // España. La retención de IRPF solo la practican empresas y autónomos españoles.
  const retencion = tipo === 'nacional-empresa' ? retencionSugerida(perfil, fecha) : 0;
  if (perfil.regimenIVA === 'exento')
    return {
      impuesto: 0,
      retencion,
      mencion:
        imp === 'IVA' ? 'Operación exenta de IVA (art. 20 de la Ley 37/1992 del IVA).' : `Operación exenta de ${imp}.`,
    };
  switch (tipo) {
    case 'nacional-empresa':
    case 'nacional-particular':
      return { impuesto: general, retencion, mencion: null };
    case 'ue-particular':
      // Servicios a particulares de la UE: normalmente con el impuesto español (salvo ventanilla única, OSS).
      return { impuesto: general, retencion: 0, mencion: null };
    case 'ue-empresa':
      // Sin el ROI no se puede facturar sin IVA a una empresa europea.
      if (!perfil.roi || imp !== 'IVA') return { impuesto: general, retencion: 0, mencion: null };
      return {
        impuesto: 0,
        retencion: 0,
        mencion: 'Inversión del sujeto pasivo (art. 196 de la Directiva 2006/112/CE).',
      };
    case 'extranjero':
      return {
        impuesto: 0,
        retencion: 0,
        mencion:
          perfil.actividad === 'empresarial'
            ? `Exportación exenta de ${imp} (art. 21 de la Ley 37/1992 del IVA).`
            : `Operación no sujeta a ${imp} por reglas de localización (art. 69 de la Ley 37/1992 del IVA).`,
      };
  }
}

/** Qué presenta y cuándo, en frases cortas, para el resumen del alta y Ajustes. */
export function resumenFiscal(p: PerfilNegocio): string[] {
  if (!esEspana(p))
    return [
      `${nombreImpuesto(p)} habitual del ${impuestoPorDefecto(p).toLocaleString('es-ES')} %`,
      `Retención a empresas del ${(p.retencionPorDefecto ?? 0).toLocaleString('es-ES')} %`,
      `Reserva para el impuesto sobre la renta del ${p.reservaIRPF.toLocaleString('es-ES')} %`,
    ];
  const imp = nombreImpuesto(p);
  const t = territorioFiscal(p.territorio);
  const out: string[] = [];
  out.push(
    p.regimenIVA === 'exento'
      ? `Actividad exenta de ${imp}: tus facturas no lo llevan`
      : `${imp} del ${impuestoPorDefecto(p).toLocaleString('es-ES')} % en tus facturas`,
  );
  const modelosIVA: Record<string, string> = { comun: '303', canarias: '420', 'pais-vasco': '303', navarra: 'F69' };
  if (p.regimenIVA === 'recargo') out.push(`Recargo de equivalencia: no presentas el ${modelosIVA[t.id] ?? '303'}`);
  else if (p.regimenIVA !== 'exento' && t.id !== 'ceuta-melilla')
    out.push(
      `${imp} cada trimestre (modelo ${modelosIVA[t.id]})${p.regimenIVA === 'caja' ? ', al cobrar las facturas' : ''}${p.regimenIVA === 'simplificado' ? ', régimen simplificado' : ''}`,
    );
  out.push(
    p.regimenIRPF === 'modulos'
      ? 'IRPF por módulos: pago trimestral con el modelo 131'
      : `IRPF en estimación directa ${p.regimenIRPF === 'normal' ? 'normal' : 'simplificada'}: pago trimestral con el modelo 130`,
  );
  return out;
}

/** Lo que Neto todavía no calcula del todo con esta configuración, para avisar sin engañar. */
export function avisosFiscales(p: PerfilNegocio): string[] {
  const out: string[] = [];
  if (!esEspana(p)) {
    out.push(
      'Neto calcula con los tipos que has puesto, pero no conoce las normas de tu país: confirma los importes y los plazos con tu asesor.',
    );
    return out;
  }
  const t = territorioFiscal(p.territorio);
  if (t.id === 'canarias')
    out.push('En Canarias, Neto calcula el IGIC con tus tipos; el formulario que presentas es el modelo 420.');
  if (t.id === 'ceuta-melilla')
    out.push(
      'El IPSI depende de tu ciudad y tu actividad, y en el IRPF tienes una bonificación: confírmalo con tu gestor.',
    );
  if (t.id === 'pais-vasco' || t.id === 'navarra')
    out.push(
      'Tus impuestos los gestiona la Hacienda foral, con sus propios modelos y plazos: confírmalos con tu gestor.',
    );
  if (p.regimenIRPF === 'modulos')
    out.push(
      'En módulos el IRPF no sale de tu beneficio real, sino de tus módulos: Neto aún no calcula el modelo 131. Algunas actividades en módulos llevan un 1 % de retención.',
    );
  if (p.regimenIVA === 'simplificado')
    out.push('El IVA del régimen simplificado también va por módulos: Neto aún no lo calcula.');
  if (p.regimenIVA === 'recargo')
    out.push(
      'En recargo de equivalencia el IVA lo pagas a tus proveedores con el recargo: no lo deduces ni presentas el 303.',
    );
  if (p.regimenIVA === 'exento')
    out.push('Con la actividad exenta no deduces el IVA de tus gastos: ese IVA pasa a ser parte del gasto.');
  if (p.clientePorDefecto === 'ue-empresa' && !p.roi)
    out.push(
      'Para facturar sin IVA a empresas de la UE necesitas estar en el ROI (modelo 036). Sin él, la factura lleva IVA.',
    );
  return out;
}
