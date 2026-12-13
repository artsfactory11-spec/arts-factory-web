#!/usr/bin/env node
/**
 * Phase 5-1: Firebase Storage -> MinIO(artsfactory) 일괄 이관 스크립트
 *
 * 사용법:
 *   node scripts/migrate-firebase-to-minio.mjs --check          # 결제 잠금 해제(HTTP 200) 여부만 1건 확인
 *   node scripts/migrate-firebase-to-minio.mjs --dry-run        # 이관 대상 건수만 미리 확인
 *   node scripts/migrate-firebase-to-minio.mjs --local          # 사무실 서버 PC에서 MinIO(127.0.0.1:9000)로 고속 이관 (권장)
 *   node scripts/migrate-firebase-to-minio.mjs --local --limit=10  # 10건만 먼저 시험 이관
 *   node scripts/migrate-firebase-to-minio.mjs                  # 외부 S3_ENDPOINT(https://img.artsfactory.co.kr)로 이관
 */

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import {
    S3Client,
    ListObjectsV2Command,
    PutObjectCommand,
} from "@aws-sdk/client-s3";

dotenv.config({ path: ".env.local" });

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const getNumArg = (prefix, fallback) => {
    const found = args.find((a) => a.startsWith(prefix));
    if (!found) return fallback;
    const n = Number(found.slice(prefix.length));
    return Number.isFinite(n) && n > 0 ? n : fallback;
};

const CHECK_ONLY = hasFlag("--check");
const DRY_RUN = hasFlag("--dry-run");
const USE_LOCAL_MINIO = hasFlag("--local");
const CONCURRENCY = getNumArg("--concurrency=", 12);
const MAX_RETRIES = getNumArg("--retries=", 3);
const LIMIT = getNumArg("--limit=", 0);

const FIREBASE_URL_REGEX =
    /https?:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/\s"'<>)]+\/o\/[^\s"'<>)]+/gi;
const CACHE_CONTROL = "public, max-age=31536000, immutable";

function parseFirebaseStorageKey(url) {
    const match = url.match(/\/o\/([^?#]+)/);
    if (!match) return null;
    try {
        const decoded = decodeURIComponent(match[1]).replace(/^\/+/, "");
        if (!decoded || decoded.includes("..")) return null;
        return decoded;
    } catch {
        return null;
    }
}

function inferContentType(key, headerValue) {
    if (headerValue && headerValue.trim() && !headerValue.includes("octet-stream")) {
        return headerValue.split(";")[0].trim();
    }
    const lower = key.toLowerCase();
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".gif")) return "image/gif";
    if (lower.endsWith(".avif")) return "image/avif";
    if (lower.endsWith(".svg")) return "image/svg+xml";
    return "application/octet-stream";
}

function collectFirebaseUrlsFromValue(val, outMap) {
    if (val === null || val === undefined) return;
    if (typeof val === "string") {
        const matches = val.match(FIREBASE_URL_REGEX);
        if (matches) {
            for (const url of matches) {
                const key = parseFirebaseStorageKey(url);
                if (key && !outMap.has(key)) {
                    outMap.set(key, url);
                }
            }
        }
        return;
    }
    if (Array.isArray(val)) {
        for (const item of val) collectFirebaseUrlsFromValue(item, outMap);
        return;
    }
    if (typeof val === "object" && !(val instanceof Date) && val._bsontype !== "ObjectId") {
        for (const v of Object.values(val)) {
            collectFirebaseUrlsFromValue(v, outMap);
        }
    }
}

async function listAllExistingMinioKeys(client, bucket) {
    const existing = new Set();
    let continuationToken;
    do {
        const res = await client.send(
            new ListObjectsV2Command({
                Bucket: bucket,
                ContinuationToken: continuationToken,
            })
        );
        for (const obj of res.Contents || []) {
            if (obj.Key && (obj.Size ?? 0) > 0) {
                existing.add(obj.Key);
            }
        }
        continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (continuationToken);
    return existing;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function downloadWithRetry(url, maxRetries) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 30000);
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(timer);

            if (res.status === 402) {
                const err = new Error("HTTP 402 Payment Required (Firebase Blaze 결제가 아직 차단 상태입니다)");
                err.fatal402 = true;
                throw err;
            }
            if (res.status === 404) {
                const err = new Error("HTTP 404 Not Found (Firebase 버킷에 파일 없음)");
                err.nonRetryable = true;
                throw err;
            }
            if (!res.ok) {
                throw new Error(`HTTP ${res.status} ${res.statusText}`);
            }

            const arrayBuf = await res.arrayBuffer();
            const buffer = Buffer.from(arrayBuf);
            if (buffer.length === 0) {
                throw new Error("Downloaded empty 0-byte body");
            }
            return {
                buffer,
                contentType: res.headers.get("content-type"),
            };
        } catch (err) {
            lastError = err;
            if (err?.fatal402 || err?.nonRetryable) throw err;
            if (attempt < maxRetries) {
                await sleep(500 * Math.pow(2, attempt - 1));
            }
        }
    }
    throw lastError;
}

