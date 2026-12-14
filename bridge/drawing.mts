import { registerHooks } from 'node:module'

// The Claude loader expects extensionless imports. Resolve only the pure
// drawing modules while loading the shared renderer under native Node.
async function loadDrawing() {
  const folder = new URL('../hooks/', import.meta.url).href
  const modules = new Set(['./pixels', './scene', './decor', './shared'])
  const loader = registerHooks({
    resolve(specifier, context, next) {
      const local = context.parentURL?.startsWith(folder) && modules.has(specifier)
      return next(local ? specifier + '.ts' : specifier, context)
    },
  })
  try {
    const { drawKitchen } = await import('../hooks/view.ts')
    const { summary } = await import('../hooks/scene.ts')
    return { drawKitchen, summary }
  } finally {
    loader.deregister()
  }
}

export const { drawKitchen, summary } = await loadDrawing()
