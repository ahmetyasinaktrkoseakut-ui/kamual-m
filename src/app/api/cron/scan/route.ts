import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_PROFILE } from '@/lib/defaultProfile';
import { analyzeListingWithGemini } from '@/lib/gemini';
import { evaluateListing } from '@/lib/matcher';
import { scrapeAllSources } from '@/lib/scrapers';
import {
  makeAnalysisKey,
  saveCachedAnalysis,
  saveScanResult,
} from '@/lib/storage';
import { sendDailyTelegramDigest } from '@/lib/telegram';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Yetkisiz cron isteği.' }, { status: 401 });
    }
  }

  const scan = await scrapeAllSources();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let aiAnalyzedCount = 0;

  if (apiKey) {
    const priorityCandidates = scan.listings
      .map((l) => ({ l, ev: evaluateListing(l, DEFAULT_PROFILE) }))
      .filter((x) => x.ev.status === 'incele' || x.ev.status === 'uygun')
      .sort((a, b) => b.ev.score - a.ev.score)
      .slice(0, 4);

    for (const item of priorityCandidates) {
      try {
        const { analysis } = await analyzeListingWithGemini(
          item.l,
          DEFAULT_PROFILE,
          apiKey
        );
        item.l.aiAnalysis = analysis;
        await saveCachedAnalysis(
          makeAnalysisKey(item.l.id, DEFAULT_PROFILE),
          analysis
        );
        aiAnalyzedCount++;
      } catch {
        // continue other items
      }
    }
  }

  await saveScanResult(scan);
  const telegram = await sendDailyTelegramDigest(scan.listings, DEFAULT_PROFILE);

  const summary = scan.listings.reduce(
    (acc, l) => {
      const st = evaluateListing(l, DEFAULT_PROFILE).status;
      acc[st]++;
      return acc;
    },
    { uygun: 0, incele: 0, uygun_degil: 0 }
  );

  return NextResponse.json({
    ok: true,
    scannedAt: scan.scannedAt,
    totalListings: scan.listings.length,
    aiAnalyzedCount,
    summary,
    sourceStats: scan.sourceStats,
    telegram,
  });
}
