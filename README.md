# TaskFlow

A task management web application, built to demonstrate automated deployment to Microsoft Azure through two independent CI/CD pipelines: Jenkins and GitHub Actions.

## Features

- **Tasks**: create tasks with a priority, due date and assignee, move them between To do, In progress and Done, search them by text, and see overdue tasks highlighted
- **Projects**: group tasks and see how many are finished
- **Team**: add members and see how many open tasks each one has
- **Health endpoint**: `/health` reports the commit that is running and which pipeline built it

## Technologies

| Area | Used here |
| --- | --- |
| Application | Node.js 26, Express 5, plain HTML/CSS/JavaScript |
| Storage | JSON file (persistent `/home` storage on Azure) |
| Tests and validation | Node.js test runner, Supertest, ESLint |
| Container | Docker, Docker Hub |
| CI/CD | Jenkins, GitHub Actions |
| Hosting and monitoring | Azure App Service (Linux container), Azure Monitor |

## Run locally

Requires Node.js 22 or later.

```bash
npm ci
npm test
npm start
```

Open http://localhost:8080.

## Run with Docker

```bash
docker build -t taskflow .
docker run -d --name taskflow -p 8080:8080 -v taskflow-data:/app/data taskflow
docker logs taskflow
docker stop taskflow
docker rm taskflow
```

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Port the server listens on |
| `DATA_FILE` | `data/taskflow.json` | Where data is stored |
| `GIT_COMMIT`, `BUILT_BY` | `local` | Set when the image is built and shown by `/health` |

## API

| Method and path | Purpose |
| --- | --- |
| `GET`, `POST /api/tasks` | List (filter with `status`, `projectId`, `memberId`, `q`) or create |
| `PUT`, `DELETE /api/tasks/:id` | Update or delete |
| `GET`, `POST /api/projects` | List or create |
| `PUT`, `DELETE /api/projects/:id` | Update or delete |
| `GET`, `POST /api/members` | List or add |
| `DELETE /api/members/:id` | Remove |
| `GET /health` | Status and running version |

## Repository layout

| Path | Contents |
| --- | --- |
| `src/`, `public/`, `tests/` | Server, web page and automated tests |
| `Dockerfile` | Application image |
| `Jenkinsfile`, `jenkins/` | Jenkins pipeline, and the Jenkins server itself |
| `.github/workflows/` | GitHub Actions workflows |
| `infra/` | Azure provisioning, deployment and verification scripts |
| `docs/` | [Setup guide](docs/SETUP.md) and [technical report](docs/REPORT.md) |

## Known limitations

The application has no login, so anyone with the URL can change its data. Do not store private information in it. The JSON file store supports a single running instance.
