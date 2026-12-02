#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/docker-compose.yaml"
ENV_FILE="${ROOT_DIR}/.env"

read_env_var() {
  local key="$1"
  local default_val="$2"
  local val=""

  if [[ -n "${!key:-}" ]]; then
    printf '%s' "${!key}"
    return
  fi

  if [[ -f "${ENV_FILE}" ]]; then
    val="$(awk -v k="${key}" '
      /^[[:space:]]*#/ || /^[[:space:]]*$/ { next }
      {
        line = $0
        sub(/^[[:space:]]*export[[:space:]]+/, "", line)
        idx = index(line, "=")
        if (idx == 0) next
        lhs = substr(line, 1, idx - 1)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", lhs)
        if (lhs != k) next
        rhs = substr(line, idx + 1)
        sub(/^[[:space:]]+/, "", rhs)
        if (substr(rhs, 1, 1) == "\"" || substr(rhs, 1, 1) == "\047") {
          q = substr(rhs, 1, 1)
          rhs = substr(rhs, 2)
          qidx = index(rhs, q)
          if (qidx > 0) rhs = substr(rhs, 1, qidx - 1)
        } else {
          sub(/[[:space:]]+#.*$/, "", rhs)
          sub(/[[:space:]]+$/, "", rhs)
        }
        val = rhs
      }
      END { print val }
    ' "${ENV_FILE}")"
  fi

  if [[ -n "${val}" ]]; then
    printf '%s' "${val}"
  else
    printf '%s' "${default_val}"
  fi
}

normalize_base_path() {
  local raw="$1"
  local cleaned
  cleaned="$(printf '%s' "${raw}" | tr -d ' \t\r\n' | sed -E 's#/+#/#g')"
  if [[ -z "${cleaned}" || "${cleaned}" == "/" ]]; then
    printf '/'
    return
  fi
  [[ "${cleaned}" != /* ]] && cleaned="/${cleaned}"
  cleaned="${cleaned%/}"
  if [[ -z "${cleaned}" || "${cleaned}" == "/" ]]; then
    printf '/'
  else
    printf '%s/' "${cleaned}"
  fi
}

cd "${ROOT_DIR}"

docker compose -f "${COMPOSE_FILE}" up -d --build

HOST_PORT="$(read_env_var HOST_PORT 8082)"
LOCAL_APP_BASE_PATH="$(read_env_var LOCAL_APP_BASE_PATH /)"
NORMALIZED_PATH="$(normalize_base_path "${LOCAL_APP_BASE_PATH}")"

echo "애플리케이션 접속 주소: http://127.0.0.1:${HOST_PORT}${NORMALIZED_PATH}"
