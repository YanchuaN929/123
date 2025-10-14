#!/usr/bin/env node
/**
 * 用户管理工具 - 快速添加和修改账户
 * 
 * 使用方法:
 *   node backend/scripts/manage_user.js create <username> <password> [roleLevel] [name]
 *   node backend/scripts/manage_user.js update <username> --password <new_pwd> --role <roleLevel> --name <name> --active <true|false>
 *   node backend/scripts/manage_user.js delete <username>
 *   node backend/scripts/manage_user.js list [--role <roleLevel>]
 *   node backend/scripts/manage_user.js cleanup  # 删除所有非管理员用户
 * 
 * 示例:
 *   node backend/scripts/manage_user.js create zhangsan password 2 "张三"
 *   node backend/scripts/manage_user.js update zhangsan --role 3
 *   node backend/scripts/manage_user.js delete zhangsan
 *   node backend/scripts/manage_user.js list --role 2
 */

const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

async function createUser(username, password, roleLevel = 1, name = null) {
  try {
    const existing = await prisma.user.findFirst({ where: { username } })
    if (existing) {
      console.error(`❌ 用户名 "${username}" 已存在 (ID: ${existing.id})`)
      process.exit(1)
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { username, passwordHash, roleLevel, name, isActive: true }
    })

    console.log(`✅ 创建成功!`)
    console.log(`   ID: ${user.id}`)
    console.log(`   用户名: ${user.username}`)
    console.log(`   姓名: ${user.name || '(未设置)'}`)
    console.log(`   角色等级: ${user.roleLevel}`)
    console.log(`   密码: ${password}`)
  } catch (e) {
    console.error('❌ 创建失败:', e.message)
    process.exit(1)
  }
}

async function updateUser(username, updates) {
  try {
    const user = await prisma.user.findFirst({ where: { username } })
    if (!user) {
      console.error(`❌ 用户名 "${username}" 不存在`)
      process.exit(1)
    }

    const data = {}
    if (updates.password) {
      data.passwordHash = await bcrypt.hash(updates.password, 10)
    }
    if (updates.roleLevel !== undefined) {
      data.roleLevel = parseInt(updates.roleLevel)
    }
    if (updates.name !== undefined) {
      data.name = updates.name
    }
    if (updates.isActive !== undefined) {
      data.isActive = updates.isActive === 'true'
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data
    })

    console.log(`✅ 更新成功!`)
    console.log(`   ID: ${updated.id}`)
    console.log(`   用户名: ${updated.username}`)
    console.log(`   姓名: ${updated.name || '(未设置)'}`)
    console.log(`   角色等级: ${updated.roleLevel}`)
    console.log(`   状态: ${updated.isActive ? '激活' : '停用'}`)
  } catch (e) {
    console.error('❌ 更新失败:', e.message)
    process.exit(1)
  }
}

async function deleteUser(username) {
  try {
    const user = await prisma.user.findFirst({ where: { username } })
    if (!user) {
      console.error(`❌ 用户名 "${username}" 不存在`)
      process.exit(1)
    }

    if (user.roleLevel === 5) {
      console.error(`❌ 不能删除管理员账户`)
      process.exit(1)
    }

    // 删除相关数据
    const albums = await prisma.album.findMany({ where: { createdById: user.id }, select: { id: true } })
    const albumIds = albums.map(a => a.id)
    let drawingIds = []
    if (albumIds.length > 0) {
      const drawings = await prisma.drawing.findMany({ where: { albumId: { in: albumIds } }, select: { id: true } })
      drawingIds = drawings.map(d => d.id)
    }

    await prisma.$transaction([
      prisma.opinion.deleteMany({ where: { authorId: user.id } }),
      prisma.reviewRecord.deleteMany({ where: { authorId: user.id } }),
      ...(drawingIds.length > 0 ? [
        prisma.opinion.deleteMany({ where: { drawingId: { in: drawingIds } } }),
        prisma.reviewRecord.deleteMany({ where: { drawingId: { in: drawingIds } } }),
        prisma.drawing.deleteMany({ where: { id: { in: drawingIds } } })
      ] : []),
      ...(albumIds.length > 0 ? [prisma.album.deleteMany({ where: { id: { in: albumIds } } })] : []),
      prisma.auditLog.deleteMany({ where: { userId: user.id } }),
      prisma.user.delete({ where: { id: user.id } })
    ])

    console.log(`✅ 删除成功!`)
    console.log(`   用户: ${username} (ID: ${user.id})`)
    console.log(`   清理: ${albums.length} 个图册, ${drawingIds.length} 个图纸`)
  } catch (e) {
    console.error('❌ 删除失败:', e.message)
    process.exit(1)
  }
}

async function listUsers(roleFilter = null) {
  try {
    const where = roleFilter ? { roleLevel: parseInt(roleFilter) } : {}
    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        name: true,
        roleLevel: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true
      },
      orderBy: { id: 'asc' }
    })

    console.log(`\n=== 用户列表 ${roleFilter ? `(角色等级=${roleFilter})` : ''} ===`)
    console.log(`总共 ${users.length} 个用户\n`)

    if (users.length === 0) {
      console.log('没有符合条件的用户')
      return
    }

    // 表格形式输出
    console.log('ID'.padEnd(6) + 'Username'.padEnd(35) + 'Name'.padEnd(15) + 'Role'.padEnd(6) + 'Active'.padEnd(8) + 'Last Login')
    console.log('-'.repeat(100))

    users.forEach(user => {
      const id = String(user.id).padEnd(6)
      const username = user.username.substring(0, 33).padEnd(35)
      const name = (user.name || '-').substring(0, 13).padEnd(15)
      const role = String(user.roleLevel).padEnd(6)
      const active = (user.isActive ? '是' : '否').padEnd(8)
      const lastLogin = user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString('zh-CN') : '(从未登录)'
      
      console.log(id + username + name + role + active + lastLogin)
    })

    console.log('')
  } catch (e) {
    console.error('❌ 查询失败:', e.message)
    process.exit(1)
  }
}

