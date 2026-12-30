import {
  ChevronDown,
  SlidersHorizontal,
  ChartNoAxesCombined,
  Bell,
  AppWindow,
  UsersRound,
  CircleAlert,
  TriangleAlert,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Baby,
  Banknote,
  Beer,
  BedDouble,
  Bike,
  Bitcoin,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Bus,
  CalendarDays,
  Car,
  CarTaxiFront,
  ChartPie,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Cloud,
  Coffee,
  Download,
  Droplets,
  Dumbbell,
  Ellipsis,
  FileText,
  Flame,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Hammer,
  HandCoins,
  HeartHandshake,
  HeartPulse,
  House,
  IdCard,
  KeyRound,
  Landmark,
  Laptop,
  Luggage,
  Monitor,
  Mountain,
  Music,
  Palette,
  PartyPopper,
  PawPrint,
  Pencil,
  Percent,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Plus,
  Receipt,
  RefreshCw,
  Repeat,
  Scissors,
  Settings,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  SprayCan,
  SquareParking,
  Stethoscope,
  Tag,
  Target,
  Ticket,
  TrainFront,
  Trash2,
  TrendingUp,
  Trophy,
  Undo2,
  Upload,
  Camera,
  Delete,
  FileUp,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Wifi,
  X,
  Zap,
  type LucideIcon,
  GripVertical,
  Building,
  Motorbike,
  Croissant,
  Wrench,
  CarFront,
  MicVocal,
  Brush,
  Smile,
  Glasses,
  Brain,
  ShieldPlus,
  Footprints,
  Watch,
  Bot,
  Newspaper,
} from 'lucide-react';
/** Trazos propios que se usan solo si un nombre no tiene icono de Lucide. */
const paths: Record<string, string> = {
  editar: 'm14 5 5 5M4 20l5-1L21 7l-4-4L5 15z',
  recurrentes: 'M4 8a8 8 0 0 1 13-3l3 3M20 3v5h-5M20 16a8 8 0 0 1-13 3l-3-3M4 21v-5h5',
  check: 'm5 12 4 4 10-10',
  viaje: 'm3 10 7 2 4 8 2-1-1-7 6-7-2-2-7 6-7-1z',
  escudo: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6zM8 12l3 3 5-6',
  cloud: 'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9z',
  casa: 'M3 11 12 3l9 8M5 9v12h14V9M10 21v-7h4v7',
  comida: 'M5 3v7M9 3v7M5 7h4M7 10v11M17 3v18M17 3c-4 3-4 9 0 9',
  transporte: 'M5 16h14l-2-8H7zM7 8V5h10v3M5 16v4M19 16v4M8 13h1M15 13h1',
  ocio: 'M9 18V5l11-2v13M9 8l11-2M9 18a3 3 0 1 1-3-3h3M20 16a3 3 0 1 1-3-3h3',

  suscripciones: 'M4 7h16v13H4zM4 10h16M8 4v5M16 4v5M9 15h6',
  'suscripciones-negocio': 'M4 7h16v13H4zM4 10h16M8 4v5M16 4v5M9 15h6',
  inversion: 'M4 19V5M4 19h16M7 14l4-4 4 2 5-7M16 5h4v4',
  inicio: 'M3.5 10.5 12 4l8.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z',
  movimientos: 'M7 4v16m0 0-3.5-3.5M7 20l3.5-3.5M17 20V4m0 0-3.5 3.5M17 4l3.5 3.5',
  presupuestos: 'M12 3a9 9 0 1 0 9 9h-9z M14.5 3.3A9 9 0 0 1 20.7 9.5H14.5z',
  metas: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M12 12.01V12',
  cuentas: 'M3.5 8.5h17v10a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5zM3.5 8.5 6 4.5h12l2.5 4 M16 14h1.5',
  facturas: 'M6.5 3.5h8l3 3v14h-11zM9.5 10.5h5M9.5 14h5M9.5 17.5h3',
  gastos: 'M5.5 3.5h13v17l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5zM9 8.5h6M9 12h6',
  impuestos: 'M5 19 19 5M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16.5 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  ajustes:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.4A7.5 7.5 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.6-1.5l2.4.9 2-3.4z',
  calendario: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
  mas: 'M12 5v14M5 12h14',
  izquierda: 'm14.5 6-6 6 6 6',
  derecha: 'm9.5 6 6 6-6 6',
  cerrar: 'M6 6l12 12M18 6 6 18',
  flecha: 'M5 12h14m0 0-5-5m5 5-5 5',
  ingreso: 'M12 19V5m0 0-5.5 5.5M12 5l5.5 5.5',
  gasto: 'M12 5v14m0 0-5.5-5.5M12 19l5.5-5.5',
  transferencia: 'M4 8h15m0 0-3.5-3.5M19 8l-3.5 3.5M20 16H5m0 0 3.5-3.5M5 16l3.5 3.5',
  banco: 'M3.5 9.5 12 4.5l8.5 5M5.5 10v7m4.3-7v7m4.4-7v7m4.3-7v7M3.5 20h17',
  efectivo: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 10v.01M18 14v.01',
  ahorro: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M15.2 8.9a3.9 3.9 0 1 0 0 6.2 M7.8 11h5 M7.8 13.1h5',
  otra: 'M4 12h.01M12 12h.01M20 12h.01',
  descargar: 'M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14',
  subir: 'M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 19.5h14',
  papelera: 'M4.5 7h15M9.5 7V4.5h5V7m-8 0 .8 12.5a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7',
};

