import { useState } from 'react';
export function Foto({
  valor,
  cambiar,
  ticket = false,
}: {
  valor?: string;
  cambiar: (v?: string) => void;
  ticket?: boolean;
}) {
  const [estado, set] = useState('');
  return (
    <div className="biz-stack">
      <label className="field">
        {ticket ? 'Foto del ticket' : 'Imagen de la meta'} · opcional
        <input
          className="input"
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            if (file.size > 15000000) return set('Elige una imagen de hasta 15 MB.');
            set('Procesando…');
            try {
              const img = await createImageBitmap(file),
                canvas = document.createElement('canvas'),
                k = Math.min(1, (ticket ? 1800 : 1024) / Math.max(img.height, img.width));
              canvas.width = Math.max(1, img.width * k);
              canvas.height = Math.max(1, img.height * k);
              const ctx = canvas.getContext('2d')!;
              ctx.fillStyle = 'white';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              img.close();
              cambiar(canvas.toDataURL('image/jpeg', 0.84));
              set('');
            } catch {
              set('La imagen no se puede leer. Prueba con JPG o PNG.');
            }
          }}
        />
      </label>
      {estado && <small role="status">{estado}</small>}
      {valor && (
        <div className="biz-line">
          <a href={valor} download={ticket ? 'ticket.jpg' : 'meta.jpg'}>
            <img
              alt={ticket ? 'Descargar ticket' : 'Descargar foto'}
              style={{ maxHeight: 130, maxWidth: '100%', borderRadius: 12 }}
              src={valor}
            />
          </a>
          <button type="button" className="btn btn-ghost" onClick={() => cambiar()}>
            Quitar foto
          </button>
        </div>
      )}
    </div>
  );
}
