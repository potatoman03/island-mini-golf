import { defineConfig } from 'vite'
import { devApi } from './server/dev.js'

export default defineConfig({ plugins: [devApi()] })
