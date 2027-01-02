/** Modelo de datos de Neto. Todos los importes son céntimos enteros. */

export type Ambito = 'personal' | 'negocio';
export type TipoCuenta = 'banco' | 'efectivo' | 'ahorro' | 'otra';

export interface Cuenta {
  color?: string;
  /** Los bolsillos internos pertenecen a la única cuenta de ahorro visible. */
  cuentaPadreId?: string;
  bolsilloMetaId?: string;
  ahorroGeneral?: boolean;
  eliminada?: boolean;
  id: string;
  nombre: string;
  tipo: TipoCuenta;
  ambito: Ambito;
  /** Saldo con el que se dio de alta la cuenta (puede ser negativo), en la moneda de la cuenta. */
  saldoInicial: number;
  /** Moneda de la cuenta (ISO 4217) si no es la principal de la app: una cuenta en dólares, por ejemplo. */
  moneda?: string;
  archivada: boolean;
  orden: number;
  creadaEn: string;
}

export type TipoMovimiento = 'ingreso' | 'gasto' | 'transferencia';

export interface Movimiento {
  ticket?: string;
  /** Un único movimiento bancario repartido entre varias categorías. */
  reparto?: { categoriaId: string; importe: number }[];
  devolucionDe?: string;
  operacionId?: string;
  metaId?: string;
  partidaViajeId?: string;
  id: string;
  tipo: TipoMovimiento;
  /** "AAAA-MM-DD" */
  fecha: string;
  /**
   * Siempre positivo: el signo lo da el tipo. En la moneda principal de la app: si la cuenta va en
   * otra moneda, es lo escrito convertido al cambio del día del movimiento. Así los totales, los
   * presupuestos y los informes suman siempre en una sola moneda.
   */
  importe: number;
  /** Solo en cuentas en otra moneda: el importe en la moneda de la cuenta (`cuentaId`), tal y como se escribió. */
  importeCuenta?: number;
  /** Solo en transferencias a una cuenta en otra moneda: lo que llega, en la moneda de la cuenta de destino. */
  importeDestino?: number;
  /** Cuenta de la que sale (gasto, transferencia) o a la que entra (ingreso). */
  cuentaId: string;
  /** Solo en transferencias: cuenta de destino. */
  cuentaDestinoId?: string;
  /** Ingresos y gastos; las transferencias no llevan categoría. */
  categoriaId?: string;
  /** Opcional: una subcategoría de su categoría («Comida › Café»). Los repartos no la llevan. */
  subcategoriaId?: string;
  nota: string;
  origen: 'manual' | 'recurrente' | 'importado' | 'ejemplo' | 'factura' | 'gasto-negocio';
  /** Cobro de una factura registrada en Negocio. */
  facturaId?: string;
  /** Pago de un gasto registrado en Negocio. */
  gastoNegocioId?: string;
  creadoEn: string;
  actualizadoEn: string;
}

export type TipoCategoria = 'gasto' | 'ingreso';

/** Detalle opcional dentro de una categoría de gasto, con su propio icono. */
export interface Subcategoria {
  id: string;
  nombre: string;
  icono: string;
}

export interface Categoria {
  id: string;
  nombre: string;
  tipo: TipoCategoria;
  color: string;
  /** Icono elegido en Ajustes (catálogo de src/lib/iconos.ts). Sin él, se deduce del nombre. */
  icono?: string | null;
  /** Sus subcategorías. Sin guardar (undefined), valen las de serie según el nombre (src/lib/subcategorias.ts). */
  subcategorias?: Subcategoria[];
  orden: number;
  /** Categoría del espacio Negocio (cobros de facturas, pagos de gastos): no se muestra en Personal. */
  negocio?: boolean;
}

