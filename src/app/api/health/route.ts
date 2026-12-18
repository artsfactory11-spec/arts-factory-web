import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { HeadBucketCommand } from '@aws-sdk/client-s3';
import dbConnect from '@/lib/mongodb';
import { getClientIp, getS3Client } from '@/lib/s3';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface HealthPayload {
    ok: boolean;
    db: 'up' | 'down';
    storage: 'up' | 'degraded' | 'unconfigured';
    latencyMs: number;
    timestamp: string;
    cached?: boolean;
}

const HEALTH_CACHE_TTL_MS = 5000;
let cachedHealth: { expiresAt: number; httpStatus: number; payload: HealthPayload } | null = null;

export async function GET(request: Request) {
    // 외부 모니터링(5분 간격) 목적 외의 과도한 호출로 DB/스토리지 핀이 남용되지 않도록 IP당 분당 30회 제한
    const rl = checkRateLimit(`health:${getClientIp(request)}`, 30, 60 * 1000);
    if (!rl.allowed) {
        return NextResponse.json(
            { ok: false, error: 'Too many requests' },
            { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec || 60) } }
        );
    }

    const now = Date.now();
    if (cachedHealth && cachedHealth.expiresAt > now) {
        return NextResponse.json(
            { ...cachedHealth.payload, cached: true },
            {
                status: cachedHealth.httpStatus,
                headers: {
                    'Cache-Control': 'no-store, max-age=0',
                },
            }
        );
    }

    const startedAt = Date.now();
    let dbStatus: 'up' | 'down' = 'down';
    let storageStatus: 'up' | 'degraded' | 'unconfigured' = 'unconfigured';

    try {
        const conn = await dbConnect();
        if (conn && mongoose.connection.db) {
            await mongoose.connection.db.admin().ping();
            dbStatus = 'up';
        }
    } catch {
        dbStatus = 'down';
    }

    const hasS3Config = Boolean(
        (process.env.S3_ENDPOINT || '').trim() &&
            (process.env.S3_ACCESS_KEY_ID || '').trim() &&
            (process.env.S3_SECRET_ACCESS_KEY || '').trim()
    );

    if (hasS3Config) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
            const { client, config } = getS3Client();
            await client.send(
                new HeadBucketCommand({ Bucket: config.bucket }),
                { abortSignal: controller.signal }
            );
            storageStatus = 'up';
        } catch {
            storageStatus = 'degraded';
        } finally {
            clearTimeout(timeout);
        }
    }

    const ok = dbStatus === 'up' && storageStatus !== 'degraded';
    const httpStatus = ok ? 200 : 503;

    const payload: HealthPayload = {
        ok,
        db: dbStatus,
        storage: storageStatus,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
    };

    cachedHealth = {
        expiresAt: Date.now() + HEALTH_CACHE_TTL_MS,
        httpStatus,
        payload,
    };

    return NextResponse.json(payload, {
        status: httpStatus,
        headers: {
            'Cache-Control': 'no-store, max-age=0',
        },
    });
}
