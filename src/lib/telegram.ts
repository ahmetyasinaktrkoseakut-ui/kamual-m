import { evaluateListing } from './matcher';
import { CandidateProfile, JobListing } from './types';

export function hasTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

export async function sendDailyTelegramDigest(
  listings: JobListing[],
  profile: CandidateProfile
): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { sent: false, reason: 'Telegram env tanımlı değil' };
  }

  const topMatches = listings
    .map((l) => ({ listing: l, evalRes: evaluateListing(l, profile) }))
    .filter((x) => x.evalRes.status === 'uygun' || x.evalRes.status === 'incele')
    .sort((a, b) => b.evalRes.score - a.evalRes.score)
    .slice(0, 8);

  if (topMatches.length === 0) {
    return { sent: false, reason: 'Uygun yeni ilan bulunamadı' };
  }

  const lines = [
    `📢 *KamuRadar Günlük Tarama* (${new Date().toLocaleDateString('tr-TR')})`,
    `Profil: ${profile.highSchoolType} • KPSS ${profile.kpssScore} • ${profile.licenses.join(', ')} Ehliyet`,
    '',
    ...topMatches.map(({ listing, evalRes }, i) => {
      const badge = evalRes.status === 'uygun' ? '✅ UYGUN' : '🔎 İNCELE';
      return `${i + 1}. ${badge} (${evalRes.score}%)\n*${listing.institution}*\n${listing.title.slice(0, 90)}\n🔗 ${listing.applyUrl}`;
    }),
  ];

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: lines.join('\n'),
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    return { sent: false, reason: `Telegram HTTP ${res.status}` };
  }
  return { sent: true };
}
