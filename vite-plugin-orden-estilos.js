/**
 * Las vistas se cargan bajo demanda, pero los estilos globales (redesign.css,
 * responsive.css…) deben seguir aplicándose DESPUÉS de los de cada vista.
 * - build: coloca la hoja global en <body>; Vite agrega las de las vistas en <head>.
 * - dev: importa las vistas de forma estática para conservar el mismo orden.
 */
export function ordenEstilos() {
  return [
    {
      name: 'orden-estilos-build',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          const hojas = html.match(/<link rel="stylesheet"[^>]*href="\/assets\/[^>]*>/g) || []
          if (!hojas.length) throw new Error('orden-estilos: no se encontró la hoja de estilos global.')
          for (const hoja of hojas) html = html.replace(hoja, '')
          return html.replace(/<body[^>]*>/, (body) => `${body}\n    ${hojas.join('\n    ')}`)
        }
      }
    },
    {
      name: 'orden-estilos-dev',
      apply: 'serve',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/src/router/index.js')) return
        return code.replace(/const (\w+View) = \(\) => import\(('[^']+')\)/g, 'import $1 from $2')
      }
    }
  ]
}
