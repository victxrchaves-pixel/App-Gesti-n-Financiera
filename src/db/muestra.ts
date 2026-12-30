import { cargarEjemplo } from './ejemplo';
import { guardarPresupuesto } from './budgets';
import { guardarMeta } from './goals';
import { db } from './db';
import { crearCuenta, completarInicio, guardarAjustes } from './repo';
import { crearFactura, cobrarFactura } from './facturas';
import { crearGastoNegocio } from './gastosNegocio';
import { contacto, propuesta } from './comercial';
import { todayISO, addDays } from '../lib/dates';
import { guardarInversion } from './finance';
import { CATEGORIAS_GASTO } from '../lib/gastosNegocio';
export async function muestra() {
  await db.transaction('rw', db.tables, async () => {
    if (await db.ajustes.get('ajustes')) return;
    await completarInicio({ nombre: 'Ana', autonomo: true });
    await cargarEjemplo(db);
    const hoy = todayISO(),
      mes = hoy.slice(0, 8),
      anio = hoy.slice(0, 4);
    for (const [nombre, limite] of [
      ['Comida', 55000],
      ['Ocio', 32000],
      ['Transporte', 15000],
    ] as const) {
      const c = await db.categorias.filter((c) => c.nombre === nombre && c.tipo === 'gasto').first();
      if (c) await guardarPresupuesto({ categoriaId: c.id, mes: hoy.slice(0, 7), limite });
    }
    // Un límite solo para el café, dentro del de Comida.
    const comida = await db.categorias.filter((c) => c.nombre === 'Comida' && c.tipo === 'gasto').first();
    if (comida)
      await guardarPresupuesto({ categoriaId: comida.id, subcategoriaId: 'cafe', mes: hoy.slice(0, 7), limite: 3000 });
    for (const [nombre, objetivo, inicial, mensual] of [
      ['Viaje a Japón', 300000, 180000, 20000],
      ['Coche', 1500000, 500000, 35000],
      ['Entrada vivienda', 3000000, 1200000, 60000],
    ] as const)
      await guardarMeta({
        nombre,
        objetivo,
        inicial,
        mensual,
        mesInicio: hoy.slice(0, 7),
        activa: true,
        automatica: false,
        categoriaAhorro: 'otros',
      });
    const cuentaId = await crearCuenta({
      nombre: 'Estudio Norte',
      tipo: 'banco',
      ambito: 'negocio',
      saldoInicial: 2140000,
    });
    await guardarAjustes({
      emisor: {
        nombre: 'Estudio Norte',
        nif: 'DEMO-01',
        email: 'ana@example.com',
        direccion: 'Madrid',
        serie: 'F',
        color: '#252832',
      },
    });
    const nombres = ['Taller Cobalto', 'Luz Interior', 'Casa Arena'];
    for (const [i, nombre] of [...nombres, 'Papel & Tinta'].entries())
      await contacto(
        {
          id: '',
          nombre,
          nif: 'DEMO-1' + i,
          email: 'contacto' + i + '@example.com',
          direccion: 'Calle del Prado ' + (i + 1) + ', Madrid',
          creadoEn: new Date().toISOString(),
        },
        i === 3,
      );
    const datos = {
      fecha: mes + '01',
      vencimiento: mes + '26',
      clienteNombre: nombres[0],
      lineas: [{ concepto: 'Dirección de arte', base: 80000, tipoIVA: 21 }],
      nota: '',
      retencion: 15,
    };
    for (let i = 0; i < 5; i++) {
      const fecha = i < 2 ? addDays(hoy, -70 + i * 30) : mes + '01';
      const id = await crearFactura({
        ...datos,
        fecha,
        numero: 'F-' + anio + '-00' + (i + 1),
        clienteNombre: nombres[Math.max(0, i - 2)],
        vencimiento: i < 2 ? addDays(fecha, 15) : mes + ['08', '23', '28'][i - 2],
        mensual: i === 1,
        lineas: [
          {
            concepto: ['Diseño', 'Fotografía', 'Dirección de arte', 'Campaña digital', 'Identidad visual'][i],
            base: [50000, 70000, 80000, 145000, 120000][i],
            tipoIVA: 21,
          },
        ],
      });
      if (i < 2) await cobrarFactura(id, { cuentaId, fecha: addDays(fecha, 22) });
    }
    await propuesta({ ...datos, numero: 'P-' + anio + '-001', clienteNombre: nombres[1] });
    await crearGastoNegocio({
      proveedor: 'Papel & Tinta',
      clienteCoste: (await db.clientes.where('nombre').equals(nombres[0]).first())?.id,
      fecha: mes + '01',
      numero: 'PT-84',
      concepto: 'Impresión',
      categoria: CATEGORIAS_GASTO[0].id,
      base: 16000,
      tipoIVA: 21,
      cuotaIVA: 3360,
      deducibleIRPF: 100,
      deducibleIVA: 100,
      cuentaId,
      nota: '',
    });
    for (const [nombre, tipo, activoId, cantidad, coste, precioEUR] of [
      ['Bitcoin', 'cripto', 'bitcoin', 0.042, 210000, 88000],
      ['Ethereum', 'cripto', 'ethereum', 0.9, 260000, 3100],
      ['Apple', 'accion', 'AAPL', 12, 190000, 205],
      ['Vanguard FTSE All-World ETF', 'fondo', 'VWCE.DE', 40, 420000, 128],
      ['Dólares del viaje', 'divisa', 'USD', 600, 54000, 0.92],
    ] as const)
      await guardarInversion(
        { nombre, tipo, activoId, cantidad, coste, precioEUR, precioFecha: hoy, fuente: 'Demo', nota: '' },
        undefined,
        db,
      );
    await db.suscripciones.add({
      id: 'demo',
      nombre: 'Diseño Pro',
      categoria: 'Software',
      ambito: 'negocio',
      importe: 2900,
      periodo: 'mensual',
      proximaFecha: mes + '25',
      diaCobro: 25,
      estado: 'activa',
      nota: '',
    });
  });
}
