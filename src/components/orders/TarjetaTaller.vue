<script setup>
import { computed } from 'vue'
import IconoTaller from './IconoTaller.vue'
import { colorTecnico, enEtapaDesde, etiquetaDe, haceCuanto, iniciales, nombreCorto, nombreEquipo, numeroCorto, resaltada, saldoDe, siguientes, textoCosto, textoSituacion, textoTrabajo, tipoIcono, tonoSituacion } from '../../utils/tablero-taller'

const props = defineProps({ orden: { type: Object, required: true }, ahora: { type: Number, required: true }, ocupada: Boolean })
defineEmits(['abrir', 'avanzar'])
const urgente = computed(() => resaltada(props.orden, props.ahora))
const etiqueta = computed(() => etiquetaDe(props.orden))
const pagada = computed(() => Number(props.orden.costo_total) > 0 && !saldoDe(props.orden))
</script>

<template>
  <article class="tarjeta" :class="{ urgente, ocupada }" :data-orden="orden.id">
    <button type="button" class="abrir" @click="$emit('abrir', orden)">
      <span class="cabeza">
        <span class="icono"><IconoTaller :nombre="tipoIcono(orden)" /></span>
        <span class="titulos">
          <span class="fila"><strong class="equipo" :title="nombreEquipo(orden)">{{ nombreCorto(orden) }}</strong><span class="numero" :title="orden.folio">{{ numeroCorto(orden) }}</span></span>
          <span class="linea"><b v-if="etiqueta" class="etiqueta">{{ etiqueta }}</b>{{ textoTrabajo(orden) }}</span>
        </span>
      </span>
      <span class="linea gris">{{ [orden.clientes?.nombre?.trim() || 'Sin cliente', orden.clientes?.telefono].filter(Boolean).join(' · ') }}</span>
      <span class="linea gris tecnico"><i class="avatar" :class="{ nadie: !orden.tecnico }" :style="{ '--avatar': colorTecnico(orden.tecnico) }">{{ iniciales(orden.tecnico) }}</i>{{ orden.tecnico || 'Sin técnico' }} · {{ haceCuanto(enEtapaDesde(orden), ahora) }} aquí</span>
      <span class="pie">
        <b class="situacion" :class="tonoSituacion(orden, ahora)">{{ textoSituacion(orden, ahora) }}</b>
        <span class="costo" :class="{ pagada }">{{ textoCosto(orden) }}</span>
      </span>
    </button>
    <button v-if="siguientes(orden).length" type="button" class="flecha" :disabled="ocupada" title="Pasar a la siguiente etapa" :aria-label="`Pasar ${nombreEquipo(orden)} ${numeroCorto(orden)} a la siguiente etapa`" @click="$emit('avanzar', orden)"><IconoTaller nombre="flecha" /></button>
  </article>
</template>

<style scoped>
.tarjeta{position:relative;flex:none;background:var(--ts-surface);border:1px solid var(--ts-border);border-radius:14px;box-shadow:var(--ts-shadow-sm);transition:transform .15s ease,box-shadow .15s ease,border-color .15s ease}
.tarjeta[draggable=true]{cursor:grab}.tarjeta:active{cursor:grabbing}
.tarjeta:hover{transform:translateY(-2px);border-color:var(--etapa);box-shadow:var(--ts-shadow-md)}
.urgente{border-color:var(--ts-danger);box-shadow:0 0 0 1px var(--ts-danger),0 6px 18px color-mix(in srgb,var(--ts-danger) 16%,transparent)}
.ocupada{opacity:.55}
.abrir{width:100%;padding:9px 10px;display:grid;grid-template-columns:minmax(0,1fr);white-space:normal;gap:3px;border:0;border-radius:inherit;background:transparent;color:var(--ts-text);text-align:left;font-size:12px;line-height:1.35;cursor:inherit}
.abrir:focus-visible,.flecha:focus-visible{outline:2px solid var(--ts-primary);outline-offset:2px}
.cabeza{display:flex;align-items:center;gap:8px;min-width:0}
.icono{flex:none;width:32px;height:32px;display:grid;place-items:center;border-radius:10px;background:color-mix(in srgb,var(--etapa) 14%,var(--ts-surface));color:var(--tinta)}.icono svg{width:19px;height:19px}
.titulos{flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr)}
.fila{display:flex;justify-content:space-between;align-items:baseline;gap:6px;min-width:0}
.equipo{font-size:13.5px;letter-spacing:-.01em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.numero,.gris{color:var(--ts-muted)}.numero{font-size:11px;font-weight:700}
.linea{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tecnico{display:flex;align-items:center;gap:5px}
.avatar{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;background:var(--avatar);color:#fff;font-size:8.5px;font-style:normal;font-weight:800}
.avatar.nadie{background:transparent;border:1px dashed var(--ts-muted);color:var(--ts-muted)}
.pie{margin-top:3px;padding:6px 36px 0 0;border-top:1px solid var(--ts-border);display:grid;grid-template-columns:minmax(0,1fr);justify-items:start;gap:2px}
.situacion{--tono:var(--ts-muted);padding:1px 7px;border-radius:9px;background:color-mix(in srgb,var(--tono) 14%,var(--ts-surface));color:color-mix(in srgb,var(--tono) 76%,var(--mezcla));font-size:11.5px}
.situacion.azul{--tono:var(--ts-primary)}.situacion.violeta{--tono:var(--ts-accent)}.situacion.ambar{--tono:var(--ts-warning)}.situacion.verde{--tono:var(--ts-success)}
.situacion.rojo{background:var(--ts-danger);color:#fff}
.costo{font-weight:600}.costo.pagada{color:color-mix(in srgb,var(--ts-success) 76%,var(--mezcla))}
.etiqueta{margin-right:5px;padding:0 6px;border-radius:5px;background:var(--ts-primary-soft);color:color-mix(in srgb,var(--ts-primary) 78%,var(--mezcla));font-size:10.5px}
.flecha{position:absolute;right:9px;bottom:9px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:50%;background:color-mix(in srgb,var(--etapa) 14%,var(--ts-surface));color:var(--tinta);transition:background .15s ease,color .15s ease}.flecha svg{width:17px;height:17px;stroke-width:2.2}
.flecha:hover{background:var(--etapa);color:#fff}
@media(max-width:1199px){.abrir{font-size:13.5px;padding:12px}.equipo{font-size:15px}.situacion{font-size:13px}.flecha{width:44px;height:44px}.pie{padding-right:52px}}
/* Laptop chica: el nombre completo importa más que el dibujo. */
@media(min-width:1200px) and (max-width:1399px){.icono{display:none}.abrir{padding:8px;font-size:11.5px}.equipo{font-size:13px}.pie{padding-right:32px}.situacion{padding-inline:5px;font-size:11px}.flecha{width:29px;height:29px;right:7px;bottom:7px}}
@media(prefers-reduced-motion:reduce){.tarjeta{transition:none}.tarjeta:hover{transform:none}}
</style>
