# 3D Interactive Christmas Tree (React + Three.js WebGL)

모바일 Chrome 브라우저 환경에 최적화된 **터치 인터랙티브 3D 입체·파티클 크리스마스 트리** 웹 애플리케이션입니다.

## 주요 기능

- **하이브리드 3D 입체 & GPU 파티클 트리**
  - 조각된 6단 전나무 가지(입체 메쉬)와 약 7,000개의 커스텀 GLSL 셰이더 파티클(전구·나선형 스타더스트 리본·눈송이) 결합
  - **입체+파티클** 모드와 **순수 홀로그램 파티클** 모드 실시간 전환 지원
- **모바일 Chrome 멀티터치 최적화**
  - **한 손가락 드래그**: 부드러운 관성(Damping) 기반 360° 회전
  - **두 손가락 핀치 & 이동**: 부드러운 확대·축소 및 시점 상하 이동
  - **터치 인터랙션**: 상단 별 탭 시 트리 전체로 퍼지는 황금빛 스타더스트 파동, 오너먼트·선물 상자 탭 시 3D 스파클 폭죽 및 바운스 애니메이션 + 햅틱 피드백
  - `100dvh`, `viewport-fit=cover`, `env(safe-area-inset-*)`, `touch-action: none` 적용으로 모바일 주소창 변화 및 스크롤 간섭 방지
- **4가지 조명 테마 & 오르골 사운드**
  - 클래식 골드 / 오로라 나이트 / 로즈 스노우 / 멀티 페스티벌 테마 부드러운 색상 전환
  - 외부 오디오 파일 없이 Web Audio API로 합성한 은은한 크리스마스 오르골 멜로디 및 터치 차임벨

## 로컬 개발 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (--host 0.0.0.0 설정으로 동일 Wi-Fi 스마트폰 모바일 Chrome에서 접속 가능)
npm run dev

# 프로덕션 빌드(애플리케이션 청크 난독화·최소화 적용) 및 미리보기
npm run build
npm run preview
```

## 환경변수(`.env`) 동기화

저장소 루트에서 `uv`를 사용해 `.env.example` 양식에 맞춰 `.env`를 생성하거나 동기화합니다.

```bash
uv run scripts/sync_env.py
```

### `scripts/sync_env.py` 동작 방식

- **저장소 루트 고정**: 어느 디렉토리에서 실행하더라도 기본적으로 저장소 루트의 `.env.example`과 `.env`를 대상으로 동작합니다.
- **신규 생성 및 양식 반영**: `.env`가 없으면 `.env.example`을 기반으로 생성하며, 기존 `.env`가 있으면 주석·구분선·빈 줄·키 순서를 `.env.example` 양식에 맞춰 갱신합니다.
- **기존 값 보존**: 일반 값, 빈 값, 따옴표, 멀티라인 값, 설정 줄의 인라인 주석을 그대로 보존하며 누락된 키에만 예시 값을 채웁니다.
- **추가 설정 보존 및 멱등성**: `.env.example`에 없는 기존 키는 연관 주석과 함께 파일 하단 `추가 설정` 구역에 보존되며, 동일 상태에서 재실행해도 중복 구역이나 불필요한 파일 변경이 발생하지 않습니다.
- **오류 처리 및 보안**: 형식 오류·중복 키가 있으면 값을 노출하지 않고 즉시 종료하며 원본을 유지합니다. 파일 교체는 원자적(Atomic)으로 처리하고 권한을 `0600`으로 설정합니다.

## Docker 로컬 빌드 및 실행

Docker Compose 포트 바인딩은 UFW 우회 방지를 위해 항상 `127.0.0.1`에만 개방됩니다(기본 `127.0.0.1:8082`).

```bash
# 로컬 소스 기반 이미지 빌드 및 백그라운드 기동
./scripts/build-start.sh
```

## ARM64 크로스 빌드 및 Docker Hub 푸시

`x86_64` 로컬 환경에서 QEMU 에뮬레이터 없이 네이티브로 정적 번들을 빌드한 뒤 `linux/arm64` 최신 안정화 패치 Nginx(`nginx:stable-alpine`) 이미지로 패키징하여 푸시합니다.

```bash
./scripts/build-push.sh
```

- 실행 시 Docker Hub(`eagleindesert/christmas-tree`)의 기존 버전(태그) 목록을 먼저 조회해 표시한 뒤 푸시할 버전을 입력받습니다.
- 전용 Buildx 빌더(`arm-cross-builder`)는 호스트 재부팅 시 자동 실행되지 않도록 `--restart=no` 정책을 적용하며, 스크립트 종료 시 자동으로 중지됩니다.
- 최종 런타임 이미지에는 원본 소스 코드(`src/`), 소스맵, `node_modules`, `.env`가 포함되지 않으며, 애플리케이션 코드 청크에는 난독화(공식 벤더 라이브러리 제외)가 적용됩니다.

## ARM64 VM 운영 배포

운영 VM에는 아래 **3개 파일**만 단일 디렉토리에 배치하면 즉시 구동됩니다.

- `docker-compose-deployment.yaml`
- `.env` (`.env.example`을 참고해 운영 값 구성)
- `start.sh`

```bash
# .env 의 IMAGE_TAG(기본 latest) 기준으로 실행
./start.sh

# 특정 버전 이미지를 Docker Hub에서 Pull 후 실행
./start.sh v1.0.0

# 또는 CLI로 직접 실행 (start.sh 와 동일하게 동작)
docker compose -f docker-compose-deployment.yaml up -d
```

### 호스트 Nginx 리버스 프록시 예시

컨테이너는 `APP_BASE_PATH`(기본 `/christmas-tree`)를 런타임에 동적으로 반영하며, 호스트 Nginx가 접두 경로를 제거하고 `/`로 전달하는 구조를 기준으로 동작합니다.

```nginx
location = /christmas-tree {
    return 301 /christmas-tree/;
}

location /christmas-tree/ {
    proxy_pass http://127.0.0.1:8082/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
