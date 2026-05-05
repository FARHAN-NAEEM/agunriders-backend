# Agun Riders Tour Cost Management

MVP implementation for tour expense management with:

- Backend: NestJS, Prisma, PostgreSQL, JWT auth, role guards
- Frontend: Next.js, TypeScript, Tailwind CSS, React Hook Form, Zod, TanStack Query

## Apps

```txt
agunriders-backend   NestJS API
agunriders-frontend  Next.js web app
```

## Backend setup

```bash
cd agunriders-backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

API runs on `http://localhost:4000/api` by default.

## Frontend setup

```bash
cd agunriders-frontend
cp .env.example .env.local
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`.

## MVP flow

1. Create the first admin from backend `.env`:

```bash
cd agunriders-backend
npm run seed:admin
```

2. Public registration always creates `MEMBER` users.
3. Admin can promote one trusted member to `ADMIN` from the tour members page.
4. Create a tour.
5. Add members. Admin enters name, email, and phone only; the system generates a temporary login password for new members.
6. Set the tour active.
7. Add equal-split expenses, loans, and fuel costs.
8. Open the report page for member balances and settlement suggestions.
