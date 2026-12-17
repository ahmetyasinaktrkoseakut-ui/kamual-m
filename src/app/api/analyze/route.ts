import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_PROFILE } from '@/lib/defaultProfile';
import { analyzeListingWithGemini } from '@/lib/gemini';
import {
  getCachedAnalysis,
  makeAnalysisKey,
  saveCachedAnalysis,
} from '@/lib/storage';
import { CandidateProfile, JobListing } from '@/lib/types';

export const maxDuration = 60;
export const preferredRegion = ['fra1'];

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      listing?: JobListing;
      profile?: CandidateProfile;
      customApiKey?: string;
      force?: boolean;
    };

    if (!body?.listing?.id || !body?.listing?.url) {
      return NextResponse.json(
        { error: 'Geçersiz ilan bilgisi gönderildi.' },
        { status: 400 }
      );
    }

    const apiKey =
      process.env.GEMINI_API_KEY?.trim() || body.customApiKey?.trim() || '';
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY tanımlı değil. Vercel Environment Variables içine GEMINI_API_KEY ekleyin veya Ayarlar penceresinden geçici API anahtarınızı girin.',
        },
        { status: 400 }
      );
    }

    const profile = body.profile || DEFAULT_PROFILE;
    const cacheKey = makeAnalysisKey(body.listing.id, profile);

    if (!body.force) {
      const cached = await getCachedAnalysis(cacheKey);
      if (cached) {
        return NextResponse.json({
          analysis: cached,
          fromCache: true,
        });
      }
    }

    const { analysis, enrichedApplyUrl, enrichedDeadline } =
      await analyzeListingWithGemini(body.listing, profile, apiKey);

    await saveCachedAnalysis(cacheKey, analysis);

    return NextResponse.json({
      analysis,
      enrichedApplyUrl,
      enrichedDeadline,
      fromCache: false,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gemini analizi sırasında beklenmeyen hata.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