/**
 * Iconos de la librería Lucide (licencia ISC) con nombres en castellano. Incluye los de las
 * secciones de la app y los del catálogo de categorías de src/lib/iconos.ts.
 */
const LUCIDE: Record<string, LucideIcon> = {
  // Secciones y acciones
  inicio: House,
  negocio: BriefcaseBusiness,
  personal: House,
  'negocio-movimientos': ArrowLeftRight,
  'negocio-cuentas': Wallet,
  movimientos: ArrowLeftRight,
  presupuestos: ChartPie,
  metas: Target,
  recurrentes: Repeat,
  avisos: Bell,
  'suscripciones-negocio': Repeat,
  cuentas: Wallet,
  informes: ChartNoAxesCombined,
  'negocio-informes': ChartNoAxesCombined,
  agenda: CalendarDays,
  contactos: UsersRound,
  facturas: FileText,
  clientes: UsersRound,
  cobrar: HandCoins,
  gastos: Receipt,
  ajustes: Settings,
  filtros: SlidersHorizontal,
  arrastrar: GripVertical,
  abajo: ChevronDown,
  editar: Pencil,
  check: Check,
  calendario: CalendarDays,
  mas: Plus,
  izquierda: ChevronLeft,
  derecha: ChevronRight,
  cerrar: X,
  flecha: ArrowRight,
  ingreso: ArrowUp,
  gasto: ArrowDown,
  transferencia: ArrowLeftRight,
  descargar: Download,
  subir: Upload,
  camara: Camera,
  'tecla-borrar': Delete,
  archivo: FileUp,
  papelera: Trash2,
  aviso: TriangleAlert,
  alerta: CircleAlert,
  // Tipos de cuenta y metas
  banco: Landmark,
  efectivo: Banknote,
  otra: Ellipsis,
  viaje: Luggage,
  escudo: ShieldCheck,
  cloud: Cloud,
  // Catálogo de categorías
  casa: House,
  alquiler: KeyRound,
  luz: Zap,
  agua: Droplets,
  gas: Flame,
  internet: Wifi,
  movil: Smartphone,
  muebles: Sofa,
  reparaciones: Hammer,
  limpieza: SprayCan,
  supermercado: ShoppingCart,
  comida: Utensils,
  restaurante: UtensilsCrossed,
  cafe: Coffee,
  bebidas: Beer,
  pizza: Pizza,
  transporte: Bus,
  coche: Car,
  gasolina: Fuel,
  tren: TrainFront,
  taxi: CarTaxiFront,
  parking: SquareParking,
  bici: Bike,
  avion: Plane,
  ocio: Ticket,
  viajes: Luggage,
  hotel: BedDouble,
  cine: Clapperboard,
  musica: Music,
  juegos: Gamepad2,
  libros: BookOpen,
  fiesta: PartyPopper,
  deporte: Trophy,
  gimnasio: Dumbbell,
  montana: Mountain,
  salud: HeartPulse,
  farmacia: Pill,
  medico: Stethoscope,
  belleza: Sparkles,
  peluqueria: Scissors,
  ropa: Shirt,
  compras: ShoppingBag,
  regalos: Gift,
  tecnologia: Laptop,
  mascotas: PawPrint,
  ninos: Baby,
  educacion: GraduationCap,
  donaciones: HeartHandshake,
  suscripciones: RefreshCw,
  seguros: ShieldCheck,
  impuestos: Landmark,
  comisiones: Receipt,
  prestamo: HandCoins,
  ahorro: PiggyBank,
  inversion: TrendingUp,
  cripto: Bitcoin,
  otros: Ellipsis,
  nomina: BriefcaseBusiness,
  freelance: Laptop,
  venta: Tag,
  intereses: Percent,
  devolucion: Undo2,
  'ingreso-extra': HandCoins,
  software: AppWindow,
  equipo: Monitor,
  coworking: Building2,
  cuota: IdCard,
  diseno: Palette,
  // Subcategorías
  comunidad: Building,
  domicilio: Motorbike,
  panaderia: Croissant,
  taller: Wrench,
  'seguro-coche': CarFront,
  conciertos: MicVocal,
  aficiones: Brush,
  dentista: Smile,
  optica: Glasses,
  psicologo: Brain,
  'seguro-medico': ShieldPlus,
  calzado: Footprints,
  complementos: Watch,
  ia: Bot,
  prensa: Newspaper,
  nube: Cloud,
};

