#!/bin/sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

deploy_host=${CLOUDHERON_DEPLOY_HOST:-yeziyun}
deploy_remote=${CLOUDHERON_PUSH_REMOTE:-origin}
deploy_branch=${CLOUDHERON_DEPLOY_BRANCH:-main}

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
