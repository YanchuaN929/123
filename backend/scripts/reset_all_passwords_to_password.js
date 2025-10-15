#!/usr/bin/env node
/**
 * 将所有用户密码统一重置为 'password'
 * 
 * ⚠️ 警告：此脚本会重置所有用户（包括管理员）的密码为 'password'
 * 
 * 使用方法:
 *   node backend/scripts/reset_all_passwords_to_password.js
 * 
 * 执行前会要求确认
 */

const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const readline = require('readline')

const prisma = new PrismaClient()

function askConfirmation(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes')
    })
  })
}

async function main() {
  try {
    // 查询所有用户
    const users = await prisma.user.findMany({
      select: { id: true, username: true, roleLevel: true }
    })

    console.log(`\n📊 数据库中共有 ${users.length} 个用户`)
    console.log('   其中管理员 (roleLevel=5):', users.filter(u => u.roleLevel === 5).length)
    console.log('   其他用户:', users.filter(u => u.roleLevel !== 5).length)
    
    console.log('\n⚠️  警告：此操作将把所有用户（包括管理员）的密码重置为 "password"')
    console.log('⚠️  此操作不可撤销！\n')

    // 要求确认
    const confirmed = await askConfirmation('确认要继续吗？(y/N): ')
    
    if (!confirmed) {
      console.log('\n❌ 操作已取消')
      process.exit(0)
    }

    console.log('\n🔄 正在重置所有用户密码...')

    // 生成password的hash
    const passwordHash = await bcrypt.hash('password', 10)

    // 批量更新所有用户密码
    const result = await prisma.user.updateMany({
      data: { passwordHash }
    })

    console.log(`\n✅ 成功重置 ${result.count} 个用户的密码为 "password"`)
    console.log('   受影响的用户包括:')
    users.slice(0, 10).forEach(u => {
      console.log(`   - ${u.username} (ID: ${u.id}, Level: ${u.roleLevel})`)
    })
    if (users.length > 10) {
      console.log(`   ... 以及其他 ${users.length - 10} 个用户`)
    }

    console.log('\n📝 提示：')
    console.log('   - 所有用户现在都可以使用密码 "password" 登录')
    console.log('   - 建议提醒用户在首次登录后修改密码')
    console.log('   - 管理员账号也已重置，请注意安全\n')

  } catch (e) {
    console.error('\n❌ 错误:', e.message)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()

