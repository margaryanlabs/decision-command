#!/usr/bin/env bash
set -euo pipefail
set +x
cd "$(dirname "$0")"
[[ $EUID == 0 && -t 0 && $(hostname -s) == margaryan-core-01 ]]
if ! command -v cloudflared >/dev/null; then
  tmp=$(mktemp)
  trap 'rm -f -- "$tmp"' EXIT
  curl --proto '=https' --proto-redir '=https' -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o "$tmp"
  key=/usr/share/keyrings/veto-cloudflare.gpg
  [[ ! -L $key ]]
  if [[ -e $key ]]; then cmp -s "$tmp" "$key"; else install -m 0644 "$tmp" "$key"; fi
  printf "%s\n" "deb [signed-by=/usr/share/keyrings/veto-cloudflare.gpg] https://pkg.cloudflare.com/cloudflared any main" > "$tmp"
  source=/etc/apt/sources.list.d/veto-cloudflared.list
  [[ ! -L $source ]]
  if [[ -e $source ]]; then cmp -s "$tmp" "$source"; else install -m 0644 "$tmp" "$source"; fi
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends cloudflared
fi
[[ -x /usr/bin/cloudflared ]]
/usr/bin/cloudflared tunnel run --help | grep -F -- '--token-file' >/dev/null
unit=veto-quant-tunnel.service
if [[ -e /etc/systemd/system/$unit ]]; then
  cmp -s "$unit" "/etc/systemd/system/$unit"
fi
python3 connect.py
install -m 0644 "$unit" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now "$unit"
curl -fsS --retry 10 --retry-delay 3 --retry-all-errors --max-time 4 http://127.0.0.1:20243/ready >/dev/null
echo 'VETO connector ready'
