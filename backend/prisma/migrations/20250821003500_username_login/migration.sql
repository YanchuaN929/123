-- SQLite migration: replace email with username on User

PRAGMA foreign_keys=OFF;

CREATE TABLE "_new_User" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "username" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "name" TEXT,
  "roleLevel" INTEGER NOT NULL DEFAULT 1,
  "isActive" INTEGER NOT NULL DEFAULT 1,
  "lastLoginAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- copy data: username <- email
INSERT INTO "_new_User" ("id","username","passwordHash","name","roleLevel","isActive","lastLoginAt","createdAt","updatedAt")
SELECT "id", "email", "passwordHash", "name", "roleLevel", "isActive", "lastLoginAt", "createdAt", "updatedAt" FROM "User";

DROP TABLE "User";
ALTER TABLE "_new_User" RENAME TO "User";

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

PRAGMA foreign_keys=ON;


