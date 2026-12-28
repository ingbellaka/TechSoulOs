export const COLUMNAS = [
  { id: 'recibido', titulo: 'Recibido', estado: 'Recibido', estados: ['Recibido', 'Garantía'] },
  { id: 'diagnostico', titulo: 'Diagnóstico', estado: 'Diagnóstico', estados: ['Diagnóstico', 'Esperando autorización'] },
  { id: 'reparacion', titulo: 'Autorizado y reparación', estado: 'En reparación', estados: ['En reparación', 'Reparado', 'En pruebas'] },
  { id: 'pieza', titulo: 'Esperando pieza', estado: 'Esperando pieza', estados: ['Esperando pieza'] },
  { id: 'listo', titulo: 'Listo', estado: 'Listo', estados: ['Listo', 'Pendiente de devolución'] },
  { id: 'entregado', titulo: 'Entregado', estado: 'Entregado', estados: ['Entregado'] }
]
export const ESTADOS_ABIERTOS = COLUMNAS.filter(c => c.id !== 'entregado').flatMap(c => c.estados)
const SIGUIENTE = { recibido: ['diagnostico'], diagnostico: ['reparacion'], reparacion: ['listo', 'pieza'], pieza: ['reparacion'], listo: ['entregado'], entregado: [] }
const ETIQUETAS = ['Garantía', 'Reparado', 'En pruebas', 'Pendiente de devolución']
const DIA = 86400000

export const columnaDe = estado => COLUMNAS.find(c => c.estados.includes(estado))?.id || null
export const tituloColumna = id => COLUMNAS.find(c => c.id === id)?.titulo || ''
export const siguientes = orden => orden.estado === 'Pendiente de devolución' ? [] : SIGUIENTE[columnaDe(orden.estado)] || []
export const etiquetaDe = orden => ETIQUETAS.includes(orden.estado) ? orden.estado : ''

