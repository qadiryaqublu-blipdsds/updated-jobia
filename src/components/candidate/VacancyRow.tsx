import React, { useEffect, useRef, useState } from 'react';
import { Vacancy } from '../../types';
import {
  Link2,
  Heart,
  Bookmark,
  BookmarkCheck,
  Send,
  MapPin,
  Zap,
  Eye,
  Sparkles,
  Check,
} from 'lucide-react';

/**
 * One vacancy in the job list.
 *
 * A slim action rail lives on the RIGHT edge of every row: share link · WhatsApp · Telegram · like.
 * - When a row first scrolls into view it slides the rail out, then tucks it away after 3 s,
 *   leaving a small heart "tip" that invites a tap.
 * - Tap the tip, or swipe the row left (touch, pen or mouse), to open it again; it auto-hides
 *   after 3 s without interaction (hover / focus pauses the timer).
 * - Double-tap / double-click the row to like it (TikTok-style), with a heart burst.
 * Only one row is opened manually at a time (parent controls isOpen / onOpenChange).
 */

const TIP_WIDTH = 20;
const BTN_WIDTH = 52;
const OPEN_THRESHOLD = 24;
const DRAG_START = 8;
const AUTO_HIDE_MS = 3000;

// rows that already did their intro reveal during this page visit
const revealedOnce = new Set<string>();

interface VacancyRowProps {
  vacancy: Vacancy;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isLiked: boolean;
  onToggleLike: () => void;
  isBookmarked: boolean;
  onToggleBookmark?: () => void;
  onSelect: () => void;
  onSelectCompany?: () => void;
  onQuickApply?: () => void;
  matchScore?: number | null;
  onToast?: (msg: string) => void;
  /** Slide the rail out once when the row first scrolls into view, then tuck it away. */
  autoReveal?: boolean;
  /** Delay before the intro reveal (ms), used to stagger rows into a gentle wave. */
  revealDelay?: number;
}

export const WhatsAppIcon = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm5.8 14.05c-.24.68-1.42 1.3-1.95 1.35-.5.05-.97.23-3.27-.68-2.76-1.09-4.5-3.92-4.64-4.1-.13-.18-1.1-1.47-1.1-2.8 0-1.33.7-1.99.95-2.26.24-.27.53-.34.71-.34h.51c.16 0 .38-.06.6.46.23.54.77 1.87.84 2 .07.14.11.3.02.48-.09.18-.13.29-.27.45-.13.16-.28.35-.4.47-.13.13-.27.28-.12.55.16.27.7 1.15 1.5 1.86 1.03.92 1.9 1.2 2.17 1.34.27.13.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.6-.14.25.09 1.57.74 1.84.88.27.13.45.2.52.31.06.12.06.66-.18 1.34Z" />
  </svg>
);

export const formatSalary = (v: Vacancy) => {
  if (v.hideSalary) return null;
  const min = v.salaryMin ?? v.minSalary;
  const max = v.salaryMax ?? v.maxSalary;
  const cur = v.currency || 'AZN';
  if (min && max) return `${min}–${max} ${cur}`;
  if (min) return `${min}+ ${cur}`;
  if (max) return `≤ ${max} ${cur}`;
  return null;
};

const AZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
const fmtDate = (d: Date, withYear = false) =>
  `${d.getDate()} ${AZ_MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;

export const daysSince = (iso?: string) => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86400000);
};

export const formatPosted = (iso?: string) => {
  const d = daysSince(iso);
  if (d === null) return iso || '';
  if (d <= 0) return 'Bu gün';
  if (d === 1) return 'Dünən';
  if (d < 7) return `${d} gün əvvəl`;
  return fmtDate(new Date(iso!));
};

export const formatDeadline = (iso?: string) => {
  if (!iso) return null;
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return fmtDate(t, true);
};

export const buildVacancyShareUrl = (id: string) => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://jobia.az';
  return `${origin}/?job=${encodeURIComponent(id)}`;
};

export const vacancyShareText = (v: Vacancy) =>
  `${v.title} — ${v.companyName}${v.city ? `, ${v.city}` : ''} | jobia.az`;

export const vacancyShareLinks = (v: Vacancy) => {
  const url = buildVacancyShareUrl(v.id);
  const text = vacancyShareText(v);
  return {
    url,
    text,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  };
};

/** Native share sheet on touch devices, clipboard elsewhere. Returns 'shared' | 'copied' | 'cancelled' | 'failed'. */
export const shareVacancyLink = async (v: Vacancy): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> => {
  const { url, text } = vacancyShareLinks(v);
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: v.title, text, url });
      return 'shared';
    } catch (err: any) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
};

export const VacancyRow: React.FC<VacancyRowProps> = ({
  vacancy,
  isOpen,
  onOpenChange,
  isLiked,
  onToggleLike,
  isBookmarked,
  onToggleBookmark,
  onSelect,
  onSelectCompany,
  onQuickApply,
  matchScore,
  onToast,
  autoReveal = true,
  revealDelay = 0,
}) => {
  const [dragX, setDragX] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [burst, setBurst] = useState(0);
  const [autoOpen, setAutoOpen] = useState(false);
  const [engaged, setEngaged] = useState(false); // hovered or focused → pause auto-hide
  const rowRef = useRef<HTMLDivElement>(null);

  const start = useRef<{ x: number; y: number; base: number; axis: 'x' | 'y' | null } | null>(null);
  const movedRef = useRef(false);
  const lastTapRef = useRef(0);
  const singleTapTimer = useRef<number | null>(null);

  const shown = isOpen || autoOpen;
  const offset = dragX ?? (shown ? -BTN_WIDTH : 0);
  const salary = formatSalary(vacancy);
  const deadline = formatDeadline(vacancy.deadline);
  const age = daysSince(vacancy.createdAt || vacancy.postedDate);
  const isNew = age !== null && age <= 3;
  const shareUrl = buildVacancyShareUrl(vacancy.id);

  const closeRail = () => {
    setAutoOpen(false);
    if (isOpen) onOpenChange(false);
  };

  // intro reveal: once per row per page visit, when ≥60% of it is on screen
  useEffect(() => {
    const el = rowRef.current;
    if (!autoReveal || !el || revealedOnce.has(vacancy.id) || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let timer: number | null = null;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          io.disconnect();
          revealedOnce.add(vacancy.id);
          timer = window.setTimeout(() => setAutoOpen(true), 350 + revealDelay);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [autoReveal, revealDelay, vacancy.id]);

  // auto-hide 3 s after opening, paused while hovered / focused / dragged
  useEffect(() => {
    if (!shown || engaged || dragX !== null) return;
    const t = window.setTimeout(closeRail, AUTO_HIDE_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, engaged, dragX, isOpen]);

  useEffect(
    () => () => {
      if (singleTapTimer.current) window.clearTimeout(singleTapTimer.current);
    },
    []
  );

  // ───── swipe (pointer events cover touch, pen and mouse) ─────
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-no-swipe]')) return;
    start.current = { x: e.clientX, y: e.clientY, base: shown ? -BTN_WIDTH : 0, axis: null };
    movedRef.current = false;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (s.axis === 'x') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (s.axis !== 'x') return;
    movedRef.current = true;
    // swipe LEFT opens; a little rubber-band past either end
    let next = s.base + dx;
    if (next < -BTN_WIDTH) next = -BTN_WIDTH + (next + BTN_WIDTH) * 0.25;
    if (next > 0) next = next * 0.15;
    setDragX(next);
  };

  const endDrag = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.axis !== 'x' || dragX === null) {
      setDragX(null);
      return;
    }
    const shouldOpen = s.base === 0 ? dragX < -OPEN_THRESHOLD : dragX < -BTN_WIDTH + OPEN_THRESHOLD;
    setDragX(null);
    if (shouldOpen) onOpenChange(true);
    else closeRail();
  };

  // ───── tap / double-tap ─────
  const like = () => {
    if (!isLiked) setBurst((b) => b + 1);
    onToggleLike();
  };

  const onRowClick = (e: React.MouseEvent) => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('[data-no-swipe]')) return;
    if (shown) {
      closeRail();
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      // double tap → like (never un-like by accident)
      lastTapRef.current = 0;
      if (singleTapTimer.current) window.clearTimeout(singleTapTimer.current);
      if (!isLiked) like();
      else setBurst((b) => b + 1);
      return;
    }
    lastTapRef.current = now;
    singleTapTimer.current = window.setTimeout(() => onSelect(), 280);
  };

  // ───── actions ─────
  const copyLink = async () => {
    const result = await shareVacancyLink(vacancy);
    if (result === 'copied') {
      setCopied(true);
      onToast?.('Vakansiya linki kopyalandı.');
      window.setTimeout(() => setCopied(false), 1600);
    } else if (result === 'failed') {
      onToast?.(`Link: ${shareUrl}`);
    }
  };

  const { whatsapp: waUrl, telegram: tgUrl } = vacancyShareLinks(vacancy);

  const posted = formatPosted(vacancy.createdAt || vacancy.postedDate);

  const bookmarkBtn = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleBookmark?.();
      }}
      aria-label={isBookmarked ? 'Saxlananlardan sil' : 'Yadda saxla'}
      aria-pressed={isBookmarked}
      className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
        isBookmarked
          ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#007a40]'
          : 'border-[#e6eee9] text-slate-400 hover:text-slate-700 hover:border-slate-300'
      }`}
    >
      {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
    </button>
  );

  const applyBtn = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onQuickApply ? onQuickApply() : onSelect();
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#00a859] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#00914c] active:bg-[#007a40] cursor-pointer"
    >
      <Send className="w-3.5 h-3.5" />
      Müraciət et
    </button>
  );

  const railBtn =
    'flex-1 w-full flex items-center justify-center rounded-xl transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a859]/50 cursor-pointer';

  return (
    <div
      ref={rowRef}
      className="vacancy-row relative overflow-hidden rounded-2xl bg-[#ecfdf5]"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setEngaged(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setEngaged(false)}
      onFocus={(e) => (e.target as HTMLElement).matches?.(':focus-visible') && setEngaged(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setEngaged(false)}
    >
      {/* Action buttons, revealed on the right when the card slides left */}
      <div className="absolute inset-y-0 right-0" style={{ width: BTN_WIDTH }} data-no-swipe>
        <div
          className={`flex h-full flex-col gap-1 py-1.5 pr-1.5 transition-opacity duration-200 ${shown || dragX !== null ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden={!shown}
        >
          <button
            type="button"
            tabIndex={shown ? 0 : -1}
            onClick={copyLink}
            title="Linki paylaş"
            aria-label="Linki paylaş"
            className={`${railBtn} ${copied ? 'bg-[#00a859] text-white' : 'bg-white text-slate-700 hover:text-[#007a40]'}`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={shown ? 0 : -1}
            title="WhatsApp ilə göndər"
            aria-label="WhatsApp ilə göndər"
            className={`${railBtn} bg-white text-[#25D366] hover:bg-[#25D366] hover:text-white`}
          >
            <WhatsAppIcon className="w-4 h-4" />
          </a>
          <a
            href={tgUrl}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={shown ? 0 : -1}
            title="Telegram ilə göndər"
            aria-label="Telegram ilə göndər"
            className={`${railBtn} bg-white text-[#229ED9] hover:bg-[#229ED9] hover:text-white`}
          >
            <Send className="w-4 h-4 -translate-x-px translate-y-px" />
          </a>
          <button
            type="button"
            tabIndex={shown ? 0 : -1}
            onClick={like}
            title={isLiked ? 'Bəyənməni geri al' : 'Bəyən'}
            aria-label={isLiked ? 'Bəyənməni geri al' : 'Bəyən'}
            aria-pressed={isLiked}
            className={`${railBtn} ${isLiked ? 'bg-rose-500 text-white' : 'bg-white text-rose-500 hover:bg-rose-50'}`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tip: always visible, slides with the card and invites a tap */}
      <button
        type="button"
        onClick={() => (shown ? closeRail() : onOpenChange(true))}
        aria-label={shown ? 'Paylaşım panelini bağla' : 'Paylaş və bəyən'}
        aria-expanded={shown}
        title="Paylaş və bəyən"
        data-no-swipe
        className={`group/tip absolute inset-y-0 right-0 z-[1] flex flex-col items-center justify-center gap-1 rounded-r-2xl bg-[#ecfdf5] text-rose-500 hover:bg-[#dcfce7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00a859]/50 cursor-pointer ${
          dragX === null ? 'transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]' : ''
        }`}
        style={{ width: TIP_WIDTH, transform: `translateX(${offset}px)` }}
      >
        <Heart className={`vacancy-tip-heart w-3 h-3 ${isLiked ? 'fill-current' : ''} ${shown ? 'opacity-0' : ''}`} />
        <span className={`h-5 w-[3px] rounded-full bg-[#00a859]/35 transition-all group-hover/tip:h-7 group-hover/tip:bg-[#00a859] ${shown ? 'opacity-0' : ''}`} />
      </button>

      {/* Foreground card */}
      <article
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onRowClick}
        style={{ transform: `translateX(${offset}px)`, marginRight: TIP_WIDTH, touchAction: 'pan-y' }}
        className={`group relative flex min-h-[148px] sm:min-h-[120px] select-none cursor-pointer items-stretch gap-3 sm:gap-5 rounded-2xl border bg-white p-4 sm:px-5 sm:py-4 ${
          dragX === null ? 'transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]' : ''
        } ${shown ? 'border-[#a7f3d0] shadow-[8px_0_24px_-12px_rgba(0,122,64,0.3)]' : 'border-[#e6eee9] hover:border-[#a7f3d0]'}`}
      >
        {/* logo */}
        {vacancy.companyLogo ? (
          <img
            src={vacancy.companyLogo}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-12 w-12 shrink-0 rounded-xl border border-[#e6eee9] bg-white object-contain p-1 self-start sm:self-center"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center self-start sm:self-center rounded-xl bg-[#ecfdf5] text-sm font-bold text-[#007a40]">
            {vacancy.companyName.slice(0, 2).toUpperCase()}
          </div>
        )}

        {/* main info */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-[#007a40] transition-colors">
                  {vacancy.title}
                </h3>
                {isLiked && <Heart className="w-3.5 h-3.5 shrink-0 fill-rose-500 text-rose-500" aria-label="Bəyənilib" />}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500 min-w-0">
                <span
                  data-no-swipe
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCompany?.();
                  }}
                  className="truncate font-medium text-slate-700 hover:text-[#00a859]"
                >
                  {vacancy.companyName}
                </span>
                {vacancy.city && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="inline-flex shrink-0 items-center gap-0.5">
                      <MapPin className="w-3 h-3" />
                      {vacancy.city}
                    </span>
                  </>
                )}
              </p>
            </div>
            {/* bookmark (mobile: top-right) */}
            <span className="sm:hidden" data-no-swipe>
              {bookmarkBtn}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            {isNew && <span className="rounded-md bg-[#ecfdf5] px-1.5 py-0.5 text-[#007a40]">Yeni</span>}
            {vacancy.isFeatured && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700">VIP</span>}
            {vacancy.employmentType && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">{vacancy.employmentType}</span>
            )}
            {onQuickApply && (
              <span className="inline-flex items-center gap-0.5 font-medium text-[#00a859]">
                <Zap className="w-3 h-3" /> Bir toxunuşla
              </span>
            )}
            {typeof matchScore === 'number' && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#ecfdf5] px-1.5 py-0.5 text-[#007a40]">
                <Sparkles className="w-3 h-3" /> %{matchScore} uyğun
              </span>
            )}
          </div>

          {/* mobile bottom row: salary · date | apply */}
          <div className="mt-3 flex items-center justify-between gap-2 sm:hidden">
            <div className="min-w-0">
              <p className={`text-[14px] font-bold leading-tight ${salary ? 'text-slate-900' : 'text-slate-500'}`}>{salary || 'Razılaşma ilə'}</p>
              <p className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                <span>{posted}</span>
                {typeof vacancy.viewsCount === 'number' && (
                  <span className="inline-flex items-center gap-0.5">
                    <Eye className="w-3 h-3" /> {vacancy.viewsCount}
                  </span>
                )}
              </p>
            </div>
            <span data-no-swipe>{applyBtn}</span>
          </div>
        </div>

        {/* desktop: salary + dates */}
        <div className="hidden sm:flex flex-col items-end justify-center gap-1 w-44 shrink-0 text-[13px]">
          <span className={`font-bold ${salary ? 'text-slate-900' : 'text-slate-500 font-semibold'}`}>{salary || 'Razılaşma ilə'}</span>
          <span className="flex items-center gap-2 text-[12px] text-slate-400">
            <span>{posted}</span>
            {typeof vacancy.viewsCount === 'number' && (
              <span className="inline-flex items-center gap-0.5">
                <Eye className="w-3 h-3" /> {vacancy.viewsCount}
              </span>
            )}
          </span>
          {deadline && <span className="text-[11px] text-slate-400">Son tarix: {deadline}</span>}
        </div>

        {/* desktop: actions */}
        <div className="hidden sm:flex items-center gap-2 shrink-0" data-no-swipe>
          {bookmarkBtn}
          {applyBtn}
        </div>

        {/* double-tap heart burst */}
        {burst > 0 && (
          <span key={burst} aria-hidden className="vacancy-heart-burst pointer-events-none absolute inset-0 flex items-center justify-center">
            <Heart className="w-16 h-16 fill-rose-500 text-rose-500 drop-shadow-lg" />
          </span>
        )}
      </article>
    </div>
  );
};

export default VacancyRow;
