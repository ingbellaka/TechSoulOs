import test from 'node:test'
import assert from 'node:assert/strict'
import * as t from '../src/utils/tablero-taller.js'

const ahora = new Date(2026, 11, 28, 12).getTime()
const h = n => new Date(ahora + n * 3600000).toISOString()
const o = (extra = {}) => ({ id: 1, folio: 'TS-2026-000059', estado: 'Recibido', costo_total: 0, anticipo: 0, falla_reportada: 'Pantalla', etapa_desde: h(-5), clientes: { nombre: 'José Peña', telefono: '667 748 7373' }, equipos: { marca: 'Apple ', modelo: 'iPhone 11' }, ...extra })

test('cada estado cae en su columna y los cerrados quedan fuera', () => {
  assert.equal(t.columnaDe('Garantía'), 'recibido')
  assert.equal(t.columnaDe('Esperando autorización'), 'diagnostico')
  assert.equal(t.columnaDe('En pruebas'), 'reparacion')
  assert.equal(t.columnaDe('Pendiente de devolución'), 'listo')
  assert.equal(t.columnaDe('Cancelado'), null)
})
test('textos de situación, costo y pieza', () => {
  const s = x => t.textoSituacion(o(x), ahora)
  assert.equal(s(), 'Entrega por definir')
  assert.equal(s({ estado: 'Diagnóstico' }), 'En revisión')
  assert.equal(s({ estado: 'Esperando autorización' }), 'Espera autorización')
  assert.equal(s({ estado: 'En reparación', fecha_programada: h(6) }), 'Entrega hoy, 6:00')
  assert.equal(s({ estado: 'En reparación', fecha_programada: h(-24) }), 'Atrasada 1 día')
  assert.equal(s({ estado: 'En reparación', fecha_programada: h(-2) }), 'Atrasada 2 h')
  assert.equal(s({ estado: 'Listo', fecha_programada: h(-24) }), 'Falta avisar')
  assert.equal(s({ estado: 'Listo', avisado_en: h(0) }), 'Avisado')
  assert.equal(t.textoCosto(o()), 'Sin cotizar')
  assert.equal(t.textoCosto(o({ costo_total: 1200 })), 'Cotizado $1,200')
  assert.equal(t.textoCosto(o({ estado: 'En reparación', costo_total: 1450, anticipo: 500 })), '$1,450 · debe $950')
  assert.equal(t.textoCosto(o({ estado: 'Listo', costo_total: 600, anticipo: 600 })), '$600 · pagado')
  assert.match(t.textoTrabajo(o({ estado: 'Esperando pieza', pieza_pendiente: 'Batería', pieza_llega_el: '2026-12-29' })), /^Batería, llega 29 dic/)
})
test('busca por equipo, cliente sin acento, teléfono y orden', () => {
  for (const q of ['iphone 11', 'jose pena', '6677487373', '748-73', '000059', '#59', '']) assert.ok(t.coincide(o(), q), q)
  assert.ok(!t.coincide(o(), 'samsung'))
})
test('atrasadas y autorizaciones de más de 2 días van primero', () => {
  const lista = [o({ id: 1, estado: 'Diagnóstico' }), o({ id: 2, estado: 'Esperando autorización', etapa_desde: h(-20) }), o({ id: 3, estado: 'Esperando autorización', etapa_desde: h(-49) })]
  assert.equal(t.agrupar(lista, ahora).diagnostico[0].id, 3)
  assert.deepEqual(t.filtrar([o({ id: 1, fecha_programada: h(-24) }), o({ id: 2, fecha_programada: h(3) })], { hoy: true }, ahora).map(x => x.id), [2])
})
test('nombre corto e ícono según el equipo', () => {
  assert.equal(t.nombreCorto(o()), 'iPhone 11')
  assert.equal(t.nombreCorto(o({ equipos: { marca: 'HP', modelo: 'Pavilion' } })), 'HP Pavilion')
  assert.equal(t.tipoIcono(o()), 'celular')
  assert.equal(t.tipoIcono(o({ equipos: { marca: 'Xbox ', modelo: 'Series s' } })), 'consola')
  assert.equal(t.tipoIcono(o({ equipos: { tipo_equipo: 'Celular', marca: 'Samsung', modelo: 'A15' } })), 'celular')
})
test('reglas para mover', () => {
  const p = (x, d, permisos) => t.planearMovimiento(o(x), d, permisos).tipo
  assert.equal(p({}, 'diagnostico'), 'formulario')
  assert.equal(p({ estado: 'En reparación' }, 'entregado', { puedeCobrar: true }), 'error')
  assert.equal(p({ estado: 'Listo' }, 'entregado', { puedeCobrar: true }), 'cobrar')
  assert.equal(p({ estado: 'Listo' }, 'entregado'), 'error')
  assert.equal(p({ estado: 'Entregado' }, 'listo'), 'error')
  assert.equal(p({ estado: 'Entregado' }, 'listo', { esAdmin: true }), 'reabrir')
  assert.equal(p({ estado: 'Pendiente de devolución' }, 'entregado', { puedeCobrar: true }), 'error')
  assert.deepEqual(t.siguientes(o({ estado: 'En pruebas' })), ['listo', 'pieza'])
})
test('valida los datos de cada etapa', () => {
  const base = { tecnico: 'Emiliano', costo: 1000, anticipo: 500, entrega: '2026-12-29T12:00' }
  const v = (x, orden) => t.validarFormulario('reparacion', { ...base, ...x }, o(orden))
  assert.equal(v(), '')
  assert.ok(v({ tecnico: '' })); assert.ok(v({ costo: '' })); assert.ok(v({ anticipo: 1001 })); assert.ok(v({}, { anticipo: 600 })); assert.ok(v({ entrega: '2027-01-03T12:00' }))
  assert.ok(t.validarFormulario('pieza', { pieza: 'Batería' }, o())); assert.ok(t.validarFormulario('listo', {}, o()))
})
