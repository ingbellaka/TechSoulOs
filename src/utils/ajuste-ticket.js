/** Ajuste de la ticketera, en milímetros. Se guarda por computadora porque depende de la impresora. */
const CLAVE = 'techsoul:ajuste-ticket'
export const PAPEL = 58
const limitar = (valor, min, max, inicial) => Number.isFinite(valor) ? Math.min(max, Math.max(min, valor)) : inicial

export function normalizarAjuste({ mover, ancho } = {}) {
  return { mover: limitar(mover, -8, 8, 0), ancho: limitar(ancho, 40, 52, 48) }
}
export function leerAjuste() {
  try { return normalizarAjuste(JSON.parse(localStorage.getItem(CLAVE)) || {}) } catch { return normalizarAjuste() }
}
export function guardarAjuste(ajuste) {
  const limpio = normalizarAjuste(ajuste)
  try { localStorage.setItem(CLAVE, JSON.stringify(limpio)) } catch { /* sin espacio: vale solo para esta vez */ }
  return limpio
}
/** Margen izquierdo del ticket: centrado en el papel más el ajuste, sin salirse por la izquierda. */
export const margenIzquierdo = ({ mover, ancho }) => Math.max(0, (PAPEL - ancho) / 2 + mover)

/** Marco del ancho del ticket: si se ven completos los dos lados con el mismo blanco, está centrado. */
export function htmlPruebaCentrado(ajuste) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Prueba de centrado</title><style>@page{size:${PAPEL}mm auto;margin:0}html,body{width:${PAPEL}mm;margin:0;background:#fff;color:#000;font:12px Arial,sans-serif}.ticket{box-sizing:border-box;width:${ajuste.ancho}mm;margin-left:${margenIzquierdo(ajuste)}mm;border:2px solid #000;padding:3mm 0;text-align:center}</style></head><body><div style="height:3mm"></div><main class="ticket"><b>PRUEBA DE CENTRADO</b><br>Posición ${ajuste.mover} mm<br>Ancho ${ajuste.ancho} mm</main><div style="height:8mm"></div></body></html>`
}
