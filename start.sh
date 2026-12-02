#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose-deployment.yaml"
ENV_FILE="${SCRIPT_DIR}/.env"

# .env 에서 비민감 표시용 설정만 안전하게 읽기 (실행/평가 없음)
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
        # 따옴표로 감싸지지 않은 경우 인라인 주석 제거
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

cd "${SCRIPT_DIR}"

if [[ $# -gt 1 ]]; then
  echo "사용법: $0 [이미지_버전]" >&2
  exit 1
fi

if [[ $# -eq 1 ]]; then
  TARGET_VERSION="$1"
  echo "[start] 지정 버전(${TARGET_VERSION}) 이미지를 Pull 후 컨테이너를 시작합니다..."
  IMAGE_TAG="${TARGET_VERSION}" docker compose -f "${COMPOSE_FILE}" pull
  IMAGE_TAG="${TARGET_VERSION}" docker compose -f "${COMPOSE_FILE}" up -d
else
  docker compose -f "${COMPOSE_FILE}" up -d
fi

HOST_PORT="$(read_env_var HOST_PORT 8082)"
APP_BASE_PATH="$(read_env_var APP_BASE_PATH /christmas-tree)"
PUBLIC_BASE_URL="$(read_env_var PUBLIC_BASE_URL "")"
NORMALIZED_PATH="$(normalize_base_path "${APP_BASE_PATH}")"
LOCAL_URL="http://127.0.0.1:${HOST_PORT}/"

if [[ -n "${PUBLIC_BASE_URL}" ]]; then
  PUBLIC_URL="${PUBLIC_BASE_URL%/}${NORMALIZED_PATH}"
  echo "애플리케이션 접속 주소: ${PUBLIC_URL} (로컬: ${LOCAL_URL})"
else
  echo "애플리케이션 접속 주소: ${LOCAL_URL} (호스트 Nginx 엔드포인트: ${NORMALIZED_PATH})"
fi
