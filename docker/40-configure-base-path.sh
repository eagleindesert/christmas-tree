#!/bin/sh
set -eu

# APP_BASE_PATH 정규화 (기본값: /christmas-tree)
RAW_PATH="${APP_BASE_PATH:-/christmas-tree}"

# 공백 제거 및 중복 슬래시 축약
CLEAN_PATH="$(printf '%s' "$RAW_PATH" | tr -d ' \t\r\n' | sed -E 's#/+#/#g')"

# 빈 값이거나 "/" 인 경우 루트("/")로 처리
if [ -z "$CLEAN_PATH" ] || [ "$CLEAN_PATH" = "/" ]; then
  BASE_PATH="/"
  BASE_HREF="/"
else
  case "$CLEAN_PATH" in
    /*) ;;
    *) CLEAN_PATH="/$CLEAN_PATH" ;;
  esac
  BASE_PATH="${CLEAN_PATH%/}"
  if [ -z "$BASE_PATH" ] || [ "$BASE_PATH" = "/" ]; then
    BASE_PATH="/"
    BASE_HREF="/"
  else
    BASE_HREF="${BASE_PATH}/"
  fi
fi

# 1. index.html 에 동적 <base href="..."> 주입
TEMPLATE_HTML="/etc/nginx/app/index.html.template"
TARGET_HTML="/usr/share/nginx/html/index.html"

if [ -f "$TEMPLATE_HTML" ]; then
  ESCAPED_HREF="$(printf '%s' "$BASE_HREF" | sed 's/[&|\\]/\\&/g')"
  sed "s|<!-- __APP_BASE_TAG__ -->|<base href=\"${ESCAPED_HREF}\" />|g" "$TEMPLATE_HTML" > "$TARGET_HTML"
fi

# 2. Nginx 서버 설정 동적 생성
# - 운영 표준: 호스트 Nginx가 접두 경로(예: /christmas-tree)를 제거한 뒤 컨테이너의 / 로 전달
# - 직접 접근/로컬 호환: 컨테이너로 직접 ${BASE_PATH}/ 요청이 들어와도 동일하게 동작
SUBPATH_LOCATIONS=""
if [ "$BASE_PATH" != "/" ]; then
  # 정규식 메타문자(. 등)를 이스케이프하여 안전한 rewrite 패턴 생성
  ESCAPED_REGEX_PATH="$(printf '%s' "$BASE_PATH" | sed 's/[].^$*+?(){}|[\\]/\\&/g')"
  SUBPATH_LOCATIONS="$(cat <<EOF

    # 직접 접근 및 <base href="${BASE_HREF}"> 호환을 위한 서브패스 라우팅
    location = ${BASE_PATH} {
        absolute_redirect off;
        return 301 ${BASE_HREF};
    }

    location ^~ ${BASE_HREF} {
        rewrite ^${ESCAPED_REGEX_PATH}/(.*)\$ /\$1 break;
        try_files \$uri \$uri/ /index.html;
    }
EOF
)"
fi

cat > /etc/nginx/conf.d/default.conf <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name _;

    server_tokens off;
    root /usr/share/nginx/html;
    index index.html;

    # 보안 응답 헤더
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # 정적 리소스 압축
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;

    # 헬스체크
    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }
${SUBPATH_LOCATIONS}
    # 오디오 사운드트랙 정적 서빙 (gzip 비활성화로 Range 요청/스트리밍 안정화)
    location ^~ /audio/ {
        gzip off;
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        try_files \$uri =404;
    }

    # Vite 해시 정적 에셋 장기 캐싱
    location ^~ /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        try_files \$uri =404;
    }

    # index.html 은 캐시 금지 (런타임 APP_BASE_PATH 변경 및 신규 배포 즉시 반영)
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }

    # 호스트 Nginx가 접두 경로를 제거하고 / 로 전달하는 요청 처리 (SPA 폴백 포함)
    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

echo "[christmas-tree] Configured Nginx with APP_BASE_PATH=${BASE_PATH} (base href=${BASE_HREF})"
