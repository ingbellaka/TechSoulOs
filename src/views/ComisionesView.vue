<script setup>
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { listarComisiones, pagarComisiones } from '../services/comisiones.service'
import { mesDe, resumirComisiones, situacionComision } from '../utils/comisiones'
import { esEmiliano } from '../utils/asignacion'
import { paymentMethods } from '../utils/checkout'

const auth = useAuthStore()
const filas = ref([])
const cargando = ref(true)
const pagando = ref(false)
const error = ref('')
const aviso = ref('')
const mes = ref(mesDe(new Date()))
const filtro = ref('Por pagar')
const metodo = ref('Efectivo')
const seleccion = ref([])
const filtros = ['Por pagar', 'En proceso', 'Pagada', 'Todas']
const etiquetas = { Pagada: 'Pagadas' }

const tieneComision = computed(() => auth.isAdmin || esEmiliano(auth.perfil?.nombre))
const resumen = computed(() => resumirComisiones(filas.value, mes.value))
const visibles = computed(() => filas.value.filter(f => filtro.value === 'Todas' || situacionComision(f) === filtro.value))
const porPagar = computed(() => filas.value.filter(f => situacionComision(f) === 'Por pagar'))
const elegidas = computed(() => porPagar.value.filter(f => seleccion.value.includes(f.orden_id)))
const totalElegido = computed(() => elegidas.value.reduce((s, f) => s + Math.round(f.comision * 100), 0) / 100)
const todas = computed({
  get: () => porPagar.value.length > 0 && elegidas.value.length === porPagar.value.length,
  set: valor => { seleccion.value = valor ? porPagar.value.map(f => f.orden_id) : [] }
})

const moneda = v => Number(v || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
const fecha = v => v ? new Date(v).toLocaleDateString('es-MX', { dateStyle: 'medium' }) : '—'
const ordenes = n => `${n} ${n === 1 ? 'orden' : 'órdenes'}`

async function cargar() {
  cargando.value = true
  error.value = ''
  try { filas.value = await listarComisiones() }
  catch (e) { error.value = e.message }
  finally {
    seleccion.value = []
    cargando.value = false
  }
}

async function pagar() {
  if (pagando.value || !elegidas.value.length) return
  if (!confirm(`¿Registrar el pago de ${moneda(totalElegido.value)} a Emiliano por ${ordenes(elegidas.value.length)}? Se anotará como salida en Caja (${metodo.value}).`)) return
  pagando.value = true
  error.value = ''
  aviso.value = ''
  try {
    const pago = await pagarComisiones(elegidas.value, metodo.value)
    aviso.value = `Pago registrado: ${moneda(pago.total)} por ${ordenes(pago.cantidad)}.`
    await cargar()
  } catch (e) { error.value = e.message }
  finally { pagando.value = false }
}

onMounted(cargar)
</script>

<template>
  <section class="ts-module-page">
    <header class="ts-module-header">
      <div><span class="ts-eyebrow">Finanzas</span><h2>Comisiones</h2><p>Emiliano gana 10% de la utilidad (total menos gastos) de cada orden entregada y pagada desde el 28 de diciembre de 2026.</p></div>
      <label v-if="tieneComision" class="month"><span>Mes</span><input v-model="mes" type="month" required class="form-control"></label>
    </header>

    <div v-if="error" class="alert alert-danger" role="alert">{{ error }} <button type="button" class="btn btn-sm btn-outline-danger" @click="cargar">Recargar</button></div>
    <div v-if="aviso" class="alert alert-success" role="status">{{ aviso }}</div>

    <div v-if="cargando" class="ts-panel p-4">Cargando comisiones…</div>
    <div v-else-if="!tieneComision" class="ts-panel p-4">Tu cuenta no tiene comisiones configuradas.</div>
    <template v-else>
      <section class="ts-metric-strip ts-metric-strip-four">
        <article class="ts-mini-metric"><span>Ganado en el mes</span><strong>{{ moneda(resumen.ganadoMes) }}</strong><small>{{ ordenes(resumen.ordenesMes) }}</small></article>
        <article class="ts-mini-metric ts-metric-positive"><span>Pagado en el mes</span><strong>{{ moneda(resumen.pagadoMes) }}</strong><small>Según la fecha de pago</small></article>
        <article class="ts-mini-metric ts-metric-negative"><span>Por pagar</span><strong>{{ moneda(resumen.porPagar) }}</strong><small>{{ ordenes(resumen.ordenesPorPagar) }}, de todos los meses</small></article>
        <article class="ts-mini-metric"><span>En proceso</span><strong>{{ moneda(resumen.enProceso) }}</strong><small>Estimado de {{ ordenes(resumen.ordenesEnProceso) }}</small></article>
      </section>

      <section class="ts-panel p-3">
        <div class="toolbar">
          <div class="filters" role="group" aria-label="Filtrar comisiones">
            <button v-for="f in filtros" :key="f" type="button" class="btn btn-sm" :class="filtro === f ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="filtro === f" @click="filtro = f">{{ etiquetas[f] || f }}</button>
          </div>
          <div v-if="auth.isAdmin && porPagar.length" class="pay">
            <label><input v-model="todas" type="checkbox"> Elegir todas</label>
            <select v-model="metodo" class="form-select form-select-sm" aria-label="Método de pago"><option v-for="m in paymentMethods" :key="m">{{ m }}</option></select>
            <button type="button" class="btn btn-primary btn-sm" :disabled="pagando || !elegidas.length" @click="pagar">{{ pagando ? 'Registrando…' : `Pagar ${moneda(totalElegido)}` }}</button>
          </div>
        </div>

        <p v-if="!visibles.length" class="empty">No hay comisiones en esta lista.</p>
        <ul v-else class="rows">
          <li v-for="f in visibles" :key="f.orden_id">
            <input v-if="auth.isAdmin && situacionComision(f) === 'Por pagar'" v-model="seleccion" type="checkbox" :value="f.orden_id" :aria-label="`Elegir ${f.folio}`">
            <div class="who"><router-link :to="`/ordenes/${f.orden_id}`">{{ f.folio }}</router-link><small>{{ f.equipo || 'Equipo' }} · {{ f.estado }} · {{ fecha(f.fecha) }}</small></div>
            <small class="math">{{ moneda(f.total) }} − {{ moneda(f.gastos) }} de gastos</small>
            <div class="amount"><strong>{{ moneda(f.pagado ?? f.comision) }}</strong><small>{{ situacionComision(f) }}{{ f.fecha_pago ? ` · ${fecha(f.fecha_pago)}` : '' }}</small></div>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>

<style scoped>
.month span{display:block;font-size:.8rem;color:var(--ts-muted)}
.toolbar,.filters,.pay{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.toolbar{justify-content:space-between;margin-bottom:8px}
.pay .form-select{width:auto}
.rows{list-style:none;margin:0;padding:0}
.rows li{display:flex;align-items:center;gap:14px;padding:12px 4px;border-top:1px solid var(--ts-border);color:var(--ts-text)}
.rows small{display:block;color:var(--ts-muted)}
.rows input{width:20px;height:20px;flex:none}
.who{flex:1;min-width:0}
.who a{font-weight:700}
.amount{text-align:right}
.empty{padding:24px;text-align:center;color:var(--ts-muted);margin:0}
@media(max-width:600px){.math{display:none!important}.filters .btn,.pay .btn{min-height:44px}}
</style>
