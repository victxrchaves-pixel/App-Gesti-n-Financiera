import { useLayoutEffect } from 'react';
import { useAjustes } from '../db/hooks';
import { variablesTema } from '../lib/colors';
export function Theme() {
  const ajustes = useAjustes();
  useLayoutEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      (document.documentElement.dataset.tema =
        ajustes?.tema === 'oscuro' || (ajustes?.tema === 'sistema' && query.matches) ? 'oscuro' : 'claro');
    apply();
    query.addEventListener('change', apply);
    for (const [key, value] of Object.entries(variablesTema(ajustes)))
      document.documentElement.style.setProperty(key, value);
    return () => query.removeEventListener('change', apply);
  }, [ajustes]);
  return null;
}