async function main() {
    const mongoUri = process.env.MONGODB_URI;
    const s3Endpoint = USE_LOCAL_MINIO
        ? "http://127.0.0.1:9000"
        : (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, "");
    const s3Region = (process.env.S3_REGION || "us-east-1").trim();
    const s3Bucket = (process.env.S3_BUCKET || "artsfactory").trim();
    const s3AccessKey = (process.env.S3_ACCESS_KEY_ID || "").trim();
    const s3SecretKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();

    if (!mongoUri) throw new Error("MONGODB_URI가 .env.local에 없습니다.");
    if (!s3Endpoint || !s3AccessKey || !s3SecretKey) {
        throw new Error("S3 환경변수(S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY)를 확인하세요.");
    }

    console.log(`[1/4] MongoDB 연결 및 전체 컬렉션 Firebase URL 스캔 중...`);
    await mongoose.connect(mongoUri);
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    // Map<storageKey, firebaseDownloadUrl>
    const keyToUrl = new Map();
    for (const col of collections) {
        const docs = await db.collection(col.name).find({}).toArray();
        for (const doc of docs) {
            collectFirebaseUrlsFromValue(doc, keyToUrl);
        }
    }
    await mongoose.disconnect();

    let entries = [...keyToUrl.entries()];
    console.log(` -> 총 고유 Firebase 파일: ${entries.length}건`);

    if (entries.length === 0) {
        console.log("이관할 Firebase Storage URL이 없습니다.");
        return;
    }

    if (CHECK_ONLY) {
        const [sampleKey, sampleUrl] = entries[0];
        console.log(`[--check] 샘플 URL 확인 중: ${sampleKey}`);
        const res = await fetch(sampleUrl, { method: "HEAD" });
        console.log(` -> HTTP ${res.status} (${res.headers.get("content-type") || "unknown"}, ${res.headers.get("content-length") || "?"} bytes)`);
        if (res.status === 402) {
            console.error("❌ 아직 HTTP 402 Payment Required 상태입니다. Google Cloud 결제 잠금을 해제한 뒤 다시 실행해 주세요.");
            process.exit(2);
        }
        if (res.ok) {
            console.log("✅ Firebase Storage 다운로드 가능 확인! 이제 --local 옵션으로 일괄 이관을 시작할 수 있습니다.");
            return;
        }
        process.exit(1);
    }

    const s3 = new S3Client({
        region: s3Region,
        endpoint: s3Endpoint,
        forcePathStyle: true,
        credentials: {
            accessKeyId: s3AccessKey,
            secretAccessKey: s3SecretKey,
        },
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
    });

    console.log(`[2/4] MinIO(${s3Endpoint}/${s3Bucket}) 기존 파일 목록 조회 중...`);
    const existingKeys = await listAllExistingMinioKeys(s3, s3Bucket);
    console.log(` -> MinIO에 이미 존재하는 파일: ${existingKeys.size}건`);

    if (LIMIT > 0) {
        entries = entries.slice(0, LIMIT);
        console.log(` -> --limit=${LIMIT} 적용: 이번 실행 대상 ${entries.length}건`);
    }

    const toCopy = entries.filter(([key]) => !existingKeys.has(key));
    const skippedCount = entries.length - toCopy.length;
    console.log(` -> 스킵(이미 존재): ${skippedCount}건 / 신규 이관 필요: ${toCopy.length}건`);

    if (DRY_RUN) {
        console.log("[--dry-run] 실제 전송 없이 종료합니다. 상위 5건 샘플:");
        for (const [k] of toCopy.slice(0, 5)) {
            console.log(`   - ${k}`);
        }
        return;
    }

    if (toCopy.length === 0) {
        console.log("✅ 모든 파일이 이미 MinIO에 존재합니다! 이제 migrate-storage-urls.mjs를 실행하세요.");
        return;
    }

    // 사전 1건 결제 상태 체크
    const [firstKey, firstUrl] = toCopy[0];
    const probe = await fetch(firstUrl, { method: "HEAD" });
    if (probe.status === 402) {
        console.error(`❌ 첫 번째 파일(${firstKey})이 HTTP 402 Payment Required를 반환했습니다. 결제 잠금 해제 후 다시 실행하세요.`);
        process.exit(2);
    }

    console.log(`[3/4] 일괄 이관 시작 (동시성=${CONCURRENCY}, 재시도=${MAX_RETRIES}, 대상=${toCopy.length}건)...`);
    const startedAt = Date.now();
    let cursor = 0;
    let copied = 0;
    let totalBytes = 0;
    let fatal402Triggered = false;
    const failures = [];

    async function worker() {
        while (!fatal402Triggered) {
            const idx = cursor++;
            if (idx >= toCopy.length) return;
            const [key, url] = toCopy[idx];

            try {
                const { buffer, contentType } = await downloadWithRetry(url, MAX_RETRIES);
                const finalContentType = inferContentType(key, contentType);

                let uploadErr = null;
                for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                    try {
                        await s3.send(
                            new PutObjectCommand({
                                Bucket: s3Bucket,
                                Key: key,
                                Body: buffer,
                                ContentType: finalContentType,
                                CacheControl: CACHE_CONTROL,
                            })
                        );
                        uploadErr = null;
                        break;
                    } catch (e) {
                        uploadErr = e;
                        if (attempt < MAX_RETRIES) await sleep(400 * attempt);
                    }
                }
                if (uploadErr) throw uploadErr;

                copied++;
                totalBytes += buffer.length;
            } catch (err) {
                if (err?.fatal402) {
                    fatal402Triggered = true;
                }
                failures.push({
                    key,
                    url,
                    error: err instanceof Error ? err.message : String(err),
                });
            }

            const done = copied + failures.length;
            if (done % 50 === 0 || done === toCopy.length) {
                const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
                const rate = (done / elapsedSec).toFixed(1);
                const mb = (totalBytes / (1024 * 1024)).toFixed(1);
                console.log(
                    `   진행 [${done}/${toCopy.length}] 성공=${copied} 실패=${failures.length} 전송=${mb}MB (${rate} files/s)`
                );
            }
        }
    }

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, toCopy.length) }, () => worker()));

    const reportDir = path.join(process.cwd(), "scripts", "migration-reports");
    fs.mkdirSync(reportDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const reportPath = path.join(reportDir, `copy-report-${ts}.json`);

    const report = {
        timestamp: new Date().toISOString(),
        endpoint: s3Endpoint,
        bucket: s3Bucket,
        totalDiscovered: entries.length,
        skippedExisting: skippedCount,
        attempted: toCopy.length,
        copied,
        failed: failures.length,
        totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
        elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
        fatal402Triggered,
        failures,
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

    console.log(`[4/4] 이관 완료 요약:`);
    console.log(` -> 성공: ${copied}건 / 기존 스킵: ${skippedCount}건 / 실패: ${failures.length}건 / 총 ${report.totalMB}MB (${report.elapsedSeconds}초)`);
    console.log(` -> 리포트 저장: ${reportPath}`);

    if (failures.length > 0) {
        console.error("⚠️ 일부 실패 건이 있습니다. 리포트를 확인하거나 스크립트를 재실행하면 성공 건은 스킵하고 실패 건만 재시도합니다.");
        process.exit(1);
    }
    console.log("✅ 100% 이관 성공! 다음 단계로 MongoDB URL 치환(--dry-run)을 진행하세요.");
}

main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
});
