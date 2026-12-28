<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cargarDetalle, guardarNotas } from '../../services/tablero-taller.service'
import IconoTaller from './IconoTaller.vue'
import { COLUMNAS, columnaDe, enEtapaDesde, haceCuanto, moneda, nombreEquipo, saldoDe, textoCosto, textoSituacion, tipoIcono } from '../../utils/tablero-taller'

const props = defineProps({ orden: { type: Object, required: true }, ocupada: Boolean, usuarios: { type: Array, default: null }, ahora: { type: Number, required: true } })
const emit = defineEmits(['cerrar', 'mover', 'cotizar', 'avisar', 'cancelar', 'guardado'])

const detalle = ref(null)
const error = ref('')
const ocupado = ref(false)
const notas = ref(props.orden.notas || '')
const cotizacion = ref({ diagnostico: props.orden.diagnostico || '', costo: Number(props.orden.costo_total) || '' })
const caja = ref(null)

const columna = computed(() => columnaDe(props.orden.estado))
const actual = computed(() => COLUMNAS.findIndex(c => c.id === columna.value))
const telefono = computed(() => String(props.orden.clientes?.telefono || '').replace(/[^\d+]/g, ''))
const movimientos = computed(() => (detalle.value?.historial || []).filter(h => h.estado_nuevo && h.estado_nuevo !== h.estado_anterior))
const otros = computed(() => (detalle.value?.historial || []).filter(h => !movimientos.value.includes(h)))
/** Etapas por las que ya pasó, para no marcar “Esperando pieza” si se saltó. */
const visitadas = computed(() => new Set(movimientos.value.flatMap(h => [columnaDe(h.estado_anterior), columnaDe(h.estado_nuevo)])))
const fecha = v => new Date(v).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const quien = id => props.usuarios?.find(u => u.id === id)?.nombre || (id ? 'Usuario' : 'Sistema')

async function cargar() {
  try { detalle.value = await cargarDetalle(props.orden.id); error.value = '' }
  catch (e) { error.value = e.message }
}
async function ejecutar(accion, mensaje) {
  if (ocupado.value) return
  ocupado.value = true
  error.value = ''
  try { await accion(); emit('guardado', mensaje) }
  catch (e) { error.value = e.message; emit('guardado', '') }
  finally { ocupado.value = false }
}
function esperarAutorizacion() {
  const costo = Number(cotizacion.value.costo), diagnostico = cotizacion.value.diagnostico.trim()
  if (!diagnostico) return void (error.value = 'Escribe el diagnóstico.')
  if (!Number.isFinite(costo) || costo <= 0 || costo < Number(props.orden.anticipo || 0)) return void (error.value = 'Revisa el costo cotizado.')
  error.value = ''
  emit('cotizar', { diagnostico, costo_total: costo })
}
const alTeclear = e => { if (e.key === 'Escape') emit('cerrar') }
onMounted(() => { cargar(); caja.value.focus(); window.addEventListener('keydown', alTeclear) })
onBeforeUnmount(() => window.removeEventListener('keydown', alTeclear))
watch(() => [props.orden.updated_at, props.orden.estado, props.orden.anticipo], cargar)
</script>

