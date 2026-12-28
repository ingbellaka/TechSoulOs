import { tecnicosTechSoul } from './tecnicos.js'

const etiquetasRol = { admin: 'Administración', recepcion: 'Recepción', tecnico: 'Técnico' }
const primerNombre = valor => String(valor || '').trim().split(/\s+/)[0].toLowerCase()

/** Identifica la opción seleccionada: `u:` es una cuenta y `n:` un nombre sin cuenta vinculada. */
export function claveAsignacion(orden) {
  if (orden?.tecnico_id) return `u:${orden.tecnico_id}`
  return orden?.tecnico ? `n:${orden.tecnico}` : ''
}

/** `usuarios` es null cuando la base todavía no ofrece la lista de cuentas. */
export function opcionesAsignacion(usuarios, orden) {
  const cuentas = (usuarios || []).map(u => ({
    clave: `u:${u.id}`,
    texto: etiquetasRol[u.rol] ? `${u.nombre} · ${etiquetasRol[u.rol]}` : u.nombre,
    valor: { tecnico_id: u.id, tecnico: u.nombre }
  }))
  // Quien ya tiene cuenta no se repite en la lista de nombres.
  const conCuenta = new Set((usuarios || []).map(u => primerNombre(u.nombre)))
  const nombres = tecnicosTechSoul
    .filter(nombre => !conCuenta.has(primerNombre(nombre)))
    .map(nombre => ({ clave: `n:${nombre}`, texto: nombre, valor: { tecnico_id: null, tecnico: nombre } }))

  // Conserva la asignación existente aunque la cuenta esté inactiva o sea un nombre antiguo.
  const actual = claveAsignacion(orden)
  const previa = []
  if (actual && ![...cuentas, ...nombres].some(o => o.clave === actual)) {
    previa.push({
      clave: actual,
      texto: orden.tecnico || 'Usuario no disponible',
      valor: { tecnico_id: orden.tecnico_id || null, tecnico: orden.tecnico || '' }
    })
  }
  return { previa, cuentas, nombres }
}

export function asignacionDesdeClave(clave, usuarios, orden) {
  const { previa, cuentas, nombres } = opcionesAsignacion(usuarios, orden)
  return [...previa, ...cuentas, ...nombres].find(o => o.clave === clave)?.valor || { tecnico_id: null, tecnico: '' }
}

/** Columnas a guardar. Sin lista de cuentas no se envía tecnico_id: la columna puede no existir. */
export function datosAsignacion(orden, usuarios) {
  const datos = { tecnico: orden?.tecnico || '' }
  if (usuarios) datos.tecnico_id = orden?.tecnico_id || null
  return datos
}

/** La comisión debe conservarse aunque la cuenta incluya apellidos. */
export const esEmiliano = nombre => primerNombre(nombre) === 'emiliano'
