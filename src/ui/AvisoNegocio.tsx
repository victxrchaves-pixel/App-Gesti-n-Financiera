import { useAjustes } from '../db/hooks';
import { ir } from '../router';
import { Icon } from './Icon';

/** En el Inicio personal, mientras el modo autónomo esté activo y el negocio sin configurar. */
export function AvisoNegocio() {
  const ajustes = useAjustes();
  if (!ajustes?.autonomo || ajustes.negocio) return null;
  return (
    <button type="button" className="aviso-negocio" onClick={() => ir('negocio')}>
      <span className="aviso-negocio-icono" aria-hidden="true">
        <Icon name="negocio" size={20} />
      </span>
      <span className="aviso-negocio-texto">
        <b>Configura tu negocio</b>
        <small>Facturas, gastos e impuestos, listos en un minuto.</small>
      </span>
      <span className="aviso-negocio-flecha" aria-hidden="true">
        <Icon name="derecha" size={16} />
      </span>
    </button>
  );
}
