#!/usr/bin/env node
/*
Usage:
  node backend/scripts/set_admin_password.js <newPassword> [--force]
Behavior:
  - Ensures an admin user with username='admin' exists.
  - If exists and --force provided, update password to <newPassword>.
  - If exists and no --force, keep existing password.
  - If not exists, create with roleLevel=5, isActive=true and set password to <newPassword>.
*/
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

async function main() {
  const args = process.argv.slice(2)
  if (args.length < 1) {
    console.error('Usage: node backend/scripts/set_admin_password.js <newPassword> [--force]')
    process.exit(1)
  }
  const newPassword = args[0]
  const force = args.includes('--force')
  const prisma = new PrismaClient()
  try {
    const username = 'admin'
    const existing = await prisma.user.findFirst({ where: { username } })
    if (!existing) {
      const passwordHash = await bcrypt.hash(newPassword, 10)
      await prisma.user.create({ data: { username, passwordHash, roleLevel: 5, isActive: true } })
      console.log(`[set_admin_password] created admin with username=admin`)
      process.exit(0)
    }
    if (!force) {
      console.log('[set_admin_password] admin exists; use --force to override password')
      process.exit(0)
    }
    const passwordHash = await bcrypt.hash(newPassword, 10)
    await prisma.user.update({ where: { id: existing.id }, data: { passwordHash } })
    console.log('[set_admin_password] admin password updated')
  } catch (e) {
    console.error('[set_admin_password] error:', e)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()


