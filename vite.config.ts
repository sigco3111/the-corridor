import { defineConfig } from 'vite'

export default defineConfig({ base: './', build: { rolldownOptions: { input: ['index.html', '404.html'] } } })
