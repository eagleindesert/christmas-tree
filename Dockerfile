# syntax=docker/dockerfile:1

# =============================================================================
# Stage 1: Native Build Stage (x86_64 호스트 네이티브 빌드 - QEMU 에뮬레이션 배제)
# =============================================================================
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app

# 의존성 캐시 레이어 최적화
COPY package.json package-lock.json ./
RUN npm ci

# 빌드에 필요한 설정, 정적 에셋 및 소스만 복사 (최종 런타임 이미지에는 포함되지 않음)
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src

# TypeScript 검증 + 애플리케이션 청크 난독화/최소화 적용 정적 빌드
RUN npm run build

# =============================================================================
# Stage 2: Target Runtime Stage (최신 안정화 패치 Nginx Alpine, RUN 없음 = QEMU 불필요)
# =============================================================================
FROM --platform=$TARGETPLATFORM nginx:stable-alpine AS runtime

ENV APP_BASE_PATH=/christmas-tree

# 정적 빌드 산출물만 복사 (원본 소스 코드, 소스맵, node_modules 비노출)
COPY --from=builder /app/dist /usr/share/nginx/html
# 런타임 베이스 경로 동적 주입을 위한 index.html 템플릿 (웹 루트 외부 보관)
COPY --from=builder /app/dist/index.html /etc/nginx/app/index.html.template
# 컨테이너 기동 시 APP_BASE_PATH 환경변수 기반 Nginx 및 <base> 태그 동적 설정
COPY --chmod=755 docker/40-configure-base-path.sh /docker-entrypoint.d/40-configure-base-path.sh

EXPOSE 80
