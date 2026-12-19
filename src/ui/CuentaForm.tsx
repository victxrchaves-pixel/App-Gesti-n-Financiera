import { ColorPicker } from './ColorPicker';
import { useState } from 'react';
import { config } from '../config/neto.config';
import { useAjustes } from '../db/hooks';
import { actualizarCuenta, borrarCuenta, crearCuenta } from '../db/repo';
import type { Ambito, Cuenta, TipoCuenta } from '../db/types';
import { AmountInput, useAmountField } from './AmountInput';
import { Modal, useConfirm, useToast } from './Modal';
import { Segmented } from './Segmented';
import { useEspacio } from './Espacio';

const TIPOS = config.tiposCuenta.map((t) => ({ valor: t.id as TipoCuenta, texto: t.nombre }));
const AMBITOS = [
  { valor: 'personal', texto: 'Personal' },
  { valor: 'negocio', texto: 'Negocio' },
] as const;

export function CuentaForm({
  cuenta,
  onClose,
  ambitoInicial,
}: {
  cuenta?: Cuenta;
  onClose: () => void;
  ambitoInicial?: Ambito;
}) {
  const ajustes = useAjustes();
  const confirmar = useConfirm();
  const avisar = useToast();
  const [color, elegir] = useState(cuenta?.color);
  const [nombre, setNombre] = useState(cuenta?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoCuenta>(cuenta?.tipo ?? 'banco');
  const espacio = useEspacio();
  const [ambito, setAmbito] = useState<Ambito>(cuenta?.ambito ?? ambitoInicial ?? espacio);
  const saldo = useAmountField(cuenta?.saldoInicial ?? undefined);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    if (!nombre.trim()) return setError('Ponle un nombre a la cuenta.');
    if (saldo.texto !== '' && saldo.cents === null) return setError('Escribe el saldo como 1.234,56.');
    try {
      const datos = { color, nombre: nombre.trim(), tipo, ambito, saldoInicial: saldo.cents ?? 0 };
      if (cuenta) await actualizarCuenta(cuenta.id, datos);
      else await crearCuenta(datos);
      avisar(cuenta ? 'Cuenta actualizada' : 'Cuenta creada');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la cuenta.');
    }
  };

  const eliminar = async () => {
    if (!cuenta) return;
    if (
      !(await confirmar({
        titulo: 'Eliminar cuenta',
        mensaje: `Se eliminará «${cuenta.nombre}» de tus cuentas y su saldo dejará de sumarse al total. El historial de movimientos se conserva para no alterar otras cuentas. Las metas vinculadas quedarán pausadas.`,
        confirmar: 'Eliminar cuenta',
        peligro: true,
      }))
    )
      return;
    try {
      await borrarCuenta(cuenta.id);
      avisar('Cuenta eliminada');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la cuenta.');
    }
  };

  return (
    <Modal titulo={cuenta ? 'Editar cuenta' : 'Nueva cuenta'} onClose={onClose}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="cf-nombre">
            Nombre
          </label>
          <input
            id="cf-nombre"
            className="input"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              setError(null);
            }}
            placeholder="p. ej. Cuenta nómina"
            data-autofocus
            maxLength={60}
          />
        </div>
        <div className="field">
          <span className="field-label">Tipo</span>
          {cuenta?.ahorroGeneral ? (
            <p className="field-hint">
              Ahorro general · reúne todas tus metas.{' '}
              <a className="text-link" href="#/metas">
                Ver metas
              </a>
            </p>
          ) : (
            <Segmented opciones={TIPOS} valor={tipo} onChange={setTipo} block etiqueta="Tipo de cuenta" />
          )}
        </div>
        {ajustes?.autonomo && !cuenta?.ahorroGeneral && (
          <div className="field">
            <span className="field-label">¿De quién es el dinero?</span>
            <Segmented opciones={AMBITOS} valor={ambito} onChange={setAmbito} block etiqueta="Ámbito" />
            <span className="field-hint">Las cuentas del negocio y las personales se cuentan por separado.</span>
          </div>
        )}
        <div className="field">
          <label className="field-label" htmlFor="cf-saldo">
            {cuenta?.ahorroGeneral ? 'Saldo inicial de ahorro' : cuenta ? 'Saldo inicial' : 'Saldo actual'}
          </label>
          <AmountInput
            id="cf-saldo"
            texto={saldo.texto}
            onChange={(t) => {
              saldo.setTexto(t);
              setError(null);
            }}
            permitirNegativo
          />
          <span className="field-hint">
            {cuenta?.ahorroGeneral
              ? 'El ahorro de las metas se suma automáticamente. El saldo inicial se incluye en la meta Ahorro general.'
              : cuenta
                ? 'El saldo con el que diste de alta la cuenta. El saldo actual se calcula sumando los movimientos.'
                : 'Lo que tienes hoy. A partir de aquí, el saldo se actualiza con tus movimientos.'}
          </span>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <ColorPicker
          etiqueta="Color de cuenta"
          valor={color ?? ''}
          onChange={elegir}
          restablecer={() => elegir(undefined)}
        />
        <div className="modal-footer">
          {cuenta && (
            <>
              <button type="button" className="btn btn-ghost left" onClick={eliminar}>
                Borrar
              </button>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
