# Jenkins controller with the tools that the pipeline calls: Node.js, Docker CLI and Azure CLI.
FROM docker:cli AS docker
FROM node:26-bookworm-slim AS node

FROM jenkins/jenkins:lts-jdk21
USER root

RUN apt-get update \
  && apt-get install -y --no-install-recommends libatomic1 python3-venv \
  && rm -rf /var/lib/apt/lists/* \
  && python3 -m venv /opt/azure-cli \
  && /opt/azure-cli/bin/pip install --no-cache-dir azure-cli \
  && ln -s /opt/azure-cli/bin/az /usr/local/bin/az

COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

USER jenkins
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

COPY casc.yaml /usr/share/jenkins/casc.yaml
ENV CASC_JENKINS_CONFIG=/usr/share/jenkins/casc.yaml \
    JAVA_OPTS="-Djenkins.install.runSetupWizard=false -Xmx768m"
