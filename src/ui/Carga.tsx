import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

/** Las letras del logotipo de Neto, en el orden en que se leen (el SVG oficial, por separado). */
export const LETRAS_NETO: readonly (readonly [string, string])[] = [
  [
    'n',
    'M262.831 598.883C294.272 538.671 323.811 472.173 344.38 407.716C359.766 359.494 379.004 283.137 361.365 236.522C356.59 223.912 347.563 215.129 335.32 210.175C322.44 204.959 309.152 205.212 296.402 211.366C244.695 236.318 206.316 317.304 187.168 370.562C159.547 447.393 144.74 527.913 142.504 609.911L45.7247 609.984L5.70538 609.813C3.37099 609.323 0.040811 607.331 0.040811 604.083L0 116.513C0 112.718 1.49368 108.335 5.73803 108.327L91.2779 108.139C95.408 108.523 98.126 111.257 97.8404 115.648L97.9791 328.298C120.858 269.579 149.45 212.73 193.534 167.127C241.299 117.811 304.728 92.2717 371.25 118.742C428.402 141.49 458.471 191.369 464.691 251.5C469.604 299.061 461.769 348.606 449.966 394.967C431.944 465.758 401.572 538.867 369.936 604.54C368.042 608.482 365.953 609.976 361.414 609.976L269.369 609.96C266.227 609.96 263.949 608.85 262.611 606.629C261.125 604.173 261.109 602.181 262.831 598.883Z',
  ],
  [
    'e',
    'M739.23 621.868C690.917 621.868 648.154 611.422 610.939 590.53C574.378 568.985 545.325 539.279 523.78 501.412C502.888 463.545 492.442 419.475 492.442 369.204C492.442 318.932 502.888 274.536 523.78 236.016C544.672 196.843 573.725 166.484 610.939 144.939C648.154 123.394 691.244 112.622 740.21 112.622C787.87 112.622 829.328 123.068 864.583 143.96C900.492 164.852 928.239 192.926 947.825 228.182C967.412 263.437 977.205 302.936 977.205 346.679C977.205 353.208 977.205 360.39 977.205 368.224C977.205 373.79 976.813 379.944 976.029 386.687C975.626 390.147 972.659 392.707 969.175 392.707H578.767C574.901 392.707 571.767 389.573 571.767 385.707V327.238C571.767 323.372 574.901 320.238 578.767 320.238H862.095C866.108 320.238 869.316 316.865 868.921 312.872C865.645 279.754 852.447 253.156 829.328 233.078C805.171 211.533 775.465 200.761 740.21 200.761C714.747 200.761 691.244 206.637 669.699 218.388C648.154 229.487 630.852 246.136 617.795 268.334C604.737 289.879 598.208 317.626 598.208 351.576V378.997C598.208 411.641 604.737 439.715 617.795 463.218C630.852 486.069 647.827 503.371 668.719 515.122C690.264 526.874 713.768 532.75 739.23 532.75C767.957 532.75 792.114 526.221 811.7 513.164C830.004 500.961 843.746 484.767 852.927 464.583C854.102 462.001 856.641 460.28 859.478 460.28H954.296C958.922 460.28 962.277 464.69 960.86 469.094C952.11 496.301 938.298 521.111 919.425 543.523C899.186 567.679 873.724 586.939 843.038 601.302C813.006 615.013 778.403 621.868 739.23 621.868Z',
  ],
  [
    't',
    'M1189.79 610.116C1159.76 610.116 1134.3 606.526 1113.41 599.344C1092.51 592.162 1076.84 578.452 1066.4 558.212C1055.95 537.973 1050.73 508.594 1050.73 470.074V208.116C1050.73 204.25 1047.6 201.116 1043.73 201.116H974.487C970.621 201.116 967.487 197.982 967.487 194.116V117.04C967.487 113.174 970.621 110.04 974.487 110.04H1043.73C1047.6 110.04 1050.73 106.906 1050.73 103.04V7C1050.73 3.134 1053.86 0 1057.73 0H1151.45C1155.32 0 1158.45 3.13401 1158.45 7V103.04C1158.45 106.906 1161.59 110.04 1165.45 110.04H1281.7C1285.57 110.04 1288.7 113.174 1288.7 117.04V194.116C1288.7 197.982 1285.57 201.116 1281.7 201.116H1165.45C1161.59 201.116 1158.45 204.25 1158.45 208.116V455.384C1158.45 474.317 1160.09 488.354 1163.35 497.495C1167.27 505.982 1173.8 511.531 1182.94 514.143C1192.73 516.755 1206.77 518.06 1225.05 518.06H1276.81C1280.67 518.06 1283.81 521.194 1283.81 525.06V603.116C1283.81 606.982 1280.67 610.116 1276.81 610.116H1189.79Z',
  ],
  [
    'o',
    'M1540.69 621.868C1492.37 621.868 1448.96 611.422 1410.44 590.53C1371.92 568.985 1341.23 538.952 1318.38 500.433C1296.18 461.913 1285.08 417.517 1285.08 367.245C1285.08 316.32 1296.18 271.925 1318.38 234.057C1341.23 195.538 1371.92 165.832 1410.44 144.939C1449.61 123.394 1493.03 112.622 1540.69 112.622C1589.65 112.622 1633.07 123.394 1670.94 144.939C1709.46 165.832 1739.82 195.538 1762.01 234.057C1784.86 271.925 1796.29 316.32 1796.29 367.245C1796.29 417.517 1784.86 461.913 1762.01 500.433C1739.82 538.952 1709.46 568.985 1670.94 590.53C1632.42 611.422 1589 621.868 1540.69 621.868ZM1539.71 528.833C1566.48 528.833 1590.63 522.957 1612.18 511.205C1634.38 498.8 1652 480.846 1665.06 457.342C1678.12 433.186 1684.65 403.153 1684.65 367.245C1684.65 331.337 1678.12 301.631 1665.06 278.127C1652 253.97 1634.38 236.016 1612.18 224.264C1590.63 211.86 1567.13 205.657 1541.67 205.657C1515.55 205.657 1491.39 211.86 1469.2 224.264C1447 236.016 1429.37 253.97 1416.31 278.127C1403.26 301.631 1396.73 331.337 1396.73 367.245C1396.73 403.153 1403.26 433.186 1416.31 457.342C1429.37 480.846 1446.67 498.8 1468.22 511.205C1490.42 522.957 1514.25 528.833 1539.71 528.833Z',
  ],
];

