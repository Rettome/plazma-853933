import { resolve } from 'node:path'
import { createApp } from './app.ts'

const app = createApp({
  dbPath: process.env.DB_PATH || resolve(import.meta.dirname, '../var/orders.sqlite'),
  distDir: resolve(import.meta.dirname, '../dist'),
})

const address = await app.listen({
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT ?? 3000),
})
console.log('Кабинет покупателя — ' + address)

process.once('SIGINT', () => app.close())
process.once('SIGTERM', () => app.close())
