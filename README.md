# CampusSync

CampusSync is a web app that gives college students one daily dashboard for their classes, assignments, exams, and study time. Students upload a syllabus and AI extracts the deadlines automatically, so setup takes minutes instead of an afternoon of manual entry.

It does not replace Canvas. It combines deadlines from syllabi, calendars, and commitments like practices, games, jobs, and club duties into one "what do I need to do today and this week" view.

> **Live app:** https://campussync-frontend-csyqmleykq-uc.a.run.app (API health: https://campussync-backend-csyqmleykq-uc.a.run.app/api/health)
>
> **Status:** MVP in progress (Sprint 1). Accounts, courses, practices/work events, the assignment tracker, and the daily dashboard are built and tested locally. Docker Compose is set up. It is deployed to Google Cloud Run (see Deployment). AI syllabus import, reminders, and the study planner are planned for later sprints.

## Who It's For

College students who balance coursework with athletics, work, or leadership roles.

## Project Status

Built in Sprint 1 (MVP):

- **Accounts:** register, log in, and stay signed in (bcrypt-hashed passwords, JWT sessions). Every query is scoped to the signed-in student.
- **Courses:** add, edit, and delete classes with meeting days and times.
- **Practices and work:** weekly or one-time events (practice, game, work, club).
- **Assignment tracker:** due date and time, priority, estimated hours, complete/incomplete toggle, and filters by course and status.
- **Daily dashboard:** today's classes and events in time order, assignments due in the next 7 days, and an overdue warning.
- **Docker Compose:** one command runs the database, backend, and frontend.

Planned for later sprints:

- **AI syllabus import:** upload a syllabus and review the assignments, exams, and due dates AI extracts. Each item shows the syllabus text it came from, uncertain items are flagged, and nothing is saved until you confirm it.
- **Deadline reminders:** email and in-app reminders before assignments and exams are due.
- **Weekly study planner:** study blocks that work around athletic and work commitments.
- **CI/CD:** GitHub Actions to test and deploy on merge.

## Technology Stack

- **Frontend**: React
- **Backend**: Node.js, Express
- **Database**: MySQL
- **AI Integration**: AI API for syllabus deadline extraction (accuracy tested against hand-checked real syllabi)
- **Reminders**: Email (Nodemailer or SendGrid) triggered daily by Google Cloud Scheduler
- **Version Control**: Git and GitHub (feature branches and pull requests)
- **Containers**: Docker and Docker Compose
- **CI/CD**: GitHub Actions
- **Deployment**: Google Cloud Run

## Getting Started

### Option 1: Docker Compose (recommended)

Requires Docker Desktop.

1. Clone the repository: `git clone https://github.com/ylo16/campusSync.git && cd campusSync`
2. Optional: `cp .env.example .env` to change the default passwords and JWT secret.
3. Start everything: `docker compose up --build`
4. Open http://localhost:3000 and create an account. The API is also on http://localhost:4000/api/health.

The database tables are created automatically on first start. Data is kept in a Docker volume; `docker compose down -v` wipes it.

### Option 2: Run without Docker

Requires Node 20+ and a local MySQL or MariaDB with an empty database and user.

1. Backend: `cd backend && cp .env.example .env`, fill in the database values, then `npm install && npm run dev` (port 4000).
2. Frontend: `cd frontend && npm install && npm run dev` (port 3000, proxies `/api` to the backend).

### Viewing the database with MySQL Workbench

MySQL Workbench is the tool used to inspect and manage the data. With Docker Compose running, create a connection in Workbench to host `127.0.0.1`, port `3306`, user `cs`, password `cspass` (or your `.env` value), and open the `campussync` schema. The same works for the hosted MySQL used in deployment: enter its host, port, and user, and turn on SSL.

## API Overview

All routes except register, login, and health require an `Authorization: Bearer <token>` header.

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/courses`, `PUT/DELETE /api/courses/:id`
- `GET/POST /api/events`, `PUT/DELETE /api/events/:id`
- `GET/POST /api/assignments` (filters: `course_id`, `status`), `PUT/DELETE /api/assignments/:id`, `PATCH /api/assignments/:id/complete`
- `GET /api/dashboard?now=YYYY-MM-DDTHH:MM`
- `GET /api/health`

## Deployment

Deployed to Google Cloud Run as two services (frontend and backend) in project `campussync-516323`, using TiDB Cloud's free MySQL-compatible Starter tier for the database so nothing costs money. Cloud SQL was avoided because it is not free. The database password and JWT secret are stored in Secret Manager and injected as environment variables.

To deploy, open Google Cloud Shell and run:

```
git clone https://github.com/ylo16/campusSync.git && cd campusSync && bash deploy/deploy.sh
```

The script enables the APIs, asks for the database password at a hidden prompt, builds both containers with Cloud Build, deploys them, and prints the URL. The frontend's nginx proxies `/api` to the backend service. Live URLs: frontend https://campussync-frontend-csyqmleykq-uc.a.run.app and backend https://campussync-backend-csyqmleykq-uc.a.run.app. Results and challenges are recorded in the Confluence space.

Challenges: the first deploy failed with a 403 because a new project's default service account could not read the build's source bucket; the script now grants the needed roles. Cloud SQL was replaced with a free TiDB Cloud cluster to avoid cost. Cloud Run scales to zero, so the first request after idle can take a few seconds.

## Git Workflow

No direct pushes to `main`. Each story is built on a feature branch (`feature/story-N-...`), committed in small steps with descriptive messages, and merged through a pull request.

## AI Tools Used in Development

GitHub Copilot and Claude were used as coding assistants. I described each task, reviewed what they produced, ran it, and fixed what was wrong. Where AI helped most:

- **Boilerplate and structure:** the Express routes, the React pages, and the SQL schema started as AI drafts. I checked every route with curl against a real database and rewrote parts that did not match my design (for example, scoping every query by `user_id`).
- **Input validation:** the date parser below was AI-generated. I tested it and confirmed it rejects impossible dates like Feb 30, which a plain regex would accept.
- **Docker and deployment:** AI drafted the Dockerfiles, the Compose healthcheck, and the nginx template that lets one image run locally and on Cloud Run. I could not pull images in my build environment, so I validated the Compose file with `docker compose config` and flagged the full run as untested in the Confluence notes.
- **Debugging:** AI helped trace a "database not ready" crash on container start, which led to the startup retry loop in `backend/src/schema.js`.

Example 1, AI-generated and then tested (`backend/src/validators.js`):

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

Example 2, AI-generated nginx template (`frontend/nginx.conf.template`). Resolving the backend at request time keeps the frontend container from crashing when the backend is not up yet:

```nginx
location /api/ {
  resolver ${DNS_RESOLVER} valid=10s;
  set $backend "${BACKEND_URL}";
  proxy_pass $backend;
  proxy_ssl_server_name on;
}
```

Example 3, AI-suggested fix after the backend crashed because MySQL was still starting (`backend/src/schema.js`): listen on the port first, then retry creating tables up to 20 times, 3 seconds apart.

## Project Management and Documentation

- Jira board: https://lopez16y.atlassian.net/jira/software/projects/MFPD/boards/2/backlog
- Confluence space: https://lopez16y.atlassian.net/wiki/external/ZmI1MTQyZTJjNDQ1NDUxMDliYjZkZDEwNjEzNGJkNWY
