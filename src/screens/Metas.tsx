import { PageHeader } from '../layout/Shell';
import { GoalPlans } from '../ui/GoalPlans';
import { useEsMovil } from '../ui/hoja';
export function Metas() {
  // En el móvil la cabecera la pone el propio panel, con el botón para crear una meta.
  if (useEsMovil()) return <GoalPlans completo />;
  return (
    <>
      <PageHeader titulo="Metas" subtitulo="Lo que reservas hoy, lo que haces posible mañana." />
      <GoalPlans completo />
    </>
  );
}
