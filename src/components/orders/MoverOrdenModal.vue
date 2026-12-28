<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import AsignacionSelect from './AsignacionSelect.vue'
import { paymentMethods } from '../../utils/checkout'
import IconoTaller from './IconoTaller.vue'
import { MOTIVOS_CANCELACION, moneda, nombreEquipo, numeroCorto, saldoDe, tituloColumna, validarFormulario } from '../../utils/tablero-taller'

const props = defineProps({
  orden: { type: Object, required: true },
  /** elegir | formulario | reabrir | avisar | cancelar */
  modo: { type: String, required: true },
  destino: { type: String, default: '' },
  usuarios: { type: Array, default: null },
  puedeCobrar: Boolean, ocupado: Boolean, error: { type: String, default: '' }
})
const emit = defineEmits(['cerrar', 'elegir', 'guardar', 'reabrir', 'whatsapp', 'avisado', 'cancelar'])

function aLocal(valor) {
  if (!valor) return ''
  const d = new Date(valor)
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const form = ref({
  tecnico: props.orden.tecnico || '', tecnico_id: props.orden.tecnico_id || null,
  costo: Number(props.orden.costo_total) || '', anticipo: '', metodo: 'Efectivo', entrega: aLocal(props.orden.fecha_programada),
  pieza: props.orden.pieza_pendiente || '', llega: String(props.orden.pieza_llega_el || '').slice(0, 10), probado: false, motivo: '', nota: ''
})
const aviso = ref('')
watch(form, () => { aviso.value = '' }, { deep: true })
const caja = ref(null)
const titulo = computed(() => ({ elegir: '¿A dónde pasa el equipo?', reabrir: 'Deshacer la entrega', avisar: '¡Equipo listo!', cancelar: 'Cancelar orden' })[props.modo] || `Pasar a ${tituloColumna(props.destino)}`)

function guardar() {
  aviso.value = validarFormulario(props.destino, form.value, props.orden)
  if (!aviso.value) emit('guardar', { ...form.value })
}
const etapa = computed(() => ({ elegir: 'reparacion', reabrir: 'listo', avisar: 'listo', cancelar: 'cancelar' })[props.modo] || props.destino)
function confirmarCancelacion() {
  const { motivo, nota } = form.value
  aviso.value = !motivo ? 'Elige el motivo.' : motivo === 'Otro motivo' && !nota.trim() ? 'Escribe el motivo.' : ''
  if (!aviso.value) emit('cancelar', [motivo === 'Otro motivo' ? '' : motivo, nota.trim()].filter(Boolean).join('. '))
}
const cerrar = () => { if (!props.ocupado) emit('cerrar') }
onMounted(() => (caja.value.querySelector('select,input,textarea,.opcion') || caja.value).focus())
</script>

<template>
  <Teleport to="body">
    <div class="fondo" @click.self="cerrar" @keydown.esc.stop="cerrar">
      <form ref="caja" tabindex="-1" class="caja" :data-etapa="etapa" role="dialog" aria-modal="true" aria-labelledby="mover-titulo" novalidate @submit.prevent="modo === 'cancelar' ? confirmarCancelacion() : guardar()">
        <header><span class="insignia"><IconoTaller :nombre="etapa" /></span><div><small>{{ nombreEquipo(orden) }} · {{ numeroCorto(orden) }}</small><h2 id="mover-titulo">{{ titulo }}</h2></div><button type="button" class="x" aria-label="Cerrar" :disabled="ocupado" @click="cerrar">×</button></header>

        <div v-if="modo === 'elegir'" class="opciones">
          <button type="button" class="opcion" @click="emit('elegir', 'listo')" data-etapa="listo"><IconoTaller nombre="listo" /><strong>Listo</strong><small>Ya quedó y se probó</small></button>
          <button type="button" class="opcion" @click="emit('elegir', 'pieza')" data-etapa="pieza"><IconoTaller nombre="pieza" /><strong>Esperando pieza</strong><small>Falta que llegue una refacción</small></button>
        </div>

        <template v-else-if="modo === 'avisar'">
          <p>¿Quieres avisarle a {{ orden.clientes?.nombre || 'tu cliente' }}? WhatsApp se abre con el mensaje escrito y tú decides si lo envías.</p>
          <button type="button" class="btn btn-success" :disabled="ocupado || !orden.clientes?.telefono" @click="emit('whatsapp')">{{ orden.clientes?.telefono ? 'Abrir WhatsApp' : 'Sin teléfono registrado' }}</button>
          <button type="button" class="btn btn-primary" :disabled="ocupado" @click="emit('avisado')">Ya le avisé</button>
          <button type="button" class="btn btn-outline-secondary" :disabled="ocupado" @click="cerrar">Avisar después</button>
        </template>

        <template v-else-if="modo === 'reabrir'">
          <p>La orden regresará a <b>Listo</b>. Los pagos registrados ({{ moneda(orden.anticipo) }}) se quedan en Caja.</p>
          <button type="button" class="btn btn-primary" :disabled="ocupado" @click="emit('reabrir')">{{ ocupado ? 'Guardando…' : 'Regresar a Listo' }}</button>
        </template>

        <template v-else-if="modo === 'cancelar'">
          <p>El equipo sale del tablero, pero la orden y su historial se conservan en Órdenes.</p>
          <p v-if="Number(orden.anticipo)" class="ojo"><b>El cliente ya pagó {{ moneda(orden.anticipo) }}.</b> Cancelar no devuelve el dinero: si se lo regresas, registra la salida en Caja.</p>
          <label>Motivo<select v-model="form.motivo" class="form-select"><option value="">Elige un motivo</option><option v-for="m in MOTIVOS_CANCELACION" :key="m">{{ m }}</option></select></label>
          <label>{{ form.motivo === 'Otro motivo' ? 'Escribe el motivo' : 'Nota (opcional)' }}<input v-model="form.nota" class="form-control" maxlength="200"></label>
          <div class="acciones"><button type="button" class="btn btn-outline-secondary" :disabled="ocupado" @click="cerrar">No, regresar</button><button type="submit" class="btn btn-danger" :disabled="ocupado">{{ ocupado ? 'Cancelando…' : 'Sí, cancelar orden' }}</button></div>
        </template>

        <template v-else>
          <label v-if="['diagnostico', 'reparacion'].includes(destino)">Técnico
            <AsignacionSelect :orden="form" :usuarios="usuarios" @asignar="Object.assign(form, $event)" />
          </label>
          <template v-if="destino === 'reparacion'">
            <label>Costo autorizado<input v-model="form.costo" class="form-control" type="number" min="0" step="0.01" inputmode="decimal"></label>
            <p v-if="Number(orden.anticipo)">Ya pagó {{ moneda(orden.anticipo) }}.</p>
            <div v-if="puedeCobrar" class="dos">
              <label>{{ Number(orden.anticipo) ? 'Otro anticipo' : 'Anticipo' }} (opcional)<input v-model="form.anticipo" class="form-control" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"></label>
              <label>Método<select v-model="form.metodo" class="form-select"><option v-for="m in paymentMethods" :key="m">{{ m }}</option></select></label>
            </div>
            <p v-if="puedeCobrar && Number(form.anticipo) > 0">El anticipo se registrará en Caja.</p>
            <p v-else-if="!puedeCobrar">El anticipo lo registra administración o recepción.</p>
            <label>Fecha y hora de entrega<input v-model="form.entrega" class="form-control" type="datetime-local"></label>
          </template>
          <template v-if="destino === 'pieza'">
            <label>¿Qué pieza se espera?<input v-model="form.pieza" class="form-control" maxlength="120" placeholder="Ej. Batería iPhone 11"></label>
            <label>¿Cuándo llega?<input v-model="form.llega" class="form-control" type="date"></label>
          </template>
          <template v-if="destino === 'listo'">
            <p v-if="saldoDe(orden)">Saldo pendiente: <b>{{ moneda(saldoDe(orden)) }}</b></p>
            <label class="casilla"><input v-model="form.probado" type="checkbox"> Probé el equipo y funciona correctamente</label>
          </template>
          <div class="acciones"><button type="button" class="btn btn-outline-secondary" :disabled="ocupado" @click="cerrar">Regresar</button><button type="submit" class="btn btn-primary" :disabled="ocupado">{{ ocupado ? 'Guardando…' : titulo }}</button></div>
        </template>
        <p v-if="aviso || error" class="error" role="alert">{{ aviso || error }}</p>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.fondo{position:fixed;inset:0;z-index:2200;display:grid;place-items:center;padding:16px;background:#0008}
.caja{width:min(440px,100%);max-height:92dvh;overflow:auto;padding:22px;display:grid;gap:14px;border-radius:18px;background:var(--ts-surface);color:var(--ts-text);outline:0}
header{display:flex;align-items:center;gap:12px}header>div{flex:1;min-width:0}.insignia{flex:none;width:46px;height:46px;display:grid;place-items:center;border-radius:14px;background:color-mix(in srgb,var(--etapa) 15%,var(--ts-surface));color:var(--tinta)}.insignia svg{width:24px;height:24px}
.acciones{display:grid;grid-template-columns:auto 1fr;gap:10px}.ojo{padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--ts-warning) 14%,var(--ts-surface))}h2{margin:2px 0 0;font-size:21px}p{margin:0}small{color:var(--ts-muted)}
.x{border:0;background:transparent;color:inherit;font-size:26px;line-height:1}
label{display:grid;gap:5px;font-weight:600;font-size:14px}.dos{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end}
.caja .btn,.caja .form-control,.caja .form-select{min-height:44px}
.casilla{display:flex;align-items:center;gap:10px;min-height:44px}.casilla input{width:20px;height:20px}
.opciones{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.opcion{display:grid;gap:4px;padding:16px;border:1px solid var(--ts-border);border-radius:12px;background:var(--ts-surface-2);color:var(--ts-text);text-align:left}
.opcion svg{width:26px;height:26px;color:var(--tinta)}.opcion:hover,.opcion:focus-visible{border-color:var(--etapa);background:color-mix(in srgb,var(--etapa) 9%,var(--ts-surface));outline:0}
.error{color:var(--ts-danger);font-weight:600}
</style>
