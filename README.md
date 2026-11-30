# CampusSync

CampusSync is a web app that gives college students one daily dashboard for their classes, assignments, exams, and study time. Students upload a syllabus and AI extracts the deadlines automatically, so setup takes minutes instead of an afternoon of manual entry.

It does not replace Canvas. It combines deadlines from syllabi, calendars, and commitments like practices, games, jobs, and club duties into one "what do I need to do today and this week" view.

> **Status:** Planning phase. Features below are planned, not yet built. See the Jira board and Confluence space linked below.

## Who It's For

College students who balance coursework with athletics, work, or leadership roles.

## Planned Features

- **AI syllabus import:** upload a syllabus and review the assignments, exams, and due dates AI extracts. Each item shows the syllabus text it came from, uncertain items are flagged, and nothing is saved until you confirm it.
- **Assignment tracker:** due dates, priorities, and completion status.
- **Deadline reminders:** email and in-app reminders before assignments and exams are due, with lead times you choose.
- **Daily dashboard:** today's classes, practices, and everything due in the next 48 hours.
- **Weekly study planner:** study blocks that work around athletic and work commitments, with crunch-week warnings.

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

Setup instructions will be added once the MVP is built. The planned flow:

1. Clone the repository: `git clone https://github.com/ylo16/campusSync.git`
2. Set up environment variables: `cp .env.example .env`
3. Start all services: `docker compose up --build`

## AI Tools Used in Development

GitHub Copilot and Claude are the main coding assistants. This section will document specific problems they helped solve (boilerplate, debugging, Dockerfiles, GitHub Actions workflows, tests, and documentation) as the project progresses.

## Project Management and Documentation

- Jira board: https://lopez16y.atlassian.net/jira/software/projects/MFPD/boards/2/backlog
- Confluence space: https://lopez16y.atlassian.net/wiki/external/ZmI1MTQyZTJjNDQ1NDUxMDliYjZkZDEwNjEzNGJkNWY
