import { useEffect, useState } from 'react';
import type { Cliente, Emisor, Oferta } from '../db/types';
export function VistaDocumento({
  datos,
  oferta,
  cliente,
  emisor,
}: {
  datos: Oferta;
  oferta: boolean;
  cliente?: Cliente;
  emisor?: Emisor;
}) {
  const [url, set] = useState(''),
    [error, fallo] = useState(false);
  useEffect(() => {
    let revocado = false,
      enlace = '';
    const timer = setTimeout(async () => {
      try {
        const { documento } = await import('../lib/documento');
        if (revocado) return;
        const { estado: _, ...f } = datos;
        const pdf = documento(
          oferta
            ? datos
            : {
                ...f,
                clienteId: cliente?.id ?? null,
                cobradaEn: null,
                movimientoId: null,
                creadaEn: '',
                actualizadaEn: '',
              },
          emisor,
          cliente,
        );
        enlace = URL.createObjectURL(pdf.output('blob'));
        set(enlace);
        fallo(false);
      } catch {
        fallo(true);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      revocado = true;
      if (enlace) URL.revokeObjectURL(enlace);
    };
  }, [datos, oferta, cliente, emisor]);
  return error ? (
    <small>Revisa los datos del documento.</small>
  ) : url ? (
    <>
      <iframe
        style={{ width: '100%', height: '48vh', border: 0, borderRadius: 12 }}
        title="Vista previa del documento"
        src={url + '#toolbar=0&view=FitH'}
      />
      <a className="text-link" download={datos.numero + '.pdf'} href={url}>
        Descargar vista previa
      </a>
    </>
  ) : (
    <small>Preparando PDF…</small>
  );
}
