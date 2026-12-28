<script setup>
defineProps({ nombre: { type: String, required: true } })
const TRAZOS = {
  recibido: 'M4 13h4l2 3h4l2-3h4M5 5h14l2 8v6H3v-6z',
  diagnostico: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21M8 10.5h1.5l1-2 1.5 4 .8-2H14',
  reparacion: 'm14.7 6.3 3-3a4.2 4.2 0 0 1-5.4 5.4l-6.6 6.6a2.1 2.1 0 1 0 3 3l6.6-6.6a4.2 4.2 0 0 1 5.4-5.4l-3 3z',
  pieza: 'm21 8-9 5-9-5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  listo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12.5l2.7 2.7L16 9.5',
  entregado: 'M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  cancelar: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 9l6 6m0-6-6 6',
  celular: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M10.5 18.5h3',
  tablet: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M11 18.5h2',
  laptop: 'M5 5h14v10H5zM2 19h20l-3-4H5z',
  pc: 'M3 4h18v12H3zM9 20h6M12 16v4',
  consola: 'M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.6a2.3 2.3 0 0 1-4 .8L15 15H9l-1.800 2.800a2.300 2.300 0 0 1-4-.8l-1-3.600A5 5 0 0 1 7 7M8 9.500v3M6.500 11h3M16 11h.01',
  impresora: 'M7 8V3h10v5M5 8h14a2 2 0 0 1 2 2v6h-4v5H7v-5H3v-6a2 2 0 0 1 2-2M7 14h10',
  reloj: 'M8 7h8v10H8zM9 7l1-4h4l1 4M9 17l1 4h4l1-4',
  tiempo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  flecha: 'M5 12h14m-6-6 6 6-6 6'
}
</script>

<template><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="TRAZOS[nombre] || TRAZOS.celular"/></svg></template>
