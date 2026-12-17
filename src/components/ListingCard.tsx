'use client';

import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import { JobListing, RuleMatchResult } from '@/lib/types';

interface ListingCardProps {
  listing: JobListing;
  match: RuleMatchResult;
  isSaved: boolean;
  isApplied: boolean;
  isAnalyzing: boolean;
  onToggleSave: (id: string) => void;
  onToggleApplied: (id: string) => void;
  onAnalyze: (listing: JobListing) => void;
  onOpenDetail: (listing: JobListing) => void;
}

const CATEGORY_LABELS: Record<JobListing['category'], string> = {
  memur: 'Memur',
  sozlesmeli: '4/B Sözleşmeli',
  isci: 'İşçi / İŞKUR',
  merkezi_atama: 'Merkezi Atama',
  akademik: 'Akademik',
  diger: 'Kamu Alımı',
};

const SOURCE_STYLES: Record<JobListing['source'], string> = {
  kariyerkapisi: 'bg-blue-50 text-blue-700 border-blue-200',
  sbb: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  osym: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  memurlar: 'bg-slate-100 text-slate-700 border-slate-200',
  isinolsa: 'bg-violet-50 text-violet-700 border-violet-200',
};

function getDeadlineInfo(deadlineAt: string | null): {
  label: string;
  urgent: boolean;
} | null {
  if (!deadlineAt) return null;
  const diffMs = new Date(deadlineAt).getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days < 0) return { label: 'Süresi dolmuş olabilir', urgent: true };
  if (days === 0) return { label: 'Son gün!', urgent: true };
  if (days <= 5) return { label: `${days} gün kaldı`, urgent: true };
  return { label: `${days} gün kaldı`, urgent: false };
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export default function ListingCard({
  listing,
  match,
  isSaved,
  isApplied,
  isAnalyzing,
  onToggleSave,
  onToggleApplied,
  onAnalyze,
  onOpenDetail,
}: ListingCardProps) {
  const deadline = getDeadlineInfo(listing.deadlineAt);

  const statusBadge =
    match.status === 'uygun'
      ? {
          text: listing.aiAnalysis ? `AI: %${match.score} Uygun` : `Sana Uygun (%${match.score})`,
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        }
      : match.status === 'incele'
        ? {
            text: listing.aiAnalysis ? `AI: Kısmen (%${match.score})` : 'AI ile İncele',
            cls: 'bg-amber-50 text-amber-700 border-amber-200',
          }
        : {
            text: listing.aiAnalysis ? 'AI: Uygun Değil' : 'Şart Uymuyor',
            cls: 'bg-rose-50 text-rose-700 border-rose-200',
          };

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        isApplied
          ? 'border-emerald-300 ring-1 ring-emerald-100'
          : match.status === 'uygun'
            ? 'border-slate-200 shadow-xs'
            : 'border-slate-200/80'
      }`}
    >
      <div>
        {/* Top Row: Source, Category, Status */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${SOURCE_STYLES[listing.source]}`}
            >
              {listing.sourceLabel}
            </span>
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              {CATEGORY_LABELS[listing.category]}
            </span>
            {listing.kpssRequired === 'no' && (
              <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                KPSS’siz
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}
          >
            {statusBadge.text}
          </span>
        </div>

        {/* Institution + Title */}
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            {listing.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={listing.logoUrl}
                alt={listing.institution}
                className="h-full w-full object-contain p-1"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <span>{getInitials(listing.institution)}</span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">
              {listing.institution}
            </p>
            <button
              type="button"
              onClick={() => onOpenDetail(listing)}
              className="mt-0.5 text-left text-sm sm:text-[15px] font-semibold leading-snug text-slate-900 hover:text-blue-600 transition-colors line-clamp-2 cursor-pointer"
            >
              {listing.title}
            </button>
          </div>
        </div>

        {/* Meta strip: City, Quota, Deadline */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
          {listing.city && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {listing.city}
            </span>
          )}
          {listing.quota && (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              {listing.quota} Kişi
            </span>
          )}
          {(deadline || listing.dateRangeText) && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                deadline?.urgent ? 'text-rose-600' : 'text-slate-600'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {deadline ? deadline.label : listing.dateRangeText}
              {deadline && listing.dateRangeText ? ` (${listing.dateRangeText})` : ''}
            </span>
          )}
        </div>

        {/* Match reasons */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {match.reasons.slice(0, 3).map((r, idx) => (
            <span
              key={idx}
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                r.type === 'ok'
                  ? 'bg-emerald-50/80 text-emerald-700'
                  : r.type === 'warn'
                    ? 'bg-amber-50/80 text-amber-700'
                    : 'bg-rose-50/80 text-rose-700'
              }`}
            >
              {r.type === 'ok' ? '✓ ' : r.type === 'warn' ? '• ' : '✕ '}
              {r.label}
            </span>
          ))}
        </div>

        {listing.aiAnalysis && (
          <p className="mt-2.5 rounded-lg border border-blue-100 bg-blue-50/60 px-2.5 py-2 text-xs leading-relaxed text-slate-700 line-clamp-2">
            <strong className="text-blue-700">AI Özeti:</strong> {listing.aiAnalysis.summary}
          </p>
        )}
      </div>

      {/* Footer Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAnalyze(listing)}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            )}
            {listing.aiAnalysis ? 'AI Detayı Gör' : 'Gemini Analiz'}
          </button>

          <a
            href={listing.applyUrl || listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            Başvur / İlan
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleSave(listing.id)}
            title={isSaved ? 'Kaydedilenlerden çıkar' : 'Kaydet'}
            className={`rounded-lg border p-1.5 transition cursor-pointer ${
              isSaved
                ? 'border-amber-200 bg-amber-50 text-amber-600'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-amber-500' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onToggleApplied(listing.id)}
            title={isApplied ? 'Başvuru işaretini kaldır' : 'Başvurdum olarak işaretle'}
            className={`rounded-lg border p-1.5 transition cursor-pointer ${
              isApplied
                ? 'border-emerald-200 bg-emerald-50 text-emerald-600'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
