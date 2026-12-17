'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  RotateCcw,
  Server,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CERTIFICATE_OPTIONS,
  DEFAULT_PROFILE,
  LICENSE_OPTIONS,
} from '@/lib/defaultProfile';
import { TURKISH_CITIES } from '@/lib/matcher';
import { CandidateProfile, EducationLevel, KpssType } from '@/lib/types';

interface ProfileModalProps {
  open: boolean;
  profile: CandidateProfile;
  customApiKey: string;
  envStatus?: {
    hasGeminiKey: boolean;
    hasKv: boolean;
    hasTelegram: boolean;
  };
  onClose: () => void;
  onSaveProfile: (profile: CandidateProfile, customApiKey: string) => void;
}

export default function ProfileModal({
  open,
  profile,
  customApiKey,
  envStatus,
  onClose,
  onSaveProfile,
}: ProfileModalProps) {
  const [tab, setTab] = useState<'profile' | 'automation'>('profile');
  const [draft, setDraft] = useState<CandidateProfile>(profile);
  const [apiKeyDraft, setApiKeyDraft] = useState<string>(customApiKey);
  const [excludedText, setExcludedText] = useState<string>(
    profile.excludedKeywords.join(', ')
  );

  if (!open) return null;

  const toggleItem = (list: string[], val: string): string[] =>
    list.includes(val) ? list.filter((x) => x !== val) : [...list, val];

  const handleSave = () => {
    const parsedExcluded = excludedText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onSaveProfile(
      {
        ...draft,
        excludedKeywords: parsedExcluded,
      },
      apiKeyDraft.trim()
    );
    onClose();
  };

  const handleReset = () => {
    setDraft(DEFAULT_PROFILE);
    setExcludedText(DEFAULT_PROFILE.excludedKeywords.join(', '));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Aday Profilim & Otomasyon Ayarları
              </h2>
              <p className="text-xs text-slate-500">
                İlan filtreleri, KPSS puanı, belgeler ve Gemini / Vercel ayarları
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`border-b-2 px-3 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'profile'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Aday Profilim (Şartlarım)
          </button>
          <button
            type="button"
            onClick={() => setTab('automation')}
            className={`border-b-2 px-3 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'automation'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Gemini API & Vercel Otomasyonu
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'profile' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Öğrenim Düzeyi
                  </label>
                  <select
                    value={draft.educationLevel}
                    onChange={(e) => {
                      const val = e.target.value as EducationLevel;
                      const kpssMap: Record<EducationLevel, KpssType> = {
                        ilkogretim: 'P94',
                        ortaogretim: 'P94',
                        onlisans: 'P93',
                        lisans: 'P3',
                      };
                      setDraft({
                        ...draft,
                        educationLevel: val,
                        kpssType: kpssMap[val],
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="ilkogretim">İlköğretim / Ortaokul</option>
                    <option value="ortaogretim">Ortaöğretim (Lise)</option>
                    <option value="onlisans">Ön Lisans</option>
                    <option value="lisans">Lisans</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lise / Bölüm Türü
                  </label>
                  <input
                    type="text"
                    value={draft.highSchoolType}
                    onChange={(e) =>
                      setDraft({ ...draft, highSchoolType: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    placeholder="Örn: İmam Hatip Lisesi"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    KPSS Puanı ({draft.kpssType})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={draft.kpssScore}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        kpssScore: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 w-full cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.includeKpssFree}
                      onChange={(e) =>
                        setDraft({ ...draft, includeKpssFree: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      KPSS’siz / Kura alımlarını dahil et
                    </span>
                  </label>
                </div>
              </div>

              {/* Licenses */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Sürücü Belgesi (Ehliyet) Sınıflarım
                </label>
                <div className="flex flex-wrap gap-2">
                  {LICENSE_OPTIONS.map((lic) => {
                    const active = draft.licenses.includes(lic);
                    return (
                      <button
                        key={lic}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            licenses: toggleItem(draft.licenses, lic),
                          })
                        }
                        className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {lic} Sınıfı
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Certificates */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Sahip Olduğum Sertifikalar (Yoksa boş bırakın)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CERTIFICATE_OPTIONS.map((c) => {
                    const active = draft.certificates.includes(c.code);
                    return (
                      <label
                        key={c.code}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition ${
                          active
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() =>
                            setDraft({
                              ...draft,
                              certificates: toggleItem(draft.certificates, c.code),
                            })
                          }
                          className="h-4 w-4 rounded accent-emerald-600"
                        />
                        {c.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Preferred City */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Öncelikli Şehir (Boş bırakılırsa Tüm Türkiye)
                </label>
                <select
                  value={draft.preferredCities[0] || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferredCities: e.target.value ? [e.target.value] : [],
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Tüm Türkiye (Yer fark etmez)</option>
                  {TURKISH_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              {/* Excluded keywords */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hariç Tutulacak Görevler (Virgülle ayırın)
                </label>
                <input
                  type="text"
                  value={excludedText}
                  onChange={(e) => setExcludedText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Örn: gassal, öğretim üyesi — bu kelimeler geçen ilanlar otomatik olarak elenir.
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* System status cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <KeyRound className="h-4 w-4 text-blue-600" />
                    Gemini API
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    {envStatus?.hasGeminiKey
                      ? '✓ Sunucu Env Bağlı'
                      : apiKeyDraft
                        ? '✓ Tarayıcı Anahtarı Girili'
                        : '• Henüz tanımlanmadı'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Server className="h-4 w-4 text-emerald-600" />
                    Günlük Cron
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    ✓ Her gün 09:00 TR (0 6 * * *)
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                    Önbellek / Bildirim
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    {envStatus?.hasKv ? '✓ KV Redis Bağlı' : '✓ Akıllı Bellek/CDN'}
                    {envStatus?.hasTelegram ? ' • Telegram Aktif' : ''}
                  </p>
                </div>
              </div>

              {/* Local Gemini Key input */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <label className="block text-xs font-bold text-slate-900 mb-1">
                  Geçici Gemini API Key (İsteğe bağlı — Tarayıcıda saklanır)
                </label>
                <input
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Vercel’de yayınladığınızda <strong>Settings → Environment Variables</strong>{' '}
                  kısmına <code>GEMINI_API_KEY</code> eklemeniz yeterlidir; o zaman buraya anahtar
                  yazmanıza gerek kalmaz ve günlük otomatik cron taramaları da Gemini AI kullanır.
                </p>
              </div>

              {/* Vercel Env guide */}
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-xs text-slate-200">
                <p className="font-bold text-white mb-2">
                  Vercel Ortam Değişkenleri (Environment Variables)
                </p>
                <pre className="overflow-x-auto text-[11px] leading-relaxed text-emerald-300">
{`GEMINI_API_KEY=AIzaSy...          # Zorunlu (AI analiz için)
GEMINI_MODEL=gemini-2.5-flash     # Opsiyonel (varsayılan bu)
CRON_SECRET=rastgele-gizli-metin  # Günlük cron güvenliği için
TELEGRAM_BOT_TOKEN=...            # Opsiyonel (Sabah özet bildirimi)
TELEGRAM_CHAT_ID=...              # Opsiyonel`}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Varsayılana Dön
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 cursor-pointer"
            >
              Kaydet ve Uygula
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
