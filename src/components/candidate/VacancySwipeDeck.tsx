import React, { useEffect, useRef, useState } from 'react';
import { Vacancy } from '../../types';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Link2,
  Send,
  MapPin,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Clock,
  Check,
  Sparkles,
  Laptop,
} from 'lucide-react';
import { WhatsAppIcon, formatSalary, formatPosted, formatDeadline, daysSince, vacancyShareLinks, shareVacancyLink } from './VacancyRow';

/**
 * "Sürüşdür" view: one big vacancy card at a time, swiped sideways like stories.
 * Native horizontal scroll-snap (works with touch, trackpad and mouse wheel),
 * plus Previous / Next buttons and ← → keys.
 */

interface VacancySwipeDeckProps {
  vacancies: Vacancy[];
  likedIds: string[];
  savedJobIds: string[];
  onToggleLike: (id: string) => void;
  onToggleBookmark?: (id: string) => void;
  onSelect: (v: Vacancy) => void;
  onQuickApply?: (v: Vacancy) => void;
  matchScores?: Record<string, number>;
  onToast?: (msg: string) => void;
}

const WORKPLACE_LABEL: Record<string, string> = { remote: 'Məsafədən', hybrid: 'Hibrid', 'on-site': 'Ofisdə' };

export const VacancySwipeDeck: React.FC<VacancySwipeDeckProps> = ({
  vacancies,
  likedIds,
  savedJobIds,
  onToggleLike,
  onToggleBookmark,
  onSelect,
  onQuickApply,
  matchScores = {},
  onToast,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // track current card
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => {
      const w = el.clientWidth || 1;
      setIndex(Math.min(vacancies.length - 1, Math.max(0, Math.round(el.scrollLeft / w))));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [vacancies.length]);

  // reset when the result set changes
  useEffect(() => {
    scrollerRef.current?.scrollTo({ left: 0 });
    setIndex(0);
  }, [vacancies]);

  const goTo = (i: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    const next = Math.min(vacancies.length - 1, Math.max(0, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goTo(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(index - 1);
    }
  };

  const copy = async (v: Vacancy) => {
    const r = await shareVacancyLink(v);
    if (r === 'copied') {
      setCopiedId(v.id);
      onToast?.('Vakansiya linki kopyalandı.');
      window.setTimeout(() => setCopiedId(null), 1600);
    } else if (r === 'failed') {
      onToast?.(`Link: ${vacancyShareLinks(v).url}`);
    }
  };

  if (vacancies.length === 0) return null;

  const iconBtn =
    'flex h-11 w-11 items-center justify-center rounded-full border border-[#e3ece6] bg-white transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a859]/50';

  return (
    <div className="space-y-3" onKeyDown={onKeyDown}>
      <div
        ref={scrollerRef}
        tabIndex={0}
        aria-roledescription="karusel"
        aria-label="Vakansiyalar"
        className="vacancy-deck flex snap-x snap-mandatory overflow-x-auto rounded-[28px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00a859]/40"
      >
        {vacancies.map((v, i) => {
          const salary = formatSalary(v);
          const liked = likedIds.includes(v.id);
          const saved = savedJobIds.includes(v.id);
          const age = daysSince(v.createdAt || v.postedDate);
          const deadline = formatDeadline(v.deadline);
          const links = vacancyShareLinks(v);
          const score = matchScores[v.id];
          return (
            <article
              key={v.id}
              aria-roledescription="slayd"
              aria-label={`${i + 1} / ${vacancies.length}: ${v.title}`}
              className="w-full shrink-0 snap-center px-0.5"
            >
              <div className="grid h-full overflow-hidden rounded-[28px] border border-[#dce9df] bg-white md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                {/* visual side */}
                <div className="relative flex flex-col justify-between gap-6 overflow-hidden bg-[#0b2a1c] p-6 sm:p-8 text-white min-h-[260px]">
                  <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(156,232,187,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(156,232,187,0.07)_1px,transparent_1px)] [background-size:28px_28px]" />
                  <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#00a859]/30 blur-3xl" />
                  <div className="relative flex items-center gap-3">
                    {v.companyLogo ? (
                      <img src={v.companyLogo} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-2xl bg-white object-contain p-1" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-sm font-bold text-[#007a40]">
                        {v.companyName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#c9eed8]">{v.companyName}</p>
                      <p className="flex items-center gap-1 text-xs text-[#9ce8bb]/80">
                        <MapPin className="w-3 h-3" /> {v.city || v.location}
                      </p>
                    </div>
                  </div>

                  <div className="relative">
                    <div className="mb-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      {age !== null && age <= 3 && <span className="rounded-full bg-[#00a859] px-2 py-0.5">Yeni</span>}
                      {v.isFeatured && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-amber-950">VIP</span>}
                      {typeof score === 'number' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
                          <Sparkles className="w-3 h-3" /> %{score} uyğun
                        </span>
                      )}
                    </div>
                    <h3 className="cv-studio-heading text-2xl sm:text-[32px] font-extrabold leading-[1.1]">{v.title}</h3>
                    <p className="mt-3 text-xl font-bold text-[#9ce8bb]">{salary || 'Maaş razılaşma ilə'}</p>
                  </div>

                  <div className="relative flex flex-wrap gap-2 text-xs text-[#c9eed8]">
                    {v.employmentType && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1">
                        <Briefcase className="w-3 h-3" /> {v.employmentType}
                      </span>
                    )}
                    {v.workplaceType && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1">
                        <Laptop className="w-3 h-3" /> {WORKPLACE_LABEL[v.workplaceType] || v.workplaceType}
                      </span>
                    )}
                    {v.experienceLevel && (
                      <span className="rounded-full border border-white/15 px-2.5 py-1">{v.experienceLevel}</span>
                    )}
                  </div>
                </div>

                {/* detail side */}
                <div className="flex flex-col gap-4 p-6 sm:p-8">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {formatPosted(v.createdAt || v.postedDate)}
                    </span>
                    {deadline && <span>Son tarix: {deadline}</span>}
                  </div>
                  <p className="line-clamp-4 text-[15px] leading-relaxed text-slate-600">{v.description}</p>
                  {v.requirements?.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {v.requirements.slice(0, 3).map((r) => (
                        <li key={r} className="flex gap-2">
                          <Check className="mt-0.5 w-4 h-4 shrink-0 text-[#00a859]" />
                          <span className="line-clamp-2">{r}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {v.skills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {v.skills.slice(0, 6).map((sk) => (
                        <span key={sk} className="rounded-lg bg-[#f3f8f5] px-2 py-1 text-xs font-medium text-slate-700">
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto space-y-3 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copy(v)}
                        aria-label="Linki paylaş"
                        title="Linki paylaş"
                        className={`${iconBtn} ${copiedId === v.id ? 'bg-[#00a859] text-white border-[#00a859]' : 'text-slate-700'}`}
                      >
                        {copiedId === v.id ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                      </button>
                      <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp ilə göndər" title="WhatsApp" className={`${iconBtn} text-[#25D366]`}>
                        <WhatsAppIcon className="w-4 h-4" />
                      </a>
                      <a href={links.telegram} target="_blank" rel="noopener noreferrer" aria-label="Telegram ilə göndər" title="Telegram" className={`${iconBtn} text-[#229ED9]`}>
                        <Send className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onToggleLike(v.id)}
                        aria-pressed={liked}
                        aria-label={liked ? 'Bəyənməni geri al' : 'Bəyən'}
                        className={`${iconBtn} ${liked ? 'bg-rose-500 border-rose-500 text-white' : 'text-rose-500'}`}
                      >
                        <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark?.(v.id)}
                        aria-pressed={saved}
                        aria-label={saved ? 'Saxlananlardan sil' : 'Yadda saxla'}
                        className={`${iconBtn} ml-auto ${saved ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#007a40]' : 'text-slate-500'}`}
                      >
                        {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onSelect(v)}
                        className="h-12 flex-1 rounded-2xl border border-[#dce9df] text-sm font-semibold text-slate-800 hover:bg-[#f6fbf8] cursor-pointer"
                      >
                        Ətraflı bax
                      </button>
                      <button
                        type="button"
                        onClick={() => (onQuickApply ? onQuickApply(v) : onSelect(v))}
                        className="inline-flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-[#00a859] text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(0,168,89,0.8)] hover:bg-[#00914c] cursor-pointer"
                      >
                        <Send className="w-4 h-4" /> Müraciət et
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* controls */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 flex-1 items-center gap-1" aria-hidden>
          {vacancies.slice(0, 12).map((v, i) => (
            <span
              key={v.id}
              className={`h-1.5 rounded-full transition-all ${i === index ? 'w-7 bg-[#00a859]' : 'w-1.5 bg-[#cfe3d6]'}`}
            />
          ))}
          <span className="ml-2 text-xs font-medium text-slate-500">
            {index + 1} / {vacancies.length}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            aria-label="Əvvəlki vakansiya"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#dce9df] bg-white text-slate-700 hover:bg-[#f6fbf8] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            disabled={index >= vacancies.length - 1}
            aria-label="Növbəti vakansiya"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#00a859] text-white hover:bg-[#00914c] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default VacancySwipeDeck;
