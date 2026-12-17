import * as cheerio from 'cheerio';
import { stripHtmlAndBbCode } from './matcher';
import { fetchKariyerKapisiDetail } from './scrapers/kariyerkapisi';
import { fetchMemurlarDetail } from './scrapers/memurlar';
import { AiAnalysisResult, CandidateProfile, JobListing } from './types';

const DEFAULT_MODEL = 'gemini-2.5-flash';

interface GeminiPart {
  text?: string;
  inline_data?: {
    mime_type: string;
    data: string;
  };
}

async function fetchListingContentForAi(listing: JobListing): Promise<{
  textContent: string;
  pdfBase64: string | null;
  enrichedApplyUrl: string | null;
  enrichedDeadline: string | null;
}> {
  let textContent = `Kurum: ${listing.institution}\nBaşlık: ${listing.title}\nKaynak: ${listing.sourceLabel}\nÖzet: ${listing.rawSummary}`;
  let pdfBase64: string | null = null;
  let enrichedApplyUrl: string | null = null;
  let enrichedDeadline: string | null = null;

  if (listing.source === 'kariyerkapisi' && listing.guid) {
    const preview = await fetchKariyerKapisiDetail(listing.guid);
    if (preview) {
      const plain = stripHtmlAndBbCode(preview.ilanMetni || '');
      textContent += `\n\n--- RESMİ İLAN METNİ ---\nBirim: ${preview.birimAdi || ''}\nKontenjan: ${preview.kontenjan || ''}\nBaşvuru Tarihleri: ${preview.basTarih || ''} - ${preview.bitTarih || ''}\n\n${plain.slice(0, 18000)}`;
      if (preview.basvuruLinki && preview.basvuruLinki.startsWith('http')) {
        enrichedApplyUrl = preview.basvuruLinki;
      }
      if (preview.bitTarih) {
        enrichedDeadline = preview.bitTarih;
      }
    }
    return { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline };
  }

  if (listing.source === 'sbb') {
    try {
      const res = await fetch(listing.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Referer: 'https://kamuilan.sbb.gov.tr/',
        },
        signal: AbortSignal.timeout(12000),
        cache: 'no-store',
      });
      if (res.ok) {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const buf = await res.arrayBuffer();
        if (ct.includes('pdf') && buf.byteLength > 100 && buf.byteLength <= 4_500_000) {
          pdfBase64 = Buffer.from(buf).toString('base64');
        } else if (ct.includes('html') || ct.includes('text')) {
          const html = new TextDecoder('utf-8').decode(buf);
          const $ = cheerio.load(html);
          $('script, style').remove();
          textContent += `\n\n--- SBB DETAY ---\n${stripHtmlAndBbCode($('body').text()).slice(0, 14000)}`;
        }
      }
    } catch {
      // fallback to title/summary
    }
    return { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline };
  }

  if (listing.source === 'memurlar') {
    const det = await fetchMemurlarDetail(listing.url);
    if (det) {
      textContent += `\n\n--- İLAN METNİ ---\n${det.slice(0, 16000)}`;
    }
    return { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline };
  }

  try {
    const res = await fetch(listing.url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('html') || ct.includes('text')) {
        const html = await res.text();
        const $ = cheerio.load(html);
        $('script, style, nav, footer').remove();
        textContent += `\n\n--- SAYFA METNİ ---\n${stripHtmlAndBbCode($('body').text()).slice(0, 14000)}`;
      }
    }
  } catch {
    // fallback
  }

  return { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline };
}

