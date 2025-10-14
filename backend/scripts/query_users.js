#!/usr/bin/env node
// 查询所有用户信息
const { PrismaClient } = require('@prisma/client')

async function main() {
  const prisma = new PrismaClient()
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        name: true,
        roleLevel: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: {
            albums: true,
            opinions: true
          }
        }
      },
      orderBy: { id: 'asc' }
    })
    
    console.log('\n=== 用户列表 ===')
    console.log(`总共 ${users.length} 个用户\n`)
    
    users.forEach(user => {
      console.log(`ID: ${user.id}`)
      console.log(`  用户名: ${user.username}`)
      console.log(`  姓名: ${user.name || '(未设置)'}`)
      console.log(`  角色等级: ${user.roleLevel} ${user.roleLevel === 5 ? '(管理员)' : ''}`)
      console.log(`  状态: ${user.isActive ? '激活' : '停用'}`)
      console.log(`  最后登录: ${user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString('zh-CN') : '(从未登录)'}`)
      console.log(`  创建时间: ${new Date(user.createdAt).toLocaleString('zh-CN')}`)
      console.log(`  图册数: ${user._count.albums}`)
      console.log(`  意见数: ${user._count.opinions}`)
      console.log('')
    })
  } catch (e) {
    console.error('查询失败:', e.message)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()

