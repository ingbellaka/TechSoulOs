<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import TarjetaTaller from '../components/orders/TarjetaTaller.vue'
import IconoTaller from '../components/orders/IconoTaller.vue'
import MoverOrdenModal from '../components/orders/MoverOrdenModal.vue'
import PanelOrdenTaller from '../components/orders/PanelOrdenTaller.vue'
import OrderCheckout from '../components/orders/OrderCheckout.vue'
import { cancelarOrden, cargarTablero, comisionPagada, escucharOrdenes, marcarAvisado, moverOrden } from '../services/tablero-taller.service'
import { listarUsuariosAsignables } from '../services/usuarios-asignables.service'
import { abrirWhatsAppFirma, asegurarFirmaGarantiaPorOrden } from '../services/garantia-firma.service'
import { checkoutOrder } from '../services/checkout.service'
import { datosAsignacion } from '../utils/asignacion'
import { COLUMNAS, agrupar, columnaDe, diaCorto, entregaHoy, estaAtrasada, fechaSola, filtrar, moneda, nombreEquipo, numeroCorto, planearMovimiento, siguientes, tituloColumna } from '../utils/tablero-taller'

const auth = useAuthStore()
const route = useRoute()
const ordenes = ref([])
const usuarios = ref(null)
const cargando = ref(true)
const errorCarga = ref('')
const ahora = ref(Date.now())
const busqueda = ref(''), tecnico = ref(''), soloHoy = ref(false), soloAtrasadas = ref(false)
const pestana = ref(columnaDe(String(route.query.estado || '')) || 'recibido')
const tablero = ref(null)

const abiertaId = ref(null)
const dialogo = ref(null)
const cobro = ref(null)
const ocupado = ref(false)
const errorDialogo = ref('')
const aviso = ref(null)
const ultimo = ref(null)
const arrastrada = ref(null)
const sobre = ref('')
/** Los recuadros miden lo que miden sus tarjetas; soltar debajo de uno también cuenta. */
function columnaEn(evento) {
  const directa = evento.target.closest('[data-columna]')
  if (directa) return directa.dataset.columna
  return [...evento.currentTarget.querySelectorAll('[data-columna]')].find(c => {
    const { left, right } = c.getBoundingClientRect()
    return evento.clientX >= left && evento.clientX <= right
  })?.dataset.columna || ''
}
let dejarDeEscuchar = null, reloj = null, espera = null, temporizador = null, solicitud = 0

const permisos = computed(() => ({ puedeCobrar: auth.can(['admin', 'recepcion']), esAdmin: auth.isAdmin }))
const visibles = computed(() => filtrar(ordenes.value, { busqueda: busqueda.value, tecnico: tecnico.value, hoy: soloHoy.value, atrasadas: soloAtrasadas.value }, ahora.value))
const grupos = computed(() => agrupar(visibles.value, ahora.value))
const tecnicos = computed(() => [...new Set(ordenes.value.map(o => o.tecnico).filter(Boolean))].sort())
const enTaller = computed(() => ordenes.value.filter(o => o.estado !== 'Entregado').length)
const totalHoy = computed(() => ordenes.value.filter(o => entregaHoy(o, ahora.value)).length)
const totalAtrasadas = computed(() => ordenes.value.filter(o => estaAtrasada(o, ahora.value)).length)
const abierta = computed(() => ordenes.value.find(o => o.id === abiertaId.value) || null)
const horaEntrega = v => new Date(v).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })

function avisar(texto, tipo = 'ok', deshacer = false) {
  clearTimeout(temporizador)
  aviso.value = { texto, tipo, deshacer }
  temporizador = setTimeout(() => { aviso.value = null }, 6000)
}
async function cargar() {
  const numero = ++solicitud
  try {
    const datos = await cargarTablero()
    if (numero !== solicitud) return
    ordenes.value = datos
    errorCarga.value = ''
  } catch (e) { if (numero === solicitud) errorCarga.value = e.message }
  finally { cargando.value = false }
}
function cargarPronto() {
  clearTimeout(espera)
  espera = setTimeout(cargar, 300)
}