export interface Emisor {
  nombre: string;
  nif: string;
  direccion: string;
  email: string;
  logo?: string;
  color: string;
  serie: string;
}
export type Oferta = Pick<
  Factura,
  'numero' | 'fecha' | 'vencimiento' | 'clienteNombre' | 'lineas' | 'retencion' | 'nota' | 'clienteNif'
> & { id: string; estado: 'Pendiente' | 'Aceptado' | 'Rechazado' | 'Facturado'; factura?: string };
export interface Ajustes {
  tema?: 'claro' | 'oscuro' | 'sistema';
  ofertas?: Oferta[];
  proveedores?: Cliente[];
  emisor?: Emisor;
  ultimaCopiaEn?: string;
  id: 'ajustes';
  colorAcento?: string | null;
  colorIngresos?: string | null;
  colorGastos?: string | null;
  colorInversiones?: string | null;
  /** Fondo de la app: animado (por defecto), quieto o plano. */
  fondoEstilo?: 'animado' | 'quieto' | 'plano';
  /** Tres tonos del fondo, del más claro al más intenso, o null para la paleta por defecto. */
  fondoColores?: [string, string, string] | null;
  nombre: string;
  /** Foto de perfil subida por la persona (data:image/jpeg, cuadrada). Sin ella, la de Google o la inicial. */
  foto?: string;
  autonomo: boolean;
  inicioCompletado: boolean;
  /** Datos fiscales del modo autónomo. Sin ellos se usan los valores por defecto. */
  negocio?: PerfilNegocio;
  /** Lo que se contó al crear la cuenta: para qué se usa Neto y qué importa más. Ordena Inicio. */
  perfil?: PerfilUso;
  /** Orden de las tarjetas del resumen de Inicio que la persona eligió. Sin él, según el perfil. */
  ordenResumen?: ('patrimonio' | 'disponible' | 'gastado' | 'ahorro' | 'balance')[];
  /** Cuenta cuyo saldo se ve en grande en Inicio. Sin ella, la primera cuenta del banco. */
  cuentaPrincipalId?: string | null;
  /** Moneda de la app (ISO 4217). Sin ella, euros. */
  moneda?: string;
  /** Qué avisos quiere recibir y cuándo. Sin ellos, avisos desactivados. */
  avisos?: PreferenciasAvisos;
}

export interface PreferenciasAvisos {
  /** La persona ha activado los avisos (además, el sistema tiene que dar permiso). */
  activos: boolean;
  /** Antes de cada pago o cobro de cada mes. */
  pagos: boolean;
  /** Cuántos días antes del pago (0 = el mismo día). */
  diasAntes: number;
  /** Al llegar al aviso del presupuesto o pasarse. */
  presupuesto: boolean;
  /** El día que vence una factura sin cobrar (modo autónomo). */
  facturas: boolean;
  /** Antes de que acabe el plazo trimestral del IVA y el IRPF (modo autónomo). */
  impuestos: boolean;
  /** Hora del día (0-23) a la que llegan los avisos con fecha. */
  hora: number;
}

export type UsoNeto = 'gastos' | 'presupuestos' | 'ahorro' | 'recurrentes' | 'inversion' | 'negocio';
export type PrioridadNeto = 'gastar' | 'ahorrar' | 'pagos' | 'patrimonio';
export interface PerfilUso {
  usos: UsoNeto[];
  prioridad: PrioridadNeto | null;
}

/** A quién factura: decide el IVA, la retención y la mención legal de la factura. */
export type TipoCliente = 'nacional-empresa' | 'nacional-particular' | 'ue-empresa' | 'ue-particular' | 'extranjero';

export type TerritorioFiscal = 'comun' | 'canarias' | 'ceuta-melilla' | 'pais-vasco' | 'navarra';

