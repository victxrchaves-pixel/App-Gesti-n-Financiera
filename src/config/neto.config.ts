import { COLORES_UX, COLORES_CATEGORIAS, vivo } from '../lib/colors';
/**
 * Configuración de Neto.
 *
 * Todos los porcentajes, plazos, categorías y textos que pueden cambiar viven aquí.
 * El resto del código los lee de este archivo; nunca deben escribirse a fuego.
 */

export const config = {
  /**
   * Cuenta y sincronización (Supabase, región UE). La URL y la clave publicable pueden ir en el código:
   * la seguridad la dan las reglas por usuario del servidor. La clave secreta nunca va en la app.
   */
  nube: {
    url: 'https://tsdruailsjlslsvzpwnk.supabase.co',
    clavePublica: 'sb_publishable_N-Rgal3RcvQoT8PBdVbbbA_9CgMR3RV',
    /** Entrar con Google (solo en el navegador: en el escritorio no hay dirección a la que volver). */
    entrarConGoogle: true,
    /**
     * «Iniciar sesión con Apple», solo en la app de iPhone (hoja nativa). Apple lo exige si se ofrece
     * Google (norma 4.8). En Supabase, el proveedor Apple tiene el bundle ID «es.neto.app» como cliente.
     */
    entrarConApple: true,
    /** Registrarse y entrar con email y contraseña (el email se confirma con un código). */
    entrarConEmail: true,
    /** Segundos antes de poder pedir otro código por email. */
    reenviarSegundos: 60,
    /** Cifras del código que llega por email (Supabase envía 6 u 8). */
    cifrasCodigo: [6, 8],
    /** Longitud mínima de la contraseña (con email, sirve para entrar y para cifrar los datos). */
    fraseMinima: 10,
    /** Vueltas de PBKDF2 para derivar la clave desde la frase. */
    iteraciones: 600000,
  },

  /**
   * La suscripción de Neto: se compra en la app del iPhone (App Store) y abre la cuenta en todos los
   * dispositivos. Los precios los pone Apple en cada país; aquí no se escriben.
   */
  suscripcion: {
    /**
     * Los productos de App Store Connect, en el orden en que se enseñan. Anual y mensual son
     * suscripciones del grupo «Neto»; `vida` es un pago único (compra no consumible), sin prueba gratis.
     */
    planes: { anual: 'neto.anual', mensual: 'neto.mensual', vida: 'neto.vida' },
    /**
     * El anual rebajado que solo se ofrece al cerrar los planes, una vez por sesión. Es un tercer
     * producto del mismo grupo de Apple, así que comparte la prueba gratis con los otros dos.
     */
    oferta: 'neto.anual.oferta',
    /** Segundos en los planes sin decidirse tras los que sale la oferta (si no ha salido ya al cerrar). */
    ofertaTrasSegundos: 30,
    /** Días gratis de la oferta de bienvenida (la configura Apple; esto es solo el texto de reserva). */
    diasGratis: 7,
    /** Condiciones de uso: las estándar de Apple. */
    condiciones: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
    /** Política de privacidad: public/privacidad.html, publicada con la web. */
    privacidad: 'https://victxrchaves-pixel.github.io/App-Gesti-n-Financiera/privacidad.html',
    /** Ayuda y soporte: public/soporte.html. Es la «URL de soporte» de la ficha de la App Store. */
    soporte: 'https://victxrchaves-pixel.github.io/App-Gesti-n-Financiera/soporte.html',
  },

  moneda: {
    codigo: 'EUR',
    simbolo: '€',
    separadorMiles: '.',
    separadorDecimales: ',',
  },

  /** Saludo según la hora del día (hora local, 0–23). Se usa el último tramo cuyo `desde` sea <= la hora. */
  saludos: [
    { desde: 0, texto: 'Buenas noches' },
    { desde: 6, texto: 'Buenos días' },
    { desde: 14, texto: 'Buenas tardes' },
    { desde: 21, texto: 'Buenas noches' },
  ],

  /**
   * Colores funcionales de categorías. Las leyendas incluyen siempre nombre e
   * importe para que la información no dependa del color.
   */
  paleta: ['#3DDC84', '#3D9BFF', '#9F7AFF', '#FF8A3D', '#1FD1C1', '#FF5FA8', '#7A7CFF'],
  colorOtros: '#858585',

  /** Colores del gráfico de líneas (ingresos frente a gastos). */
  graficos: { ingresos: COLORES_UX.ingreso, gastos: COLORES_UX.gasto },

  /** Categorías con las que empieza la app. Se pueden editar desde Ajustes. */
  categoriasIniciales: {
    gasto: [
      { nombre: 'Casa', color: COLORES_CATEGORIAS['Casa'] },
      { nombre: 'Comida', color: COLORES_CATEGORIAS['Comida'] },
      { nombre: 'Transporte', color: COLORES_CATEGORIAS['Transporte'] },
      { nombre: 'Ocio', color: COLORES_CATEGORIAS['Ocio'] },
      { nombre: 'Salud', color: COLORES_CATEGORIAS['Salud'] },
      { nombre: 'Ropa', color: COLORES_CATEGORIAS['Ropa'] },
      { nombre: 'Suscripciones', color: COLORES_CATEGORIAS['Suscripciones'] },
      { nombre: 'Otros', color: COLORES_CATEGORIAS['Otros'] },
    ],
    ingreso: [
      { nombre: 'Nómina', color: COLORES_CATEGORIAS['Nómina'] },
      { nombre: 'Otros ingresos', color: COLORES_CATEGORIAS['Otros ingresos'] },
    ],
  },

  /** Nombre de la categoría a la que pasan los movimientos cuando se borra la suya. */
  categoriaPorDefecto: { gasto: 'Otros', ingreso: 'Otros ingresos' },

  tiposCuenta: [
    { id: 'banco', nombre: 'Banco' },
    { id: 'efectivo', nombre: 'Efectivo' },
    { id: 'ahorro', nombre: 'Ahorro' },
    { id: 'otra', nombre: 'Otra' },
  ],

  /** Preguntas del alta para personalizar Inicio. */
  /** Avisos: hora por defecto y cuántos días antes de cada pago. */
  avisos: {
    hora: 9,
    diasAntes: 1,
    horas: [8, 9, 12, 18, 21],
    dias: [0, 1, 2, 3],
  },
  /**
   * Configuración fiscal del negocio: países, monedas y territorios. Son propuestas para el alta del
   * negocio; todo se puede cambiar después en Ajustes › Tu negocio.
   */
  fiscal: {
    monedas: [
      { codigo: 'EUR', nombre: 'Euro' },
      { codigo: 'USD', nombre: 'Dólar estadounidense' },
      { codigo: 'GBP', nombre: 'Libra esterlina' },
      { codigo: 'CHF', nombre: 'Franco suizo' },
      { codigo: 'MXN', nombre: 'Peso mexicano' },
      { codigo: 'ARS', nombre: 'Peso argentino' },
      { codigo: 'COP', nombre: 'Peso colombiano' },
      { codigo: 'CLP', nombre: 'Peso chileno' },
      { codigo: 'PEN', nombre: 'Sol peruano' },
      { codigo: 'UYU', nombre: 'Peso uruguayo' },
      { codigo: 'DOP', nombre: 'Peso dominicano' },
      { codigo: 'BRL', nombre: 'Real brasileño' },
      { codigo: 'CAD', nombre: 'Dólar canadiense' },
      { codigo: 'AUD', nombre: 'Dólar australiano' },
    ],
    /** ue: si es de la Unión Europea (cambia cómo se factura entre países). */
    paises: [
      { codigo: 'ES', nombre: 'España', moneda: 'EUR', ue: true },
      { codigo: 'PT', nombre: 'Portugal', moneda: 'EUR', ue: true },
      { codigo: 'FR', nombre: 'Francia', moneda: 'EUR', ue: true },
      { codigo: 'DE', nombre: 'Alemania', moneda: 'EUR', ue: true },
      { codigo: 'IT', nombre: 'Italia', moneda: 'EUR', ue: true },
      { codigo: 'NL', nombre: 'Países Bajos', moneda: 'EUR', ue: true },
      { codigo: 'BE', nombre: 'Bélgica', moneda: 'EUR', ue: true },
      { codigo: 'IE', nombre: 'Irlanda', moneda: 'EUR', ue: true },
      { codigo: 'AD', nombre: 'Andorra', moneda: 'EUR', ue: false },
      { codigo: 'GB', nombre: 'Reino Unido', moneda: 'GBP', ue: false },
      { codigo: 'CH', nombre: 'Suiza', moneda: 'CHF', ue: false },
      { codigo: 'US', nombre: 'Estados Unidos', moneda: 'USD', ue: false },
      { codigo: 'CA', nombre: 'Canadá', moneda: 'CAD', ue: false },
      { codigo: 'MX', nombre: 'México', moneda: 'MXN', ue: false },
      { codigo: 'AR', nombre: 'Argentina', moneda: 'ARS', ue: false },
      { codigo: 'CO', nombre: 'Colombia', moneda: 'COP', ue: false },
      { codigo: 'CL', nombre: 'Chile', moneda: 'CLP', ue: false },
      { codigo: 'PE', nombre: 'Perú', moneda: 'PEN', ue: false },
      { codigo: 'UY', nombre: 'Uruguay', moneda: 'UYU', ue: false },
      { codigo: 'EC', nombre: 'Ecuador', moneda: 'USD', ue: false },
      { codigo: 'DO', nombre: 'República Dominicana', moneda: 'DOP', ue: false },
      { codigo: 'BR', nombre: 'Brasil', moneda: 'BRL', ue: false },
      { codigo: 'AU', nombre: 'Australia', moneda: 'AUD', ue: false },
      { codigo: 'XX', nombre: 'Otro país', moneda: 'EUR', ue: false },
    ],
    /** Dentro de España, cada territorio tiene su impuesto indirecto y sus tipos. */
    territorios: [
      { id: 'comun', nombre: 'Península y Baleares', impuesto: 'IVA', tipos: [21, 10, 4, 0], general: 21 },
      { id: 'canarias', nombre: 'Canarias', impuesto: 'IGIC', tipos: [7, 15, 9.5, 3, 0], general: 7 },
      {
        id: 'ceuta-melilla',
        nombre: 'Ceuta y Melilla',
        impuesto: 'IPSI',
        tipos: [10, 8, 6, 4, 3, 2, 1, 0.5, 0],
        general: 4,
      },
      { id: 'pais-vasco', nombre: 'País Vasco', impuesto: 'IVA', tipos: [21, 10, 4, 0], general: 21 },
      { id: 'navarra', nombre: 'Navarra', impuesto: 'IVA', tipos: [21, 10, 4, 0], general: 21 },
    ],
    /** Impuesto sobre las ventas que se propone fuera de España (se cambia en el alta). */
    otroPais: { impuesto: 'IVA', tipo: 0, retencion: 0, reservaRenta: 20 },
  },

  alta: {
    /** Pantallas de la bienvenida, que pasan solas en bucle. */
    bienvenida: [
      {
        id: 'vistazo',
        titulo: 'Todo tu dinero, de un vistazo',
        texto: 'Tus cuentas, tus tarjetas y tu ahorro juntos, con lo que tienes hoy y lo que te queda este mes.',
      },
      {
        id: 'control',
        titulo: 'Sabe en qué se va cada euro',
        texto: 'Presupuestos por categoría, pagos fijos que no se olvidan y metas que avanzan solas.',
      },
      {
        id: 'autonomo',
        titulo: '¿Autónomo? Lo tuyo y lo del negocio, por separado',
        texto: 'Facturas, gastos deducibles y una estimación de tus impuestos de cada trimestre.',
      },
    ],
    /** Pagos que casi todo el mundo tiene cada mes. Se crean como recurrentes en la cuenta personal. */
    pagosFijos: [
      {
        id: 'vivienda',
        nombre: 'Alquiler o hipoteca',
        icono: 'alquiler',
        categoria: 'Casa',
        tipo: 'gasto',
        subcategoria: 'alquiler',
      },
      { id: 'luz', nombre: 'Luz', icono: 'luz', categoria: 'Casa', tipo: 'gasto', subcategoria: 'luz' },
      { id: 'agua', nombre: 'Agua', icono: 'agua', categoria: 'Casa', tipo: 'gasto', subcategoria: 'agua' },
      {
        id: 'internet',
        nombre: 'Internet y fibra',
        icono: 'internet',
        categoria: 'Casa',
        tipo: 'gasto',
        subcategoria: 'internet',
      },
      { id: 'movil', nombre: 'Móvil', icono: 'movil', categoria: 'Casa', tipo: 'gasto', subcategoria: 'internet' },
      {
        id: 'gimnasio',
        nombre: 'Gimnasio',
        icono: 'gimnasio',
        categoria: 'Salud',
        tipo: 'gasto',
        subcategoria: 'gimnasio',
      },
      {
        id: 'streaming',
        nombre: 'Series y música',
        icono: 'suscripciones',
        categoria: 'Suscripciones',
        tipo: 'gasto',
        subcategoria: 'streaming',
      },
      { id: 'seguro', nombre: 'Seguros', icono: 'seguros', categoria: 'Otros', tipo: 'gasto', subcategoria: '' },
      { id: 'coche', nombre: 'Coche', icono: 'coche', categoria: 'Transporte', tipo: 'gasto', subcategoria: '' },
      { id: 'nomina', nombre: 'Nómina', icono: 'nomina', categoria: 'Nómina', tipo: 'ingreso', subcategoria: '' },
    ],
    /** Ideas para la primera meta de ahorro. */
    metas: ['Colchón para imprevistos', 'Un viaje', 'Entrada de un piso', 'Un coche'],
    usos: [
      { id: 'gastos', titulo: 'Controlar mis gastos', desc: 'Saber en qué se va el dinero', icono: 'movimientos' },
      {
        id: 'presupuestos',
        titulo: 'Hacer presupuestos',
        desc: 'Un límite para cada categoría',
        icono: 'presupuestos',
      },
      { id: 'ahorro', titulo: 'Ahorrar para metas', desc: 'Un viaje, un colchón, un piso…', icono: 'metas' },
      {
        id: 'recurrentes',
        titulo: 'Pagos y suscripciones',
        desc: 'Que no se escape ningún cargo',
        icono: 'recurrentes',
      },
      { id: 'inversion', titulo: 'Seguir mis inversiones', desc: 'Fondos, acciones y cripto', icono: 'inversion' },
      { id: 'negocio', titulo: 'Llevar mi negocio', desc: 'Facturas, gastos e impuestos', icono: 'negocio' },
    ],
    prioridades: [
      {
        id: 'gastar',
        titulo: 'Saber cuánto puedo gastar',
        desc: 'Lo primero que verás: tu disponible',
        icono: 'efectivo',
      },
      { id: 'ahorrar', titulo: 'Ahorrar más cada mes', desc: 'Lo primero: lo que llevas ahorrado', icono: 'ahorro' },
      {
        id: 'pagos',
        titulo: 'No olvidar ningún pago',
        desc: 'Lo primero: lo que se cobra pronto',
        icono: 'calendario',
      },
      {
        id: 'patrimonio',
        titulo: 'Ver crecer mi patrimonio',
        desc: 'Lo primero: el balance del mes',
        icono: 'informes',
      },
    ],
  },

  inicio: {
    /** Hasta este número de cuentas, Inicio las enseña como tarjetas; con más, como lista. */
    cuentasEnTarjetas: 3,
    /** Periodos disponibles en el gráfico de evolución. */
    periodoInicial: '6',
    periodosGrafico: [
      { valor: '3', texto: '3M' },
      { valor: '6', texto: '6M' },
      { valor: '12', texto: '1A' },
    ],
    /** Movimientos recientes que aparecen en Inicio. */
    ultimosMovimientos: 5,
    /** Categorías que se muestran en la leyenda de la dona antes de agrupar el resto. */
    maxCategoriasDona: 6,
  },

  suscripciones: {
    categorias: ['Entretenimiento', 'Software', 'Asociaciones', 'Formación', 'Salud y deporte', 'Servicios', 'Otros'],
    periodos: [
      { id: 'mensual', nombre: 'Mensual', meses: 1 },
      { id: 'trimestral', nombre: 'Trimestral', meses: 3 },
      { id: 'anual', nombre: 'Anual', meses: 12 },
    ],
    avisoDias: 7,
  },
  inversiones: {
    tipos: [
      { id: 'cripto', nombre: 'Criptomoneda' },
      { id: 'divisa', nombre: 'Divisa' },
      { id: 'accion', nombre: 'Acción' },
      { id: 'fondo', nombre: 'Fondo / ETF' },
      { id: 'otra', nombre: 'Otra inversión' },
    ],
    antiguedadAvisoHoras: 48,
    /** Periodos del gráfico de mercado de cada inversión. */
    rangos: [
      { id: '1S', dias: 7, texto: 'en la última semana' },
      { id: '1M', dias: 30, texto: 'en el último mes' },
      { id: '3M', dias: 90, texto: 'en los últimos 3 meses' },
      { id: '1A', dias: 365, texto: 'en el último año' },
    ],
    /** Días que muestra la mini gráfica de cada inversión en la lista. */
    diasMiniGrafica: 30,
    /**
     * Catálogo público de cotizaciones que GitHub Actions actualiza cada 6 horas en la web.
     * La app de escritorio lo descarga de aquí; si no hay conexión, usa el que lleva dentro
     * el instalador. Si cambias esta dirección, cámbiala también en el CSP de tauri.conf.json.
     */
    cotizacionesUrl: 'https://victxrchaves-pixel.github.io/App-Gesti-n-Financiera/data/quotes.json',
  },

  presupuestos: {
    /** Porcentaje a partir del cual se avisa. */
    avisoPorcentaje: 80,
    /** Meses completos que se usan para sugerir el ingreso mensual del reparto por porcentajes. */
    mesesIngresoSugerido: 3,
    /**
     * Repartos por porcentajes para crear un presupuesto a partir del ingreso mensual.
     * Las claves son los iconos de las categorías (src/lib/iconos.ts), así funcionan aunque
     * la categoría se haya renombrado. Lo que no se reparte queda para ahorrar.
     */
    plantillas: [
      {
        id: 'equilibrado',
        nombre: 'Equilibrado',
        resumen: '50 / 30 / 20',
        descripcion: 'La mitad para lo necesario, un 30 % para tus gustos y un 20 % para ahorrar.',
        reparto: { casa: 30, comida: 12, transporte: 6, salud: 2, ocio: 10, ropa: 5, suscripciones: 5, otros: 10 },
      },
      {
        id: 'ahorrador',
        nombre: 'Ahorrador',
        resumen: '50 / 20 / 30',
        descripcion: 'Lo necesario igual, menos caprichos y un 30 % para ahorrar.',
        reparto: { casa: 30, comida: 12, transporte: 6, salud: 2, ocio: 7, ropa: 3, suscripciones: 3, otros: 7 },
      },
      {
        id: 'holgado',
        nombre: 'Holgado',
        resumen: '60 / 30 / 10',
        descripcion: 'Más margen para el día a día y un 10 % para ahorrar.',
        reparto: { casa: 35, comida: 14, transporte: 8, salud: 3, ocio: 12, ropa: 6, suscripciones: 5, otros: 7 },
      },
    ],
  },

  /** Valores del modo autónomo. Neto registra facturas hechas con otro programa: no las emite. */
  autonomo: {
    /** Tipos de IVA que se pueden elegir en cada línea de una factura. 0 = exenta o no sujeta. */
    iva: { porDefecto: 21, tipos: [21, 10, 4, 0] },
    irpf: {
      /** Retención general de las actividades profesionales. */
      retencion: 15,
      /** Retención reducida de quien empieza: el año de alta y los dos siguientes. */
      retencionNuevoAutonomo: 7,
      aniosRetencionReducida: 2,
      /** Retenciones que se pueden elegir en una factura. */
      tipos: [15, 7, 0],
      /** Pago fraccionado del modelo 130 sobre el rendimiento neto acumulado. */
      pagoFraccionado: 20,
      /** Parte del beneficio que Neto aparta para la renta, ajustable en Ajustes. */
      reservaPorDefecto: 20,
    },
    diasVencimientoFactura: 30,
    /** Categoría de ingreso donde se apuntan los cobros de facturas. Se crea sola la primera vez. */
    categoriaCobros: 'Facturación',
    /** Formato del número sugerido para la primera factura del año: AAAA-001. */
    cifrasNumeroFactura: 3,
    /**
     * Categorías de los gastos del negocio con lo que se suele poder deducir (en %), el IVA habitual
     * de sus facturas y su icono. Son propuestas: cada gasto se puede ajustar a mano.
     * - casa: el porcentaje se multiplica por la parte de la vivienda dedicada a trabajar (metros).
     * - La cuota de autónomos no está aquí: se toma de Ajustes › Tu negocio.
     */
    categoriasGasto: [
      { id: 'software', nombre: 'Software y suscripciones', icono: 'software', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'equipo', nombre: 'Equipo e informática', icono: 'equipo', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'oficina', nombre: 'Oficina y coworking', icono: 'coworking', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'casa', nombre: 'Luz, agua e internet de casa', icono: 'casa', iva: 30, irpf: 30, tipoIVA: 21 },
      { id: 'telefono', nombre: 'Móvil (uso mixto)', icono: 'movil', iva: 50, irpf: 50, tipoIVA: 21 },
      { id: 'vehiculo', nombre: 'Coche y gasolina', icono: 'coche', iva: 50, irpf: 0, tipoIVA: 21 },
      { id: 'dietas', nombre: 'Comidas de trabajo', icono: 'restaurante', iva: 100, irpf: 100, tipoIVA: 10 },
      { id: 'viajes', nombre: 'Viajes de trabajo', icono: 'avion', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'formacion', nombre: 'Formación y libros', icono: 'educacion', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'asesoria', nombre: 'Gestoría y asesoría', icono: 'impuestos', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'publicidad', nombre: 'Publicidad y marketing', icono: 'diseno', iva: 100, irpf: 100, tipoIVA: 21 },
      { id: 'seguros', nombre: 'Seguros del negocio', icono: 'seguros', iva: 0, irpf: 100, tipoIVA: 0 },
      { id: 'bancos', nombre: 'Comisiones del banco', icono: 'comisiones', iva: 0, irpf: 100, tipoIVA: 0 },
      { id: 'otros', nombre: 'Otros gastos del negocio', icono: 'otros', iva: 100, irpf: 100, tipoIVA: 21 },
    ],
    /**
     * Amortización: un gasto de estas categorías que pasa del umbral (base, en céntimos) no se deduce
     * de golpe en el IRPF, sino repartido por días a este porcentaje anual hasta llegar al total.
     * El IVA sí se deduce entero al comprarlo.
     */
    amortizacion: { umbral: 30000, porCategoria: { equipo: 26 } as Record<string, number> },
    /** Límites diarios de dietas de autónomos (céntimos), pagadas con tarjeta en hostelería. */
    dietas: { espana: 2667, espanaPernoctando: 5334, extranjero: 4808, extranjeroPernoctando: 9135 },
    /** Categoría de gasto donde se apuntan los pagos de gastos del negocio. Se crea sola la primera vez. */
    categoriaPagos: 'Gastos del negocio',
    /** Plazos de presentación por trimestre (mes 1–12; el 4T se presenta en enero del año siguiente). */
    plazos: [
      { trimestre: 1, mes: 4, diaInicio: 1, diaFin: 20, diaDomiciliacion: 15, anioSiguiente: false },
      { trimestre: 2, mes: 7, diaInicio: 1, diaFin: 20, diaDomiciliacion: 15, anioSiguiente: false },
      { trimestre: 3, mes: 10, diaInicio: 1, diaFin: 20, diaDomiciliacion: 15, anioSiguiente: false },
      { trimestre: 4, mes: 1, diaInicio: 1, diaFin: 30, diaDomiciliacion: 25, anioSiguiente: true },
    ],
    /**
     * Festivos nacionales fijos ("MM-DD"). El Viernes Santo se calcula cada año. Los festivos de cada
     * comunidad no se tienen en cuenta: un plazo que caiga en uno de ellos puede durar un día más.
     */
    festivosNacionales: ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'],
    /** Estimación directa simplificada: gastos de difícil justificación sobre el rendimiento neto. */
    dificilJustificacion: { porcentaje: 5, maximoAnual: 200000 },
    /** El modelo 130 no es obligatorio si el año anterior al menos este % de los ingresos llevó retención. */
    exencion130PorRetenciones: 70,
    avisoDiasAntes: 7,
    notaImpuestos: 'Cálculo orientativo, confírmalo con tu gestor.',
  },

  copiaSeguridad: {
    /** Versión del formato del archivo de copia. Súbela si cambia la estructura de los datos. */
    version: 12,
    prefijoArchivo: 'neto-copia',
  },
} as const;

export type Config = typeof config;

/** Acepta colores personalizados seguros, sin limitar la paleta del usuario. */
export function colorCategoria(color?: string): string {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? vivo(color) : config.colorOtros;
}
