import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';
import { Modal } from './Modal';
import { useFacturas, useClientes, useCuentas, useMovimientos } from '../db/hooks';
import { formatMoney } from '../lib/money';
import type { Ruta } from '../router';
export function Buscar({ negocio, menu }: { negocio: boolean; menu: { ruta: Ruta; texto: string }[] }) {
  const [abierto, abrir] = useState(false),
    [texto, set] = useState('');
  const cerrar = () => {
    abrir(false);
    set('');
  };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        abrir(true);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const cuentas = useCuentas().filter((c) => !c.eliminada && c.ambito === (negocio ? 'negocio' : 'personal')),
    movs = useMovimientos(),
    fs = useFacturas(),
    clientes = useClientes();
  const q = texto.trim().toLowerCase();
  const resultados = abierto
    ? [
        ...menu,
        { ruta: 'ajustes', texto: 'Ajustes' },
        ...(!q
          ? []
          : [
              ...cuentas.map((c) => ({ ruta: negocio ? 'negocio-cuentas' : 'cuentas', texto: c.nombre })),
              ...(negocio
                ? [
                    ...clientes.map((c) => ({ ruta: 'contactos', texto: c.nombre })),
                    ...fs.map((f) => ({ ruta: 'facturas', texto: f.numero + ' · ' + f.clienteNombre })),
                  ]
                : []),
              ...movs
                .filter((m) => cuentas.some((c) => c.id === m.cuentaId) && m.nota)
                .map((m) => ({
                  ruta: negocio ? 'negocio-movimientos' : 'movimientos',
                  texto: m.nota + ' · ' + formatMoney(m.importe),
                })),
            ]),
      ]
        .filter((r) => r.texto.toLowerCase().includes(q))
        .slice(0, 12)
    : [];
  return (
    <>
      <button className="nav-link neto-search" onClick={() => abrir(true)}>
        <Search size={18} />
        <span>Buscar</span>
        <small>⌘ K</small>
      </button>
      {abierto && (
        <Modal titulo="Buscar en Neto" onClose={cerrar}>
          <div className="modal-body">
            <input
              type="search"
              autoFocus
              className="input"
              placeholder="Secciones, cuentas y movimientos"
              value={texto}
              onChange={(e) => set(e.target.value)}
            />
            {resultados.map((r, i) => (
              <a key={i} href={'#/' + r.ruta} className="btn btn-secondary" onClick={cerrar}>
                {r.texto}
              </a>
            ))}
            {!resultados.length && <p>Sin resultados</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
