#!/usr/bin/env node
/**
 * Phase 5-2: MongoDB JSON 백업 + Firebase Storage URL -> MinIO 공개 URL 일괄 치환 스크립트
 *
 * 안전 장치:
 *  1) 기본 실행은 --dry-run (DB를 전혀 수정하지 않고 변경 예정 건수·샘플·MinIO 파일 실존 여부만 출력)
 *  2) 실제 적용(--apply) 전, 영향받는 전체 컬렉션을 BSON EJSON 형식으로 자동 무손실 백업
 *     (저장 경로: scripts/migration-backups/backup-<timestamp>/)
 *  3) 치환 전 MinIO 버킷에 해당 키가 실제로 존재하는지 전수 검증 (누락 파일이 1건이라도 있으면 중단)
 *
 * 사용법:
 *   node scripts/migrate-storage-urls.mjs --local               # Dry-Run (기본값, MinIO 로컬 검증 포함)
 *   node scripts/migrate-storage-urls.mjs --local --apply       # JSON 백업 생성 후 MongoDB 실제 치환 실행
 *   node scripts/migrate-storage-urls.mjs --rollback=<백업폴더>  # 백업 폴더에서 원본 문서 복원
 */

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";

dotenv.config({ path: ".env.local" });

const { EJSON } = mongoose.mongo.BSON;

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const getStrArg = (prefix) => {
    const found = args.find((a) => a.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : "";
};

const APPLY = hasFlag("--apply");
const USE_LOCAL_MINIO = hasFlag("--local");
const SKIP_VERIFY = hasFlag("--skip-verify");
const ALLOW_PARTIAL = hasFlag("--allow-partial");
const ROLLBACK_DIR = getStrArg("--rollback=");

const FIREBASE_URL_REGEX =
    /https?:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/\s"'<>)]+\/o\/[^\s"'<>)]+/gi;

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

function encodeStoragePathForUrl(storageKey) {
    return storageKey
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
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

/**
 * 문서 내부의 모든 문자열(중첩 객체·배열·HTML 본문 포함)에서 Firebase Storage URL을 찾아 치환합니다.
 */
function rewriteValue(val, fieldPath, ctx) {
    if (val === null || val === undefined) return { value: val, changed: false };

    if (typeof val === "string") {
        if (!val.includes("firebasestorage.googleapis.com")) {
            return { value: val, changed: false };
        }
        let localChanged = false;
        const nextStr = val.replace(FIREBASE_URL_REGEX, (matchedUrl) => {
            const key = parseFirebaseStorageKey(matchedUrl);
            if (!key) return matchedUrl;

            ctx.totalRefs++;
            ctx.referencedKeys.add(key);

            if (ctx.minioKeys && !ctx.minioKeys.has(key)) {
                ctx.missingKeys.add(key);
                return matchedUrl;
            }

            const newUrl = `${ctx.publicBaseUrl}/${encodeStoragePathForUrl(key)}`;
            localChanged = true;
            ctx.replacedRefs++;
            ctx.fieldCounts.set(fieldPath, (ctx.fieldCounts.get(fieldPath) || 0) + 1);
            if (ctx.samples.length < 5) {
                ctx.samples.push({ field: fieldPath, before: matchedUrl, after: newUrl });
            }
            return newUrl;
        });

        return { value: nextStr, changed: localChanged };
    }

    if (Array.isArray(val)) {
        let anyChanged = false;
        const nextArr = val.map((item) => {
            const res = rewriteValue(item, `${fieldPath}[]`, ctx);
            if (res.changed) anyChanged = true;
            return res.value;
        });
        return { value: anyChanged ? nextArr : val, changed: anyChanged };
    }

    // Plain object (skip Date, ObjectId, Buffer, Binary, RegExp)
    if (
        typeof val === "object" &&
        !(val instanceof Date) &&
        !(val instanceof RegExp) &&
        !Buffer.isBuffer(val) &&
        !val._bsontype
    ) {
        let anyChanged = false;
        const nextObj = {};
        for (const [k, v] of Object.entries(val)) {
            const childPath = fieldPath ? `${fieldPath}.${k}` : k;
            const res = rewriteValue(v, childPath, ctx);
            if (res.changed) anyChanged = true;
            nextObj[k] = res.value;
        }
        return { value: anyChanged ? nextObj : val, changed: anyChanged };
    }

    return { value: val, changed: false };
}

async function runRollback(db, dirPath) {
    const absDir = path.resolve(process.cwd(), dirPath);
    if (!fs.existsSync(absDir)) {
        throw new Error(`백업 폴더를 찾을 수 없습니다: ${absDir}`);
    }
    const files = fs.readdirSync(absDir).filter((f) => f.endsWith(".ejson.json"));
    if (files.length === 0) {
        throw new Error(`백업 폴더에 *.ejson.json 파일이 없습니다: ${absDir}`);
    }

    console.log(`[ROLLBACK] 백업 폴더에서 복원 시작: ${absDir}`);
    for (const file of files) {
        const colName = file.replace(/\.ejson\.json$/, "");
        const raw = fs.readFileSync(path.join(absDir, file), "utf8");
        const docs = EJSON.parse(raw);
        if (!Array.isArray(docs) || docs.length === 0) continue;

        const ops = docs.map((doc) => ({
            replaceOne: {
                filter: { _id: doc._id },
                replacement: doc,
                upsert: true,
            },
        }));
        const res = await db.collection(colName).bulkWrite(ops, { ordered: false });
        console.log(` -> ${colName}: ${docs.length}건 복원 완료 (modified=${res.modifiedCount}, upserted=${res.upsertedCount})`);
    }
    console.log("✅ 롤백 완료!");
}

async function main() {
    const mongoUri = process.env.MONGODB_URI;
    const publicBaseUrl = (process.env.NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL || "")
        .trim()
        .replace(/\/+$/, "");
    const s3Endpoint = USE_LOCAL_MINIO
        ? "http://127.0.0.1:9000"
        : (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, "");
    const s3Region = (process.env.S3_REGION || "us-east-1").trim();
    const s3Bucket = (process.env.S3_BUCKET || "artsfactory").trim();
    const s3AccessKey = (process.env.S3_ACCESS_KEY_ID || "").trim();
    const s3SecretKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();

    if (!mongoUri) throw new Error("MONGODB_URI가 .env.local에 없습니다.");

    await mongoose.connect(mongoUri);
    const db = mongoose.connection.db;

    try {
        if (ROLLBACK_DIR) {
            await runRollback(db, ROLLBACK_DIR);
            return;
        }

        if (!publicBaseUrl) {
            throw new Error("NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL이 .env.local에 없습니다.");
        }

        let minioKeys = null;
        if (!SKIP_VERIFY) {
            if (!s3Endpoint || !s3AccessKey || !s3SecretKey) {
                throw new Error("MinIO 검증을 위해 S3 환경변수가 필요합니다 (--skip-verify로 생략 가능).");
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
            console.log(`[1/4] MinIO(${s3Endpoint}/${s3Bucket}) 실제 저장 파일 목록 검증 중...`);
            minioKeys = await listAllExistingMinioKeys(s3, s3Bucket);
            console.log(` -> MinIO 버킷 내 확인된 파일 수: ${minioKeys.size}건`);
        }

        console.log(`[2/4] MongoDB 전체 컬렉션 스캔 중... (모드: ${APPLY ? "APPLY (실제 적용)" : "DRY-RUN (미리보기)"})`);
        const collections = (await db.listCollections().toArray()).sort((a, b) =>
            a.name.localeCompare(b.name)
        );

        const planByCollection = [];
        const globalCtx = {
            publicBaseUrl,
            minioKeys,
            totalRefs: 0,
            replacedRefs: 0,
            referencedKeys: new Set(),
            missingKeys: new Set(),
            fieldCounts: new Map(),
            samples: [],
        };

        for (const col of collections) {
            const docs = await db.collection(col.name).find({}).toArray();
            const updates = [];
            const originalDocs = [];

            for (const doc of docs) {
                const res = rewriteValue(doc, "", globalCtx);
                if (res.changed) {
                    originalDocs.push(doc);
                    updates.push(res.value);
                }
            }

            if (updates.length > 0) {
                planByCollection.push({
                    collection: col.name,
                    totalDocs: docs.length,
                    affectedDocs: updates.length,
                    originalDocs,
                    updates,
                });
            }
        }

        console.log("\n=== 치환 계획 요약 ===");
        console.log(`대상 공개 Base URL : ${publicBaseUrl}`);
        console.log(`발견된 Firebase URL 참조 : ${globalCtx.totalRefs}건 (고유 키 ${globalCtx.referencedKeys.size}건)`);
        console.log(`치환 가능 URL 참조       : ${globalCtx.replacedRefs}건`);
        if (minioKeys) {
            console.log(`MinIO 미존재(누락) 키    : ${globalCtx.missingKeys.size}건`);
        }

        if (planByCollection.length > 0) {
            console.log("\n컬렉션별 변경 예정 문서 수:");
            for (const item of planByCollection) {
                console.log(`  - ${item.collection}: ${item.affectedDocs} / ${item.totalDocs}건`);
            }
        }

        if (globalCtx.fieldCounts.size > 0) {
            console.log("\n필드별 치환 예정 건수:");
            for (const [f, cnt] of globalCtx.fieldCounts.entries()) {
                console.log(`  - ${f}: ${cnt}건`);
            }
        }

        if (globalCtx.samples.length > 0) {
            console.log("\n치환 샘플:");
            for (const s of globalCtx.samples) {
                console.log(`  [${s.field}]`);
                console.log(`    BEFORE: ${s.before.slice(0, 100)}...`);
                console.log(`    AFTER : ${s.after}`);
            }
        }

        if (globalCtx.missingKeys.size > 0) {
            console.log("\n⚠️ MinIO에 아직 없는 키 샘플(최대 10건):");
            for (const k of [...globalCtx.missingKeys].slice(0, 10)) {
                console.log(`  - ${k}`);
            }
        }

        if (!APPLY) {
            console.log("\n[DRY-RUN 종료] 실제 DB는 변경되지 않았습니다.");
            console.log("실제 적용하려면 파일 이관 완료 후 `node scripts/migrate-storage-urls.mjs --local --apply`를 실행하세요.");
            return;
        }

        if (globalCtx.missingKeys.size > 0 && !ALLOW_PARTIAL) {
            console.error(
                `\n❌ MinIO에 아직 복사되지 않은 파일이 ${globalCtx.missingKeys.size}건 있어 안전상 DB 변경을 중단합니다.`
            );
            console.error("먼저 `node scripts/migrate-firebase-to-minio.mjs --local`로 모든 파일을 이관한 뒤 다시 실행하세요.");
            console.error("(일부만 치환하려면 --allow-partial 옵션을 추가하세요.)");
            process.exit(1);
        }

        if (planByCollection.length === 0) {
            console.log("\n✅ 치환할 문서가 없습니다.");
            return;
        }

        // 3) 무손실 EJSON 백업 생성
        const ts = new Date().toISOString().replace(/[:.]/g, "-");
        const backupDir = path.join(process.cwd(), "scripts", "migration-backups", `backup-${ts}`);
        fs.mkdirSync(backupDir, { recursive: true });
        console.log(`\n[3/4] MongoDB 무손실 EJSON 백업 생성 중 -> ${backupDir}`);

        for (const item of planByCollection) {
            const backupFile = path.join(backupDir, `${item.collection}.ejson.json`);
            fs.writeFileSync(backupFile, EJSON.stringify(item.originalDocs, null, 2), "utf8");
            console.log(` -> ${item.collection}.ejson.json (${item.originalDocs.length}건 백업 완료)`);
        }

        // 4) MongoDB Bulk Replace 실행
        console.log(`\n[4/4] MongoDB URL 일괄 치환 적용 중...`);
        for (const item of planByCollection) {
            const ops = item.updates.map((doc) => ({
                replaceOne: {
                    filter: { _id: doc._id },
                    replacement: doc,
                },
            }));
            const res = await db.collection(item.collection).bulkWrite(ops, { ordered: false });
            console.log(` -> ${item.collection}: ${res.modifiedCount} / ${item.affectedDocs}건 업데이트 완료`);
        }

        console.log(`\n✅ MongoDB URL 일괄 치환 완료!`);
        console.log(`   백업 경로 (필요 시 복원 가능): ${backupDir}`);
        console.log(`   복원 명령: node scripts/migrate-storage-urls.mjs --rollback="${backupDir}"`);
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
});