/** Ejecuta un guardado, refresca el tablero y deja el error visible donde se originó. */
async function guardar(accion) {
  if (ocupado.value) return false
  ocupado.value = true
  errorDialogo.value = ''
  try { await accion(); return true }
  catch (e) {
    if (dialogo.value) errorDialogo.value = e.message
    avisar(e.message, 'error')
    return false
  } finally {
    await cargar()
    ocupado.value = false
  }
}
async function registrar(orden, estado, campos, detalle, previos) {
  const anotado = await moverOrden(orden, estado, campos, detalle)
  ultimo.value = { id: orden.id, nombre: `${nombreEquipo(orden)} ${numeroCorto(orden)}`, de: orden.estado, a: estado, previos }
  avisar(anotado ? `${ultimo.value.nombre} ${estado === 'Esperando autorización' ? 'espera autorización' : `pasó a ${tituloColumna(columnaDe(estado))}`}.` : 'Se movió, pero no se pudo anotar en el historial.', anotado ? 'ok' : 'error', true)
}

function pedirMovimiento(orden, destino) {
  if (ocupado.value) return
  const plan = planearMovimiento(orden, destino, permisos.value)
  errorDialogo.value = ''
  if (plan.tipo === 'error') return avisar(plan.mensaje, 'error')
  if (plan.tipo === 'cobrar') { cobro.value = { orden: { ...orden }, clave: Date.now() }; return }
  if (plan.tipo === 'directo') return guardar(() => registrar(orden, COLUMNAS.find(c => c.id === destino).estado, {}, '', {}))
  if (plan.tipo !== 'nada') dialogo.value = { modo: plan.tipo, destino, orden: { ...orden } }
}
function avanzar(orden) {
  const opciones = siguientes(orden)
  if (opciones.length > 1) { errorDialogo.value = ''; dialogo.value = { modo: 'elegir', orden: { ...orden } } }
  else if (opciones.length) pedirMovimiento(orden, opciones[0])
}

function cotizar(orden, campos) {
  return guardar(() => registrar(orden, 'Esperando autorización', campos, `Se cotizó en ${moneda(campos.costo_total)}.`, { diagnostico: orden.diagnostico, costo_total: orden.costo_total }))
}

async function guardarFormulario(form) {
  const { orden, destino } = dialogo.value
  const campos = {}, previos = {}
  const cambiar = nuevos => { for (const [k, v] of Object.entries(nuevos)) { campos[k] = v; previos[k] = orden[k] ?? null } }
  let detalle = '', anticipo = 0
  if (['diagnostico', 'reparacion'].includes(destino)) cambiar(datosAsignacion(form, usuarios.value))
  if (destino === 'diagnostico') detalle = `Técnico: ${form.tecnico}.`
  if (destino === 'reparacion') {
    anticipo = permisos.value.puedeCobrar ? Number(form.anticipo || 0) : 0
    cambiar({ costo_total: Number(form.costo), fecha_programada: new Date(form.entrega).toISOString(), duracion_estimada_min: orden.duracion_estimada_min || 30 })
    // Con un anticipo cobrado, el costo ya no se regresa al deshacer.
    if (anticipo) delete previos.costo_total
    detalle = `Autorizado por ${moneda(form.costo)}. Técnico: ${form.tecnico}. Entrega: ${new Date(form.entrega).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}.`
  }
  if (destino === 'pieza') {
    cambiar({ pieza_pendiente: form.pieza.trim(), pieza_llega_el: form.llega })
    detalle = `Pieza: ${form.pieza.trim()}. Llega el ${diaCorto(fechaSola(form.llega))}.`
  }
  if (destino === 'listo') { cambiar({ fecha_listo: new Date().toISOString() }); detalle = 'Equipo probado y funcionando.' }
  const estado = COLUMNAS.find(c => c.id === destino).estado
  const ok = await guardar(async () => {
    await registrar(orden, estado, campos, detalle, previos)
    dialogo.value = null
    if (!anticipo) return
    try { await checkoutOrder({ ...orden, ...campos, estado }, [{ metodo: form.metodo, monto: anticipo }], false, crypto.randomUUID()) }
    catch (e) { throw new Error(`La orden se movió, pero no se confirmó el anticipo. Revisa los pagos en su panel antes de volver a cobrarlo. (${e.message})`) }
  })
  if (ok && destino === 'listo') abrirAviso(orden.id)
}

