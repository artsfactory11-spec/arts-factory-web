# 사무실 24시간 PC 자체 이미지 서버 구축 인계서 (하이브리드형 A안)

> **작성일**: 2026-12-11  
> **작성 목적**: 개발 PC에서 진행하던 작업을 **사무실 24시간 운영 PC의 Antigravity**로 그대로 인계하여, 처음부터 다시 설명하지 않고 곧바로 자체 이미지 서버 구축 및 Firebase Storage 탈출을 완료하기 위한 실행 가이드입니다.

---

## 1. 배경 및 확정된 아키텍처 (하이브리드형 A안)

### 1-1. 전환 배경
- 2026-12-10 기준 Firebase Storage(`artfactory-482402.firebasestorage.app`)가 Google Cloud Blaze 결제 계정 정지/미결제 문제로 **`HTTP 402 Payment Required`**를 반환하며 `/gallery` 전체 작품 이미지가 차단되는 장애를 겪음.
- 작품 원화 사진, 프로필, 매거진, 아트물류 현장·작품 사진 등이 계속 누적됨에 따라 **외부 클라우드 스토리지 트래픽 과금 및 결제 종속성에서 완전히 벗어나는 것**이 목표.

### 1-2. 확정 아키텍처: 하이브리드형 (A안)
| 역할 | 사용 인프라 | 비용 | 선정 이유 |
| :--- | :--- | :---: | :--- |
| **웹 호스팅 (Next.js)** | **Vercel Hobby** (기존 유지) | 0원 | 사무실 PC 재부팅·정전 시에도 웹사이트·로그인·물류 상담 접수 정상 유지 |
| **데이터베이스 (텍스트)** | **MongoDB Atlas M0** (기존 유지) | 0원 (512MB) | 결제 카드 미등록 시 과금 불가. 텍스트 데이터만 저장하면 수만 건 충분 |
| **이미지·파일 저장소** | **사무실 24시간 PC (Docker MinIO)** | 0원 | 하드디스크 용량 자유, 트래픽 요금 0원, S3 표준 API 지원 |
| **외부 HTTPS 연결 & CDN** | **Cloudflare Tunnel + Cloudflare 캐싱** | 0원 (도메인 연 1~2만 원) | 공유기 포트포워딩·고정 IP 불필요, 무료 SSL, 엣지 캐싱으로 사무실 인터넷 부하 최소화 |

```text
[방문자 브라우저]
   ├─ 웹 화면 / API / DB 조회 ──▶ Vercel (Next.js) ──▶ MongoDB Atlas M0 (무료)
   ├─ 이미지 조회 (GET) ───────▶ Cloudflare CDN (https://img.<도메인>) ──▶ Cloudflare Tunnel ──▶ 사무실 PC MinIO (9000)
   └─ 이미지 업로드 (PUT) ─────▶ Vercel API (Presigned URL 발급) ──▶ 브라우저가 MinIO로 WebP 직접 업로드
```

---

## 2. 서버 PC에서 작업 시작 전 확인 체크리스트

사무실 서버 PC에서 Antigravity를 열면 **가장 먼저 아래 5가지를 사용자에게 확인(또는 로컬 명령으로 점검)**하고 구축을 시작합니다.

1. **서버 PC 환경 확인**: OS (Windows 10/11 vs Ubuntu Linux), RAM, 여유 디스크 용량(이미지 저장 경로 드라이브 확인)
2. **인터넷 업로드 속도 확인**: 대칭형 광랜(업로드 100Mbps+) 여부 확인
3. **보유 도메인 확인**: Cloudflare DNS에 연결할 도메인 (예: `artsfactory.kr` → 이미지 서브도메인 `img.artsfactory.kr`)
4. **기존 Firebase Storage 파일 확보 경로**:
   - 방법 1: Firebase Blaze 결제 계정을 임시로 1회 활성화해 `artfactory-482402.firebasestorage.app` 버킷의 전체 파일을 일괄 다운로드(`gsutil` 또는 Node 스크립트)한 뒤 MinIO로 복사
   - 방법 2: 사무실 PC나 외장하드에 기존 작품 원본 폴더가 있다면 그것으로 재업로드
5. **`.env.local` 복사 확인**: 개발 PC의 `.env.local`이 서버 PC 프로젝트 루트에 복사되어 있는지 확인

---

## 3. 단계별 구축 실행 플랜 (5단계)

