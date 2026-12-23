# Setup guide

Follow these steps in order. No password or token belongs in the repository: GitHub stores its own secrets, and Jenkins reads `jenkins/.env`, which Git ignores.

## 1. Tools

Install Git, GitHub CLI, Node.js, Docker Desktop and Azure CLI. Sign in with `gh auth login` and `az login`.

## 2. Docker Hub

1. Create a Docker Hub account and a **public** repository called `taskflow`.
2. Under **Account settings > Personal access tokens**, create a token with Read & Write access.
3. Give both values to GitHub. The second command asks for the token, so it does not end up in your shell history.

```powershell
gh variable set DOCKERHUB_USERNAME --body YOUR_DOCKERHUB_NAME
gh secret set DOCKERHUB_TOKEN
```

4. Run the **CI/CD** workflow by pushing to `main`. It publishes the first image. The deploy job is skipped until Azure is configured.

## 3. Jenkins settings

Copy `jenkins/.env.example` to `jenkins/.env`. Fill in the admin password, repository URL and Docker Hub values. Leave the Azure values empty.

## 4. Azure

```powershell
az login
.\infra\provision.ps1 -DockerHubUser YOUR_DOCKERHUB_NAME -Repo OWNER/taskflow
```

The script creates:

- a resource group, a Linux App Service plan and the web app
- application settings, HTTPS-only access, container logging, a health check and an Azure Monitor alert
- an identity for GitHub Actions that uses OpenID Connect, with no stored password
- a service principal for Jenkins, limited to this resource group

It saves the Azure settings as GitHub variables and in `jenkins/.env`.

The default `B1` plan uses credit for as long as it exists. Add `-Sku F1` for the free plan, which has a daily CPU limit and no health check. Student subscriptions often allow only some regions; use `-Location` to choose another.

## 5. Start Jenkins

```powershell
docker compose -f jenkins/compose.yaml up -d --build
```

Open http://localhost:8081 and sign in as `admin`. The credentials and the `taskflow` pipeline already exist. Jenkins checks GitHub for new commits every two minutes. A webhook would need this computer to be reachable from the internet.

## 6. Restore an earlier version

Every image is tagged with the pipeline and commit that produced it, for example `gha-<sha>` or `jenkins-<sha>`.

- **GitHub Actions**: open **Actions > Deploy to Azure > Run workflow** and enter the tag.
- **Jenkins**: open **taskflow > Build with Parameters** and enter the tag as `ROLLBACK_TAG`.

Both redeploy the existing image without rebuilding, then check that the old commit is live.

## 7. Remove everything

```powershell
az group delete --name taskflow-rg
az ad sp delete --id JENKINS_AZURE_CLIENT_ID
docker compose -f jenkins/compose.yaml down --volumes
```
