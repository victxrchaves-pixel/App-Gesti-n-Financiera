import { Icon } from './Icon';
import { dejarFantasma, useHoja } from './hoja';
import { vibrar } from '../lib/haptica';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export function Modal({
  titulo,
  onClose,
  children,
  pequeno = false,
  amplio = false,
  clase,
  cabecera,
}: {
  titulo: string;
  onClose: () => void;
  children: ReactNode;
  pequeno?: boolean;
  amplio?: boolean;
  /** Clase extra de la ventana, para variantes como el alta rápida en el móvil. */
  clase?: string;
  /** Sustituye al título visible (el título sigue para lectores de pantalla). */
  cabecera?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Si se cierra con la animación (X, fuera, Escape o arrastrando), ya ha bajado: no hace falta la copia.
  const salidaHecha = useRef(false);
  const { cerrarAnimado } = useHoja(ref, () => {
    salidaHecha.current = true;
    onClose();
  });
  // Cerrada desde fuera (al guardar, Cancelar…): una copia baja en su lugar. Va en un efecto de
  // diseño porque su limpieza corre antes de que React quite la ventana de la página. El margen
  // de tiempo evita la copia en el montaje doble de React en desarrollo.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const abiertaEn = performance.now();
    // Si se cierra justo después de enviar su formulario, es que se ha guardado: vibra como éxito.
    let enviadoEn = -Infinity;
    const alEnviar = () => (enviadoEn = performance.now());
    dialog?.addEventListener('submit', alEnviar);
    return () => {
      dialog?.removeEventListener('submit', alEnviar);
      if (performance.now() - enviadoEn < 1500) vibrar('exito');
      if (dialog && !salidaHecha.current && performance.now() - abiertaEn > 150) dejarFantasma(dialog);
    };
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const primero =
      dialog?.querySelector<HTMLElement>('[data-autofocus]') ??
      dialog?.querySelector<HTMLElement>(
        '.modal-body input, .modal-body select, .modal-body button, .modal-footer button',
      );
    primero?.focus();
    return () => {
      dialog?.close();
      // Si el botón que abrió la ventana ya no existe, el foco iría al principio de la página
      // (el enlace «Saltar al contenido»). Se deja en el contenido, donde estaba la persona.
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (!a || a === document.body || a.classList.contains('skip-link'))
          document.getElementById('contenido')?.focus({ preventScroll: true });
      });
    };
  }, []);

  return (
    <dialog
      className={`modal${pequeno ? ' modal-sm' : ''}${amplio ? ' modal-wide' : ''}${clase ? ` ${clase}` : ''}`}
      aria-label={titulo}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        cerrarAnimado();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cerrarAnimado();
      }}
    >
      <div className="modal-heading">
        <h2 className={cabecera ? 'sr-only' : 'modal-title'}>{titulo}</h2>
        {cabecera}
        <button
          type="button"
          className="btn btn-ghost btn-icon modal-close"
          aria-label="Cerrar ventana"
          onClick={cerrarAnimado}
        >
          <Icon name="cerrar" size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

// ── Confirmación (window.confirm no funciona en la app de escritorio) ───────

interface PeticionConfirmar {
  titulo: string;
  mensaje: ReactNode;
  confirmar: string;
  peligro?: boolean;
}

const ConfirmContext = createContext<(p: PeticionConfirmar) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [peticion, setPeticion] = useState<(PeticionConfirmar & { resolver: (v: boolean) => void }) | null>(null);
  const confirmar = useCallback(
    (p: PeticionConfirmar) => new Promise<boolean>((resolver) => setPeticion({ ...p, resolver })),
    [],
  );
  const cerrar = (v: boolean) => {
    if (v && peticion?.peligro) vibrar('fuerte');
    peticion?.resolver(v);
    setPeticion(null);
  };
  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      {peticion && (
        <Modal titulo={peticion.titulo} onClose={() => cerrar(false)} pequeno>
          <div className="muted">{peticion.mensaje}</div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => cerrar(false)}>
              Cancelar
            </button>
            <button
              className={`btn ${peticion.peligro ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => cerrar(true)}
              data-autofocus
            >
              {peticion.confirmar}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);

// ── Avisos breves ───────────────────────────────────────────────────────────

const ToastContext = createContext<(texto: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; texto: string; saliendo?: boolean }[]>([]);
  const avisar = useCallback((texto: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, texto }]);
    // Primero se va animado y después se quita.
    setTimeout(() => setToasts((t) => t.map((x) => (x.id === id ? { ...x, saliendo: true } : x))), 2600);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2850);
  }, []);
  return (
    <ToastContext.Provider value={avisar}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.saliendo ? ' toast-saliendo' : ''}`}>
            {t.texto}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
