#!/bin/sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

deploy_host=${CLOUDHERON_DEPLOY_HOST:-yeziyun}
deploy_remote=${CLOUDHERON_PUSH_REMOTE:-origin}
deploy_branch=${CLOUDHERON_DEPLOY_BRANCH:-main}

configure_push_proxy() {
  if [ -n "${HTTPS_PROXY:-${https_proxy:-}}" ] || ! command -v scutil >/dev/null 2>&1; then
    return
  fi

  mac_proxy_config=$(scutil --proxy)
  mac_proxy_enabled=$(printf '%s\n' "$mac_proxy_config" | awk '$1 == "HTTPSEnable" { print $3; exit }')
  mac_proxy_host=$(printf '%s\n' "$mac_proxy_config" | awk '$1 == "HTTPSProxy" { print $3; exit }')
  mac_proxy_port=$(printf '%s\n' "$mac_proxy_config" | awk '$1 == "HTTPSPort" { print $3; exit }')
  if [ "$mac_proxy_enabled" = 1 ] && [ -n "$mac_proxy_host" ] && [ -n "$mac_proxy_port" ]; then
    HTTPS_PROXY="http://$mac_proxy_host:$mac_proxy_port"
    export HTTPS_PROXY
    printf '使用 macOS 系统 HTTPS 代理：%s\n' "$HTTPS_PROXY"
  fi
}

sync_remote() {
  ssh -o BatchMode=yes -o ConnectTimeout=15 "$deploy_host" /root/CloudHeron/sync.sh
}

case ${1:-} in
  '')
    current_branch=$(git branch --show-current)
    if [ "$current_branch" != "$deploy_branch" ]; then
      printf >&2 '当前分支是 %s，部署分支要求 %s。\n' "${current_branch:-detached HEAD}" "$deploy_branch"
      exit 2
    fi
    configure_push_proxy
    git push "$deploy_remote" "$deploy_branch:$deploy_branch"
    sync_remote
    ;;
  --sync-only)
    if [ "$#" -ne 1 ]; then
      printf >&2 '用法：deploy/push-and-sync.sh [--sync-only]\n'
      exit 2
    fi
    sync_remote
    ;;
  *)
    printf >&2 '用法：deploy/push-and-sync.sh [--sync-only]\n'
    exit 2
    ;;
esac
