import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

async function main() {
  const prisma = new PrismaClient()
  try {
    const adminUsername = 'admin'
    const defaultPw = 'password'
    const existing = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
    let adminUser = existing
    if (!existing) {
      const passwordHash = await bcrypt.hash(defaultPw, 10)
      adminUser = await (prisma as any).user.create({ data: { username: adminUsername, passwordHash, roleLevel: 5, isActive: true } })
      console.log(`[seed] admin created: username=admin / password=${defaultPw}`)
    } else {
      console.log('[seed] admin exists; skip creating and keep existing password hash')
    }

    // Create demo album and drawings owned by admin
    const createdById = adminUser?.id ?? 1
    const demoAlbum = await prisma.album.create({ data: { code: 'DEMO-ALB', projectNo: 'P-DEMO', plant: 'PL-DEMO', createdById } }).catch(() => null)
    if (demoAlbum) {
      await prisma.drawing.create({ data: { albumId: demoAlbum.id, code: 'DR-001', name: '示例图纸1', status: 'new' } })
      await prisma.drawing.create({ data: { albumId: demoAlbum.id, code: 'DR-002', name: '示例图纸2', status: 'new' } })
      console.log('[seed] demo album & drawings created')
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})