export interface PerfilNegocio {
  /** Las profesionales llevan retención de IRPF en sus facturas; las empresariales, normalmente no. */
  actividad: 'profesional' | 'empresarial';
  /** "AAAA-MM-DD" de alta en Hacienda, o null si no se ha indicado. */
  fechaAlta: string | null;
  nuevoAutonomo: boolean;
  /**
   * Régimen del impuesto indirecto (IVA, IGIC o IPSI):
   * devengo (general: se declara al facturar), caja (al cobrar), recargo (recargo de equivalencia),
   * exento (actividad exenta) o simplificado (el de los módulos).
   */
  regimenIVA: 'devengo' | 'caja' | 'recargo' | 'exento' | 'simplificado';
  /** Estimación directa simplificada, normal o estimación objetiva (módulos). */
  regimenIRPF: 'simplificada' | 'normal' | 'modulos';
  /** Cuota mensual de autónomos, en céntimos. */
  cuotaMensual: number;
  /** Porcentaje del beneficio que se aparta para el IRPF. */
  reservaIRPF: number;
  /** Trabajo desde casa: metros de la vivienda y de la parte dedicada a trabajar (o null). */
  metrosVivienda?: number | null;
  metrosTrabajo?: number | null;
  /** País donde tributa (ISO 3166, «ES» por defecto). */
  pais?: string;
  /** En España, territorio: cambia el impuesto (IVA, IGIC, IPSI) y quién recauda (foral). */
  territorio?: TerritorioFiscal;
  /** Tipo habitual del impuesto en sus facturas, en %. */
  ivaPorDefecto?: number;
  /** Tipo de cliente habitual: se usa en las facturas a clientes sin tipo. */
  clientePorDefecto?: TipoCliente;
  /** Dado de alta en el Registro de Operadores Intracomunitarios (para facturar sin IVA en la UE). */
  roi?: boolean;
  /** Fuera de España: nombre del impuesto sobre las ventas y retención habitual a empresas, en %. */
  nombreImpuesto?: string;
  retencionPorDefecto?: number;
}

/** Factura o ticket de un gasto del negocio. */
export interface GastoNegocio {
  ticket?: string;
  clienteCoste?: string;
  id: string;
  /** "AAAA-MM-DD" de la factura o el ticket. */
  fecha: string;
  proveedor: string;
  /** Número de la factura del proveedor, opcional. */
  numero: string;
  concepto: string;
  /** Id de config.autonomo.categoriasGasto. */
  categoria: string;
  /** Base imponible, IVA en % y cuota de IVA tal como vienen en la factura (céntimos). */
  base: number;
  tipoIVA: number;
  cuotaIVA: number;
  /** Partes deducibles, en %. */
  deducibleIVA: number;
  deducibleIRPF: number;
  /** Equipo caro: % anual con el que se reparte en el IRPF (null o ausente: se deduce de golpe). */
  amortizacion?: number | null;
  /** Pago apuntado en una cuenta del negocio, o null si no se apuntó. */
  cuentaId: string | null;
  movimientoId: string | null;
  nota: string;
  creadoEn: string;
  actualizadoEn: string;
}

export interface Cliente {
  /** A quién se factura (si falta, el tipo habitual del negocio) y su país (ISO 3166). */
  tipo?: TipoCliente;
  pais?: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  id: string;
  nombre: string;
  /** NIF o CIF, opcional. */
  nif: string;
  creadoEn: string;
}

export interface LineaFactura {
  concepto: string;
  /** Base imponible en céntimos. */
  base: number;
  /** Tipo de IVA en %. */
  tipoIVA: number;
}