function abrirAviso(id) {
  const orden = ordenes.value.find(o => o.id === id)
  if (orden?.estado === 'Listo') { errorDialogo.value = ''; dialogo.value = { modo: 'avisar', orden: { ...orden } } }
}
async function abrirWhatsApp() {
  const { orden } = dialogo.value
  await guardar(async () => {
    const firma = await asegurarFirmaGarantiaPorOrden(orden.id)
    if (!abrirWhatsAppFirma(firma)) throw new Error('No se pudo preparar el mensaje de WhatsApp.')
  })
}
async function yaAvisado() {
  const { orden } = dialogo.value
  if (await guardar(() => marcarAvisado(orden))) { dialogo.value = null; avisar('Cliente marcado como avisado.') }
}

async function reabrir(orden) {
  return guardar(async () => {
    if (await comisionPagada(orden)) throw new Error('La comisión de esta orden ya se pagó, así que la entrega no se puede deshacer.')
    await registrar(orden, 'Listo', { fecha_entrega: null }, 'Se deshizo la entrega. Los pagos se conservan en Caja.', null)
    // Volver a entregar exige confirmar el cobro; no se ofrece deshacerlo.
    ultimo.value = null
    dialogo.value = null
  })
}
function pedirCancelacion(orden) {
  errorDialogo.value = ''
  dialogo.value = { modo: 'cancelar', orden: { ...orden } }
}
async function cancelar(motivo) {
  const { orden } = dialogo.value
  await guardar(async () => {
    const anotado = await cancelarOrden(orden, motivo)
    ultimo.value = { id: orden.id, nombre: `${nombreEquipo(orden)} ${numeroCorto(orden)}`, de: orden.estado, a: 'Cancelado', orden: { ...orden, estado: 'Cancelado' }, previos: { avisado_en: orden.avisado_en ?? null } }
    dialogo.value = null
    abiertaId.value = null
    avisar(anotado ? `${ultimo.value.nombre} se canceló.` : 'Se canceló, pero no se pudo anotar en el historial.', anotado ? 'ok' : 'error', true)
  })
}
async function deshacer() {
  const m = ultimo.value
  // Una orden cancelada ya no está en el tablero: se usa la copia guardada al cancelarla.
  const orden = ordenes.value.find(o => o.id === m?.id) || m?.orden
  if (!m || ocupado.value) return
  if (!orden || orden.estado !== m.a) {
    ultimo.value = null
    return avisar('Esa orden ya cambió después; no se puede deshacer.', 'error')
  }
  if (m.a === 'Entregado') { errorDialogo.value = ''; dialogo.value = { modo: 'reabrir', orden: { ...orden } }; return }
  if (await guardar(async () => {
    const anotado = await moverOrden(orden, m.de, m.previos || {}, 'Se deshizo el último movimiento.')
    avisar(anotado ? `Se deshizo: ${m.nombre} regresó a ${tituloColumna(columnaDe(m.de))}.` : 'Se deshizo, pero no se pudo anotar en el historial.', anotado ? 'ok' : 'error')
  })) ultimo.value = null
}
async function trasCobro(resultado) {
  const { orden } = cobro.value
  if (resultado?.estado === 'Entregado') {
    ultimo.value = auth.isAdmin ? { id: orden.id, nombre: `${nombreEquipo(orden)} ${numeroCorto(orden)}`, de: 'Listo', a: 'Entregado' } : null
    abiertaId.value = null
  }
  await cargar()
}

