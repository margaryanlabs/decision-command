#!/usr/bin/env bash
set -eu
set +x
date -u
uname -m
nproc
free -h
df -h / /var/lib/docker
timedatectl show -p NTPSynchronized
for u in ssh fail2ban unattended-upgrades apt-daily-upgrade.timer; do echo "$u $(systemctl is-active "$u" || true)"; done
ufw status | head -1
sshd -T | grep -E '^(permitrootlogin|passwordauthentication|pubkeyauthentication|kbdinteractiveauthentication) '
echo "sudo group members with SSH keys:"
getent group sudo | cut -d: -f4 | tr ',' '\n' | while read -r u; do
  [[ -n "$u" ]] || continue
  if [[ -s $(getent passwd "$u" | cut -d: -f6)/.ssh/authorized_keys ]]; then echo "$u"; fi
done
docker ps -a --filter label=com.docker.compose.project=veto-quant-v3 --format '{{.Names}} {{.Status}} {{.Ports}}'
for id in $(docker ps -q --filter label=com.docker.compose.project=veto-quant-v3); do
  docker inspect -f '{{.Name}} restart={{.HostConfig.RestartPolicy.Name}} restarts={{.RestartCount}}' "$id"
done
systemctl list-timers --all --no-pager | grep -Ei 'veto.*backup|backup.*veto' || true
docker exec -i veto-quant-v3-clickhouse-1 sh -ec 'export CLICKHOUSE_PASSWORD; exec clickhouse-client --user "$CLICKHOUSE_USER" --database veto --multiquery' <<'SQL'
SELECT kind, min(end_ms),max(end_ms), uniqExact(end_ms),countIf(written_ms>end_ms+300000) AS late FROM quant_shadow GROUP BY kind;
WITH toInt64(toUnixTimestamp(toDateTime('2027-01-10 00:00:00','UTC')))*1000 AS candidate
SELECT candidate-176*3600000 AS warmup_start_ms, uniqExact(end_ms) AS received_of_176, countIf(written_ms>end_ms+300000) AS beyond_deadline
FROM quant_shadow WHERE kind='HOUR' AND end_ms>=candidate-176*3600000 AND end_ms<candidate AND written_ms<candidate;
SQL
