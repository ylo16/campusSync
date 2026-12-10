# CampusSync

CampusSync is a web app that gives college students one daily dashboard for their classes, assignments, exams, and study time. Students upload a syllabus and AI extracts the deadlines, so setup takes minutes instead of an afternoon of manual entry. Every extracted date is checked and shown next to the syllabus text it came from before anything is saved.

It does not replace Canvas. It combines deadlines from syllabi and commitments like practices, games, jobs, and club duties into one "what do I need to do today and this week" view. It is built for college students who balance coursework with athletics, work, or leadership roles.

**Live app:** https://campussync-frontend-csyqmleykq-uc.a.run.app
**API health check:** https://campussync-backend-csyqmleykq-uc.a.run.app/api/health

Project management: [Jira board](https://lopez16y.atlassian.net/jira/software/projects/MFPD/boards/2/backlog) and [Confluence space](https://lopez16y.atlassian.net/wiki/external/ZmI1MTQyZTJjNDQ1NDUxMDliYjZkZDEwNjEzNGJkNWY) (sprint plans, decisions, reviews, and retrospectives).

## Screenshots

Captured with sample data.

**Daily dashboard:** reminders, today's schedule, and everything due in the next 7 days.

![Daily dashboard](docs/screenshots/dashboard.png)

**Weekly study plan:** study blocks placed around classes and practices, with a heavy-week warning.

![Weekly study plan](docs/screenshots/study-plan.png)

**AI syllabus import:** each item shown next to its source text; uncertain items are highlighted and must be checked before saving.

![Syllabus import review](docs/screenshots/syllabus-import.png)

## Features

- **Accounts:** register, log in, and stay signed in (bcrypt-hashed passwords, JWT sessions). Every query is scoped to the signed-in student, and tests prove one student cannot see or change another's data.
- **Courses and commitments:** classes with meeting days and times, plus weekly or one-time practices, games, shifts, and club events.
- **Assignment tracker:** due date and time, priority, type (assignment, exam, quiz, project), estimated hours, complete toggle, and filters by course and status.
- **Daily dashboard:** today's classes and events in time order, work due in the next 7 days, an overdue warning, and one-click Mark done.
- **AI syllabus import (new in Sprint 3):** upload a PDF; AI returns each item with the exact syllabus text it came from and a confidence level. The server flags missing or impossible dates, dates that do not appear in the quoted text, low confidence, and out-of-range years. Flagged items must be checked by the student, and nothing is saved until they press Save.
- **In-app reminders (new in Sprint 3):** each student chooses how many hours ahead to be reminded, with a separate lead time for exams, or turns reminders off. Reminders appear at the top of the dashboard.
- **Weekly study planner (new in Sprint 3):** suggested study blocks placed only in free time around classes, practices, and shifts. Nearer deadlines come first and work is spread across days. A crunch-week or heavy-week warning names the assignments that will not fit.

## Technology Stack

- **Frontend:** React 18 and Vite
- **Backend:** Node.js 22 and Express
- **Database:** MySQL (MySQL 8 in Docker Compose and CI, a free TiDB Cloud MySQL-compatible cluster in production), viewed with MySQL Workbench
- **AI:** Google Gemini API reads the syllabus PDF directly and returns structured JSON
- **Testing:** Jest and Supertest, 78 backend tests
- **Containers:** Docker (root Dockerfile for one container) and Docker Compose (database, backend, frontend)
- **CI/CD:** GitHub Actions
- **Hosting:** Google Cloud Run with Secret Manager

### Architecture notes

- The React app calls the Express REST API under `/api`. In production nginx (separate frontend service) or the Express server itself (single-container image) serves the built React app and routes `/api` to the API.
- The browser sends its own local time to the dashboard, reminders, and planner endpoints, so "today" is correct in the student's time zone, not the server's.
- Due dates are stored as plain local date-times and returned as strings, so a time zone difference can never shift a deadline.
- The API starts listening immediately and creates tables in the background with retries, so Cloud Run sees the port open while the database is still waking up. New columns are added by a migration that works on MySQL 8 and TiDB.
- The AI never writes to the database. It only proposes items; a separate confirm endpoint re-validates every field before saving.
- The planner and the syllabus validator are pure functions with their own unit tests.

## Getting Started

### Option 1: Docker Compose (database, backend, and frontend)

Requires Docker Desktop.

1. `git clone https://github.com/ylo16/campusSync.git && cd campusSync`
2. Optional: `cp .env.example .env` to change the default passwords and JWT secret.
3. `docker compose up --build`
4. Open http://localhost:3000 and create an account.

Verified from a fresh clone on macOS (December 8, 2026): the stack starts, and registering and logging in work. Tables are created automatically. Data lives in a Docker volume; `docker compose down -v` wipes it. To enable AI import locally, add `GEMINI_API_KEY=your-key` to `.env` and add it to the backend `environment` in `docker-compose.yml`.

### Option 2: One container with `docker run`

The Dockerfile in the repository root builds the frontend and the API into one image. It needs a MySQL database that it can reach.

```
docker build -t campussync .
docker run -p 8080:8080 \
  -e JWT_SECRET=change-me -e DB_HOST=host.docker.internal -e DB_PORT=3307 \
  -e DB_USER=cs -e DB_PASSWORD=cspass -e DB_NAME=campussync \
  campussync
```

For a quick local database, run `docker compose up -d db` first; it is published on port 3307, which is the `DB_PORT` above (use your own database's port otherwise). Open http://localhost:8080. Verified this way on macOS on December 8, 2026. This image is what CI builds and checks on every pull request. It runs as a non-root user and works the same on macOS, Windows, and Linux.

### Option 3: Without Docker

Requires Node 20+ and a local MySQL or MariaDB with an empty database and user.

1. Backend: `cd backend && cp .env.example .env`, fill in the database values, then `npm install && npm run dev` (port 4000).
2. Frontend: `cd frontend && npm install && npm run dev` (port 3000, proxies `/api` to the backend).

### Environment variables

- `JWT_SECRET`: required in production; the server refuses to start without it.
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: database connection.
- `DB_SSL=true`: turns on TLS, required by hosted databases such as TiDB Cloud.
- `GEMINI_API_KEY`: enables AI syllabus import. Without it the endpoint returns a clear "not set up" message and everything else works. `GEMINI_MODEL` optionally overrides the model (default `gemini-3.5-flash-lite`).
- `MAIL_USER`, `MAIL_PASSWORD`, `APP_URL`: Gmail sender, its app password, and the site address used in reset links. Without them reset emails are not sent.
- `PORT`: the port to listen on (4000 locally, 8080 in the root image).

No credentials are committed. Real values live in `.env` files (git-ignored), GitHub repository variables, and Google Secret Manager.

### Viewing the database with MySQL Workbench

With Docker Compose running, create a connection in MySQL Workbench to host `127.0.0.1`, port `3307`, user `cs`, password `cspass` (or your `.env` value), and open the `campussync` schema. For the hosted database, use its host and port with SSL turned on.

## Testing

```
cd backend && npm install && npm test
```

78 tests run against a real MySQL database named `campussync_test` (set `DB_*` variables first). They cover registration and login, ownership rules, validation, filters, the dashboard, reminders, the planner, the syllabus validator, the upload limits, and the confirm step. The AI call is mocked, so tests are free and repeatable. I confirmed the tests catch real bugs by deliberately breaking validation and watching them fail.

## CI/CD Pipeline

The workflow is `.github/workflows/ci-cd.yml`.

- **On every pull request and every push to `main`:** backend tests (with a MySQL 8 service container), the frontend build, and a Docker build that starts the container and checks that it serves the app. A failing job shows a red check on the pull request.
- **On a push to `main` (a merged pull request) only after all three jobs pass:** the deploy job releases to Google Cloud Run using `deploy/ci-deploy.sh`.
- **Safe releases and rollback:** each service is deployed with no traffic and tested on a private tagged URL first. Only if it is healthy does it receive traffic. If a health check fails after release, traffic returns to the previous revision. A broken version cannot replace a working one.
- **No key files:** GitHub proves its identity to Google through Workload Identity Federation, limited to this one repository.

One-time setup (run in Google Cloud Shell, then add three repository variables in GitHub under Settings, Secrets and variables, Actions, Variables):

```
bash deploy/setup-github-deploy.sh
```

Variables: `GCP_PROJECT_ID`, `GCP_SERVICE_ACCOUNT`, and `GCP_WORKLOAD_IDENTITY_PROVIDER` (the script prints exact values). Until they exist, the deploy job is skipped and the test jobs still run.

## Deployment

The app runs on Google Cloud Run as two services (`campussync-frontend` and `campussync-backend`) in project `campussync-516323`. The database is a free TiDB Cloud Starter cluster, which is MySQL-compatible, because Cloud SQL costs money. The database password, JWT secret, and Gemini key are stored in Secret Manager and injected as environment variables.

- First deploy from Cloud Shell: `bash deploy/deploy.sh` (asks for the database password at a hidden prompt).
- Add the AI key: `bash deploy/set-gemini-key.sh`.
- After the one-time CI setup, every merge to `main` deploys automatically.

Challenges and fixes: the first deploy failed with a 403 because a new project's default service account could not read the build's source bucket, so the script now grants the needed roles. Cloud Run scales to zero, so the first request after idle can take a few seconds.

## Syllabus Import Accuracy

A wrong date is worse than no date, so accuracy is measured and guarded:

- The model must quote the exact syllabus text for every item, never guess a missing date, and report a confidence level.
- The server rejects impossible dates, flags dates that do not appear in the quoted text (for example the model shifted Oct 14 to Oct 15), and flags low confidence, missing sources, and dates far from today.
- Flagged items are highlighted with a plain-language reason, and the student must tick that they checked them.
- `backend/scripts/evaluate-syllabi.js` scores real syllabi against hand-written answer keys (percent of due dates correct, wrong dates, misses, and how many wrong dates were flagged). Results are recorded in the Confluence space.

Known limits: scanned image-only PDFs may extract poorly, and the live AI call cannot run in CI, so accuracy is checked with the evaluation script rather than automated tests.

## Git Workflow

- No direct pushes to `main`. Every change is built on a feature branch (`feature/...`, `docs/...`, `fix/...`) and merged through a pull request.
- Commits are small and describe what changed and why.
- Pull requests from Sprint 2 onward run CI before merging, and each has a written self-review checklist.
- The history spans all three sprints: MVP (Sprint 1), tests and CI/CD (Sprint 2), and features and polish (Sprint 3).

## AI Tools Used in Development

I used GitHub Copilot and Claude as coding assistants. I described each task, reviewed what they produced, ran it, and fixed what was wrong. Code comments marked "AI-assisted" show where the first draft came from an AI tool.

Where AI helped and what I changed:

- **Boilerplate and structure:** the Express routes, React pages, and SQL schema started as AI drafts. I checked each route against a real database and rewrote parts that did not match my design, such as scoping every query by `user_id`.
- **Input validation:** the date parser (below) was AI-generated. I tested it and confirmed it rejects impossible dates like Feb 30, which a plain regex accepts.
- **Tests:** AI drafted the Jest and Supertest tests. I added the ownership tests, ran a mutation check (broke the validator on purpose and confirmed tests failed), and fixed my test database setup.
- **GitHub Actions and deployment:** AI drafted the workflow, the rollback script, and the Workload Identity setup. The first CI run caught a real mistake of mine (the Docker job ran before the Dockerfile was merged), and the first deploy failed on a permissions error that I fixed in the script.
- **Study planner:** AI drafted the slot-filling loop. It crammed all work into the first day, so I added a per-day cap that spreads work and re-ran the tests.
- **Syllabus import:** AI drafted the Gemini request and prompt. The accuracy checks (date must appear in the quoted source, range check, flags, and the confirm step) are my additions after thinking through how a model could be confidently wrong.

Example 1, AI-generated then tested (`backend/src/validators.js`):

```js
function parseDateTime(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi, sec] = match;
  const check = new Date(`${y}-${mo}-${d}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo}-${d} ${h}:${mi}:${sec || '00'}`;
}
```

Example 2, AI-generated nginx template (`frontend/nginx.conf.template`). Resolving the backend at request time keeps the frontend from crashing when the backend is not up yet:

```nginx
location /api/ {
  resolver ${DNS_RESOLVER} valid=10s;
  set $backend "${BACKEND_URL}";
  proxy_pass $backend;
  proxy_ssl_server_name on;
}
```

Example 3, AI-drafted then improved (`backend/src/planner.js`). The original placed every block as early as possible; I added a daily cap so work is spread before the deadline:

```js
const daysUntilDue = Math.max(1, plan.filter((d) => d.date <= a.due_date.slice(0, 10)).length);
const dailyCap = Math.max(60, Math.ceil(total / daysUntilDue / 30) * 30);
```

Example 4, my addition on top of an AI draft (`backend/src/syllabus.js`). It catches a model that shifts or invents a date by requiring the date to appear in the quoted syllabus text:

```js
if (source && !dateAppearsIn(source, rawDate)) flags.push('date_not_in_source');
```

Example 5, AI-suggested fix after the backend crashed because MySQL was still starting (`backend/src/schema.js`): listen on the port first, then retry creating tables up to 20 times, 3 seconds apart.

## Sprint Summary

- **Sprint 1: MVP Core.** Accounts, courses, events, assignments, dashboard, Docker Compose, first Cloud Run deployment.
- **Sprint 2: Production Ready.** Jest and Supertest tests, GitHub Actions CI, a root Dockerfile, and automated deployment with health checks and rollback.
- **Sprint 3: Features and Polish.** AI syllabus import with accuracy checks, in-app reminders, study planner with crunch-week warnings, and polish.

Not built yet (tracked in Jira): emailed reminders sent by a daily scheduled job, and saving or editing individual study blocks.

Last updated: December 2026. Merges to main deploy automatically after tests pass.