<template>
  <Teleport to="body">
    <div class="fondo" @click.self="emit('cerrar')">
      <aside ref="caja" tabindex="-1" class="panel-orden" :data-etapa="columna" role="dialog" aria-modal="true" aria-labelledby="panel-titulo">
        <header>
          <span class="insignia"><IconoTaller :nombre="tipoIcono(orden)" /></span>
          <div><small>{{ orden.folio }}</small><h2 id="panel-titulo">{{ nombreEquipo(orden) }}</h2><p class="resumen"><b>{{ textoSituacion(orden, ahora) }}</b> · {{ textoCosto(orden) }}</p></div>
          <button type="button" class="x" aria-label="Cerrar" @click="emit('cerrar')">×</button>
        </header>
        <p v-if="error" class="error" role="alert">{{ error }}</p>

        <section class="recorrido">
          <ol class="etapas">
            <li v-for="(c, i) in COLUMNAS" :key="c.id" :data-etapa="c.id" :class="{ actual: i === actual, hecha: i < actual && (c.id !== 'pieza' || visitadas.has('pieza')) }">
              <button type="button" :disabled="i === actual || ocupada" :aria-current="i === actual ? 'step' : undefined" :title="i === actual ? 'Aquí está' : `Mover a ${c.titulo}`" @click="emit('mover', c.id)"><span class="paso"><IconoTaller :nombre="c.id" /></span>{{ c.titulo }}</button>
            </li>
          </ol>
          <small>{{ orden.estado }} desde hace {{ haceCuanto(enEtapaDesde(orden), ahora) }}. Toca una etapa para mover el equipo.</small>
        </section>

        <section>
          <h3>Datos</h3>
          <dl>
            <dt>Cliente</dt><dd>{{ orden.clientes?.nombre || 'Sin cliente' }}</dd>
            <dt>Teléfono</dt><dd><a v-if="telefono" :href="`tel:${telefono}`">{{ orden.clientes.telefono }}</a><template v-else>—</template></dd>
            <dt>Falla</dt><dd>{{ orden.falla_reportada }}</dd>
            <dt>Técnico</dt><dd>{{ orden.tecnico || 'Sin asignar' }}</dd>
            <dt>Entrega</dt><dd>{{ orden.fecha_programada ? fecha(orden.fecha_programada) : 'Por definir' }}</dd>
          </dl>
          <button v-if="orden.estado === 'Listo'" type="button" class="btn btn-outline-primary btn-sm" @click="emit('avisar')">{{ orden.avisado_en ? `Avisado el ${fecha(orden.avisado_en)} · Avisar otra vez` : 'Avisar al cliente' }}</button>
        </section>

        <section>
          <h3>Diagnóstico</h3>
          <form v-if="orden.estado === 'Diagnóstico'" class="formulario" @submit.prevent="esperarAutorizacion">
            <textarea v-model="cotizacion.diagnostico" class="form-control" rows="3" aria-label="Diagnóstico" placeholder="¿Qué encontraste?"></textarea>
            <label>Costo cotizado<input v-model="cotizacion.costo" class="form-control" type="number" min="0" step="0.01" inputmode="decimal"></label>
            <button class="btn btn-primary" :disabled="ocupada">Guardar y esperar autorización</button>
          </form>
          <template v-else><p>{{ orden.diagnostico || 'Sin diagnóstico registrado.' }}</p><p v-if="orden.trabajo_realizado"><b>Trabajo:</b> {{ orden.trabajo_realizado }}</p></template>
          <router-link :to="`/taller/${orden.id}/seguimiento`">Diagnóstico, fotos y pruebas →</router-link>
        </section>

        <section>
          <h3>Pagos</h3>
          <dl><dt>Total</dt><dd>{{ moneda(orden.costo_total) }}</dd><dt>Pagado</dt><dd>{{ moneda(orden.anticipo) }}</dd><dt>Saldo</dt><dd><b>{{ moneda(saldoDe(orden)) }}</b></dd></dl>
          <ul v-if="detalle?.pagos.length"><li v-for="p in detalle.pagos" :key="p.id">{{ moneda(p.monto) }} · {{ p.metodo_pago }} · {{ fecha(p.fecha_movimiento || p.created_at) }}</li></ul>
        </section>

        <section>
          <h3>Notas internas</h3>
          <form class="formulario" @submit.prevent="ejecutar(() => guardarNotas(orden, notas.trim()), 'Notas guardadas.')">
            <textarea v-model="notas" class="form-control" rows="2" aria-label="Notas internas" placeholder="No las ve el cliente"></textarea>
            <button v-if="notas.trim() !== (orden.notas || '')" class="btn btn-outline-primary btn-sm" :disabled="ocupado">Guardar notas</button>
          </form>
        </section>

        <section>
          <h3>Fotos</h3>
          <div v-if="detalle?.fotos.length" class="fotos"><a v-for="f in detalle.fotos" :key="f.id" :href="f.url_imagen" target="_blank" rel="noopener"><img :src="f.url_imagen" :alt="f.descripcion || f.tipo || 'Foto de la orden'" loading="lazy"></a></div>
          <p v-else>{{ detalle ? 'Sin fotos.' : 'Cargando…' }}</p>
        </section>

        <section>
          <h3>Línea de tiempo</h3>
          <ol class="linea-tiempo">
            <li v-for="h in movimientos" :key="h.id" :data-etapa="columnaDe(h.estado_nuevo) || 'cancelar'"><b>{{ h.estado_anterior ? `${h.estado_anterior} → ${h.estado_nuevo}` : h.titulo }}</b><small>{{ fecha(h.created_at) }} · {{ quien(h.usuario_id) }}</small></li>
          </ol>
          <details v-if="otros.length"><summary>Otra actividad ({{ otros.length }})</summary><ol class="linea-tiempo"><li v-for="h in otros" :key="h.id"><b>{{ h.titulo }}</b><small>{{ fecha(h.created_at) }} · {{ quien(h.usuario_id) }}</small></li></ol></details>
        </section>
        <footer>
          <button v-if="columna !== 'entregado'" type="button" class="btn btn-outline-danger" :disabled="ocupada" @click="emit('cancelar')">Cancelar orden</button>
          <router-link :to="`/ordenes/${orden.id}`" class="btn btn-primary">Abrir ficha completa</router-link>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.fondo{position:fixed;inset:0;z-index:2000;background:#0006}
.panel-orden{position:absolute;inset:0 0 0 auto;width:min(460px,100%);overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:18px;background:var(--ts-surface);color:var(--ts-text);outline:0;font-size:14px}
header{margin:-20px -20px 0;padding:20px;display:flex;align-items:center;gap:14px;background:color-mix(in srgb,var(--etapa) 11%,var(--ts-surface));border-bottom:3px solid var(--etapa)}header>div{flex:1;min-width:0}.resumen{margin:0}.insignia{flex:none;width:52px;height:52px;display:grid;place-items:center;border-radius:16px;background:var(--etapa);color:#fff}.insignia svg{width:28px;height:28px}
footer{position:sticky;bottom:-20px;margin:auto -20px -20px;padding:14px 20px;display:grid;grid-template-columns:auto 1fr;gap:10px;background:var(--ts-surface);border-top:1px solid var(--ts-border)}footer .btn{min-height:44px;display:grid;place-items:center}h2{margin:2px 0 4px;font-size:22px}h3{margin:0 0 8px;font-size:15px}p{margin:0 0 6px;overflow-wrap:anywhere;white-space:pre-line}small{color:var(--ts-muted)}
.x{min-width:44px;min-height:44px;border:0;background:transparent;color:inherit;font-size:28px;line-height:1}
section{padding:14px;border:1px solid var(--ts-border);border-radius:14px}.recorrido{padding:0;border:0;text-align:center}
dl{display:grid;grid-template-columns:80px minmax(0,1fr);gap:4px 10px;margin:0 0 8px}dt{color:var(--ts-muted);font-weight:400}dd{margin:0;overflow-wrap:anywhere}
.etapas{list-style:none;margin:0 0 8px;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr))}
.etapas li{position:relative}
.etapas li:not(:first-child)::before{content:'';position:absolute;top:21px;left:-50%;width:100%;height:3px;background:var(--ts-border)}
.etapas .hecha::before,.etapas .actual::before{background:var(--ts-success)!important}
.etapas button{position:relative;width:100%;min-width:0;padding:2px;display:grid;grid-template-columns:minmax(0,1fr);white-space:normal;justify-items:center;gap:5px;border:0;background:transparent;color:var(--ts-muted);font-size:11px;line-height:1.2}
.paso{position:relative;z-index:1;width:40px;height:40px;display:grid;place-items:center;border:2px solid var(--ts-border);border-radius:50%;background:var(--ts-surface);transition:border-color .15s ease}
.etapas .hecha .paso{border-color:var(--ts-success);color:var(--ts-success)}
.etapas .actual button{color:var(--tinta);font-weight:800}.etapas .actual .paso{border-color:var(--etapa);background:var(--etapa);color:#fff;box-shadow:0 0 0 5px color-mix(in srgb,var(--etapa) 18%,transparent)}
.etapas button:not(:disabled):hover .paso{border-color:var(--etapa);color:var(--tinta)}
.formulario{display:grid;gap:10px;margin-bottom:8px}.formulario label{display:grid;gap:4px}
ul{margin:0;padding-left:18px}
.fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.fotos img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
.linea-tiempo{list-style:none;margin:0;padding:0 0 0 12px;border-left:2px solid var(--ts-border)}.linea-tiempo li{position:relative;padding:0 0 12px 6px}.linea-tiempo li::before{content:'';position:absolute;left:-19px;top:4px;width:12px;height:12px;border:2px solid var(--ts-surface);border-radius:50%;background:var(--etapa,var(--ts-muted))}.linea-tiempo small{display:block}
.error{color:var(--ts-danger);font-weight:600}
</style>
