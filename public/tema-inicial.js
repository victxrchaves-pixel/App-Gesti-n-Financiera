// Antes de pintar nada: el tema que se usó la última vez (lo guarda src/ui/Theme.tsx), o el del sistema.
try {
  var tema = localStorage.getItem('neto-tema');
  if (tema !== 'claro' && tema !== 'oscuro')
    tema = matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  document.documentElement.dataset.tema = tema;
} catch (e) {
  // Sin almacenamiento: se queda en claro hasta que React lo decida.
}
