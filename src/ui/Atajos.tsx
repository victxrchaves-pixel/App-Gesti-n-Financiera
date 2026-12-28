import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Modal } from './Modal';
import { MovimientoForm } from './MovimientoForm';
import { FacturaForm } from './FacturaForm';
import { GastoNegocioForm } from './GastoNegocioForm';
import type { TipoMovimiento } from '../db/types';
import { escucharAtajos } from '../lib/atajos';
export function Atajos({ negocio }: { negocio: boolean }) {
  const [modo, abrir] = useState<TipoMovimiento | 'menu' | 'factura' | 'gastoFiscal'>();
  const cerrar = () => abrir(undefined);
  // Un widget del iPhone pide un formulario: siempre el de lo personal.
  useEffect(() => escucharAtajos((tipo) => abrir(tipo)), []);
  return (
    <>
      <button
        type="button"
        className="btn btn-primary crear-movil"
        aria-label="Acciones rápidas"
        onClick={() => abrir('menu')}
      >
        <Plus />
      </button>
      {modo === 'menu' ? (
        <Modal titulo={negocio ? 'Nuevo en Negocio' : 'Nuevo en Personal'} onClose={cerrar} pequeno>
          <div className="modal-body">
            <button className="btn btn-primary" onClick={() => abrir(negocio ? 'gastoFiscal' : 'gasto')}>
              Registrar gasto
            </button>
            <button className="btn btn-secondary" onClick={() => abrir(negocio ? 'factura' : 'ingreso')}>
              {negocio ? 'Nueva factura' : 'Nuevo ingreso'}
            </button>
            <button className="btn btn-secondary" onClick={() => abrir('transferencia')}>
              Mover dinero
            </button>
          </div>
        </Modal>
      ) : modo === 'factura' ? (
        <FacturaForm onClose={cerrar} />
      ) : modo === 'gastoFiscal' ? (
        <GastoNegocioForm onClose={cerrar} />
      ) : modo ? (
        <MovimientoForm tipoInicial={modo} onClose={cerrar} />
      ) : null}
    </>
  );
}
