# Technical report: TaskFlow

**Course:** Cloud Computing

> **Draft.** Sections marked *To complete* need evidence or details from the team.

## 1. Summary

TaskFlow is a small task management application with three modules: tasks, projects and team members. The application is deliberately simple. The work is in how it is delivered: every change to `main` is tested, packaged as a Docker image, published to Docker Hub and deployed to Azure App Service by two independent pipelines, one in Jenkins and one in GitHub Actions.

| Item | Link |
| --- | --- |
| GitHub repository | *To complete* |
| Docker Hub image | *To complete* |
| Public application | *To complete* |

## 2. System architecture

```mermaid
flowchart LR
  dev[Developer] -->|git push| repo[GitHub repository]
  repo -->|push event| gha[GitHub Actions]
  repo -->|polled every 2 minutes| jenkins[Jenkins in Docker]
  gha -->|gha-sha image| hub[(Docker Hub)]
  jenkins -->|jenkins-sha image| hub
  gha -->|OpenID Connect| app
  jenkins -->|service principal| app
  subgraph azure[Azure resource group]
    app[App Service] --> home[(Persistent storage)]
    app --> monitor[Azure Monitor]
  end
  hub -->|image pull| app
  user[User] -->|HTTPS| app
```

The server is written in Node.js with Express. Data is kept in one JSON file. On Azure that file is on the persistent `/home` storage, so it survives restarts and releases. This suits one instance; running several would require a database.

## 3. CI/CD concepts

**Continuous integration** means every change is built and tested automatically, so mistakes are found while the change is still small. **Continuous deployment** means a change that passes is released automatically. A pipeline is the ordered list of stages that does this, and it stops at the first failure, so a broken change cannot reach users.

## 4. Version control and collaboration

Work happens on feature branches. Each branch is merged into `main` through a pull request after the automated checks pass and a teammate reviews it. Issues describe the tasks, and a GitHub Project tracks their progress.

| Command | Purpose |
| --- | --- |
| `git init`, `git clone` | Start a repository, or copy an existing one |
| `git status`, `git log` | Show current changes, and past commits |
| `git add`, `git commit` | Choose changes, then record them |
| `git branch`, `git switch` | Create and move between branches |
| `git fetch`, `git pull` | Download remote commits; `pull` also merges them |
| `git push` | Upload commits |
| `git merge` | Combine branches |

A merge conflict happens when two branches change the same lines. Git marks both versions in the file. Someone chooses the correct result, removes the markers, then runs `git add` and `git commit`.

*To complete: links to issues, reviewed pull requests, the project board and the resolved merge conflict.*

## 5. Docker

The Docker **client** sends commands to the Docker **daemon**, which builds images and runs containers. An **image** is a read-only package of an application and its dependencies. A **container** is a running instance of an image. A **registry**, here Docker Hub, stores images.

| | Virtual machine | Container |
| --- | --- | --- |
| Includes | A full guest operating system | The application and its libraries |
| Kernel | Its own | Shared with the host |
| Start time | Typically minutes | Typically seconds |
| Isolation | Stronger, at the hardware level | Lighter, at the process level |

The `Dockerfile` has two stages. The first installs production dependencies, and the second copies only what is needed to run. The container runs as a non-root user and has a health check. The commit is stored in the image and reported by `/health`.

## 6. Jenkins pipeline

Jenkins is an open-source automation server. The **controller** stores configuration, schedules builds and serves the dashboard. **Agents** run the build steps. This project uses the controller's built-in node as its only executor, which is enough for one small project. Larger installations use separate agents for security and capacity.

A **Freestyle** project is configured by hand in the web interface. A **Pipeline** project is defined in a `Jenkinsfile`, so it is versioned and reviewed with the application. This project uses a Pipeline.

```mermaid
flowchart LR
  a[Source Code Checkout] --> b[Dependency Installation] --> c[Build] --> d[Testing]
  d --> e[Docker Build] --> f[Image Publishing] --> g[Deployment] --> h[Verification]
  a -.->|ROLLBACK_TAG set| g
```

The Jenkins server is defined as code in `jenkins/`: its image, plugins, credentials and job are recreated from files. The Docker Hub token and the Azure secret are held in the Jenkins credential store, which hides them in logs.

Jenkins needs access to the Docker socket to build images. That gives it full control of the host's Docker engine, so it listens only on the local machine and requires a login.

