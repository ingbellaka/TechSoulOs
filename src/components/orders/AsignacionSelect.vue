<script setup>
import { computed, nextTick } from 'vue'
import { asignacionDesdeClave, claveAsignacion, opcionesAsignacion } from '../../utils/asignacion'

const props = defineProps({
  orden: { type: Object, required: true },
  usuarios: { type: Array, default: null }
})
const emit = defineEmits(['asignar'])

const opciones = computed(() => opcionesAsignacion(props.usuarios, props.orden))
const seleccion = computed(() => claveAsignacion(props.orden))

async function cambiar(evento) {
  const select = evento.target
  // Quien recibe el evento puede rechazarlo; `restaurar` regresa el valor visible.
  const restaurar = async () => { await nextTick(); select.value = seleccion.value }
  emit('asignar', asignacionDesdeClave(select.value, props.usuarios, props.orden), restaurar)
}
</script>

<template>
  <select class="form-select" :value="seleccion" @change="cambiar">
    <option value="">Sin asignar</option>
    <option v-for="o in opciones.previa" :key="o.clave" :value="o.clave">{{ o.texto }}</option>
    <optgroup v-if="opciones.cuentas.length" label="Usuarios">
      <option v-for="o in opciones.cuentas" :key="o.clave" :value="o.clave">{{ o.texto }}</option>
    </optgroup>
    <optgroup v-if="opciones.nombres.length" :label="opciones.cuentas.length ? 'Sin cuenta' : 'Técnicos'">
      <option v-for="o in opciones.nombres" :key="o.clave" :value="o.clave">{{ o.texto }}</option>
    </optgroup>
  </select>
</template>
