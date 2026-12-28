import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularComisiones, resumirComisiones, situacionComision } from '../src/utils/comisiones.js'
import { supabase } from '../src/repositories/local/client.js'

const storage = new Map()
globalThis.localStorage = { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) }

const orden = (id, extra = {}) => ({ id, folio: `TS-${id}`, tecnico: 'Emiliano', estado: 'Entregado', costo_total: 1000, anticipo: 1000, fecha_entrega: '2027-01-10T18:00:00Z', ...extra })
const salida = (id, tipo, monto) => ({ tipo: 'Salida', referencia_tipo: tipo, referencia_id: String(id), monto, fecha_movimiento: '2027-01-20T18:00:00Z' })

test('solo cuenta órdenes de Emiliano que siguen vigentes', () => {
  const filas = calcularComisiones({ ordenes: [orden(1), orden(2, { tecnico: 'Yuliana' }), orden(3, { estado: 'Cancelado' }), orden(4, { tecnico: 'Emiliano Pérez' })] })
  assert.deepEqual(filas.map(f => f.orden_id), [1, 4])
})

test('se gana al entregar y liquidar; antes queda en proceso', () => {
  const filas = calcularComisiones({ ordenes: [orden(1), orden(2, { estado: 'Listo' }), orden(3, { anticipo: 500 }), orden(4)], movimientos: [salida(4, 'orden', 1200)] })
  assert.deepEqual(filas.map(situacionComision), ['Por pagar', 'En proceso', 'En proceso', 'Sin utilidad'])
})

test('resume ganado, pagado y por pagar sin contar el pago como gasto', () => {
  const filas = calcularComisiones({
    ordenes: [orden(1), orden(2), orden(3, { fecha_entrega: '2026-12-29T18:00:00Z' })],
    movimientos: [salida(1, 'orden', 400), salida(1, 'comision', 60)]
  })
  const r = resumirComisiones(filas, '2027-01')
  assert.equal(r.ganadoMes, 160)
  assert.equal(r.pagadoMes, 60)
  assert.equal(r.porPagar, 200)
})

test('no cuenta entregas anteriores al inicio, pero sí órdenes abiertas', () => {
  const filas = calcularComisiones({ ordenes: [
    orden(1, { fecha_entrega: '2026-12-28T06:59:00Z' }), orden(2, { fecha_entrega: '2026-12-28T07:00:00Z' }),
    orden(3, { estado: 'Listo', fecha_entrega: null, fecha_ingreso: '2026-12-01T18:00:00Z' }),
    orden(4, { fecha_entrega: null, fecha_ingreso: '2026-12-01T18:00:00Z' })
  ] })
  assert.deepEqual(filas.map(f => f.orden_id), [2, 3])
})

test('el pago local registra una salida y no se puede repetir', async () => {
  await supabase.from('ordenes').update({ tecnico: 'Emiliano', estado: 'Entregado', anticipo: 2500, fecha_entrega: '2026-12-28T20:00:00Z' }).eq('id', 1)
  const pago = { p_ordenes: [1], p_metodo: 'Efectivo', p_total_esperado: 250 }
  assert.ok((await supabase.rpc('pagar_comisiones', { ...pago, p_total_esperado: 1 })).error)
  assert.deepEqual((await supabase.rpc('pagar_comisiones', pago)).data, { cantidad: 1, total: 250 })
  assert.ok((await supabase.rpc('pagar_comisiones', pago)).error)
  const { data } = await supabase.from('movimientos_caja').select('*').eq('referencia_tipo', 'comision')
  assert.equal(data.length, 1)
  assert.equal((await supabase.rpc('listar_comisiones')).data[0].pagado, 250)
})