export type IconName = string;

export function Icon({ name, size = 20, stroke = 1.75 }: { name: IconName; size?: number; stroke?: number }) {
  const Dibujo = LUCIDE[name];
  if (Dibujo) return <Dibujo size={size} strokeWidth={stroke} aria-hidden="true" focusable="false" />;
  const d = paths[name] ?? paths.otra;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d.split(/(?=M)/).map((p, i) => (
        <path key={i} d={p} />
      ))}
    </svg>
  );
}

/** Marca de Neto: una N geométrica. */
/** La «n» de Neto, del logotipo oficial. `size` es su alto. */
export function BrandMark({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={Math.round((size * 467) / 502)}
      height={size}
      viewBox="0 0 467 502"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M262.831 490.767C294.272 430.554 323.811 364.057 344.38 299.6C359.766 251.378 379.004 175.02 361.365 128.406C356.59 115.795 347.563 107.013 335.32 102.058C322.44 96.8426 309.152 97.0957 296.402 103.25C244.695 128.202 206.316 209.187 187.168 262.446C159.547 339.276 144.74 419.797 142.504 501.794L45.7247 501.868L5.70538 501.696C3.37099 501.206 0.040811 499.215 0.040811 495.966L0 8.39698C0 4.60156 1.49368 0.218451 5.73803 0.210289L91.2779 0.0225585C95.408 0.406182 98.126 3.14052 97.8404 7.53179L97.9791 220.182C120.858 161.463 149.45 104.613 193.534 59.0108C241.299 9.69477 304.728 -15.8448 371.25 10.6253C428.402 33.3733 458.471 83.2526 464.691 143.384C469.604 190.945 461.769 240.489 449.966 286.851C431.944 357.641 401.572 430.75 369.936 496.423C368.042 500.366 365.953 501.859 361.414 501.859L269.369 501.843C266.227 501.843 263.949 500.733 262.611 498.513C261.125 496.056 261.109 494.065 262.831 490.767Z" />
    </svg>
  );
}