## 7. GitHub Actions pipeline

A **workflow** is a YAML file started by an event. It contains **jobs**, which run on fresh **runners** hosted by GitHub, and each job contains **steps**.

```mermaid
flowchart LR
  pr[Pull request] --> test
  push[Push to main] --> test[Build and test]
  test --> image[Build image and smoke test]
  image -->|push only| publish[Publish to Docker Hub]
  publish --> login[Azure login with OIDC] --> deploy[Deploy] --> verify[Verify]
  manual[Manual run with an older tag] --> login
```

| File | Purpose |
| --- | --- |
| `ci.yml` | Tests every pull request and push, builds the image, and publishes from `main` |
| `deploy.yml` | Deploys an image tag to Azure and verifies it; also used for recovery |
| `availability.yml` | Requests `/health` every six hours |

With OpenID Connect, GitHub gives each job a short-lived signed token. Azure accepts it only from this repository's `production` environment. There is no Azure password to leak or rotate.

## 8. Azure hosting

| Option | Assessment |
| --- | --- |
| **App Service** (chosen) | Runs a container directly and provides HTTPS, logs and health checks |
| Virtual Machine | Full control, but the team would manage the operating system, updates and certificates |
| Kubernetes Service | Built for many services at scale; unnecessary for one container |

Both pipelines deploy to the same web app. App Service receives public HTTPS traffic and forwards it to port 8080 in the container. The image is public, so Azure needs no registry password to pull it. Each pipeline's identity has the Website Contributor role on this resource group only.

Because both pipelines run for every push to `main`, both deploy the same commit, and the last to finish determines the `builtBy` value. If a newer commit is deployed before an older pipeline finishes verifying, the older verification can fail; the newest run is the one that counts.

## 9. Deployment scenarios

| Scenario | Method | Expected result |
| --- | --- | --- |
| A. Successful deployment | Push a small change | All stages pass and `/health` shows the new commit |
| B. Failed build | Change an expected value in a test | Testing fails, later stages do not run, Azure keeps the old version |
| C. New release | Merge a feature branch | The feature appears on the public URL |
| D. Recovery | Redeploy an earlier image tag | `/health` shows the earlier commit |

*To complete: actual results and screenshots for each scenario, from both pipelines.*

## 10. Monitoring

| Need | Where |
| --- | --- |
| Live application logs | `az webapp log tail --resource-group taskflow-rg --name APP_NAME` |
| Deployment logs | The Jenkins stage view, the GitHub Actions run, and App Service **Log stream** |
| Requests, errors and response time | App Service **Metrics** (Azure Monitor) |
| Alert | More than five server errors in five minutes. It appears in the portal; no email recipient is configured |
| Availability | App Service health check (B1 plan) and `availability.yml` |

Monitoring matters because a successful deployment shows only that the application worked at that moment. Later failures, slow responses and exhausted resources are visible only through logs and metrics.

| Symptom | Likely cause | Check |
| --- | --- | --- |
| Image cannot be pulled | Wrong tag or private image | The tag on Docker Hub |
| Container did not respond on its port | `WEBSITES_PORT` differs from `PORT` | Application settings and log stream |
| Azure login fails in GitHub Actions | Federated subject does not match | The subject in the error against the identity's federated credential |
| Azure login fails in Jenkins | Expired or incorrect secret | The `azure` credential |
| Verification times out | Slow start or crash | Log stream |

## 11. Jenkins compared with GitHub Actions

| | Jenkins | GitHub Actions |
| --- | --- | --- |
| Hosting | The team runs and updates the server | GitHub runs it |
| Configuration | `Jenkinsfile` (Groovy) | YAML workflows |
| Trigger here | Polling | Immediate push event |
| Azure sign-in here | Stored service principal secret | OpenID Connect, no stored secret |
| Build environment | Persistent, so earlier builds can affect it | A clean runner for every job |
| Extending | Plugins | Marketplace actions |
| Strength | Full control, private networks, any Git host | Little setup, close integration with pull requests |

For this project GitHub Actions needed less setup and avoids a stored Azure secret. Jenkins is the better fit when builds must stay on an organization's own network.

## 12. Team contributions

*To complete by each member, with links to their own commits, pull requests and reviews.*

| Member | Responsibilities | Evidence |
| --- | --- | --- |
| | | |
| | | |
| | | |
