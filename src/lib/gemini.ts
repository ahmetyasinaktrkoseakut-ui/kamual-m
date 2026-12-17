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
      textContent += `\n\n--- RESMİ İLAN METNİ ---\nBirim: ${preview.birimAdi || ''}\nKontenjan: ${preview.kontenjan || ''}\nBaşvuru Tarihleri: ${preview.basTarih || ''} - ${preview.bitTarih || ''}\n\n${plain.slice(0, 20000)}`;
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
          textContent += `\n\n--- SBB DETAY ---\n${stripHtmlAndBbCode($('body').text()).slice(0, 16000)}`;
        }
      }
    } catch {
      // fallback
    }
    return { textContent, pdfBase64, enrichedApplyUrl, enrichedDeadline };
  }

  if (listing.source === 'memurlar') {
    const det = await fetchMemurlarDetail(listing.url);
    if (det) {
      textContent += `\n\n--- İLAN METNİ ---\n${det.slice(0, 18000)}`;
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
        textContent += `\n\n--- SAYFA METNİ ---\n${stripHtmlAndBbCode($('body').text()).slice(0, 16000)}`;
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

  const prompt = `Sen Türkiye kamu personel alımları ve KPSS mevzuatı konusunda SIKI ve SIFIR TOLERANSLI bir denetçisin.
Görevin: İlan metnini (veya ekli PDF'i) satır satır okuyup, aşağıdaki adayın bu ilandaki kadrolardan EN AZ BİRİNE %100 TÜM ŞARTLARI KARŞILAYARAK DOĞRUDAN BAŞVURUP BAŞVURAMAYACAĞINI tespit etmek.

ADAY PROFİLİ (KESİN SINIRLAR):
- Öğrenim Düzeyi: ${eduMap[profile.educationLevel]} — Sadece "${profile.highSchoolType}" mezunu (Ön lisans veya Lisans mezunu DEĞİLDİR; elektrik/makine/bilişim/sağlık/hemşirelik/aşçılık gibi başka meslek lisesi alanlarından mezun DEĞİLDİR!)
- KPSS Puanı (${profile.kpssType}): ${profile.kpssScore}
- Sürücü Belgesi: Sadece ${profile.licenses.join(', ') || 'Yok'} sınıfı (C, CE, D, DE ehliyeti YOK)
- Sertifikalar: ${profile.certificates.length > 0 ? profile.certificates.join(', ') : 'HİÇBİR SERTİFİKASI YOK (6225 Bilgisayar sertifikası YOK, 6551 Özel Güvenlik kartı YOK, Kalorifer sertifikası YOK, Aşçılık belgesi YOK, SRC/Psikoteknik YOK)'}
- Durumu: Engelli DEĞİL, eski hükümlü DEĞİL, TMY/şehit yakını DEĞİL.
- Hariç Tutulan / İstemediği Görevler: ${profile.excludedKeywords.join(', ') || 'Yok'}
- KPSS'siz alımlara bakıyor mu: ${profile.includeKpssFree ? 'Evet' : 'Hayır'}

SIFIR TOLERANS KARAR KURALLARI:
1. "UYGUN" (matchScore: 100) YALNIZCA şu durumda verilir: İlanda adayın **tüm şartlarını eksiksiz karşılayarak bugün başvurabileceği en az 1 somut kadro** açıkça yer alıyorsa (örneğin: "Herhangi bir ortaöğretim kurumundan mezun olmak / Lise mezunu", KPSS şartı yok veya KPSS P94 en az <= ${profile.kpssScore}, istenen ek sertifika/tecrübe/C-D ehliyet/engelli şartı YOK). O kadroları "eligiblePositions" listesine tek tek yaz.
2. Aşağıdaki durumların HERHANGİ BİRİNDE KESİNLİKLE "UYGUN_DEGIL" ve matchScore: 0 ver (ASLA 60-70 gibi yüksek veya kısmi puan verme!):
   - İlan sadece Lisans veya Ön Lisans mezunu alıyorsa.
   - Lise kadrosu var ama sadece başka bir meslek lisesi alanı (Elektrik, Makine, Bilişim, Sağlık/Hemşirelik, Tesisat, Aşçılık, Çocuk Gelişimi vb.) istiyorsa.
   - Adayın girebileceği lise kadrosu için KPSS taban puanı ${profile.kpssScore}'den yüksekse (örneğin en az 70 puan istiyorsa).
   - Adayın girebileceği lise kadrosu için adayda olmayan sertifika (6225 PC, 6551 Güvenlik, Kalorifer, SRC), tecrübe (SGK hizmet dökümü), C/D ehliyet veya engelli/eski hükümlü şartı istiyorsa.
   - Adayın girebileceği tek kadro hariç tuttuğu bir görevse (örn. Gassal).
3. Sadece metin/PDF içinde öğrenim veya KPSS şartı gerçekten hiç yazmıyorsa "INCELEME_GEREKLI" ve matchScore: 0 ver. Asla varsayım yapıp "UYGUN" deme!

SADECE şu JSON formatında yanıt ver:
{
  "verdict": "UYGUN" | "UYGUN_DEGIL" | "INCELEME_GEREKLI",
  "matchScore": 100 veya 0,
  "summary": "Neden %100 uygun olduğunu veya neden elendiğini 2 net Türkçe cümleyle yaz.",
  "kpssRequired": true | false | null,
  "minKpssScore": sayı veya null,
  "educationRequired": "İlanın istediği mezuniyet seviyesi (örn: Sadece Lisans, Lise/Önlisans/Lisans vb.)",
  "eligiblePositions": ["Sadece adayın %100 şartını sağladığı somut kadro adları; yoksa boş liste []"],
  "missingRequirements": ["Elenme sebebi olan net şartlar; uygunsa boş liste []"],
  "deadline": "Son başvuru tarihi veya null",
  "howToApply": "Başvuru kanalı (örn: Kariyer Kapısı / e-Devlet)"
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
        temperature: 0.0,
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
  const strictVerdict: AiAnalysisResult['verdict'] =
    parsed.verdict === 'UYGUN'
      ? 'UYGUN'
      : parsed.verdict === 'INCELEME_GEREKLI'
        ? 'INCELEME_GEREKLI'
        : 'UYGUN_DEGIL';

  const analysis: AiAnalysisResult = {
    verdict: strictVerdict,
    matchScore: strictVerdict === 'UYGUN' ? 100 : 0,
    summary: parsed.summary || 'Analiz tamamlandı.',
    kpssRequired: typeof parsed.kpssRequired === 'boolean' ? parsed.kpssRequired : null,
    minKpssScore: typeof parsed.minKpssScore === 'number' ? parsed.minKpssScore : null,
    educationRequired: parsed.educationRequired || 'İlan detayına bakınız',
    eligiblePositions:
      strictVerdict === 'UYGUN' && Array.isArray(parsed.eligiblePositions)
        ? parsed.eligiblePositions
        : [],
    missingRequirements: Array.isArray(parsed.missingRequirements)
      ? parsed.missingRequirements
      : [],
    deadline: parsed.deadline || null,
    howToApply: parsed.howToApply || 'İlan linki üzerinden resmi başvuru detaylarını kontrol edin.',
    analyzedAt: new Date().toISOString(),
  };

  return { analysis, enrichedApplyUrl, enrichedDeadline };
}
