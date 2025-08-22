import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

async function main() {
  const prisma = new PrismaClient()
  try {
    const adminEmail = 'admin@example.com'
    const adminPw = 'Admin123!'
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } })
    if (!existing) {
      const passwordHash = await bcrypt.hash(adminPw, 10)
      await prisma.user.create({ data: { email: adminEmail, passwordHash, roleLevel: 5, isActive: true } })
      console.log(`[seed] admin created: ${adminEmail} / ${adminPw}`)
    } else {
      console.log('[seed] admin exists; skip')
    }

    const demoAlbum = await prisma.album.create({ data: { code: 'DEMO-ALB', projectNo: 'P-DEMO', plant: 'PL-DEMO', createdById: 1 } }).catch(() => null)
    if (demoAlbum) {
      await prisma.drawing.create({ data: { albumId: demoAlbum.id, code: 'DR-001', name: '示例图纸1', status: 'new' } })
      await prisma.drawing.create({ data: { albumId: demoAlbum.id, code: 'DR-002', name: '示例图纸2', status: 'new' } })
      console.log('[seed] demo album & drawings created')
    }
  } finally {
    await (global as any).prisma?.$disconnect?.()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})


