import { jsPDF } from 'jspdf';
import type { Emisor, Cliente, Factura, Oferta } from '../db/types';
import { totalesFactura } from './facturas';
import { formatMoney } from './money';
export function documento(f: Factura | Oferta, e?: Emisor, c?: Cliente) {
  const pdf = new jsPDF(),
    color = e?.color || '#252832',
    titulo = 'estado' in f ? 'Presupuesto' : f.rectifica ? 'Factura rectificativa' : 'Factura';
  const dinero = (v: number) => formatMoney(v).replaceAll('\u00a0', ' ');
  const fecha = (s: string) => s.split('-').reverse().join('/');
  let y = 22;
  function linea(s: string, tam = 10, derecha = '') {
    pdf.setFontSize(tam);
    for (const texto of pdf.splitTextToSize(s || ' ', derecha ? 118 : 170)) {
      if (y > 274) {
        pdf.addPage();
        y = 22;
      }
      pdf.text(texto, 18, y);
      if (derecha) {
        pdf.text(derecha, 192, y, { align: 'right' });
        derecha = '';
      }
      y += tam * 0.55;
    }
  }
  pdf.setFillColor(color).rect(0, 0, 210, 4, 'F').setTextColor(color);
  if (e?.logo) {
    const img = pdf.getImageProperties(e.logo),
      k = Math.min(36 / img.width, 17 / img.height);
    pdf.addImage(e.logo, img.fileType, 192 - k * img.width, 10, k * img.width, k * img.height);
  }
  linea(titulo, 22);
  linea(f.numero, 13);
  y += 6;
  linea('Emisor · ' + [e?.nombre, e?.nif, e?.direccion, e?.email].filter(Boolean).join(' · '));
  linea('Cliente · ' + [f.clienteNombre, f.clienteNif || c?.nif, c?.direccion].filter(Boolean).join(' · '));
  y += 6;
  linea(
    'Fecha · ' + fecha(f.fecha) + '      ' + ('estado' in f ? 'Validez' : 'Vencimiento') + ' · ' + fecha(f.vencimiento),
  );
  y += 8;
  linea('Conceptos', 14);
  pdf.setTextColor('#292929');
  for (const l of f.lineas) linea(l.concepto + ' · IVA ' + l.tipoIVA + ' %', 11, dinero(l.base));
  const t = totalesFactura(f.lineas, f.retencion);
  y += 7;
  linea('Base imponible', 11, dinero(t.base));
  for (const v of t.porTipo) linea('IVA ' + v.tipo + ' %', 11, dinero(v.cuota));
  if (t.retencion) linea('Retención ' + f.retencion + ' %', 11, '- ' + dinero(t.retencion));
  pdf.setTextColor(color);
  linea('Total', 15, dinero(t.total));
  y += 8;
  linea(f.nota);
  return pdf;
}
