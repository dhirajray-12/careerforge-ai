#!/usr/bin/env bash
set -euo pipefail
umask 022

[[ $EUID == 0 && $# -ge 1 && $# -le 2 ]] || {
  echo "Usage as root: configure-nginx.sh DOMAIN [ACME_EMAIL]" >&2
  exit 2
}
domain=${1,,}
[[ ${#domain} -le 253 && $domain =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]] || {
  echo "Expected a fully qualified DNS hostname." >&2
  exit 2
}
root=/var/www/careerforge-ai
linux=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
site=/etc/nginx/sites-available/careerforge.conf
enabled=/etc/nginx/sites-enabled/careerforge.conf
proxy=/etc/nginx/snippets/careerforge-proxy.conf
temp=$(mktemp -d)
site_applied=false
proxy_changed=false
trap '
  if [[ $proxy_changed == true && $site_applied == false ]]; then
    if [[ -f "$temp/previous-proxy.conf" ]]; then
      install -m 0644 "$temp/previous-proxy.conf" "$proxy"
    else
      rm -f -- "$proxy"
    fi
  fi
  rm -rf -- "$temp"
' EXIT
if [[ -e $enabled || -L $enabled ]]; then
  [[ -L $enabled && $(readlink -- "$enabled") == "$site" ]] || {
    echo "$enabled is owned by another configuration." >&2
    exit 1
  }
fi

install -d -m 0755 "$root/shared/acme" /etc/nginx/snippets
if [[ -f $proxy ]]; then cp -- "$proxy" "$temp/previous-proxy.conf"; fi
proxy_changed=true
install -m 0644 "$linux/nginx/proxy.conf" "$proxy"
apply_site() {
  local candidate=$1
  if [[ -f $site ]]; then cp -- "$site" "$temp/previous.conf"; fi
  install -m 0644 "$candidate" "$site"
  if [[ ! -L $enabled ]]; then ln -s -- "$site" "$enabled"; fi
  if nginx -t && systemctl reload nginx; then
    rm -f -- "$temp/previous.conf"
    return
  fi
  if [[ -f "$temp/previous.conf" ]]; then
    install -m 0644 "$temp/previous.conf" "$site"
  else
    rm -f -- "$enabled" "$site"
  fi
  return 1
}

if [[ ! -s /etc/letsencrypt/live/$domain/fullchain.pem ]]; then
  [[ ${2:-} == *@* ]] || { echo "Supply an ACME email for initial issuance." >&2; exit 2; }
  if [[ -f $site ]]; then
    echo "An active site already exists. Provision the certificate separately before replacing it." >&2
    exit 1
  fi
  cat > "$temp/http.conf" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $domain;
    location ^~ /.well-known/acme-challenge/ {
        root $root/shared/acme;
        try_files \$uri =404;
    }
    location / { return 404; }
}
EOF
  apply_site "$temp/http.conf"
  if ! certbot certonly --webroot --webroot-path "$root/shared/acme" \
    --domain "$domain" --agree-tos --non-interactive --email "$2"; then
    rm -f -- "$enabled" "$site"
    nginx -t && systemctl reload nginx
    exit 1
  fi
fi

sed -e "s|__DOMAIN__|$domain|g" -e "s|__ROOT__|$root|g" -e "s|__PROXY__|$proxy|g" \
  "$linux/nginx/careerforge.conf.template" > "$temp/https.conf"
apply_site "$temp/https.conf"
site_applied=true
install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
install -m 0755 "$linux/scripts/reload-tls.sh" /etc/letsencrypt/renewal-hooks/deploy/careerforge-nginx
