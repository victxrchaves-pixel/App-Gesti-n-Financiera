import { useState } from 'react';
import { actualizarCliente, borrarCliente } from '../db/facturas';
import { useAjustes, useClientes, useFacturas } from '../db/hooks';
import type { Cliente, TipoCliente } from '../db/types';
import { perfilNegocio } from '../lib/facturas';
import { tiposCliente, type TipoClienteInfo } from '../lib/fiscal';
import { contar } from '../lib/plural';
import { Icon } from './Icon';
import { Modal, useConfirm, useToast } from './Modal';

function FilaCliente({
  cliente,
  facturas,
  tipos,
  habitual,
}: {
  cliente: Cliente;
  facturas: number;
  tipos: TipoClienteInfo[];
  habitual: TipoCliente;
}) {
  const avisar = useToast();
  const confirmar = useConfirm();
  const [nombre, setNombre] = useState(cliente.nombre);
  const [nif, setNif] = useState(cliente.nif);

  const guardar = async () => {
    if (nombre.trim() === cliente.nombre && nif.trim().toUpperCase() === cliente.nif) return;
    try {
      await actualizarCliente(cliente.id, { nombre, nif });
      avisar('Cliente actualizado');
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar.');
      setNombre(cliente.nombre);
      setNif(cliente.nif);
    }
  };

  const cambiarTipo = async (tipo: TipoCliente) => {
    try {
      await actualizarCliente(cliente.id, { nombre: cliente.nombre, nif: cliente.nif, tipo });
      avisar('Cliente actualizado');
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  };

  const borrar = async () => {
    const ok = await confirmar({
      titulo: `Borrar «${cliente.nombre}»`,
      mensaje: 'No tiene facturas.',
      confirmar: 'Borrar',
    });
    if (!ok) return;
    await borrarCliente(cliente.id);
    avisar('Cliente borrado');
  };

  return (
    <li className="client-row">
      <input
        className="input"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onBlur={() => void guardar()}
        aria-label="Nombre del cliente"
        maxLength={120}
      />
      <input
        className="input client-nif"
        value={nif}
        onChange={(e) => setNif(e.target.value)}
        onBlur={() => void guardar()}
        aria-label={`NIF de ${cliente.nombre}`}
        placeholder="NIF"
        maxLength={20}
      />
      <select
        className="input client-tipo"
        value={cliente.tipo ?? habitual}
        onChange={(e) => void cambiarTipo(e.target.value as TipoCliente)}
        aria-label={`Tipo de cliente de ${cliente.nombre}`}
      >
        {tipos.map((t) => (
          <option key={t.id} value={t.id}>
            {t.titulo}
          </option>
        ))}
      </select>
      <span className="faint client-count">{contar(facturas, 'factura', 'facturas')}</span>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => void borrar()}
        disabled={facturas > 0}
        aria-label={`Borrar ${cliente.nombre}`}
        title={facturas > 0 ? 'Tiene facturas: no se puede borrar' : 'Borrar cliente'}
      >
        <Icon name="papelera" size={18} />
      </button>
    </li>
  );
}

export function ClientesModal({ onClose }: { onClose: () => void }) {
  const clientes = useClientes();
  const facturas = useFacturas();
  const perfil = perfilNegocio(useAjustes()?.negocio);
  const tipos = tiposCliente(perfil);
  const habitual = perfil.clientePorDefecto ?? 'nacional-empresa';
  const usos = new Map<string, number>();
  for (const f of facturas) if (f.clienteId) usos.set(f.clienteId, (usos.get(f.clienteId) ?? 0) + 1);

  return (
    <Modal titulo="Clientes" onClose={onClose}>
      <div className="modal-body">
        {clientes.length === 0 ? (
          <p className="muted">Los clientes se guardan solos al registrar una factura.</p>
        ) : (
          <>
            <p className="field-hint">
              Cambia el nombre o el NIF y se guarda al salir del campo. El tipo decide el IVA y la retención de sus
              facturas.
            </p>
            <ul className="client-list">
              {clientes.map((c) => (
                <FilaCliente key={c.id} cliente={c} facturas={usos.get(c.id) ?? 0} tipos={tipos} habitual={habitual} />
              ))}
            </ul>
          </>
        )}
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Hecho
          </button>
        </div>
      </div>
    </Modal>
  );
}