### Phase 1. 사무실 PC 24시간 무중단 기본 세팅
- **전원 설정**: 절전 모드 / 디스플레이 외 시스템 대기 모드 `안 함`
- **BIOS 설정(사용자 안내)**: `AC Power Recovery` (정전 복구 시 자동 전원 켜짐) 활성화
- **Docker 설치**: Windows라면 Docker Desktop(WSL2 백엔드) 설치 및 부팅 시 자동 실행 활성화, Linux라면 Docker Engine + `docker compose` 설치

### Phase 2. MinIO 이미지 서버 구축 (Docker Compose)
- 프로젝트 내 또는 서버 전용 폴더(예: `C:\artsfactory-server\` 또는 `/srv/artsfactory-storage/`)에 `docker-compose.yml` 작성
- 구성 요소:
  - `minio/minio` 컨테이너 (`restart: always`)
  - 데이터 볼륨을 넉넉한 드라이브(예: `D:\artsfactory-minio-data` 또는 `F:\minio-data`)에 영구 마운트
  - 포트: API `127.0.0.1:9000` (외부 직접 노출 차단, Tunnel 전용), 관리 콘솔 `127.0.0.1:9001`
- 버킷 & 정책 설정:
  - 버킷명: `artsfactory`
  - **공개 읽기(Anonymous Download / `s3:GetObject`)**만 허용, 쓰기/삭제는 **전용 Access Key / Secret Key** 보유 서버(Vercel API)만 허용
  - 허용 폴더 구조(기존과 동일하게 유지):
    `artworks/`, `magazine/`, `profiles/`, `notices/`, `signatures/`, `avatars/`, `logistics/`
  - **CORS 설정**: `https://arts-factory-web-kdfq.vercel.app`, 운영 도메인, `http://localhost:3000`에서 브라우저 `PUT` (Presigned URL 업로드) 허용

### Phase 3. Cloudflare Tunnel (`cloudflared`) + CDN 캐싱 연결
- Cloudflare Zero Trust(무료)에서 Tunnel 생성 → 서버 PC에 `cloudflared`를 **Windows 서비스(또는 systemd)**로 등록하여 부팅 시 자동 실행
- Public Hostname 연결:
  - `https://img.<도메인>` → `http://localhost:9000`
- **Cloudflare Cache Rule 설정 (핵심!)**:
  - `img.<도메인>/artsfactory/*` 경로에 `Cache Everything` + `Edge Cache TTL: 1 month ~ 1 year` 적용
  - 업로드 시 `Cache-Control: public, max-age=31536000, immutable` 헤더를 부여하므로 재방문 트래픽은 Cloudflare가 100% 처리 (사무실 회선 부담 거의 0)

### Phase 4. Next.js 코드 전환 (Firebase Storage → MinIO S3 API)

#### 4-1. 권장 업로드·삭제 보안 아키텍처 (Presigned URL 방식)
- Vercel Serverless Function의 요청 본문 제한(4.5MB)과 대역폭 소비를 피하기 위해 **`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`** 사용:
  1. **`POST /api/storage/presign`**: 폴더 화이트리스트(`ALLOWED_FOLDERS`), 파일 MIME(`image/webp` 등), 크기 검증 후 **5분 유효 S3 Presigned `PUT` URL**과 최종 공개 URL(`https://img.<도메인>/artsfactory/...`) 반환.
     - 공개 접수 허용 폴더(`logistics`, `signatures`)는 레이트리밋 적용, 관리자/파트너 전용 폴더(`artworks`, `magazine`, `notices`, `profiles`, `avatars`)는 NextAuth 세션 검증 적용!
  2. **브라우저(`src/lib/upload.ts`)**: 기존처럼 `browser-image-compression`으로 WebP 경량 압축 → Presigned URL로 MinIO에 직접 `PUT` 업로드 (`Content-Type: image/webp`, `Cache-Control: public, max-age=31536000, immutable`).
  3. **`POST /api/storage/delete`**: NextAuth 권한 검증(또는 본인 업로드 정리) 후 서버에서 MinIO `DeleteObjectCommand` 실행.
- **Vercel & `.env.local` 추가 환경변수** (MinIO 키는 `NEXT_PUBLIC_` 절대 금지 — 서버 전용!):
  ```env
  S3_ENDPOINT=https://img.<도메인>
  S3_REGION=us-east-1
  S3_BUCKET=artsfactory
  S3_ACCESS_KEY_ID=<MinIO 전용 키>
  S3_SECRET_ACCESS_KEY=<MinIO 전용 시크릿>
  NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL=https://img.<도메인>/artsfactory
  ```

#### 4-2. 코드 수정 대상 파일 전수 목록 (사전 스캔 완료)
1. **중앙 업로드·삭제 모듈 (가장 핵심)**:
   - `src/lib/upload.ts`: `uploadImageAsWebP`, `deleteStorageFileByUrl`, `uploadDataUrlAsWebP` 내부 구현만 Firebase SDK → `/api/storage/presign` + `/api/storage/delete`로 교체 (함수 시그니처와 반환 타입 유지 시 이를 호출하는 15개 이상 컴포넌트는 수정 불필요!)
2. **직접 `@/lib/firebase`의 `storage`를 import하는 5개 파일** (반드시 `src/lib/upload.ts` 함수로 통합 교체!):
   - `src/components/admin/views/AdminArtistRegisterView.tsx`
   - `src/components/admin/views/AdminArtworkListView.tsx`
   - `src/components/admin/views/AdminMagazineListView.tsx`
   - `src/components/admin/views/AdminNoticeListView.tsx`
   - `src/components/partner/views/ArtworkListView.tsx`
3. **신규 API Route 2개**:
   - `src/app/api/storage/presign/route.ts`
   - `src/app/api/storage/delete/route.ts`
4. **URL 안전성·설정 점검**:
   - `next.config.ts`: `images.unoptimized: true` 유지 + `remotePatterns`에 `img.<도메인>` 추가
   - `src/lib/auth-guards.ts`: `sanitizeSafeUrl`이 `https://img.<도메인>/...`을 정상 허용하는지 확인
   - `src/lib/firebase.ts`: 전환 및 이관 완료 후 미사용 확인 시 정리 (단, `Artwork.firebase_image_url` DB 필드명은 기존 호환성을 위해 그대로 유지하고 URL 값만 새 도메인으로 교체!)

### Phase 5. 기존 데이터 이관, 자동 백업 & 검증
1. **기존 파일 이관**: Firebase Storage의 모든 폴더(`artworks`, `profiles`, `magazine`, `notices`, `logistics`, `signatures`, `avatars`) → MinIO `artsfactory` 버킷에 동일 상대경로로 업로드
2. **MongoDB URL 일괄 치환 스크립트 (`scripts/migrate-storage-urls.mjs`, dry-run 지원)**:
   - 대상 컬렉션 및 필드:
     - `Artwork`: `firebase_image_url`
     - `User`: `avatar_url`, `signature_url`, `profile_image` (실제 `User.ts` 스키마 필드 재확인)
     - `Magazine`: 썸네일 및 본문 내 이미지 URL
     - `Notice`: 첨부/본문 이미지 URL
     - `LogisticsQuote`: `artworks[].photos[]`, `site_photos[].url`, `contract.signature_storage_url`
   - 치환 전 **반드시 `mongodump` 백업** 생성 후 `--dry-run` 확인 → 실행
3. **자동 백업 스케줄러 구축 (필수)**:
   - 매일 새벽 MinIO 데이터 폴더(`D:\artsfactory-minio-data`)를 외장하드 또는 무료 클라우드(Google Drive / OneDrive / 별도 PC)로 `robocopy /MIR` 또는 `rclone sync` 자동 백업 등록
4. **최종 검증**:
   - `npm run lint` → `npx next build --webpack` → `npx tsc --noEmit`
   - Vercel 환경변수 등록 및 배포 후: `/gallery` 전체 작품 이미지 로드, 관리자 작품 등록/삭제, `/logistics` 사진 촬영·파일 선택 업로드, 삭제 시 MinIO에서 실제 파일 삭제 확인

---

## 4. 사무실 서버 PC에서 바로 시작하는 방법

사무실 서버 PC에 **Git, Node.js(v20+), Docker Desktop, Antigravity**를 설치하고 이 프로젝트를 클론한 뒤, Antigravity 새 대화에 아래처럼 입력하시면 바로 이어서 진행됩니다:

> **"AGENTS.md와 docs/SERVER_MIGRATION_HANDOFF.md를 읽고, 지금 이 사무실 서버 PC 환경(OS·디스크·도커 설치 여부)을 먼저 점검한 뒤 하이브리드형(A안) MinIO + Cloudflare Tunnel 구축을 단계별로 진행해줘."**