/** Logotipo completo de Neto (la «n» y el nombre), del SVG oficial. `size` es su alto. */
export function Logotipo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={Math.round((size * 1797) / 622)}
      height={size}
      viewBox="0 0 1797 622"
      fill="currentColor"
      role="img"
      aria-label="Neto"
    >
      <path d="M262.831 598.883C294.272 538.671 323.811 472.173 344.38 407.716C359.766 359.494 379.004 283.137 361.365 236.522C356.59 223.912 347.563 215.129 335.32 210.175C322.44 204.959 309.152 205.212 296.402 211.366C244.695 236.318 206.316 317.304 187.168 370.562C159.547 447.393 144.74 527.913 142.504 609.911L45.7247 609.984L5.70538 609.813C3.37099 609.323 0.040811 607.331 0.040811 604.083L0 116.513C0 112.718 1.49368 108.335 5.73803 108.327L91.2779 108.139C95.408 108.523 98.126 111.257 97.8404 115.648L97.9791 328.298C120.858 269.579 149.45 212.73 193.534 167.127C241.299 117.811 304.728 92.2717 371.25 118.742C428.402 141.49 458.471 191.369 464.691 251.5C469.604 299.061 461.769 348.606 449.966 394.967C431.944 465.758 401.572 538.867 369.936 604.54C368.042 608.482 365.953 609.976 361.414 609.976L269.369 609.96C266.227 609.96 263.949 608.85 262.611 606.629C261.125 604.173 261.109 602.181 262.831 598.883Z" />
      <path d="M1540.69 621.868C1492.37 621.868 1448.96 611.422 1410.44 590.53C1371.92 568.985 1341.23 538.952 1318.38 500.433C1296.18 461.913 1285.08 417.517 1285.08 367.245C1285.08 316.32 1296.18 271.925 1318.38 234.057C1341.23 195.538 1371.92 165.832 1410.44 144.939C1449.61 123.394 1493.03 112.622 1540.69 112.622C1589.65 112.622 1633.07 123.394 1670.94 144.939C1709.46 165.832 1739.82 195.538 1762.01 234.057C1784.86 271.925 1796.29 316.32 1796.29 367.245C1796.29 417.517 1784.86 461.913 1762.01 500.433C1739.82 538.952 1709.46 568.985 1670.94 590.53C1632.42 611.422 1589 621.868 1540.69 621.868ZM1539.71 528.833C1566.48 528.833 1590.63 522.957 1612.18 511.205C1634.38 498.8 1652 480.846 1665.06 457.342C1678.12 433.186 1684.65 403.153 1684.65 367.245C1684.65 331.337 1678.12 301.631 1665.06 278.127C1652 253.97 1634.38 236.016 1612.18 224.264C1590.63 211.86 1567.13 205.657 1541.67 205.657C1515.55 205.657 1491.39 211.86 1469.2 224.264C1447 236.016 1429.37 253.97 1416.31 278.127C1403.26 301.631 1396.73 331.337 1396.73 367.245C1396.73 403.153 1403.26 433.186 1416.31 457.342C1429.37 480.846 1446.67 498.8 1468.22 511.205C1490.42 522.957 1514.25 528.833 1539.71 528.833Z" />
      <path d="M1189.79 610.116C1159.76 610.116 1134.3 606.526 1113.41 599.344C1092.51 592.162 1076.84 578.452 1066.4 558.212C1055.95 537.973 1050.73 508.594 1050.73 470.074V208.116C1050.73 204.25 1047.6 201.116 1043.73 201.116H974.487C970.621 201.116 967.487 197.982 967.487 194.116V117.04C967.487 113.174 970.621 110.04 974.487 110.04H1043.73C1047.6 110.04 1050.73 106.906 1050.73 103.04V7C1050.73 3.134 1053.86 0 1057.73 0H1151.45C1155.32 0 1158.45 3.13401 1158.45 7V103.04C1158.45 106.906 1161.59 110.04 1165.45 110.04H1281.7C1285.57 110.04 1288.7 113.174 1288.7 117.04V194.116C1288.7 197.982 1285.57 201.116 1281.7 201.116H1165.45C1161.59 201.116 1158.45 204.25 1158.45 208.116V455.384C1158.45 474.317 1160.09 488.354 1163.35 497.495C1167.27 505.982 1173.8 511.531 1182.94 514.143C1192.73 516.755 1206.77 518.06 1225.05 518.06H1276.81C1280.67 518.06 1283.81 521.194 1283.81 525.06V603.116C1283.81 606.982 1280.67 610.116 1276.81 610.116H1189.79Z" />
      <path d="M739.23 621.868C690.917 621.868 648.154 611.422 610.939 590.53C574.378 568.985 545.325 539.279 523.78 501.412C502.888 463.545 492.442 419.475 492.442 369.204C492.442 318.932 502.888 274.536 523.78 236.016C544.672 196.843 573.725 166.484 610.939 144.939C648.154 123.394 691.244 112.622 740.21 112.622C787.87 112.622 829.328 123.068 864.583 143.96C900.492 164.852 928.239 192.926 947.825 228.182C967.412 263.437 977.205 302.936 977.205 346.679C977.205 353.208 977.205 360.39 977.205 368.224C977.205 373.79 976.813 379.944 976.029 386.687C975.626 390.147 972.659 392.707 969.175 392.707H578.767C574.901 392.707 571.767 389.573 571.767 385.707V327.238C571.767 323.372 574.901 320.238 578.767 320.238H862.095C866.108 320.238 869.316 316.865 868.921 312.872C865.645 279.754 852.447 253.156 829.328 233.078C805.171 211.533 775.465 200.761 740.21 200.761C714.747 200.761 691.244 206.637 669.699 218.388C648.154 229.487 630.852 246.136 617.795 268.334C604.737 289.879 598.208 317.626 598.208 351.576V378.997C598.208 411.641 604.737 439.715 617.795 463.218C630.852 486.069 647.827 503.371 668.719 515.122C690.264 526.874 713.768 532.75 739.23 532.75C767.957 532.75 792.114 526.221 811.7 513.164C830.004 500.961 843.746 484.767 852.927 464.583C854.102 462.001 856.641 460.28 859.478 460.28H954.296C958.922 460.28 962.277 464.69 960.86 469.094C952.11 496.301 938.298 521.111 919.425 543.523C899.186 567.679 873.724 586.939 843.038 601.302C813.006 615.013 778.403 621.868 739.23 621.868Z" />
    </svg>
  );
}
