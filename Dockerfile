FROM node:24-bookworm-slim
ARG ORCA_RELEASE=v1.4.324
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash ca-certificates curl git gh gosu openssh-client procps python3 ripgrep tini \
    && rm -rf /var/lib/apt/lists/*
RUN set -eu; cd /tmp; \
    case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) exit 1 ;; esac; \
    base="https://github.com/stablyai/orca/releases/download/$ORCA_RELEASE"; \
    file="orca-server-linux-$arch.tar.gz"; \
    curl -fsSL --retry 3 "$base/$file" -o "$file"; \
    curl -fsSL --retry 3 "$base/orca-server-sha256sums.txt" -o checksums; \
    awk -v file="$file" '$2==file || $2=="*"file || $2=="./"file {print $1 "  " file}' checksums | sha256sum -c -; \
    mkdir /opt/orca-server; tar -xzf "$file" -C /opt/orca-server --strip-components=1; \
    test -x /opt/orca-server/bin/orca-ide; rm "$file" checksums
RUN npm install -g --no-audit --no-fund @anthropic-ai/claude-code @openai/codex \
    && claude --version && codex --version && npm cache clean --force
ENV HOME=/data/home PATH=/data/home/.local/bin:/opt/orca-server/bin:$PATH
RUN usermod -d /data/home node && mkdir -p /data
COPY start.sh /usr/local/bin/pilot
RUN chmod 755 /usr/local/bin/pilot
WORKDIR /data
ENTRYPOINT ["/usr/bin/tini","--","/usr/local/bin/pilot"]
CMD ["serve"]
