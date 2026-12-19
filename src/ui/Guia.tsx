import { useState } from 'react';
import { db } from '../db/db';
import { ir, type Ruta } from '../router';
const id = db.name + '.guia';
const pasos: Record<string, [Ruta, string, string][]> = {
  personal: [
    ['inicio', 'Tu saldo', 'El ojo oculta el saldo principal. Usa Gasto para anotar tu primera compra.'],
    [
      'movimientos',
      'Movimientos',
      'Abre un movimiento para dividirlo entre categorías, adjuntar un ticket o duplicarlo.',
    ],
    ['presupuestos', 'Presupuesto mensual', 'Elige un límite por categoría para calcular cuánto puedes gastar al día.'],
    ['metas', 'Metas de ahorro', 'Define un objetivo y una aportación mensual. La foto es opcional.'],
    ['informes', 'Informes', 'Compara meses y consulta tu previsión de saldo.'],
  ],
  negocio: [
    ['negocio', 'Tu negocio', 'Revisa las facturas pendientes y registra un cobro total o parcial.'],
    ['contactos', 'Clientes y proveedores', 'Crea una ficha para consultar el historial de pagos y su margen directo.'],
    ['facturas', 'Facturas', 'Configura los datos fiscales y el diseño del PDF antes de compartirlo.'],
    ['agenda', 'Calendario', 'Selecciona un día para consultar pagos y vencimientos.'],
    ['impuestos', 'Impuestos', 'Revisa las estimaciones y exporta el trimestre para tu gestoría.'],
  ],
};
export function iniciarGuia(espacio: string) {
  sessionStorage.setItem(id, espacio + '-0');
  ir(pasos[espacio][0][0]);
}
export function Guia({ ruta }: { ruta: Ruta }) {
  const [valor, set] = useState(() => sessionStorage.getItem(id));
  const [espacio, n] = (valor ?? '').split('-'),
    i = Number(n),
    lista = pasos[espacio],
    paso = lista?.[i];
  if (!paso || paso[0] !== ruta) return null;
  const salir = () => {
    sessionStorage.removeItem(id);
    set(null);
  };
  return (
    <aside className="card biz-stack" style={{ marginBottom: 18 }}>
      <div className="biz-line">
        <b>
          {i + 1} / {lista.length} · {paso[1]}
        </b>
        <button className="text-link" onClick={salir}>
          Salir de la guía
        </button>
      </div>
      <div className="biz-line">
        <span>{paso[2]}</span>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (!lista[i + 1]) return salir();
            sessionStorage.setItem(id, espacio + '-' + (i + 1));
            ir(lista[i + 1][0]);
          }}
        >
          {lista[i + 1] ? 'Siguiente' : 'Terminar'}
        </button>
      </div>
    </aside>
  );
}