async function cleanup() {
  try {
    const nonAdmins = await prisma.user.findMany({ where: { roleLevel: { lt: 5 } }, select: { id: true, username: true } })
    
    if (nonAdmins.length === 0) {
      console.log('✅ 没有非管理员用户需要清理')
      return
    }

    console.log(`⚠️  将删除 ${nonAdmins.length} 个非管理员用户:`)
    nonAdmins.slice(0, 10).forEach(u => console.log(`   - ${u.username} (ID: ${u.id})`))
    if (nonAdmins.length > 10) {
      console.log(`   ... 还有 ${nonAdmins.length - 10} 个`)
    }

    const ids = nonAdmins.map(u => u.id)
    const albums = await prisma.album.findMany({ where: { createdById: { in: ids } }, select: { id: true } })
    const albumIds = albums.map(a => a.id)
    let drawingIds = []
    if (albumIds.length > 0) {
      const drawings = await prisma.drawing.findMany({ where: { albumId: { in: albumIds } }, select: { id: true } })
      drawingIds = drawings.map(d => d.id)
    }

    await prisma.$transaction([
      prisma.opinion.deleteMany({ where: { authorId: { in: ids } } }),
      prisma.reviewRecord.deleteMany({ where: { authorId: { in: ids } } }),
      ...(drawingIds.length > 0 ? [
        prisma.opinion.deleteMany({ where: { drawingId: { in: drawingIds } } }),
        prisma.reviewRecord.deleteMany({ where: { drawingId: { in: drawingIds } } })
      ] : []),
      ...(drawingIds.length > 0 ? [prisma.drawing.deleteMany({ where: { id: { in: drawingIds } } })] : []),
      ...(albumIds.length > 0 ? [prisma.album.deleteMany({ where: { id: { in: albumIds } } })] : []),
      prisma.auditLog.deleteMany({ where: { userId: { in: ids } } }),
      prisma.user.deleteMany({ where: { id: { in: ids } } })
    ])

    console.log(`\n✅ 清理完成!`)
    console.log(`   删除用户: ${ids.length}`)
    console.log(`   删除图册: ${albumIds.length}`)
    console.log(`   删除图纸: ${drawingIds.length}`)
  } catch (e) {
    console.error('❌ 清理失败:', e.message)
    process.exit(1)
  }
}

async function main() {
  const args = process.argv.slice(2)
  
  if (args.length === 0) {
    console.log('用法:')
    console.log('  create <username> <password> [roleLevel] [name]  - 创建用户')
    console.log('  update <username> [--password <pwd>] [--role <level>] [--name <name>] [--active <true|false>]  - 更新用户')
    console.log('  delete <username>  - 删除用户')
    console.log('  list [--role <roleLevel>]  - 列出用户')
    console.log('  cleanup  - 删除所有非管理员用户')
    console.log('')
    console.log('示例:')
    console.log('  node backend/scripts/manage_user.js create zhangsan password 2 "张三"')
    console.log('  node backend/scripts/manage_user.js update zhangsan --role 3 --name "张三丰"')
    console.log('  node backend/scripts/manage_user.js list --role 2')
    process.exit(0)
  }

  const command = args[0]

  try {
    switch (command) {
      case 'create': {
        const [, username, password, roleLevel, name] = args
        if (!username || !password) {
          console.error('❌ 缺少参数: create <username> <password> [roleLevel] [name]')
          process.exit(1)
        }
        await createUser(username, password, roleLevel ? parseInt(roleLevel) : 1, name)
        break
      }

      case 'update': {
        const [, username, ...updateArgs] = args
        if (!username) {
          console.error('❌ 缺少用户名')
          process.exit(1)
        }
        
        const updates = {}
        for (let i = 0; i < updateArgs.length; i += 2) {
          const key = updateArgs[i].replace('--', '')
          const value = updateArgs[i + 1]
          if (key === 'password') updates.password = value
          else if (key === 'role') updates.roleLevel = value
          else if (key === 'name') updates.name = value
          else if (key === 'active') updates.isActive = value
        }

        if (Object.keys(updates).length === 0) {
          console.error('❌ 没有指定要更新的字段')
          process.exit(1)
        }

        await updateUser(username, updates)
        break
      }

      case 'delete': {
        const [, username] = args
        if (!username) {
          console.error('❌ 缺少用户名')
          process.exit(1)
        }
        await deleteUser(username)
        break
      }

      case 'list': {
        const roleIndex = args.indexOf('--role')
        const roleFilter = roleIndex >= 0 ? args[roleIndex + 1] : null
        await listUsers(roleFilter)
        break
      }

      case 'cleanup': {
        await cleanup()
        break
      }

      default:
        console.error(`❌ 未知命令: ${command}`)
        process.exit(1)
    }
  } finally {
    await prisma.$disconnect()
  }
}

main()