/*
 * La animación sigue donde iba al pasar de una pantalla de carga a otra (de `index.html` a
 * React, o de «Abriendo» a «Trayendo tus datos»), en vez de empezar de nuevo: todas cuentan
 * desde el mismo momento. Si hace rato que no había ninguna, empieza otra vez.
 */
let origen: number | null = null;
let ultimoFin = -Infinity;
/** Logotipos en pantalla. React monta el nuevo antes de desmontar el anterior, así que cuenta. */
let montados = 0;

function desfaseInicial(ahora = performance.now()): number {
  if (origen === null) {
    // La primera: la de `index.html` empezó al pintarse la página.
    const pintado = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    origen = pintado !== undefined && pintado < ahora ? pintado : ahora;
  } else if (montados === 0 && ahora - ultimoFin > 150) origen = ahora;
  return Math.round(origen - ahora);
}

function montar() {
  montados++;
}
function desmontar(ahora = performance.now()) {
  montados = Math.max(0, montados - 1);
  ultimoFin = ahora;
}

/** Lo que tarda en enseñarse el texto de debajo: si la app abre antes, solo se ve el logotipo. */
export const ESPERA_TEXTO = 700;

/** Cuánto falta para enseñar el texto, contando desde que empezó la carga (0 si ya toca). */
function retrasoTexto(ahora = performance.now()): number {
  if (origen === null) return ESPERA_TEXTO;
  return Math.max(0, Math.round(ESPERA_TEXTO - (ahora - origen)));
}

/** Solo para tests. */
export const _pruebas = {
  desfaseInicial,
  retrasoTexto,
  montar,
  desmontar,
  reiniciar() {
    origen = null;
    ultimoFin = -Infinity;
    montados = 0;
  },
};

/** El logotipo entero: las letras suben una a una y luego laten en ola mientras se espera. */
export function LogoCarga({ quieto = false }: { quieto?: boolean }) {
  const [desfase] = useState(desfaseInicial);
  useEffect(() => {
    montar();
    return () => desmontar();
  }, []);
  return (
    <svg
      className={'carga-logo' + (quieto ? ' carga-quieto' : '')}
      viewBox="0 0 1797 622"
      fill="currentColor"
      role="img"
      aria-label="Neto"
      style={{ '--desfase': `${desfase}ms` } as CSSProperties}
    >
      {LETRAS_NETO.map(([letra, d], i) => (
        <path key={letra} d={d} style={{ '--i': i } as CSSProperties} />
      ))}
    </svg>
  );
}

/**
 * Pantalla de carga de Neto: el logotipo animado en el centro exacto y, debajo, en una línea
 * pequeña, qué está pasando. El texto solo aparece si la carga dura más de `ESPERA_TEXTO`; a partir
 * de ahí, cada cambio se ve al momento. `quieto`: se ha parado (sin conexión, un error) y debajo
 * van los botones.
 */
export function PantallaCarga({
  titulo,
  texto,
  quieto = false,
  dentro = false,
  children,
}: {
  titulo?: string;
  texto?: ReactNode;
  quieto?: boolean;
  /** Dentro de otra pantalla que ya pone el fondo y los márgenes (la de la cuenta). */
  dentro?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={'carga' + (dentro ? ' carga-dentro' : '')} role="status" aria-live="polite">
      <LogoCarga quieto={quieto} />
      <div className="carga-abajo">
        {titulo && (
          // Con `key`, al cambiar lo que pasa, la línea nueva aparece con un fundido.
          <div
            className="carga-estado"
            key={titulo}
            style={{ '--retraso': `${quieto ? 0 : retrasoTexto()}ms` } as CSSProperties}
          >
            <p className="carga-titulo">{titulo}</p>
            {texto && <p className="carga-texto">{texto}</p>}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Mientras abre la base de datos: solo el logotipo, igual que en `index.html`. */
export function Arranque() {
  return <PantallaCarga />;
}
