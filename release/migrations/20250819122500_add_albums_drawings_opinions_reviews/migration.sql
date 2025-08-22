-- CreateTable Album
CREATE TABLE IF NOT EXISTS "Album" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "code" TEXT NOT NULL,
  "projectNo" TEXT NOT NULL,
  "plant" TEXT NOT NULL,
  "createdById" INTEGER NOT NULL,
  "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Album_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable Drawing
CREATE TABLE IF NOT EXISTS "Drawing" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "albumId" INTEGER NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Drawing_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "Album" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable Opinion
CREATE TABLE IF NOT EXISTS "Opinion" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "drawingId" INTEGER NOT NULL,
  "authorId" INTEGER NOT NULL,
  "authorRoleLevel" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Opinion_drawingId_fkey" FOREIGN KEY ("drawingId") REFERENCES "Drawing" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Opinion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable ReviewRecord
CREATE TABLE IF NOT EXISTS "ReviewRecord" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "drawingId" INTEGER NOT NULL,
  "authorId" INTEGER NOT NULL,
  "roleLevel" INTEGER NOT NULL,
  "note" TEXT NOT NULL,
  "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewRecord_drawingId_fkey" FOREIGN KEY ("drawingId") REFERENCES "Drawing" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ReviewRecord_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Indexes for filters and relations
CREATE INDEX IF NOT EXISTS "idx_album_projectNo" ON "Album" ("projectNo");
CREATE INDEX IF NOT EXISTS "idx_album_plant" ON "Album" ("plant");
CREATE INDEX IF NOT EXISTS "idx_drawing_albumId" ON "Drawing" ("albumId");
CREATE INDEX IF NOT EXISTS "idx_opinion_drawingId_createdAt" ON "Opinion" ("drawingId", "createdAt");
CREATE INDEX IF NOT EXISTS "idx_opinion_authorId" ON "Opinion" ("authorId");
CREATE INDEX IF NOT EXISTS "idx_review_drawingId_createdAt" ON "ReviewRecord" ("drawingId", "createdAt");


