'use client';

import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { CandidateProfile, JobListing, RuleMatchResult } from '@/lib/types';

interface AnalysisDrawerProps {
  listing: JobListing | null;
  match: RuleMatchResult | null;
  profile: CandidateProfile;
  isAnalyzing: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onRunAnalysis: (listing: JobListing, force?: boolean) => void;
}

export default function AnalysisDrawer({
  listing,
  match,
  profile,
  isAnalyzing,
  errorMsg,
  onClose,
  onRunAnalysis,
}: AnalysisDrawerProps) {
  if (!listing) return null;

  const ai = listing.aiAnalysis;

  const verdictStyle =
    ai?.verdict === 'UYGUN'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : ai?.verdict === 'KISMEN_UYGUN' || ai?.verdict === 'INCELEME_GEREKLI'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-rose-200 bg-rose-50 text-rose-800';

  const verdictLabel =
    ai?.verdict === 'UYGUN'
      ? 'Şartlarınıza Uygun — Başvurabilirsiniz'
      : ai?.verdict === 'KISMEN_UYGUN'
        ? 'Kısmen Uygun — Alt Kadroları Kontrol Edin'
        : ai?.verdict === 'INCELEME_GEREKLI'
          ? 'Ek İnceleme Gerekli'
          : 'Şartlarınızla Uyumsuz';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {listing.sourceLabel}
            </span>
            <p className="mt-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {listing.institution}
            </p>
            <h2 className="mt-0.5 text-base font-bold text-slate-900 leading-snug">
              {listing.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Candidate Quick Context */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Aktif Profil:</span>{' '}
            {profile.highSchoolType} • KPSS {profile.kpssType}: {profile.kpssScore} •{' '}
            {profile.licenses.join(', ') || 'Ehliyet yok'} Ehliyet •{' '}
            {profile.certificates.length > 0
              ? `Sertifikalar: ${profile.certificates.join(', ')}`
              : 'Ek sertifika yok'}
          </div>

          {/* Rule Match Section */}
          {match && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Hızlı Kural Taraması
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {match.reasons.map((r, i) => (
                  <span
                    key={i}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                      r.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-700'
                        : r.type === 'warn'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {r.type === 'ok' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : r.type === 'warn' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {r.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Gemini AI Analysis Box */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Gemini AI Derin İlan & PDF Analizi
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onRunAnalysis(listing, true)}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    İnceleniyor...
                  </>
                ) : ai ? (
                  'Yeniden Analiz Et'
                ) : (
                  'Analizi Başlat'
                )}
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            {isAnalyzing && !ai && (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                <p className="mt-2.5 text-xs font-medium text-slate-600">
                  Resmî ilan metni / PDF indiriliyor ve şartlarınızla karşılaştırılıyor...
                </p>
              </div>
            )}

            {!isAnalyzing && !ai && !errorMsg && (
              <p className="text-xs leading-relaxed text-slate-500">
                “Analizi Başlat” butonuna bastığınızda sistem ilanın tam metnini veya resmî PDF
                dosyasını indirir, Gemini AI ile tüm kadroları tarar ve ortaöğretim / KPSS{' '}
                {profile.kpssScore} / {profile.licenses.join(', ')} ehliyet şartlarınıza göre net
                rapor çıkarır.
              </p>
            )}

            {ai && (
              <div className="space-y-4 mt-2">
                <div className={`rounded-xl border px-3.5 py-2.5 ${verdictStyle}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{verdictLabel}</span>
                    <span className="text-sm font-extrabold">%{ai.matchScore}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed">{ai.summary}</p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-center gap-1 text-slate-500 font-medium">
                      <GraduationCap className="h-3.5 w-3.5" />
                      Öğrenim Şartı
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">{ai.educationRequired}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-center gap-1 text-slate-500 font-medium">
                      <Calendar className="h-3.5 w-3.5" />
                      KPSS / Son Tarih
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">
                      {ai.kpssRequired === false
                        ? 'KPSS Şartsız'
                        : ai.minKpssScore
                          ? `En az ${ai.minKpssScore} KPSS`
                          : ai.kpssRequired
                            ? 'KPSS Gerekli'
                            : 'Belirsiz'}
                      {ai.deadline ? ` • ${ai.deadline}` : ''}
                    </p>
                  </div>
                </div>

                {ai.eligiblePositions.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-emerald-700 mb-1.5">
                      Başvurabileceğiniz Alt Kadrolar
                    </h4>
                    <ul className="space-y-1">
                      {ai.eligiblePositions.map((pos, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-1.5 text-xs text-slate-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                          <span>{pos}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {ai.missingRequirements.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-rose-700 mb-1.5">
                      Eksik / Dikkat Edilmesi Gereken Şartlar
                    </h4>
                    <ul className="space-y-1">
                      {ai.missingRequirements.map((req, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-1.5 text-xs text-slate-700"
                        >
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 mt-0.5" />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <span className="font-bold text-slate-800">Nasıl Başvurulur: </span>
                  <span className="text-slate-700">{ai.howToApply}</span>
                </div>
              </div>
            )}
          </div>

          {/* Raw Summary */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              İlan Özeti
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
              {listing.rawSummary}
            </p>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="border-t border-slate-200 px-5 py-3.5 bg-slate-50 flex items-center justify-between gap-3">
          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            Kaynak Sayfayı Aç
          </a>
          <a
            href={listing.applyUrl || listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition"
          >
            Resmî Başvuruya Git
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
