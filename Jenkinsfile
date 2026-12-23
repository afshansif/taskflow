// DOCKERHUB_USERNAME and the AZURE_* values are set in jenkins/.env.
// Passwords and tokens come from the Jenkins credential store.
pipeline {
    agent any

    parameters {
        string(name: 'ROLLBACK_TAG', defaultValue: '',
               description: 'Leave empty for a normal build. Enter an existing image tag to redeploy that version.')
    }

    // Jenkins runs on a private machine that GitHub webhooks cannot reach, so it checks for new commits.
    triggers {
        pollSCM('H/2 * * * *')
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
        skipDefaultCheckout()
    }

    environment {
        IMAGE = "${env.DOCKERHUB_USERNAME}/taskflow"
    }

    stages {
        stage('Source Code Checkout') {
            steps {
                checkout scm
                script {
                    env.COMMIT = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    env.TAG = params.ROLLBACK_TAG?.trim() ?: "jenkins-${env.COMMIT}"
                }
                echo "Image tag: ${env.TAG}"
            }
        }

        stage('Dependency Installation') {
            when { expression { !params.ROLLBACK_TAG?.trim() } }
            steps { sh 'npm ci' }
        }

        stage('Build') {
            when { expression { !params.ROLLBACK_TAG?.trim() } }
            steps { sh 'npm run build' }
        }

        stage('Testing') {
            when { expression { !params.ROLLBACK_TAG?.trim() } }
            steps { sh 'npm run test:ci' }
            post { always { junit 'test-results.xml' } }
        }

        stage('Docker Build') {
            when { expression { !params.ROLLBACK_TAG?.trim() } }
            steps {
                sh 'docker build --build-arg GIT_COMMIT="$COMMIT" --build-arg BUILT_BY=jenkins --tag "$IMAGE:$TAG" .'
            }
        }

        stage('Image Publishing') {
            when { expression { !params.ROLLBACK_TAG?.trim() } }
            environment { DOCKER_CONFIG = "${env.WORKSPACE_TMP}/docker" }
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub',
                        usernameVariable: 'HUB_USER', passwordVariable: 'HUB_TOKEN')]) {
                    sh '''
                        echo "$HUB_TOKEN" | docker login --username "$HUB_USER" --password-stdin
                        docker push "$IMAGE:$TAG"
                    '''
                }
            }
            post { always { sh 'docker logout' } }
        }

        stage('Deployment') {
            environment { DOCKER_CONFIG = "${env.WORKSPACE_TMP}/docker" }
            steps {
                withCredentials([
                    usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'HUB_USER', passwordVariable: 'HUB_TOKEN'),
                    string(credentialsId: 'azure-webhook', variable: 'HOOK')]) {
                    sh '''
                        echo "$HUB_TOKEN" | docker login --username "$HUB_USER" --password-stdin
                        docker pull "$IMAGE:$TAG"
                        docker tag "$IMAGE:$TAG" "$IMAGE:production"
                        docker push "$IMAGE:production"
                        curl --fail --silent --show-error -X POST -d "" "$HOOK"
                    '''
                }
            }
            post { always { sh 'docker logout' } }
        }

        stage('Verification') {
            steps { sh 'bash infra/verify.sh "$AZURE_WEBAPP_URL" "${TAG##*-}"' }
        }
    }

    post {
        success { echo "Deployed ${env.TAG} to ${env.AZURE_WEBAPP_URL}" }
        failure { echo 'Pipeline failed. Open the first red stage to see its log. Later stages did not run.' }
    }
}
