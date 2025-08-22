## OA Monorepo

Monorepo with frontend (React + Vite + TS + Tailwind + Headless UI), backend (Express + TS + Prisma/SQLite), and Python microservice (FastAPI).

### Prerequisites
- Node.js 18+
- Python 3.10+
- SQLite (optional CLI)

### Install
1. Install Node deps:
   - Windows PowerShell: `npm install`
2. Create envs:
   - Copy `backend/env.sample` to `backend/.env` and set `DATABASE_URL` and `JWT_SECRET`.
3. Generate Prisma client:
   - `npm -w backend run prisma:generate`

### Dev
- Backend: `npm run dev`
- Frontend: `npm -w frontend run dev`
- Python: `cd python && python -m uvicorn app.main:app --reload`

### Tests
- All: `npm run test:all`
- Frontend only: `npm -w frontend test`
- Backend only: `npm -w backend test`
- Python only: `npm run test:py`


