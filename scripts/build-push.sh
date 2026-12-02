#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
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

DOCKER_IMAGE="$(read_env_var DOCKER_IMAGE eagleindesert/christmas-tree)"
TARGET_PLATFORM="$(read_env_var TARGET_PLATFORM linux/arm64)"
BUILDER_NAME="$(read_env_var BUILDX_BUILDER_NAME arm-cross-builder)"

if ! command -v docker >/dev/null 2>&1; then
  echo "오류: docker 명령을 찾을 수 없습니다." >&2
  exit 1
fi

# 1. Docker Hub 현재 버전(태그) 목록 조회
echo "Docker Hub(${DOCKER_IMAGE})에 푸시된 버전 목록을 확인하는 중..."
TAGS_URL="https://hub.docker.com/v2/repositories/${DOCKER_IMAGE}/tags?page_size=100&ordering=last_updated"

TMP_RESPONSE="$(mktemp)"
HTTP_CODE="$(curl -sS -o "${TMP_RESPONSE}" -w '%{http_code}' "${TAGS_URL}" || printf '000')"

TAGS=()
if [[ "${HTTP_CODE}" == "200" ]]; then
  while IFS= read -r tag; do
    [[ -n "${tag}" ]] && TAGS+=("${tag}")
  done < <(
    python3 - "${TMP_RESPONSE}" <<'PY'
import json, sys
try:
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    for item in data.get("results", []):
        name = item.get("name")
        if isinstance(name, str) and name:
            print(name)
except Exception:
    pass
PY
  )
fi
rm -f "${TMP_RESPONSE}"

PREV_VERSION="없음"
if [[ ${#TAGS[@]} -eq 0 ]]; then
  if [[ "${HTTP_CODE}" != "200" && "${HTTP_CODE}" != "404" ]]; then
    echo "경고: Docker Hub 조회에 실패했습니다(HTTP ${HTTP_CODE}). 비공개 저장소이거나 네트워크 상태를 확인하세요."
  fi
  echo "현재 Docker Hub(${DOCKER_IMAGE})에 push되어 있는 이미지가 없습니다."
else
  echo "현재 Docker Hub(${DOCKER_IMAGE})에 존재하는 버전 목록 (최신순):"
  for tag in "${TAGS[@]}"; do
    echo "  - ${tag}"
  done
  # latest 를 제외한 가장 최근 태그를 이전 버전으로 우선 선택
  PREV_VERSION="${TAGS[0]}"
  for tag in "${TAGS[@]}"; do
    if [[ "${tag}" != "latest" ]]; then
      PREV_VERSION="${tag}"
      break
    fi
  done
fi

# 2. 빌드 및 푸시할 버전 입력
echo ""
read -r -p "빌드 및 푸시할 버전을 입력하세요 (예: v1.0.0): " NEW_VERSION
NEW_VERSION="$(printf '%s' "${NEW_VERSION}" | tr -d ' \t\r\n')"

if [[ -z "${NEW_VERSION}" ]]; then
  echo "오류: 버전이 입력되지 않아 중단합니다." >&2
  exit 1
fi

if [[ ! "${NEW_VERSION}" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "오류: 유효하지 않은 Docker 태그 형식입니다: ${NEW_VERSION}" >&2
  exit 1
fi

# 3. Buildx 빌더 준비 (재시작 정책 비활성화 + 종료 시 자동 중지)
cleanup_builder() {
  docker buildx stop "${BUILDER_NAME}" >/dev/null 2>&1 || true
}
trap cleanup_builder EXIT

if ! docker buildx inspect "${BUILDER_NAME}" >/dev/null 2>&1; then
  echo "Buildx 빌더(${BUILDER_NAME})를 생성합니다..."
  docker buildx create --name "${BUILDER_NAME}" --driver docker-container >/dev/null
fi

docker buildx inspect "${BUILDER_NAME}" --bootstrap >/dev/null

# 호스트 재부팅 시 Buildx 빌더 컨테이너가 자동 실행되지 않도록 재시작 정책 제한
BUILDER_CONTAINER="buildx_buildkit_${BUILDER_NAME}0"
if docker container inspect "${BUILDER_CONTAINER}" >/dev/null 2>&1; then
  docker update --restart=no "${BUILDER_CONTAINER}" >/dev/null
fi

# 4. 크로스 빌드(네이티브 x86_64 빌드 + ARM64 타겟 패키징) 및 Docker Hub 푸시
BUILD_TAGS=("-t" "${DOCKER_IMAGE}:${NEW_VERSION}")
if [[ "${NEW_VERSION}" != "latest" ]]; then
  BUILD_TAGS+=("-t" "${DOCKER_IMAGE}:latest")
fi

echo ""
echo "[build-push] 이미지 빌드 및 푸시를 시작합니다..."
echo "  - 이미지: ${DOCKER_IMAGE}:${NEW_VERSION}"
echo "  - 타겟 플랫폼: ${TARGET_PLATFORM}"
echo ""

docker buildx build \
  --builder "${BUILDER_NAME}" \
  --platform "${TARGET_PLATFORM}" \
  "${BUILD_TAGS[@]}" \
  --push \
  "${ROOT_DIR}"

echo ""
echo "이전 버전: ${PREV_VERSION} | 현재 푸시된 버전: ${NEW_VERSION}"
