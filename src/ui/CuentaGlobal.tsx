import { useState } from 'react';
import { nubeDisponible, olvidarAvisoDelEnlace } from '../lib/nube';
import { CuentaFlujo } from './CuentaFlujo';
import { useCuenta } from './useCuenta';

/**
 * Si al volver de Google algo falló (p. ej., se abrió en otro navegador), lo enseña en la pantalla de la
 * cuenta. Entrar, traer los datos y elegir cuáles usar lo hace la puerta de la app (ver PuertaCuenta).
 */
export function CuentaGlobal() {
  const cuenta = useCuenta();
  const [cerrado, setCerrado] = useState(false);
  if (!nubeDisponible || cerrado || !cuenta.errorEnlace || cuenta.userId) return null;
  return (
    <CuentaFlujo
      onClose={() => {
        setCerrado(true);
        olvidarAvisoDelEnlace();
      }}
      errorInicial={cuenta.errorEnlace}
    />
  );
}
