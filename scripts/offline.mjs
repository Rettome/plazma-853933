// Дополнительная сборка для просмотра по file:// без сервера и доступа к сети.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

await build()

function embed(path, mime) {
  const data = readFileSync('dist/' + path).toString('base64')
  return `data:${mime};base64,${data}`
}

const assets = {
  'plazma.svg': embed('plazma.svg', 'image/svg+xml'),
}
for (const name of readdirSync('dist/materials').filter(name => /^invoice-[\w-]+\.pdf$/.test(name))) {
  const path = 'materials/' + name
  assets[path] = embed(path, 'application/pdf')
  const preview = 'previews/' + name.replace(/\.pdf$/, '.webp')
  assets[preview] = embed(preview, 'image/webp')
}
for (const name of readdirSync('dist/products')) {
  const path = 'products/' + name
  assets[path] = embed(path, 'image/webp')
}

const licenses = readFileSync('dist/licenses.txt', 'utf8').replace(/<\/script/gi, '<\\/script')
const html = readFileSync('dist/index.html', 'utf8')
  .replace('</body>', () => `<script type="text/plain" id="licenses">${licenses}</script></body>`)
  .replace('./plazma.svg', assets['plazma.svg'])
  .replace(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)"[^>]*>/, (_, path) => {
    const css = readFileSync('dist/' + path, 'utf8').replace(
      /url\(["']?\.\/([^"')]+\.woff2)["']?\)/g,
      (_, file) => `url(${embed('assets/' + file, 'font/woff2')})`,
    )
    return `<style>${css}</style>`
  })
  .replace(/<script type="module"[^>]+src="\.\/([^"]+)"><\/script>/, (_, path) => {
    const js = readFileSync('dist/' + path, 'utf8').replace(/<\/script/gi, '<\\/script')
    return `<script type="application/json" id="bundled-files">${JSON.stringify(assets)}</script>
    <script type="module">${js}</script>`
  })

if (html.includes('./assets/') || !html.includes('id="bundled-files"')) {
  throw new Error('В сборке остались внешние зависимости. Проверьте шаблон Vite.')
}
mkdirSync('offline', { recursive: true })
writeFileSync('offline/Plazma-853933.html', html)