/** Factura emitida con otro programa y registrada en Neto. */
export interface Factura {
  /** A quién iba al registrarla: decide el IVA y la retención, y si entra en el modelo 349. */
  tipoCliente?: TipoCliente;
  parciales?: { fecha: string; importe: number; movimientoId: string | null }[];
  rectifica?: string;
  anuladaPor?: string;
  mensual?: boolean;
  /** Día del mes en que se emite la factura mensual (1-31); se ajusta en los meses más cortos. */
  diaMensual?: number;
  clienteNif?: string;
  id: string;
  numero: string;
  /** "AAAA-MM-DD" de expedición. */
  fecha: string;
  vencimiento: string;
  clienteId: string | null;
  /** Nombre del cliente al registrarla, por si el cliente se borra o cambia de nombre. */
  clienteNombre: string;
  lineas: LineaFactura[];
  /** Retención de IRPF en %. */
  retencion: number;
  nota: string;
  /** "AAAA-MM-DD" del cobro, o null si está pendiente. */
  cobradaEn: string | null;
  /** Ingreso apuntado en una cuenta al cobrarla. */
  movimientoId: string | null;
  creadaEn: string;
  actualizadaEn: string;
}

export interface Suscripcion {
  /** Se apunta sola el día de renovación, con su importe, desde «cuentaId». */
  automatico?: boolean;
  cuentaId?: string | null;
  periodosOmitidos?: string[];
  servicioId?: string | null;
  id: string;
  nombre: string;
  categoria: string;
  ambito: Ambito;
  importe: number;
  periodo: 'mensual' | 'bimestral' | 'trimestral' | 'anual';
  proximaFecha: string;
  /** Mantiene el día original (p. ej. 31) al pasar por meses más cortos. */
  diaCobro: number;
  estado: 'activa' | 'pausada' | 'cancelada';
  nota: string;
}

export interface Inversion {
  id: string;
  nombre: string;
  tipo: 'cripto' | 'divisa' | 'accion' | 'fondo' | 'otra';
  activoId: string | null;
  /** Unidades decimales; los importes totales sí son céntimos enteros. */
  cantidad: number;
  coste: number;
  /** Precio por unidad en EUR, con precisión para divisas y cripto. */
  precioEUR: number;
  precioFecha: string;
  fuente: string;
  nota: string;
}

export interface HistorialCartera {
  id: string;
  fecha: string;
  total: number;
  coste: number;
  valores: Record<string, number>;
}

/** Límite personal por categoría y mes, en céntimos. */
export interface Presupuesto {
  color?: string | null;
  id: string;
  mes: string;
  categoriaId: string;
  /** Si lo lleva, el límite es solo de esa subcategoría («Comida › Café»). */
  subcategoriaId?: string;
  limite: number;
}

export interface PlanMes {
  id: string;
  repetidoDe?: string;
  revisado: boolean;
}

export interface PartidaViaje {
  id: string;
  nombre: string;
  importe: number;
}

export interface Meta {
  foto?: string;
  desglose?: PartidaViaje[];
  cuentaOrigenId?: string | null;
  cuentaAhorroId?: string | null;
  porcentaje?: number | null;
  baseMensual?: number | null;
  categoriaAhorro?: string;
  pausadaDesde?: string | null;
  id: string;
  nombre: string;
  objetivo: number;
  inicial: number;
  mensual: number;
  mesInicio: string;
  automatica: boolean;
  activa: boolean;
  color?: string | null;
}
export interface AporteMeta {
  grupoId?: string;
  fecha?: string;
  id: string;
  metaId: string;
  mes: string;
  importe: number;
  origen: 'plan' | 'confirmado' | 'transferencia';
  movimientoId?: string;
}

export interface PagoFijo {
  /** Se apunta solo el día que toca, con su importe; se puede corregir luego en Movimientos. */
  automatico?: boolean;
  periodosOmitidos?: string[];
  id: string;
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  importe: number;
  periodo: Suscripcion['periodo'];
  proximaFecha: string;
  diaCobro: number;
  cuentaId: string;
  categoriaId: string;
  /** Subcategoría con la que se apunta cada pago («Casa › Luz»). */
  subcategoriaId?: string;
  activo: boolean;
  nota: string;
}
export interface PagoRegistrado {
  id: string;
  origen: 'fijo' | 'suscripcion';
  recurrenteId: string;
  periodoFecha: string;
  fecha: string;
  importe: number;
  movimientoId: string;
}
