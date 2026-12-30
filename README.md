[![CI/CD Pipeline](https://github.com/kmb1122/Teacher-Intervention-Dashboard/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/kmb1122/Teacher-Intervention-Dashboard/actions/workflows/ci-cd.yml)

# Teacher Intervention Board

A grade book for schools. Teachers enter grades and see their own students, administrators see everyone, and students who need intervention are flagged.

## Live Demo

[View Live Demo](https://teacher-intervention-dashboard.vercel.app/)

## Screenshots

<img width="1598" height="1005" alt="image" src="https://github.com/user-attachments/assets/ec439fbf-1a68-4fff-bf6a-5eee5e2d5283" />
<img width="452" height="908" alt="image" src="https://github.com/user-attachments/assets/bb2bddf7-985e-40ce-9ee2-402649710296" />

## Tech Stack

- Next.js
- TypeScript
- Tailwind CSS
- Postgres with Drizzle ORM
- Vitest

## Who Can Do What

| | Teacher | Administrator |
| --- | --- | --- |
| See students | Homeroom students and students in their classes | Everyone |
| See grades | All grades for homeroom students, otherwise only their own classes | All grades |
| Add assignments and enter scores | Only in classes they teach | No (view only) |
| Manage staff, students, classes and rosters | No | Yes |

The rules live in `lib/queries.ts` (reading) and `lib/mutations.ts` (changing), and are tested in `lib/access.test.ts`.

## How Grades Work

- Class grade = points earned / points possible, over graded assignments only. A blank score does not count; enter 0 for missing work.
- GPA = average class grade / 25 (a 4.0 scale).
- A grade of 65% or below is flagged for intervention.

## Key Features

- Gradebook with assignments, due dates and live class grades
- One-click reset of the sample data on demo sites
- Grade history for each class: who changed a score, when, and the old and new values
- Email and password sign-in, with accounts created by administrators
- Marks students who need **intervention** based on **assessment** data
- Sorts students who need intervention in specific classes
- Search students by name
- Shows class grade averages and flags averages of **65% or below**

## What I Built

- Created tests for intervention features, loading, empty, and error states, and the search bar
- Added loading, empty, and error states throughout the app

## Technical Decisions

Focused on accessibility by implementing:

- Keyboard-operable controls
- Form labels
- Visible focus states

## Testing

Used Vitest and React Testing Library to test filtering behavior, sorting, and error states.

## Accessibility

- Keyboard-operable controls
- Form labels
- Visible focus states
- Lighthouse accessibility score: **96%**

<img width="667" height="982" alt="image" src="https://github.com/user-attachments/assets/94adeda5-1941-45fa-9e5b-1135419eb45f" />

## Getting Started

```bash
git clone https://github.com/kmb1122/Teacher-Intervention-Dashboard
cd teacher-intervention-dashboard
npm install
npm run dev
```

No database setup is needed for development. The first run creates a local one in `.data` with sample students and accounts:

- Administrator: `admin@school.test`
- Teachers: `carter@school.test`, `thompson@school.test`, `rodriguez@school.test`, `anderson@school.test`, `bennett@school.test`

The password for all of them is `SAMPLE_PASSWORD` in `db/seed.ts`. To start over, stop the server and delete `.data`.

## Deploying

1. Create a Postgres database, for example Neon from the Vercel Marketplace, and make sure `DATABASE_URL` is set for the project in Vercel.
2. On your computer, create a file named `.env.hosted` (git ignores it) with the same `DATABASE_URL`, plus `ADMIN_NAME`, `ADMIN_EMAIL` and a temporary `ADMIN_PASSWORD` (10+ characters). Do not put `DATABASE_URL` in `.env.local`, or local development will use the hosted database.
3. Run `npm run db:migrate`, then `npm run db:create-admin`.

For a demo with sample data, add `SEED_PASSWORD` to `.env.hosted` and run `npm run db:seed` instead of step 3. It only works on an empty database.

A demo site can also show **Reset demo data** on the Administration page. To turn it on, set `DEMO_MODE` to `true` for the project in Vercel and redeploy. It erases everything except administrator accounts and puts the sample data back, so never set it on a site with real data. It is always on in local development.

Merging to `main` runs the tests, and the live site is deployed only if they pass. Pull requests get their own preview from Vercel.

After changing `db/schema.ts`, run `npm run db:generate`, commit the new file in `drizzle`, and run `npm run db:migrate` before deploying.

## Known Limitations

- No password reset by email: an administrator sets a temporary password
- Students and classes cannot be deleted
- No terms or school years, or weighted categories
- Grade history covers scores, not edits to an assignment's title, points or due date

## Future Improvements

- Terms and report cards
- Weighted grade categories