function soltar(destino) {
  const orden = ordenes.value.find(o => o.id === arrastrada.value)
  arrastrada.value = null
  sobre.value = ''
  if (orden && destino) pedirMovimiento(orden, destino)
}
function empezarArrastre(e, orden) {
  arrastrada.value = orden.id
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', String(orden.id))
}
watch(pestana, async id => {
  await nextTick()
  document.querySelector(`[data-pestana="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' })
}, { immediate: true, flush: 'post' })
const alVolver = () => { if (document.visibilityState === 'visible') cargarPronto() }

onMounted(async () => {
  dejarDeEscuchar = escucharOrdenes(cargarPronto)
  // Respaldo por si se corta la conexión en vivo; también refresca “5 h aquí”.
  reloj = setInterval(() => { ahora.value = Date.now(); if (document.visibilityState === 'visible') cargar() }, 60000)
  document.addEventListener('visibilitychange', alVolver)
  const lista = listarUsuariosAsignables()
  await cargar()
  usuarios.value = await lista
  if (route.query.estado) tablero.value?.querySelector(`[data-columna="${pestana.value}"]`)?.scrollIntoView({ inline: 'start', block: 'nearest' })
})
onBeforeUnmount(() => {
  dejarDeEscuchar?.()
  clearInterval(reloj); clearTimeout(espera); clearTimeout(temporizador)
  document.removeEventListener('visibilitychange', alVolver)
})
</script>

<template>
  <section class="taller">
    <header class="barra">
      <div class="titulo"><h2>Taller</h2><small>{{ enTaller }} {{ enTaller === 1 ? 'equipo' : 'equipos' }} en proceso</small></div>
      <input v-model="busqueda" type="search" class="form-control buscar" aria-label="Buscar" placeholder="Buscar equipo, cliente, teléfono u orden">
      <select v-model="tecnico" class="form-select tecnicos" aria-label="Filtrar por técnico"><option value="">Todos los técnicos</option><option value="-">Sin técnico</option><option v-for="t in tecnicos" :key="t">{{ t }}</option></select>
      <button type="button" class="filtro" :aria-pressed="soloHoy" @click="soloHoy = !soloHoy">Entregan hoy <b>{{ totalHoy }}</b></button>
      <button type="button" class="filtro" :class="{ alerta: totalAtrasadas }" :aria-pressed="soloAtrasadas" @click="soloAtrasadas = !soloAtrasadas">Atrasadas <b>{{ totalAtrasadas }}</b></button>
      <button v-if="ultimo" type="button" class="filtro" :disabled="ocupado" :title="`${ultimo.nombre}: ${ultimo.de} → ${ultimo.a}`" @click="deshacer">↶ Deshacer</button>
      <router-link to="/nueva-orden" class="btn btn-primary recibir">Recibir equipo</router-link>
    </header>

    <div v-if="errorCarga" class="alert alert-danger" role="alert">No se pudo actualizar el tablero: {{ errorCarga }} <button type="button" class="btn btn-sm btn-outline-danger" @click="cargar">Reintentar</button></div>

    <nav class="pestanas" aria-label="Etapas">
      <button v-for="c in COLUMNAS" :key="c.id" type="button" :data-pestana="c.id" :data-etapa="c.id" :aria-pressed="pestana === c.id" @click="pestana = c.id">{{ c.titulo }} <b>{{ grupos[c.id].length }}</b></button>
    </nav>

    <p v-if="cargando">Cargando tablero…</p>
    <div v-else ref="tablero" class="tablero" @dragover.prevent="sobre = columnaEn($event)" @dragleave.self="sobre = ''" @drop.prevent="soltar(columnaEn($event))">
      <section v-for="c in COLUMNAS" :key="c.id" class="columna" :class="[c.id, { visible: pestana === c.id, sobre: sobre === c.id }]" :data-columna="c.id" :data-etapa="c.id" :aria-label="c.titulo">
        <h3><i><IconoTaller :nombre="c.id" /></i><b>{{ c.titulo }}</b><span>{{ grupos[c.id].length }}</span></h3>
        <div class="lista">
          <template v-if="c.id === 'entregado'">
            <button v-for="o in grupos.entregado" :key="o.id" type="button" class="entregada" @click="abiertaId = o.id"><strong>{{ nombreEquipo(o) }}</strong><small>{{ numeroCorto(o) }} · {{ horaEntrega(o.fecha_entrega) }}</small></button>
          </template>
          <template v-else>
            <TarjetaTaller v-for="o in grupos[c.id]" :key="o.id" :orden="o" :ahora="ahora" :ocupada="ocupado" draggable="true"
              @dragstart="empezarArrastre($event, o)" @dragend="arrastrada = null; sobre = ''" @abrir="abiertaId = o.id" @avanzar="avanzar(o)" />
          </template>
          <p v-if="!grupos[c.id].length" class="vacia"><IconoTaller :nombre="c.id" />{{ c.id === 'entregado' ? 'Nada entregado hoy' : 'Sin equipos' }}</p>
        </div>
        <router-link v-if="c.id === 'entregado'" to="/ordenes" class="historial">Ver historial</router-link>
      </section>
    </div>

    <PanelOrdenTaller v-if="abierta" :key="abierta.id" :orden="abierta" :usuarios="usuarios" :ahora="ahora"
      @cerrar="!dialogo && (abiertaId = null)" :ocupada="ocupado" @mover="pedirMovimiento(abierta, $event)" @cotizar="cotizar(abierta, $event)" @cancelar="pedirCancelacion(abierta)" @avisar="abrirAviso(abierta.id)" @guardado="$event && avisar($event); cargar()" />
    <MoverOrdenModal v-if="dialogo" :key="`${dialogo.modo}-${dialogo.destino}`" v-bind="dialogo" :usuarios="usuarios" :puede-cobrar="permisos.puedeCobrar" :ocupado="ocupado" :error="errorDialogo"
      @cerrar="dialogo = null" @elegir="pedirMovimiento(dialogo.orden, $event)" @guardar="guardarFormulario" @reabrir="reabrir(dialogo.orden)" @whatsapp="abrirWhatsApp" @avisado="yaAvisado" @cancelar="cancelar" />
    <OrderCheckout v-if="cobro" :key="cobro.clave" :order="cobro.orden" auto-open hide-triggers @saved="trasCobro" />
    <Teleport to="body"><div v-if="aviso" class="aviso-taller" :class="aviso.tipo" role="status">{{ aviso.texto }} <button v-if="ultimo && aviso.deshacer" type="button" @click="deshacer">Deshacer</button></div></Teleport>
  </section>
</template>

<style scoped>
.taller{height:calc(100dvh - var(--ts-topbar-height) - 40px);min-height:460px;width:calc(100% + 32px);max-width:none;margin:-12px -16px -32px;display:flex;flex-direction:column;gap:14px;color:var(--ts-text)}
.barra{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.titulo{margin-right:auto}.titulo h2{margin:0;font-size:28px;line-height:1.05;letter-spacing:-.03em}.titulo small{white-space:nowrap}.titulo small{color:var(--ts-muted)}
.barra .form-control,.barra .form-select,.barra .btn,.filtro{min-height:44px}
.buscar{flex:1 1 170px;width:auto;max-width:330px}.tecnicos{width:auto}.recibir{display:inline-flex;align-items:center;font-weight:700}
.filtro{padding:0 14px;border:1px solid var(--ts-border);border-radius:var(--ts-radius-sm);background:var(--ts-surface);color:var(--ts-text);white-space:nowrap}
.filtro.alerta b{color:var(--ts-danger)}.filtro[aria-pressed=true]{border-color:var(--ts-primary);background:var(--ts-primary-soft);color:var(--ts-primary);font-weight:700}
.tablero{flex:1;min-height:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) minmax(0,.62fr);grid-template-rows:minmax(0,1fr);align-items:start;gap:10px}
.columna{min-width:0;max-height:100%;display:flex;flex-direction:column;overflow:hidden;border:1px solid color-mix(in srgb,var(--etapa) 22%,var(--ts-border));border-top:4px solid var(--etapa);border-radius:16px;background:color-mix(in srgb,var(--etapa) 7%,var(--ts-bg));transition:background .15s ease}
.columna.sobre{border-color:var(--etapa);background:color-mix(in srgb,var(--etapa) 20%,var(--ts-bg))}
.columna h3{margin:0;padding:10px 10px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:46px;font-size:13px;line-height:1.2;letter-spacing:-.01em;font-weight:700}
.columna h3 b{flex:1;min-width:0}.columna h3 i{flex:none;display:grid;color:var(--tinta)}.columna h3 i svg{width:18px;height:18px}
.columna h3 span{min-width:26px;padding:2px 7px;border-radius:99px;background:var(--etapa);color:#fff;text-align:center;font-size:12px}
.lista{flex:0 1 auto;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--etapa) 45%,transparent) transparent;padding:3px 7px 10px;display:flex;flex-direction:column;gap:7px}
.columna.entregado:not(.sobre){border-style:dashed;border-top-style:solid;background:transparent}@media(min-width:1200px) and (max-width:1399px){.lista{padding-inline:4px}}
.columna.entregado h3{padding-inline:7px;gap:3px;font-size:11.5px}.columna.entregado h3 span{min-width:22px;padding-inline:5px}@media(min-width:1200px){.columna.entregado h3 i{display:none}}
.entregada{flex:none;padding:8px 4px;border:0;border-bottom:1px solid var(--ts-border);background:transparent;color:inherit;text-align:left;font-size:12.5px}
.entregada strong,.entregada small{display:block;overflow:hidden;text-overflow:ellipsis}.entregada small,.vacia{color:var(--ts-muted)}
.vacia{margin:28px 4px;display:grid;justify-items:center;gap:8px;font-size:12px;text-align:center}.vacia svg{width:30px;height:30px;color:var(--etapa);opacity:.45}.historial{padding:12px 6px;text-align:center;font-size:13px;font-weight:700}
.pestanas{display:none}
@media(max-width:1199px){.taller{width:100%;margin-inline:0}.tablero{grid-template-columns:repeat(5,270px) 190px;overflow-x:auto;scroll-snap-type:x proximity}.columna{scroll-snap-align:start}}
@media(max-width:720px){
  .taller{height:auto;min-height:0;margin:0}
  .buscar{order:1;flex:1 1 100%;max-width:none}.barra>.tecnicos{order:2;flex:1 1 100%}.filtro{order:3;flex:1}
  .pestanas{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}.pestanas button{flex:none;min-height:44px;padding:0 14px;border:1px solid var(--ts-border);border-radius:99px;background:var(--ts-surface);color:var(--ts-text)}
  .pestanas button[aria-pressed=true]{background:var(--etapa);border-color:var(--etapa);color:#fff}
  .tablero{display:block}.columna{display:none}.columna.visible{display:flex}.lista{overflow:visible}
}
</style>
<style>
/* Un color por etapa, compartido por columnas, tarjetas, panel y ventanas. */
[data-etapa]{--etapa:var(--ts-primary);--mezcla:#000;--tinta:color-mix(in srgb,var(--etapa) 78%,var(--mezcla))}
:root[data-theme=dark] [data-etapa]{--mezcla:#fff;--tinta:color-mix(in srgb,var(--etapa) 55%,var(--mezcla))}
[data-etapa=recibido]{--etapa:#64748b}[data-etapa=diagnostico]{--etapa:var(--ts-accent)}[data-etapa=pieza]{--etapa:#b45309}
[data-etapa=listo]{--etapa:#15803d}[data-etapa=entregado]{--etapa:#0f766e}[data-etapa=cancelar]{--etapa:var(--ts-danger)}
.aviso-taller{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));z-index:2600;width:max-content;max-width:calc(100% - 32px);transform:translateX(-50%);padding:12px 16px;border-radius:12px;background:#0f172a;color:#fff;font-weight:600;box-shadow:var(--ts-shadow-md)}
.aviso-taller.error{background:var(--ts-danger)}.aviso-taller button{margin-left:10px;border:0;background:transparent;color:#93c5fd;font-weight:800;text-decoration:underline}
@media(max-width:640px){.aviso-taller{bottom:calc(90px + env(safe-area-inset-bottom))}}
</style>
