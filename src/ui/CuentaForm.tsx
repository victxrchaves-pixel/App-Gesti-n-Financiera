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
import { codigoMoneda, simboloDe } from '../lib/money';
import { cambiosActuales, hayCambio } from '../lib/cambio';
import { shortDate } from '../lib/dates';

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
  const principal = codigoMoneda();
  const [moneda, setMoneda] = useState(cuenta?.moneda ?? principal);
  const saldo = useAmountField(cuenta?.saldoInicial ?? undefined, moneda);
  // Otra moneda solo donde hay cambio publicado; la cuenta general de ahorro va en la principal.
  const monedas = config.fiscal.monedas.filter(
    (m) => m.codigo === principal || m.codigo === cuenta?.moneda || hayCambio(m.codigo, principal),
  );
  const puedeOtraMoneda = !cuenta?.ahorroGeneral && !(tipo === 'ahorro' && ambito === 'personal') && monedas.length > 1;
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    if (!nombre.trim()) return setError('Ponle un nombre a la cuenta.');
    if (saldo.texto !== '' && saldo.cents === null) return setError('Revisa el saldo: no es un importe válido.');
    try {
      const datos = {
        color,
        nombre: nombre.trim(),
        tipo,
        ambito,
        saldoInicial: saldo.cents ?? 0,
        moneda: puedeOtraMoneda ? moneda : principal,
      };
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
        {puedeOtraMoneda && (
          <div className="field">
            <label className="field-label" htmlFor="cf-moneda">
              Moneda
            </label>
            <select
              id="cf-moneda"
              className="select"
              value={moneda}
              onChange={(e) => {
                setMoneda(e.target.value);
                setError(null);
              }}
            >
              {monedas.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nombre} ({simboloDe(m.codigo)})
                </option>
              ))}
            </select>
            {moneda !== principal && (
              <span className="field-hint">
                Apuntas sus movimientos en {simboloDe(moneda)}. En tus totales cuenta en {simboloDe(principal)} al
                cambio del día del Banco Central Europeo
                {cambiosActuales().fecha ? ` (último, ${shortDate(cambiosActuales().fecha)})` : ''}.
              </span>
            )}
          </div>
        )}
        <div className="field">
          <label className="field-label" htmlFor="cf-saldo">
            {cuenta?.ahorroGeneral ? 'Saldo inicial de ahorro' : cuenta ? 'Saldo inicial' : 'Saldo actual'}
          </label>
          <AmountInput
            id="cf-saldo"
            moneda={moneda}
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
