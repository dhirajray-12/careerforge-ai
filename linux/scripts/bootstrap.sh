#!/usr/bin/env bash
set -euo pipefail
umask 022

[[ $EUID == 0 ]] || { echo "Run bootstrap.sh as root on Ubuntu." >&2; exit 1; }
linux=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
root=/var/www/careerforge-ai
node_version=${NODE_VERSION:-24.23.0}
[[ $node_version =~ ^24\.[0-9]+\.[0-9]+$ ]] || { echo "Use a Node.js 24 release." >&2; exit 2; }
case $(uname -m) in
  x86_64) platform="linux-x64" ;;
  aarch64) platform="linux-arm64" ;;
  *) echo "Unsupported CPU architecture." >&2; exit 1 ;;
esac

apt-get update
apt-get install -y --no-install-recommends nginx redis-server certbot curl ca-certificates \
  git rsync openssl logrotate xz-utils age util-linux

if ! id careerforge >/dev/null 2>&1; then
  useradd --system --user-group --create-home --home-dir "$root" --shell /bin/bash careerforge
fi
install -d -m 0755 -o careerforge -g careerforge "$root" "$root/releases" "$root/shared" "$root/shared/assets"
install -d -m 0700 -o careerforge -g careerforge "$root/shared/logs" "$root/shared/pm2" "$root/backups"
install -d -m 0755 "$root/shared/acme"

temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT
if [[ ! -e "$root/shared/.env" ]]; then
  (
    umask 077
    sed '/^JWT_\(ACCESS\|REFRESH\)_SECRET=/d' "$linux/shared/.env.example"
    printf 'JWT_ACCESS_SECRET=%s\nJWT_REFRESH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)"
  ) > "$temporary/environment"
  install -m 0600 -o careerforge -g careerforge "$temporary/environment" "$root/shared/.env"
fi

archive="node-v$node_version-$platform.tar.xz"
origin="https://nodejs.org/dist/v$node_version"
if [[ ! -x "/opt/node-v$node_version-$platform/bin/node" ]]; then
  curl --fail --silent --show-error --location --proto '=https' "$origin/$archive" -o "$temporary/$archive"
  curl --fail --silent --show-error --location --proto '=https' "$origin/SHASUMS256.txt" -o "$temporary/SHASUMS256.txt"
  (cd "$temporary" && awk -v name="$archive" '$2 == name {print}' SHASUMS256.txt | sha256sum --check --strict -)
  tar -xJf "$temporary/$archive" -C /opt
fi
for command in node npm npx; do
  ln -sfn "/opt/node-v$node_version-$platform/bin/$command" "/usr/local/bin/$command"
done
export PATH="/usr/local/bin:$PATH"
npm --prefix /usr/local install --global --ignore-scripts pm2@7.1.4
install -m 0644 "$linux/systemd/careerforge-pm2.service" /etc/systemd/system/careerforge-pm2.service
install -m 0644 "$linux/logrotate/careerforge" /etc/logrotate.d/careerforge
systemctl daemon-reload
systemctl enable --now nginx redis-server
echo "Installed the host services. Configure $root/shared/.env before deploying."
