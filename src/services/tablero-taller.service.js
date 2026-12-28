import { supabase } from '../lib/supabase'
import { ESTADOS_ABIERTOS } from '../utils/tablero-taller'

const SELECCION = '*,clientes(nombre,telefono),equipos(tipo_equipo,marca,modelo)'
const ETAPA_PRODUCCION = {
  Recibido: 'por_hacer', Diagnóstico: 'diagnostico', 'Esperando autorización': 'diagnostico', 'Esperando pieza': 'reparacion',
  'En reparación': 'reparacion', 'En pruebas': 'pruebas', Listo: 'listo'
}
const CON_RELOJ = ['Diagnóstico', 'En reparación']

export async function cargarTablero() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const [abiertas, entregadas] = await Promise.all([
    supabase.from('ordenes').select(SELECCION).in('estado', ESTADOS_ABIERTOS).order('id'),
    supabase.from('ordenes').select(SELECCION).eq('estado', 'Entregado').gte('fecha_entrega', hoy.toISOString()).order('id')
  ])
  const error = abiertas.error || entregadas.error
  if (error) throw new Error(error.message)
  return [...abiertas.data, ...entregadas.data]
}

export async function cargarDetalle(id) {
  const [historial, pagos, fotos] = await Promise.all([
    supabase.from('orden_historial').select('*').eq('orden_id', id).order('id', { ascending: false }),
    supabase.from('movimientos_caja').select('*').eq('referencia_tipo', 'orden').eq('referencia_id', String(id)).eq('tipo', 'Entrada').order('id'),
    supabase.from('evidencias').select('*').eq('orden_id', id).order('id', { ascending: false })
  ])
  const error = historial.error || pagos.error || fotos.error
  if (error) throw new Error(error.message)
  return { historial: historial.data, pagos: pagos.data, fotos: fotos.data }
}

async function actualizar(orden, campos) {
  const { data, error } = await supabase.from('ordenes').update(campos).eq('id', orden.id).eq('estado', orden.estado).select('id').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Otra persona movió esta orden. Ya se actualizó el tablero; revisa e inténtalo de nuevo.')
}

async function anotar(orden, registro) {
  const { data } = await supabase.auth.getUser()
  const { error } = await supabase.from('orden_historial').insert({ orden_id: orden.id, usuario_id: data?.user?.id || null, ...registro })
  if (error) console.warn('Historial:', error.message)
  return !error
}

/** Conserva el tiempo trabajado y la etapa interna que usa la ficha de la orden. */
async function sincronizarProduccion(orden, estado) {
  const { data: p } = await supabase.from('orden_produccion').select('*').eq('orden_id', orden.id).maybeSingle()
  const ahora = new Date().toISOString()
  const cambios = { orden_id: orden.id, etapa: ETAPA_PRODUCCION[estado] || 'por_hacer', finalizado_en: estado === 'Listo' ? ahora : null }
  const debeCorrer = CON_RELOJ.includes(estado)
  if (debeCorrer && !p?.corriendo) Object.assign(cambios, { corriendo: true, ultima_reanudacion_en: ahora, iniciado_en: p?.iniciado_en || ahora })
  if (!debeCorrer && p?.corriendo) {
    const extra = p.ultima_reanudacion_en ? Math.max(0, Math.floor((Date.now() - new Date(p.ultima_reanudacion_en)) / 1000)) : 0
    Object.assign(cambios, { corriendo: false, ultima_reanudacion_en: null, tiempo_acumulado_seg: Number(p.tiempo_acumulado_seg || 0) + extra })
  }
  const { error } = await supabase.from('orden_produccion').upsert(cambios, { onConflict: 'orden_id' })
  if (error) console.warn('Producción:', error.message)
}

/** Devuelve false si el movimiento se guardó pero no se pudo anotar en el historial. */
export async function moverOrden(orden, estado, campos = {}, detalle = '') {
  if (estado === 'Listo') {
    const { data, error } = await supabase.from('control_calidad_orden').select('estado').eq('orden_id', orden.id)
    if (error) throw new Error(error.message)
    if (data.some(c => c.estado === 'No funciona')) throw new Error('Hay pruebas marcadas como “No funciona”. Resuélvelas antes de pasar a Listo.')
  }
  let actual = orden
  if (estado === 'Listo' && !['En pruebas', 'Entregado'].includes(orden.estado)) {
    // La base puede exigir que todo equipo pase por pruebas antes de Listo.
    await actualizar(orden, { estado: 'En pruebas' })
    actual = { ...orden, estado: 'En pruebas' }
  }
  await actualizar(actual, { ...campos, estado })
  await sincronizarProduccion(orden, estado)
  return anotar(orden, {
    tipo: 'estado', titulo: `${orden.estado} → ${estado}`, descripcion: detalle || 'Movimiento desde el tablero de Taller.',
    estado_anterior: orden.estado, estado_nuevo: estado
  })
}

/** La orden sale del tablero; sus pagos no se tocan. */
export async function cancelarOrden(orden, motivo) {
  await actualizar(orden, { estado: 'Cancelado' })
  await sincronizarProduccion(orden, 'Cancelado')
  return anotar(orden, { tipo: 'estado', titulo: 'Orden cancelada', descripcion: `Motivo: ${motivo}`, estado_anterior: orden.estado, estado_nuevo: 'Cancelado' })
}

export async function comisionPagada(orden) {
  const { data, error } = await supabase.from('movimientos_caja').select('id').eq('tipo', 'Salida').eq('referencia_tipo', 'comision').eq('referencia_id', String(orden.id)).limit(1)
  if (error) throw new Error(error.message)
  return data.length > 0
}

export async function marcarAvisado(orden) {
  await actualizar(orden, { avisado_en: new Date().toISOString() })
  return anotar(orden, { tipo: 'cliente', titulo: 'Cliente avisado', descripcion: 'Se avisó al cliente que su equipo está listo.' })
}

export async function guardarNotas(orden, notas) {
  await actualizar(orden, { notas })
}

/** Avisa cuando alguien más cambia una orden. Devuelve la función para dejar de escuchar. */
export function escucharOrdenes(alCambiar) {
  const canal = supabase.channel('tablero-taller')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes' }, alCambiar)
    .subscribe()
  return () => supabase.removeChannel(canal)
}
