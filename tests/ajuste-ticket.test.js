import test from 'node:test'
import assert from 'node:assert/strict'
import { htmlPruebaCentrado, margenIzquierdo, normalizarAjuste } from '../src/utils/ajuste-ticket.js'

test('ajuste de la ticketera', () => {
  assert.deepEqual(normalizarAjuste(), { mover: 0, ancho: 48 })
  assert.deepEqual(normalizarAjuste({ mover: -99, ancho: 'x' }), { mover: -8, ancho: 48 })
  assert.equal(margenIzquierdo({ mover: 0, ancho: 48 }), 5)
  assert.equal(margenIzquierdo({ mover: -3, ancho: 48 }), 2)
  assert.equal(margenIzquierdo({ mover: -8, ancho: 48 }), 0)
  assert.match(htmlPruebaCentrado({ mover: -3, ancho: 46 }), /width:46mm;margin-left:3mm/)
})
