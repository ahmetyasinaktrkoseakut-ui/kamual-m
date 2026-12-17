import { NextRequest, NextResponse } from 'next/server';
import { scrapeAllSources } from '@/lib/scrapers';
import {
  getCachedScan,
  hasKvConfigured,
  isScanFresh,
  saveScanResult,
} from '@/lib/storage';
import { hasTelegramConfigured } from '@/lib/telegram';
import { ScanPayload } from '@/lib/types';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';
export const preferredRegion = ['fra1'];

export async function GET(req: NextRequest) {
  const forceRefresh = req.nextUrl.searchParams.get('refresh') === '1';
  const envStatus = {
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasKv: hasKvConfigured(),
    hasTelegram: hasTelegramConfigured(),
  };

  if (!forceRefresh) {
    const cached = await getCachedScan();
    if (cached && isScanFresh(cached)) {
      return NextResponse.json(
        { ...cached, fromCache: true, envStatus },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800',
          },
        }
      );
    }
  }

  const fresh = await scrapeAllSources();
  const payload: ScanPayload = {
    ...fresh,
    fromCache: false,
    envStatus,
  };

  await saveScanResult(payload);

  return NextResponse.json(payload, {
    headers: forceRefresh
      ? { 'Cache-Control': 'no-store' }
      : { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800' },
  });
}
