import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

export default defineConfig(({ mode }) => ({
	plugins: [react()],
	define: {
		__DEV__: mode === 'development'
	},
	server: {
		port: 4173,
		strictPort: true,
		proxy: {
			'/api': {
				target: 'http://localhost:4000',
				changeOrigin: true,
				secure: false
			}
		}
	},
	preview: {
		port: 4173,
		strictPort: true
	}
}))


