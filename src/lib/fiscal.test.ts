import { describe, expect, it } from 'vitest';
import { perfilNegocio, validarPerfilNegocio } from './facturas';
import {
  avisosFiscales,
  fiscalidadCliente,
  nombreImpuesto,
  resumenFiscal,
  tiposCliente,
  tiposImpuesto,
} from './fiscal';
import { deduciblesSugeridos } from './gastosNegocio';
import { establecerMoneda, formatMoney, simboloMoneda } from './money';

const hoy = '2026-03-10';

describe('fiscalidad por tipo de cliente (España)', () => {
  const pro = perfilNegocio({ actividad: 'profesional', roi: true });

  it('empresa española: IVA general y retención del 15 %', () => {
    expect(fiscalidadCliente(pro, 'nacional-empresa', hoy)).toEqual({ impuesto: 21, retencion: 15, mencion: null });
  });

  it('particular español: IVA, sin retención', () => {
    expect(fiscalidadCliente(pro, 'nacional-particular', hoy)).toMatchObject({ impuesto: 21, retencion: 0 });
  });

  it('cliente de Estados Unidos: sin IVA, sin retención y con la mención de no sujeta', () => {
    const f = fiscalidadCliente(pro, 'extranjero', hoy);
    expect(f.impuesto).toBe(0);
    expect(f.retencion).toBe(0);
    expect(f.mencion).toMatch(/no sujeta/);
  });

  it('venta de productos fuera de la UE: exportación exenta', () => {
    const emp = perfilNegocio({ actividad: 'empresarial' });
    expect(fiscalidadCliente(emp, 'extranjero', hoy).mencion).toMatch(/Exportación exenta/);
  });

  it('empresa de la UE con ROI: inversión del sujeto pasivo; sin ROI, con IVA', () => {
    expect(fiscalidadCliente(pro, 'ue-empresa', hoy)).toMatchObject({ impuesto: 0, retencion: 0 });
    expect(fiscalidadCliente(pro, 'ue-empresa', hoy).mencion).toMatch(/sujeto pasivo/);
    const sinRoi = perfilNegocio({ roi: false });
    expect(fiscalidadCliente(sinRoi, 'ue-empresa', hoy)).toMatchObject({ impuesto: 21, mencion: null });
  });

  it('actividad exenta: nunca lleva IVA y dice por qué', () => {
    const exenta = perfilNegocio({ regimenIVA: 'exento' });
    const f = fiscalidadCliente(exenta, 'nacional-empresa', hoy);
    expect(f.impuesto).toBe(0);
    expect(f.retencion).toBe(15);
    expect(f.mencion).toMatch(/exenta/);
  });

  it('nuevo autónomo: retención del 7 %', () => {
    const nuevo = perfilNegocio({ nuevoAutonomo: true, fechaAlta: '2025-06-01' });
    expect(fiscalidadCliente(nuevo, 'nacional-empresa', hoy).retencion).toBe(7);
  });
});

describe('territorios', () => {
  it('Canarias usa IGIC del 7 %', () => {
    const p = perfilNegocio({ territorio: 'canarias' });
    expect(nombreImpuesto(p)).toBe('IGIC');
    expect(fiscalidadCliente(p, 'nacional-empresa', hoy).impuesto).toBe(7);
    expect(tiposImpuesto(p)).toContain(9.5);
    expect(resumenFiscal(p).join(' ')).toMatch(/modelo 420/);
  });

  it('País Vasco y Navarra avisan de la Hacienda foral', () => {
    expect(avisosFiscales(perfilNegocio({ territorio: 'navarra' })).join(' ')).toMatch(/foral/);
  });
});

describe('fuera de España', () => {
  const mx = perfilNegocio({
    pais: 'MX',
    nombreImpuesto: 'IVA',
    ivaPorDefecto: 16,
    retencionPorDefecto: 10,
    clientePorDefecto: 'nacional-empresa',
  });

  it('usa el impuesto y la retención que puso la persona', () => {
    expect(fiscalidadCliente(mx, 'nacional-empresa', hoy)).toEqual({ impuesto: 16, retencion: 10, mencion: null });
    expect(fiscalidadCliente(mx, 'nacional-particular', hoy)).toMatchObject({ impuesto: 16, retencion: 0 });
    expect(fiscalidadCliente(mx, 'extranjero', hoy)).toMatchObject({ impuesto: 0, retencion: 0 });
  });

  it('no ofrece clientes «de la UE» fuera de la UE', () => {
    expect(tiposCliente(mx).map((t) => t.id)).toEqual(['nacional-empresa', 'nacional-particular', 'extranjero']);
    expect(tiposCliente(mx)[0].titulo).toMatch(/México/);
  });

  it('avisa de que confirme las normas de su país', () => {
    expect(avisosFiscales(mx)[0]).toMatch(/asesor/);
  });
});

describe('regímenes especiales', () => {
  it('módulos avisa del 131 y del simplificado', () => {
    const p = perfilNegocio({ regimenIRPF: 'modulos', regimenIVA: 'simplificado' });
    const a = avisosFiscales(p).join(' ');
    expect(a).toMatch(/131/);
    expect(a).toMatch(/simplificado/);
    expect(resumenFiscal(p).join(' ')).toMatch(/módulos/);
  });

  it('recargo y exenta no deducen el IVA de los gastos', () => {
    const base = { metrosVivienda: null, metrosTrabajo: null };
    expect(deduciblesSugeridos('software', { ...base, regimenIVA: 'recargo' }).iva).toBe(0);
    expect(deduciblesSugeridos('software', { ...base, regimenIVA: 'exento' }).iva).toBe(0);
    expect(deduciblesSugeridos('software', { ...base, regimenIVA: 'devengo' }).iva).toBe(100);
  });

  it('valida los nuevos campos', () => {
    expect(validarPerfilNegocio(perfilNegocio({ regimenIVA: 'recargo', regimenIRPF: 'modulos' }))).toBeNull();
    expect(validarPerfilNegocio(perfilNegocio({ ivaPorDefecto: 9.5, territorio: 'canarias' }))).toBeNull();
    expect(validarPerfilNegocio(perfilNegocio({ pais: 'españa' }))).toMatch(/país/);
    expect(validarPerfilNegocio(perfilNegocio({ ivaPorDefecto: 120 }))).toMatch(/impuesto/);
    expect(validarPerfilNegocio(perfilNegocio({ clientePorDefecto: 'marte' as unknown as 'extranjero' }))).toMatch(
      /facturas/,
    );
  });
});

describe('moneda', () => {
  it('cambia el símbolo de todos los importes', () => {
    establecerMoneda('USD');
    expect(simboloMoneda()).toBe('$');
    expect(formatMoney(123456)).toBe('1.234,56\u00a0$');
    establecerMoneda('GBP');
    expect(formatMoney(100)).toBe('1,00\u00a0£');
    establecerMoneda(undefined);
    expect(formatMoney(123456)).toBe('1.234,56\u00a0€');
  });
});
