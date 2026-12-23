<#
Creates the Azure hosting environment that both pipelines deploy to, then stores
the resulting settings in GitHub (variables) and in jenkins/.env.

Before running: az login, gh auth login, and a published taskflow image on Docker Hub.
Example: .\infra\provision.ps1 -DockerHubUser myname -Repo owner/taskflow
#>
param(
    [Parameter(Mandatory)] [string] $DockerHubUser,
    [Parameter(Mandatory)] [string] $Repo,
    [string] $ResourceGroup = 'taskflow-rg',
    [string] $Location = 'eastus',
    # B1 is billed while the plan exists. F1 is free, but has a daily CPU limit and no health check.
    [ValidateSet('F1', 'B1')] [string] $Sku = 'B1',
    [string] $AppName
)

function Assert-Ok($Step) {
    if ($LASTEXITCODE -ne 0) { throw "Failed: $Step" }
}

$envFile = Join-Path $PSScriptRoot '..\jenkins\.env'
if (-not (Test-Path $envFile)) { throw 'Create jenkins/.env from jenkins/.env.example first.' }

$account = az account show --output json | ConvertFrom-Json
Assert-Ok 'read the Azure account (run az login)'
if (-not $AppName) { $AppName = 'taskflow-' + $account.id.Substring(0, 8) }

foreach ($provider in 'Microsoft.Web', 'Microsoft.ManagedIdentity', 'Microsoft.Insights') {
    az provider register --namespace $provider --wait
    Assert-Ok "register $provider"
}

Write-Host "Creating resource group $ResourceGroup in $Location"
$groupId = az group create --name $ResourceGroup --location $Location --query id --output tsv
Assert-Ok 'create resource group'

Write-Host "Creating App Service plan ($Sku) and web app $AppName"
az appservice plan create --resource-group $ResourceGroup --name taskflow-plan --is-linux --sku $Sku --output none
Assert-Ok 'create plan'
$hostName = az webapp create --resource-group $ResourceGroup --plan taskflow-plan --name $AppName `
    --container-image-name "docker.io/$DockerHubUser/taskflow:latest" --query defaultHostName --output tsv
Assert-Ok 'create web app'
$url = "https://$hostName"

# /home is persistent storage, so tasks survive restarts and new releases.
az webapp config appsettings set --resource-group $ResourceGroup --name $AppName --output none --settings `
    WEBSITES_PORT=8080 PORT=8080 WEBSITES_ENABLE_APP_SERVICE_STORAGE=true DATA_FILE=/home/data/taskflow.json
Assert-Ok 'application settings'
az webapp update --resource-group $ResourceGroup --name $AppName --https-only true --output none
Assert-Ok 'require HTTPS'
az webapp log config --resource-group $ResourceGroup --name $AppName --docker-container-logging filesystem --output none
Assert-Ok 'container logging'

if ($Sku -ne 'F1') {
    $config = New-TemporaryFile
    '{"healthCheckPath": "/health", "alwaysOn": true}' | Set-Content $config -Encoding ascii
    az webapp config set --resource-group $ResourceGroup --name $AppName --generic-configurations "@$config" --output none
    Assert-Ok 'health check'
    Remove-Item $config
}

$appId = az webapp show --resource-group $ResourceGroup --name $AppName --query id --output tsv
az monitor metrics alert create --resource-group $ResourceGroup --name taskflow-server-errors --scopes $appId `
    --condition 'total Http5xx > 5' --window-size 5m --evaluation-frequency 5m `
    --description 'TaskFlow returned more than 5 server errors in 5 minutes' --output none
Assert-Ok 'Azure Monitor alert'

# GitHub Actions signs in with OpenID Connect, so there is no secret to store.
Write-Host 'Creating the GitHub Actions identity'
$identity = az identity create --resource-group $ResourceGroup --name taskflow-github --output json | ConvertFrom-Json
Assert-Ok 'create identity'
az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal `
    --role 'Website Contributor' --scope $groupId --output none
Assert-Ok 'grant role to the GitHub identity'

# Repositories created after July 2026 have numeric IDs in the subject, so ask GitHub for the prefix.
$oidc = gh api "repos/$Repo/actions/oidc/customization/sub" | ConvertFrom-Json
Assert-Ok 'read the GitHub OIDC settings'
$prefix = $oidc.sub_claim_prefix
if (-not $prefix) { $prefix = "repo:$Repo" }
$subject = "$($prefix.TrimEnd(':')):environment:production"
Write-Host "Trusting $subject"
az identity federated-credential create --resource-group $ResourceGroup --identity-name taskflow-github `
    --name github-production --issuer https://token.actions.githubusercontent.com `
    --subject $subject --audiences api://AzureADTokenExchange --output none
Assert-Ok 'create federated credential'

# Jenkins runs outside Azure and GitHub, so it uses a service principal limited to this resource group.
Write-Host 'Creating the Jenkins service principal'
$sp = az ad sp create-for-rbac --name taskflow-jenkins --role 'Website Contributor' --scopes $groupId --output json | ConvertFrom-Json
Assert-Ok 'create service principal (some university tenants block this)'

$settings = [ordered]@{
    AZURE_TENANT_ID       = $account.tenantId
    AZURE_SUBSCRIPTION_ID = $account.id
    AZURE_RESOURCE_GROUP  = $ResourceGroup
    AZURE_WEBAPP_NAME     = $AppName
    AZURE_WEBAPP_URL      = $url
}
foreach ($name in $settings.Keys) {
    gh variable set $name --repo $Repo --body $settings[$name]
    Assert-Ok "set GitHub variable $name"
}
gh variable set AZURE_CLIENT_ID --repo $Repo --body $identity.clientId
Assert-Ok 'set GitHub variable AZURE_CLIENT_ID'

$settings.AZURE_CLIENT_ID = $sp.appId
$settings.AZURE_CLIENT_SECRET = $sp.password
$lines = @(Get-Content $envFile | Where-Object { ($_ -split '=')[0] -notin $settings.Keys })
$lines += $settings.Keys | ForEach-Object { "$_=$($settings[$_])" }
[IO.File]::WriteAllLines((Resolve-Path $envFile), $lines)

Write-Host "Done. Public URL: $url"
Write-Host 'Recreate Jenkins to load the new settings: docker compose -f jenkins/compose.yaml up -d --build'
