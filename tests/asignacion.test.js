import test from 'node:test'
import assert from 'node:assert/strict'
import { asignacionDesdeClave, claveAsignacion, datosAsignacion, esEmiliano, opcionesAsignacion } from '../src/utils/asignacion.js'

const usuarios = [
  { id: 'a1', nombre: 'Yuliana Arredondo', rol: 'admin' },
  { id: 'b2', nombre: 'Emiliano Ruiz', rol: 'tecnico' }
]

test('ofrece cuentas y solo los nombres que no tienen cuenta', () => {
  const o = opcionesAsignacion(usuarios, {})
  assert.deepEqual(o.cuentas.map(x => x.clave), ['u:a1', 'u:b2'])
  assert.deepEqual(o.nombres.map(x => x.clave), ['n:Villanotec'])
})

test('elegir una cuenta devuelve su id y nombre, y vacío quita la asignación', () => {
  assert.deepEqual(asignacionDesdeClave('u:b2', usuarios, {}), { tecnico_id: 'b2', tecnico: 'Emiliano Ruiz' })
  assert.deepEqual(asignacionDesdeClave('', usuarios, { tecnico_id: 'b2', tecnico: 'Emiliano Ruiz' }), { tecnico_id: null, tecnico: '' })
})

test('conserva asignaciones antiguas o de cuentas inactivas', () => {
  for (const orden of [{ tecnico: 'Jorge' }, { tecnico: 'Ana', tecnico_id: 'z9' }, { tecnico: 'Yuliana' }]) {
    const clave = claveAsignacion(orden)
    assert.equal(opcionesAsignacion(usuarios, orden).previa[0].clave, clave)
    assert.deepEqual(asignacionDesdeClave(clave, usuarios, orden), { tecnico_id: orden.tecnico_id || null, tecnico: orden.tecnico })
  }
})

test('sin la migración no envía tecnico_id', () => {
  assert.deepEqual(datosAsignacion({ tecnico: 'Villanotec', tecnico_id: 'x' }, null), { tecnico: 'Villanotec' })
  assert.deepEqual(datosAsignacion({ tecnico: 'Ana', tecnico_id: 'x' }, usuarios), { tecnico: 'Ana', tecnico_id: 'x' })
})

test('la comisión reconoce a Emiliano con apellidos', () => {
  assert.equal(esEmiliano('Emiliano'), true)
  assert.equal(esEmiliano('Emiliano Ruiz'), true)
  assert.equal(esEmiliano('Villanotec'), false)
  assert.equal(esEmiliano(null), false)
})
