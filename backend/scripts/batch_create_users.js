#!/usr/bin/env node
/**
 * 批量创建用户
 * 
 * 使用方法:
 *   node backend/scripts/batch_create_users.js
 * 
 * 或者自定义用户列表:
 *   node backend/scripts/batch_create_users.js users.json
 * 
 * users.json 格式:
 * [
 *   { "username": "zhangsan", "password": "password", "roleLevel": 2, "name": "张三" },
 *   { "username": "lisi", "password": "password", "roleLevel": 1, "name": "李四" }
 * ]
 */

const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const fs = require('fs')

const prisma = new PrismaClient()

// 默认用户列表
const defaultUsers = [
  { username: 'wangrca', password: 'password', roleLevel: 2, name: '王日昌' },
  { username: 'mengzy', password: 'password', roleLevel: 2, name: '孟智勇' },
  { username: 'liangqd', password: 'password', roleLevel: 2, name: '梁庆东' },
  { username: 'yanwei', password: 'password', roleLevel: 1, name: '严维' },
  { username: 'wangdd', password: 'password', roleLevel: 1, name: '王东东' },
]

async function batchCreateUsers(users) {
  const results = { success: [], failed: [], skipped: [] }

  for (const user of users) {
    try {
      // 检查用户是否存在
      const existing = await prisma.user.findFirst({ where: { username: user.username } })
      if (existing) {
        results.skipped.push({
          username: user.username,
          reason: `已存在 (ID: ${existing.id})`
        })
        continue
      }

      // 创建用户
      const passwordHash = await bcrypt.hash(user.password, 10)
      const created = await prisma.user.create({
        data: {
          username: user.username,
          passwordHash,
          roleLevel: user.roleLevel || 1,
          name: user.name || null,
          isActive: true
        }
      })

      results.success.push({
        id: created.id,
        username: created.username,
        name: created.name,
        roleLevel: created.roleLevel,
        password: user.password
      })
    } catch (e) {
      results.failed.push({
        username: user.username,
        error: e.message
      })
    }
  }

  return results
}

async function main() {
  const args = process.argv.slice(2)
  let users = defaultUsers

  // 如果提供了 JSON 文件，读取文件
  if (args.length > 0) {
    const filePath = args[0]
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      users = JSON.parse(content)
      console.log(`📄 从文件读取: ${filePath}`)
    } catch (e) {
      console.error(`❌ 读取文件失败: ${e.message}`)
      process.exit(1)
    }
  } else {
    console.log('📋 使用默认用户列表')
  }

  console.log(`\n准备创建 ${users.length} 个用户...\n`)

  try {
    const results = await batchCreateUsers(users)

    // 输出结果
    if (results.success.length > 0) {
      console.log(`\n✅ 创建成功 (${results.success.length}):\n`)
      console.log('ID'.padEnd(6) + 'Username'.padEnd(20) + 'Name'.padEnd(15) + 'Role'.padEnd(6) + 'Password')
      console.log('-'.repeat(70))
      results.success.forEach(u => {
        console.log(
          String(u.id).padEnd(6) +
          u.username.padEnd(20) +
          (u.name || '-').padEnd(15) +
          String(u.roleLevel).padEnd(6) +
          u.password
        )
      })
    }

    if (results.skipped.length > 0) {
      console.log(`\n⚠️  跳过 (${results.skipped.length}):\n`)
      results.skipped.forEach(s => {
        console.log(`   ${s.username} - ${s.reason}`)
      })
    }

    if (results.failed.length > 0) {
      console.log(`\n❌ 失败 (${results.failed.length}):\n`)
      results.failed.forEach(f => {
        console.log(`   ${f.username} - ${f.error}`)
      })
    }

    console.log(`\n总结: 成功 ${results.success.length}, 跳过 ${results.skipped.length}, 失败 ${results.failed.length}\n`)
  } catch (e) {
    console.error('❌ 批量创建失败:', e.message)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()

