/** Imprime un documento HTML completo desde la misma pantalla, sin abrir otra ventana. */
export function imprimirHtml(html) {
  return new Promise((resolve, reject) => {
    document.getElementById('ts-impresion')?.remove()
    const marco = document.createElement('iframe')
    marco.id = 'ts-impresion'
    marco.title = 'Impresión'
    marco.setAttribute('aria-hidden', 'true')
    // Fuera de la vista, pero con tamaño: oculto por completo saldría en blanco.
    marco.style.cssText = 'position:fixed;left:-10000px;top:0;width:58mm;height:200mm;border:0'
    marco.onload = async () => {
      try {
        const ventana = marco.contentWindow
        await Promise.all([...ventana.document.images].map(img => img.decode().catch(() => {})))
        ventana.focus()
        ventana.print()
        resolve()
      } catch (error) { reject(error) }
    }
    marco.srcdoc = html
    document.body.appendChild(marco)
  })
}
