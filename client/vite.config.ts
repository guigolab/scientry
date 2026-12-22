import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

export default ({ mode }: any) => {
  const env = loadEnv(mode, process.cwd())

  // import.meta.env.VITE_NAME available here with: process.env.VITE_NAME
  // import.meta.env.VITE_PORT available here with: process.env.VITE_PORT
  const basePath = env.VITE_BASE_PATH ? env.VITE_BASE_PATH + '/' : undefined

  return defineConfig({
    base: basePath,
    plugins: [vue()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:5010',
          changeOrigin: true,
          secure: false,
          // Preserve cookies for authentication
          configure: (proxy, _options) => {
            proxy.on('proxyReq', (proxyReq, req, _res) => {
              // Forward cookies from the browser
              if (req.headers.cookie) {
                proxyReq.setHeader('Cookie', req.headers.cookie);
              }
            });
          },
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            // Core Vue ecosystem - changes infrequently
            'vue-vendor': ['vue', 'vue-router', 'pinia'],
            
            // UI Framework - large and stable
            'ui-vendor': ['primevue', '@primeuix/themes'],
            
            // Charting libraries - only loaded when needed
            'chart-vendor': ['chart.js', 'chartjs-plugin-datalabels', 'vue-chartjs'],
            
            // D3 visualization - only for model trees
            'd3-vendor': [
              'd3-hierarchy',
              'd3-selection', 
              'd3-shape'
            ],
            
            // Utilities - small, shared dependencies
            'utils-vendor': ['axios', 'yaml'],
          }
        }
      },
      // Increase chunk size warning limit slightly (default is 500)
      chunkSizeWarningLimit: 600,
      
      // Enable source maps for production debugging (optional)
      sourcemap: false,
    }
  })
}
