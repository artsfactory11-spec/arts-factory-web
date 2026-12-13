# Arts Factory Web (`arts-factory-web`) — Agent Working Guidelines

이 파일은 어느 PC에서 Antigravity를 열더라도 프로젝트의 핵심 규칙, 아키텍처, 진행 맥락을 즉시 이해할 수 있도록 유지하는 마스터 지침서입니다.

## 1. 기술 스택 및 현재 운영 구조
- **Framework**: Next.js `16.1.1` (App Router), React `19.2.3`, TypeScript, Tailwind CSS v4
- **Database**: MongoDB Atlas M0 (Mongoose `9.0.2`, 무료 티어 512MB — 텍스트 데이터 중심)
- **Auth**: NextAuth `4.24.13`
- **Hosting**: Vercel (`arts-factory-web-kdfq.vercel.app`, GitHub `origin/main` 자동 배포)
- **Storage (하이브리드형 A안 전환 완료 — 2026-12-13)**:
  - 사무실 24시간 PC WSL2 Ubuntu Docker **MinIO**(`cgr.dev/chainguard/minio`) + **Cloudflare Tunnel** + **Cloudflare CDN 캐싱** (`https://img.artsfactory.co.kr/artsfactory/...`)
  - 업로드·삭제: Next.js 서버 Presigned URL API(`/api/storage/presign`, `/api/storage/delete`, `@aws-sdk/client-s3`)
  - 자동 백업: 매일 03:30 KST `E:\artsfactory-minio-backup` 증분 동기화
  - 기존 Firebase Storage 2,243개 이미지 전량 이관 및 `firebase` 패키지 제거 완료 (MongoDB 호환성을 위해 `Artwork.firebase_image_url`, `firebase_storage_path` 필드명만 유지)

## 2. 절대 준수 규칙 (Standing Rules)
1. **`.env.local` 및 MongoDB 비밀번호 임의 수정 금지**: 사용자가 명시적으로 요청하지 않는 한 `.env.local`을 수정하거나 DB 비밀번호를 변경하지 않는다.
2. **Gemini API 비활성화 유지**: 기존 사용자 지침에 따라 Gemini API 기능은 비활성화 상태를 유지한다.
3. **Windows 빌드 & 타입 검증 명령 규칙**:
   - Next.js 빌드는 반드시 **`npx next build --webpack`**을 사용한다 (`npm run build` / Turbopack 사용 금지).
   - `npx tsc --noEmit`은 반드시 `next build`가 **종료된 뒤 단독 실행**한다 (동시 실행 시 `.next/types` 충돌 발생).
4. **이미지 최적화 설정 (`next.config.ts`)**:
   - 업로드 시 이미 브라우저에서 `uploadImageAsWebP`로 WebP 경량 압축(최대 1600~1920px, `quality 0.82`)하여 저장하므로 `images.unoptimized: true`를 유지한다.
5. **아트물류 공개 UI 카피 규칙**:
   - 온라인 비대면 계산기(`/logistics/calculator`) 및 간편 상담(`/logistics`) 화면에는 오해 소지가 있는 **`공식`**, **`정식`**, **`확정`**, **`(자체 보유)`** 문구를 사용하지 않는다 (`예상`, `상세`, `제출용`, `1톤 미술품 전용 탑차` 사용).
   - `지방 정기 혼적 셔틀`은 **작품 1점 소량부터 이용 가능** 문구를 유지한다.
6. **커뮤니케이션**: 간결한 한국어로 응답하고, 코드 파일 참조 시 클릭 가능한 마크다운 링크를 사용한다.

## 3. 핵심 구현 완료 현황 (2026-12-11 기준)
- **아트물류 v2 전면 개편 완료**:
  - 상담 우선(Consultation-First) `/logistics` + 별도 자동 견적 계산기 `/logistics/calculator`
  - 고객·관리자 전 구간 **2버튼 사진 첨부**(`[사진 촬영]` 후면 카메라 직행 + `[파일 선택]` 다중 선택, WebP 자동 압축, 카카오톡 인앱 브라우저 WebWorker 폴백)
  - 계산기 작품별 선택 사진 첨부(`ArtworkItem.photos`) 및 관리자 명세표·현장 작업지시서 연동
  - 관리자 5탭 콘솔(견적·상담·배차 / 현장 실사 견적표 / 배차 캘린더 / 원가정산·1억 적립 / 단가표·고정비·협력용차)
  - 관리자 전담 상담 전화번호 동적 설정(`LogisticsConfig.consultPhone`, 미입력 시 `Settings.phone` 폴백)
  - 관리자 아트물류 전체 금액 입력 필드(54개) 실시간 천단위 콤마(`CurrencyInput`) 적용
  - 관리자 견적 상세 상단 고객 정보·첨부 사진 통합 배치 + 라이트박스 확대 보기
  - 사진·견적 삭제 시 DB 및 스토리지 파일 동시 정리 연동

## 4. 완료된 인프라 이관 이력 (2026-12-13)
- Firebase Storage → 사무실 24시간 PC **MinIO + Cloudflare Tunnel**(`img.artsfactory.co.kr`) 전환 및 2,243개 전체 이미지 이관, MongoDB URL 치환, `firebase` 패키지 제거 완료. 상세 구조는 [docs/SERVER_MIGRATION_HANDOFF.md](docs/SERVER_MIGRATION_HANDOFF.md) 참조.