const inicioDia = valor => { const d = new Date(valor); d.setHours(0, 0, 0, 0); return d }
/** Días de calendario; el redondeo absorbe cambios de horario. */
const diasEntre = (desde, hasta) => Math.round((inicioDia(hasta) - inicioDia(desde)) / DIA)
const hora = d => d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[ap]\.?\s?m\.?/i, '')
export const diaCorto = valor => new Date(valor).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '')
/** Las fechas sin hora (AAAA-MM-DD) se leen a mediodía para no caer en el día anterior. */
export const fechaSola = valor => new Date(`${String(valor).slice(0, 10)}T12:00:00`)
export const moneda = valor => Number(valor || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: Number(valor || 0) % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const saldoDe = orden => Math.max(0, Math.round(Number(orden.costo_total || 0) * 100) - Math.round(Number(orden.anticipo || 0) * 100)) / 100

export const nombreEquipo = orden => [orden.equipos?.marca, orden.equipos?.modelo].map(v => String(v || '').trim()).filter(Boolean).join(' ') || orden.equipos?.tipo_equipo || 'Equipo'
/** En la tarjeta sobra la marca cuando el modelo ya la deja clara. */
export function nombreCorto(orden) {
  const modelo = String(orden.equipos?.modelo || '').trim()
  return /^(iphone|ipad|ipod|macbook|imac|apple|galaxy|playstation|xbox|nintendo|redmi)\b/i.test(modelo) ? modelo : nombreEquipo(orden)
}
export const numeroCorto = orden => { const n = String(orden.folio || orden.id).match(/(\d+)$/); return n ? `#${Number(n[1])}` : String(orden.folio || '') }

export function haceCuanto(desde, ahora = Date.now()) {
  const min = Math.max(0, Math.floor((ahora - new Date(desde).getTime()) / 60000))
  if (min < 60) return `${min} min`
  if (min < 1440) return `${Math.floor(min / 60)} h`
  const dias = Math.floor(min / 1440)
  return `${dias} ${dias === 1 ? 'día' : 'días'}`
}
export const enEtapaDesde = orden => orden.etapa_desde || orden.fecha_ingreso || orden.created_at

export const estaAtrasada = (orden, ahora = Date.now()) =>
  Boolean(orden.fecha_programada) && !['listo', 'entregado', null].includes(columnaDe(orden.estado)) && new Date(orden.fecha_programada).getTime() < ahora
export const autorizacionVencida = (orden, ahora = Date.now()) =>
  orden.estado === 'Esperando autorización' && ahora - new Date(enEtapaDesde(orden)).getTime() > 2 * DIA
export const entregaHoy = (orden, ahora = Date.now()) =>
  Boolean(orden.fecha_programada) && orden.estado !== 'Entregado' && diasEntre(ahora, orden.fecha_programada) === 0
export const resaltada = (orden, ahora) => estaAtrasada(orden, ahora) || autorizacionVencida(orden, ahora)

function textoEntrega(orden, ahora) {
  if (!orden.fecha_programada) return 'Entrega por definir'
  const fecha = new Date(orden.fecha_programada)
  const dias = diasEntre(ahora, fecha)
  if (dias === 0) return `Entrega hoy, ${hora(fecha)}`
  return dias === 1 ? `Entrega mañana, ${hora(fecha)}` : `Entrega ${diaCorto(fecha)}`
}
export function textoSituacion(orden, ahora = Date.now()) {
  if (orden.estado === 'Pendiente de devolución') return 'Devolver sin reparar'
  if (orden.estado === 'Listo') return orden.avisado_en ? 'Avisado' : 'Falta avisar'
  if (estaAtrasada(orden, ahora)) {
    const dias = diasEntre(orden.fecha_programada, ahora)
    return `Atrasada ${dias ? `${dias} ${dias === 1 ? 'día' : 'días'}` : haceCuanto(orden.fecha_programada, ahora)}`
  }
  if (orden.estado === 'Esperando autorización') return 'Espera autorización'
  if (orden.estado === 'Diagnóstico') return 'En revisión'
  return textoEntrega(orden, ahora)
}
export function textoCosto(orden) {
  const total = Number(orden.costo_total || 0)
  if (total <= 0) return Number(orden.anticipo) > 0 ? `Sin cotizar · anticipo ${moneda(orden.anticipo)}` : 'Sin cotizar'
  const saldo = saldoDe(orden)
  if (!saldo) return `${moneda(total)} · pagado`
  if (['recibido', 'diagnostico'].includes(columnaDe(orden.estado)) && !Number(orden.anticipo)) return `Cotizado ${moneda(total)}`
  return `${moneda(total)} · debe ${moneda(saldo)}`
}
export function textoTrabajo(orden) {
  if (orden.estado === 'Esperando pieza') {
    return `${orden.pieza_pendiente || 'Pieza por definir'}${orden.pieza_llega_el ? `, llega ${diaCorto(fechaSola(orden.pieza_llega_el))}` : ', sin fecha'}`
  }
  const autorizado = ['reparacion', 'listo', 'entregado'].includes(columnaDe(orden.estado))
  return String((autorizado && orden.trabajo_realizado) || orden.falla_reportada || '').trim() || 'Sin detalle'
}

const normalizar = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function coincide(orden, busqueda) {
  const texto = normalizar(busqueda).trim()
  if (!texto) return true
  const campos = normalizar([nombreEquipo(orden), orden.clientes?.nombre, orden.folio, numeroCorto(orden)].join(' '))
  const digitos = texto.replace(/[\s()+-]/g, '')
  const telefono = String(orden.clientes?.telefono || '').replace(/\D/g, '')
  return texto.split(/\s+/).every(p => campos.includes(p)) || (/^\d{3,}$/.test(digitos) && telefono.includes(digitos))
}
export function filtrar(ordenes, { busqueda = '', tecnico = '', hoy = false, atrasadas = false } = {}, ahora = Date.now()) {
  return ordenes.filter(o => coincide(o, busqueda)
    && (!tecnico || (tecnico === '-' ? !o.tecnico : o.tecnico === tecnico))
    && (!hoy || entregaHoy(o, ahora)) && (!atrasadas || estaAtrasada(o, ahora)))
}
/** Resaltadas primero; después, la entrega más próxima y la más antigua. */
export function agrupar(ordenes, ahora = Date.now()) {
  const grupos = Object.fromEntries(COLUMNAS.map(c => [c.id, []]))
  for (const o of ordenes) grupos[columnaDe(o.estado)]?.push(o)
  const fecha = o => o.fecha_programada ? new Date(o.fecha_programada).getTime() : Infinity
  for (const [id, lista] of Object.entries(grupos)) {
    lista.sort((a, b) => id === 'entregado'
      ? new Date(b.fecha_entrega) - new Date(a.fecha_entrega)
      : resaltada(b, ahora) - resaltada(a, ahora) || (fecha(a) === fecha(b) ? 0 : fecha(a) - fecha(b)) || new Date(enEtapaDesde(a)) - new Date(enEtapaDesde(b)))
  }
  return grupos
}

/** Decide si un movimiento procede y si hay que pedir datos. */
export function planearMovimiento(orden, destino, { puedeCobrar = false, esAdmin = false } = {}) {
  const origen = columnaDe(orden.estado)
  if (!origen || origen === destino) return { tipo: 'nada' }
  if (orden.estado === 'Pendiente de devolución') return { tipo: 'error', mensaje: 'Este equipo se devuelve sin reparar. Regístralo en “Diagnóstico, fotos y pruebas”.' }
  if (origen === 'entregado') {
    if (destino !== 'listo') return { tipo: 'error', mensaje: 'Una orden entregada solo puede regresar a Listo.' }
    return esAdmin ? { tipo: 'reabrir' } : { tipo: 'error', mensaje: 'Solo administración puede deshacer una entrega.' }
  }
  if (destino === 'entregado') {
    if (orden.estado !== 'Listo') return { tipo: 'error', mensaje: 'Primero marca el equipo como Listo.' }
    return puedeCobrar ? { tipo: 'cobrar' } : { tipo: 'error', mensaje: 'Solo administración o recepción pueden cobrar y entregar.' }
  }
  if (destino === 'recibido') return { tipo: 'directo' }
  const completa = Number(orden.costo_total) > 0 && orden.tecnico && orden.fecha_programada
  if (destino === 'reparacion' && ['pieza', 'listo'].includes(origen) && completa) return { tipo: 'directo' }
  if (destino === 'diagnostico' && origen !== 'recibido' && orden.tecnico) return { tipo: 'directo' }
  return { tipo: 'formulario' }
}

export function validarFormulario(destino, form, orden) {
  if (['diagnostico', 'reparacion'].includes(destino) && !form.tecnico) return 'Elige quién trabajará el equipo.'
  if (destino === 'reparacion') {
    const costo = Number(form.costo), anticipo = Number(form.anticipo || 0), pagado = Number(orden.anticipo || 0)
    if (form.costo === '' || !Number.isFinite(costo) || costo <= 0) return 'Escribe el costo autorizado.'
    if (costo < pagado) return `El costo no puede ser menor a lo ya pagado (${moneda(pagado)}).`
    if (!Number.isFinite(anticipo) || anticipo < 0) return 'Revisa el anticipo.'
    if (Math.round((pagado + anticipo) * 100) > Math.round(costo * 100)) return 'El anticipo supera el saldo de la orden.'
    if (!form.entrega || Number.isNaN(new Date(form.entrega).getTime())) return 'Elige la fecha de entrega.'
    if (new Date(form.entrega).getDay() === 0) return 'El taller cierra los domingos. Elige otro día.'
  }
  if (destino === 'pieza') {
    if (!String(form.pieza || '').trim()) return 'Escribe qué pieza se espera.'
    if (!form.llega) return 'Elige cuándo llega la pieza.'
  }
  if (destino === 'listo' && !form.probado) return 'Confirma que probaste el equipo.'
  return ''
}

export const MOTIVOS_CANCELACION = ['El cliente ya no quiso', 'No autorizó el costo', 'Se registró por error', 'El cliente no respondió', 'Otro motivo']

const TIPOS = [
  ['tablet', /tablet|ipad|galaxy tab/], ['laptop', /laptop|macbook|notebook|ideapad|pavilion|inspiron|thinkpad/],
  ['consola', /consola|xbox|playstation|nintendo|switch|\bps[345]\b/], ['impresora', /impresora|epson/],
  ['reloj', /watch|reloj/], ['pc', /\bpc\b|escritorio|computadora|imac/]
]
export function tipoIcono(orden) {
  const texto = [orden.equipos?.tipo_equipo, orden.equipos?.marca, orden.equipos?.modelo].join(' ').toLowerCase()
  return TIPOS.find(([, patron]) => patron.test(texto))?.[0] || 'celular'
}
export const iniciales = nombre => String(nombre || '').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?'
/** Un color fijo por persona, para reconocerla de un vistazo. */
export function colorTecnico(nombre) {
  const colores = ['#2563eb', '#7c3aed', '#0f766e', '#be185d', '#b45309', '#4338ca']
  return colores[[...String(nombre || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) % colores.length]
}
export function tonoSituacion(orden, ahora = Date.now()) {
  if (resaltada(orden, ahora)) return 'rojo'
  if (orden.estado === 'Listo') return orden.avisado_en ? 'verde' : 'ambar'
  if (['Esperando autorización', 'Pendiente de devolución'].includes(orden.estado)) return 'ambar'
  if (orden.estado === 'Diagnóstico') return 'violeta'
  return orden.fecha_programada ? 'azul' : ''
}
