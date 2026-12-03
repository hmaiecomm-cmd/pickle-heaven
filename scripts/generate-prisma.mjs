#!/usr/bin/env node
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'

console.log('生成 Prisma 客戶端...')
try {
  execSync('npx prisma generate', { stdio: 'inherit' })
  console.log('✅ Prisma 客戶端生成成功')

  // 修復 Prisma 7 的 #main-entry-point 問題
  const defaultJsPath = path.join(process.cwd(), 'node_modules/.prisma/client/default.js')
  if (fs.existsSync(defaultJsPath)) {
    const content = fs.readFileSync(defaultJsPath, 'utf-8')
    if (content.includes("require('#main-entry-point')")) {
      const fixed = content.replace("require('#main-entry-point')", "require('./index.js')")
      fs.writeFileSync(defaultJsPath, fixed)
      console.log('✅ 已修複 Prisma 入點問題')
    }
  }
} catch (error) {
  console.error('❌ Prisma 客戶端生成失敗:', error.message)
  process.exit(1)
}
