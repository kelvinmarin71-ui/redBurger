import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'

// A plain Vite server has no serverless runtime. Keep the payment screen
// available for design and tests without sending customer data anywhere.
// Vercel routes /api/* to the real functions before the static site.
function staticCheckout(server: ViteDevServer | PreviewServer) {
  server.middlewares.use('/api/clover', (req, res) => {
    res.writeHead(req.method === 'GET' ? 200 : 503, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify({ available: false }))
  })
}

export default defineConfig({
  plugins: [
    {
      name: 'static-checkout',
      configureServer: staticCheckout,
      configurePreviewServer: staticCheckout,
    },
  ],
})
