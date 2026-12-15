import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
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

    const storageBase = (process.env.NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL || process.env.S3_ENDPOINT || '')
        .trim()
        .replace(/\/+$/, '');
    if (storageBase) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
            // MinIO/Cloudflare 공개 게이트웨이 도달 여부 확인 (2xx/3xx/4xx는 게이트웨이 정상 응답, 5xx·타임아웃은 장애)
            const res = await fetch(`${storageBase}/`, {
                method: 'HEAD',
                cache: 'no-store',
                signal: controller.signal,
            });
            storageStatus = res.status < 500 ? 'up' : 'degraded';
        } catch {
            storageStatus = 'degraded';
        } finally {
            clearTimeout(timeout);
        }
    }

    const ok = dbStatus === 'up' && storageStatus !== 'degraded';
    const httpStatus = dbStatus === 'up' ? 200 : 503;

    return NextResponse.json(
        {
            ok,
            db: dbStatus,
            storage: storageStatus,
            latencyMs: Date.now() - startedAt,
            timestamp: new Date().toISOString(),
        },
        {
            status: httpStatus,
            headers: {
                'Cache-Control': 'no-store, max-age=0',
            },
        }
    );
}
