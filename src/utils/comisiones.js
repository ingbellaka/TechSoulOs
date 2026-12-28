import { comisionEmiliano } from './tecnicos.js'
import { esEmiliano } from './asignacion.js'

/** Lo entregado antes de esta fecha no genera comisión (hora de Culiacán). */
export const INICIO_COMISIONES = '2026-12-28T00:00:00-07:00'

const CERRADAS_SIN_COMISION = ['Cancelado', 'Devuelto sin reparación']
const centavos = valor => Math.round(Number(valor || 0) * 100)
const sumar = (filas, campo) => filas.reduce((total, fila) => total + centavos(fila[campo]), 0) / 100

export function generaComision(orden) {
  if (!esEmiliano(orden.tecnico) || CERRADAS_SIN_COMISION.includes(orden.estado)) return false
  const entrega = orden.fecha_entrega || (orden.estado === 'Entregado' ? orden.fecha_ingreso || orden.created_at : null)
  return !entrega || new Date(entrega) >= new Date(INICIO_COMISIONES)
}

/**
 * Mismas reglas que public.comisiones_ordenes() en Supabase; la usa el modo local.
 * La comisión se gana al entregar con la orden liquidada. Una comisión pagada es
 * una salida de caja con referencia_tipo 'comision' y el id de la orden.
 */
export function calcularComisiones({ ordenes = [], movimientos = [], equipos = [] }) {
  const salidas = movimientos.filter(m => m.tipo === 'Salida')
  return ordenes.map(orden => {
    const deOrden = tipo => salidas.filter(m => m.referencia_tipo === tipo && String(m.referencia_id) === String(orden.id))
    const pago = deOrden('comision')[0]
    if (!pago && !generaComision(orden)) return null
    const gastos = sumar(deOrden('orden'), 'monto')
    const equipo = equipos.find(e => String(e.id) === String(orden.equipo_id))
    return {
      orden_id: orden.id,
      folio: orden.folio,
      equipo: [equipo?.marca, equipo?.modelo].filter(Boolean).join(' '),
      estado: orden.estado,
      fecha: orden.fecha_entrega || orden.fecha_ingreso || orden.created_at,
      total: Number(orden.costo_total || 0),
      gastos,
      comision: comisionEmiliano(orden.costo_total, gastos),
      ganada: orden.estado === 'Entregado' && centavos(orden.anticipo) >= centavos(orden.costo_total),
      pagado: pago ? Number(pago.monto) : null,
      fecha_pago: pago?.fecha_movimiento || null
    }
  }).filter(Boolean)
}

export function situacionComision(fila) {
  if (fila.pagado !== null) return 'Pagada'
  if (!fila.ganada) return 'En proceso'
  return fila.comision > 0 ? 'Por pagar' : 'Sin utilidad'
}

/** Mes local (AAAA-MM), para que una entrega nocturna no salte al mes siguiente. */
export function mesDe(fecha) {
  const d = new Date(fecha)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Lo por pagar y lo que está en proceso no dependen del mes: así no se olvida una comisión vieja. */
export function resumirComisiones(filas, mes) {
  const por = situacion => filas.filter(f => situacionComision(f) === situacion)
  const pagadas = por('Pagada'), porPagar = por('Por pagar'), enProceso = por('En proceso')
  const ganadasMes = [...pagadas, ...porPagar].filter(f => mesDe(f.fecha) === mes)
  return {
    ganadoMes: sumar(ganadasMes.map(f => ({ monto: f.pagado ?? f.comision })), 'monto'),
    ordenesMes: ganadasMes.length,
    pagadoMes: sumar(pagadas.filter(f => mesDe(f.fecha_pago) === mes), 'pagado'),
    porPagar: sumar(porPagar, 'comision'),
    ordenesPorPagar: porPagar.length,
    enProceso: sumar(enProceso, 'comision'),
    ordenesEnProceso: enProceso.length
  }
}