export async function analyzeListingWithGemini(
  listing: JobListing,
  profile: CandidateProfile,
  apiKey: string
): Promise<{
  analysis: AiAnalysisResult;
  enrichedApplyUrl: string | null;
  enrichedDeadline: string | null;
}> {
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline } =
    await fetchListingContentForAi(listing);

  const eduMap: Record<CandidateProfile['educationLevel'], string> = {
    ilkogretim: 'İlköğretim / Ortaokul',
    ortaogretim: 'Ortaöğretim (Lise)',
    onlisans: 'Ön Lisans',
    lisans: 'Lisans',
  };

  const prompt = `Sen Türkiye kamu personel alımları ve KPSS kılavuzları konusunda uzman bir kariyer danışmanısın.
Aşağıdaki aday profilini ve kamu ilanı metnini (veya ekli PDF'i) çok dikkatli incele. Adayın bu ilandaki kadrolardan EN AZ BİRİNE başvurup başvuramayacağını net olarak tespit et.

ADAY PROFİLİ:
- Öğrenim Düzeyi: ${eduMap[profile.educationLevel]} (${profile.highSchoolType})
- Nitelik Kodları: ${profile.nitelikCodes.join(', ') || 'Yok'}
- KPSS Puanı (${profile.kpssType}): ${profile.kpssScore}
- Sürücü Belgesi: ${profile.licenses.join(', ') || 'Yok'}
- Sertifikalar: ${profile.certificates.length > 0 ? profile.certificates.join(', ') : 'Yok (Bilgisayar sertifikası 6225, Güvenlik 6551, Kalorifer sertifikası YOK)'}
- Başvurmak İstemediği / Hariç Tutulan Görevler: ${profile.excludedKeywords.join(', ') || 'Yok'}
- KPSS'siz alımlara bakıyor mu: ${profile.includeKpssFree ? 'Evet' : 'Hayır'}

KURALLAR:
1. İlanda birden fazla kadro varsa (örneğin mühendis + destek personeli + şoför) adayın eğitim ve ehliyet/sertifika şartına uyan alt kadroları tek tek "eligiblePositions" listesine yaz. Eğer sadece lisans/önlisans veya uzmanlık kadroları varsa verdict "UYGUN_DEGIL" olsun.
2. KPSS puan şartı varsa ${profile.kpssScore} puanla başvurup başvuramayacağını kontrol et (örn. 70 puan şartı varsa ve aday 68 ise UYGUN_DEGIL). KPSS şartı yoksa bunu özellikle belirt.
3. Bilgisayar sertifikası (6225), özel güvenlik kartı (6551), kalorifer ateşçiliği veya C/D sınıfı ehliyet şartı istenip adayda yoksa "missingRequirements" alanına yaz.
4. Adayın hariç tuttuğu görevler (örneğin gassal/gassallık) yalnızca o görev varsa UYGUN_DEGIL olarak işaretle.
5. Metinde/PDF'te geçmeyen bilgileri uydurma; emin değilsen verdict "INCELEME_GEREKLI" ver.

SADECE aşağıdaki JSON şemasında yanıt ver:
{
  "verdict": "UYGUN" | "KISMEN_UYGUN" | "UYGUN_DEGIL" | "INCELEME_GEREKLI",
  "matchScore": 0 ile 100 arası tam sayı,
  "summary": "Adaya yönelik net, 2-3 cümlelik Türkçe özet ve tavsiye.",
  "kpssRequired": true | false | null,
  "minKpssScore": sayı veya null,
  "educationRequired": "İlanın istediği mezuniyet seviyesi (kısa)",
  "eligiblePositions": ["Adayın başvurabileceği alt kadrolar"],
  "missingRequirements": ["Adayda eksik olan veya engel teşkil eden şartlar"],
  "deadline": "Son başvuru tarihi (kısa metin) veya null",
  "howToApply": "Başvuru kanalı ve yöntemi (örn: Kariyer Kapısı / e-Devlet, şahsen vb.)"
}

İLAN BİLGİSİ:
${textContent}`;

  const parts: GeminiPart[] = [{ text: prompt }];
  if (pdfBase64) {
    parts.push({
      inline_data: {
        mime_type: 'application/pdf',
        data: pdfBase64,
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API hatası (${response.status}): ${errText.slice(0, 220)}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawJson = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error('Gemini API boş yanıt döndürdü.');
  }

  const parsed = JSON.parse(rawJson) as Omit<AiAnalysisResult, 'analyzedAt'>;
  const analysis: AiAnalysisResult = {
    verdict: parsed.verdict || 'INCELEME_GEREKLI',
    matchScore:
      typeof parsed.matchScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(parsed.matchScore)))
        : 50,
    summary: parsed.summary || 'Analiz tamamlandı.',
    kpssRequired: typeof parsed.kpssRequired === 'boolean' ? parsed.kpssRequired : null,
    minKpssScore: typeof parsed.minKpssScore === 'number' ? parsed.minKpssScore : null,
    educationRequired: parsed.educationRequired || 'İlan detayına bakınız',
    eligiblePositions: Array.isArray(parsed.eligiblePositions) ? parsed.eligiblePositions : [],
    missingRequirements: Array.isArray(parsed.missingRequirements)
      ? parsed.missingRequirements
      : [],
    deadline: parsed.deadline || null,
    howToApply: parsed.howToApply || 'İlan linki üzerinden resmi başvuru detaylarını kontrol edin.',
    analyzedAt: new Date().toISOString(),
  };

  return { analysis, enrichedApplyUrl, enrichedDeadline };
}
