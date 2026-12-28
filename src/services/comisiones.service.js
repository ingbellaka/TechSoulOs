import { supabase } from '../lib/supabase'

function comprobar(error) {
  if (!error) return
  if (error.code === 'PGRST202') throw new Error('Falta activar las comisiones en la base de datos (migración 20261228120000_comisiones.sql).')
  throw new Error(error.message)
}

/** La base decide qué se ve: administración todo, cada quien solo lo suyo. */
export async function listarComisiones() {
  const { data, error } = await supabase.rpc('listar_comisiones')
  comprobar(error)
  return data || []
}

export async function pagarComisiones(filas, metodo) {
  const esperado = filas.reduce((total, f) => total + Math.round(Number(f.comision) * 100), 0) / 100
  const { data, error } = await supabase.rpc('pagar_comisiones', {
    p_ordenes: filas.map(f => f.orden_id), p_metodo: metodo, p_total_esperado: esperado
  })
  comprobar(error)
  return data
}
