import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Vacancy, User, CVData } from '../../types';
import {
  Search,
  MapPin,
  Briefcase,
  Bookmark,
  BookmarkCheck,
  TrendingUp,
  SlidersHorizontal,
  Sparkles,
  Building2,
  Calculator,
  X,
  Heart,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  PanelLeftClose,
  Map as MapIcon,
  Settings2,
  Rows3,
  GalleryHorizontal,
  ArrowUpDown,
  Loader2,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';
import { calculateApplicationMatchScore } from '../../utils/applicationMatcher';
import { VacancyRow, daysSince } from './VacancyRow';
import { VacancySwipeDeck } from './VacancySwipeDeck';

/* ───────────────────────── storage helpers ───────────────────────── */

const LIKED_KEY = 'jobia_liked_vacancies';
const SWIPE_HINT_KEY = 'jobia_swipe_hint_seen';
const VIEW_KEY = 'jobia_jobs_view';
const SIDEBAR_KEY = 'jobia_jobs_filters_collapsed';

const readJSON = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJSON = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

/* ───────────────────────── filter model ───────────────────────── */

type SortBy = 'newest' | 'salary' | 'match' | 'deadline';
type Posted = 'any' | '1' | '3' | '7' | '30';

interface Filters {
  category: string;
  city: string;
  minSalary: number;
  workplace: string;
  employment: string;
  experience: string;
  posted: Posted;
}

const EMPTY_FILTERS: Filters = {
  category: 'all',
  city: 'all',
  minSalary: 0,
  workplace: 'all',
  employment: 'all',
  experience: 'all',
  posted: 'any',
};

const SALARY_STEPS = [0, 500, 1000, 1500, 2000, 3000];
const WORKPLACE_LABEL: Record<string, string> = { remote: 'Məsafədən', hybrid: 'Hibrid', 'on-site': 'Ofisdə' };
const POSTED_LABEL: Record<Posted, string> = { any: 'İstənilən vaxt', '1': 'Son 24 saat', '3': 'Son 3 gün', '7': 'Son 7 gün', '30': 'Son 30 gün' };
const PAGE_SIZE = 20;

const salaryOf = (v: Vacancy) => v.salaryMax ?? v.maxSalary ?? v.salaryMin ?? v.minSalary ?? 0;

const countBy = (list: Vacancy[], key: (v: Vacancy) => string | undefined) => {
  const m = new Map<string, number>();
  list.forEach((v) => {
    const k = key(v);
    if (k) m.set(k, (m.get(k) || 0) + 1);
  });
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
};

/* ───────────────────────── props ───────────────────────── */

interface JobExplorerProps {
  vacancies: Vacancy[];
  onSelectVacancy: (vacancy: Vacancy) => void;
  savedJobIds?: string[];
  onToggleBookmark?: (vacancyId: string) => void;
  jobNotes?: Record<string, string>;
  onSaveJobNote?: (vacancyId: string, note: string) => void;
  selectedCompany?: string | null;
  onSelectCompany?: (companyName: string | null) => void;
  onQuickApply?: (vacancy: Vacancy) => void;
  onOpenSalaryTrends?: () => void;
  onOpenNearbyMap?: () => void;
  onOpenCalculia?: () => void;
  onOpenIntroTour?: () => void;
  userCV?: CVData | null;
  currentUser?: User | null;
  onShowToast?: (msg: string) => void;
}

/* ───────────────────────── small UI pieces ───────────────────────── */

const Section: React.FC<{ title: string; count?: number; open: boolean; onToggle: () => void; children: React.ReactNode }> = ({
  title,
  count,
  open,
  onToggle,
  children,
}) => (
  <div className="border-b border-[#e6eee9] last:border-b-0">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center justify-between gap-2 py-4 text-left text-[15px] font-semibold text-slate-900 cursor-pointer"
    >
      <span>{title}</span>
      <span className="flex items-center gap-2 text-sm font-medium text-slate-500">
        {typeof count === 'number' && count > 0 && <span>{count}</span>}
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </span>
    </button>
    {open && <div className="pb-4">{children}</div>}
  </div>
);

const OptionRow: React.FC<{ label: string; count?: number; active: boolean; onClick: () => void }> = ({ label, count, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
      active ? 'bg-[#ecfdf5] font-semibold text-slate-900' : 'text-slate-700 hover:bg-[#f6fbf8]'
    }`}
  >
    {active ? <CheckCircle2 className="w-[18px] h-[18px] shrink-0 fill-[#00a859] text-white" /> : <Circle className="w-[18px] h-[18px] shrink-0 text-slate-300" />}
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {typeof count === 'number' && <span className="text-xs font-medium text-slate-400">{count}</span>}
  </button>
);

const Pills: React.FC<{ options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }> = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        aria-pressed={value === o.value}
        className={`min-h-9 rounded-full border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
          value === o.value ? 'border-[#00a859] bg-[#ecfdf5] text-[#007a40]' : 'border-[#e3ece6] bg-white text-slate-600 hover:border-[#a7f3d0]'
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

/* ───────────────────────── component ───────────────────────── */

export const JobExplorer: React.FC<JobExplorerProps> = ({
  vacancies,
  onSelectVacancy,
  savedJobIds = [],
  onToggleBookmark,
  selectedCompany = null,
  onSelectCompany,
  onQuickApply,
  onOpenSalaryTrends,
  onOpenNearbyMap,
  onOpenCalculia,
  onOpenIntroTour,
  userCV,
  onShowToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState<SortBy>('newest');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [onlyLiked, setOnlyLiked] = useState(false);
  const [view, setView] = useState<'list' | 'swipe'>(() => (readJSON<string>(VIEW_KEY, 'list') === 'swipe' ? 'swipe' : 'list'));
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readJSON<boolean>(SIDEBAR_KEY, false) === true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ category: true, company: false, city: false, more: false });
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  // likes are per device for now (no backend yet)
  const [likedIds, setLikedIds] = useState<string[]>(() => {
    const v = readJSON<unknown>(LIKED_KEY, []);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  });
  const toggleLike = (id: string) =>
    setLikedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeJSON(LIKED_KEY, next);
      return next;
    });

  const [showSwipeHint] = useState(() => {
    if (readJSON(SWIPE_HINT_KEY, false)) return false;
    writeJSON(SWIPE_HINT_KEY, true);
    return true;
  });

  // AI search
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{ query: string; scores: Record<string, number>; reasons: Record<string, string> } | null>(null);

  const toolsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const close = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setToolsOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [toolsOpen]);

  useEffect(() => writeJSON(VIEW_KEY, view), [view]);
  useEffect(() => writeJSON(SIDEBAR_KEY, sidebarCollapsed), [sidebarCollapsed]);

  // lock page scroll while the mobile sheet is open
  useEffect(() => {
    if (!sheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheetOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));

  /* ───── facets (counts over all vacancies) ───── */
  const categories = useMemo(() => countBy(vacancies, (v) => v.category), [vacancies]);
  const cities = useMemo(() => countBy(vacancies, (v) => v.city), [vacancies]);
  const companies = useMemo(() => countBy(vacancies, (v) => v.companyName), [vacancies]);
  const workplaces = useMemo(() => countBy(vacancies, (v) => v.workplaceType), [vacancies]);
  const employments = useMemo(() => countBy(vacancies, (v) => v.employmentType), [vacancies]);
  const experiences = useMemo(() => countBy(vacancies, (v) => v.experienceLevel), [vacancies]);

  /* ───── matching scores (CV) ───── */
  const cvScores = useMemo(() => {
    if (!userCV) return {} as Record<string, number>;
    const out: Record<string, number> = {};
    vacancies.forEach((v) => {
      try {
        out[v.id] = calculateApplicationMatchScore(v, userCV).overallScore;
      } catch {
        /* ignore */
      }
    });
    return out;
  }, [vacancies, userCV]);

  const scores = aiResult ? aiResult.scores : cvScores;

  /* ───── filtering & sorting ───── */
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = vacancies.filter((v) => {
      if (selectedCompany && v.companyName !== selectedCompany) return false;
      if (onlyBookmarked && !savedJobIds.includes(v.id)) return false;
      if (onlyLiked && !likedIds.includes(v.id)) return false;
      if (aiResult && !(v.id in aiResult.scores)) return false;
      if (filters.category !== 'all' && v.category !== filters.category) return false;
      if (filters.city !== 'all' && v.city !== filters.city) return false;
      if (filters.workplace !== 'all' && v.workplaceType !== filters.workplace) return false;
      if (filters.employment !== 'all' && v.employmentType !== filters.employment) return false;
      if (filters.experience !== 'all' && v.experienceLevel !== filters.experience) return false;
      if (filters.minSalary > 0 && salaryOf(v) < filters.minSalary) return false;
      if (filters.posted !== 'any') {
        const d = daysSince(v.createdAt || v.postedDate);
        if (d === null || d > Number(filters.posted)) return false;
      }
      if (q && !aiResult) {
        const hay = `${v.title} ${v.companyName} ${(v.skills || []).join(' ')} ${v.description || ''} ${v.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (aiResult) return (aiResult.scores[b.id] ?? 0) - (aiResult.scores[a.id] ?? 0);
      if (sortBy === 'salary') return salaryOf(b) - salaryOf(a);
      if (sortBy === 'match') return (cvScores[b.id] ?? 0) - (cvScores[a.id] ?? 0);
      if (sortBy === 'deadline') return new Date(a.deadline || '9999').getTime() - new Date(b.deadline || '9999').getTime();
      return new Date(b.createdAt || b.postedDate || '').getTime() - new Date(a.createdAt || a.postedDate || '').getTime();
    });
  }, [vacancies, selectedCompany, onlyBookmarked, onlyLiked, savedJobIds, likedIds, filters, searchTerm, sortBy, aiResult, cvScores]);

  useEffect(() => setVisible(PAGE_SIZE), [filters, searchTerm, sortBy, onlyBookmarked, onlyLiked, selectedCompany, aiResult]);

  /* ───── active filter chips ───── */
  const active: { key: string; label: string; clear: () => void }[] = [];
  if (selectedCompany) active.push({ key: 'company', label: selectedCompany, clear: () => onSelectCompany?.(null) });
  if (filters.category !== 'all') active.push({ key: 'category', label: filters.category, clear: () => setFilter('category', 'all') });
  if (filters.city !== 'all') active.push({ key: 'city', label: filters.city, clear: () => setFilter('city', 'all') });
  if (filters.minSalary > 0) active.push({ key: 'salary', label: `${filters.minSalary}+ AZN`, clear: () => setFilter('minSalary', 0) });
  if (filters.workplace !== 'all')
    active.push({ key: 'workplace', label: WORKPLACE_LABEL[filters.workplace] || filters.workplace, clear: () => setFilter('workplace', 'all') });
  if (filters.employment !== 'all') active.push({ key: 'employment', label: filters.employment, clear: () => setFilter('employment', 'all') });
  if (filters.experience !== 'all') active.push({ key: 'experience', label: filters.experience, clear: () => setFilter('experience', 'all') });
  if (filters.posted !== 'any') active.push({ key: 'posted', label: POSTED_LABEL[filters.posted], clear: () => setFilter('posted', 'any') });
  if (onlyBookmarked) active.push({ key: 'saved', label: 'Yadda saxlananlar', clear: () => setOnlyBookmarked(false) });
  if (onlyLiked) active.push({ key: 'liked', label: 'Bəyəndiklərim', clear: () => setOnlyLiked(false) });

  const filterCount = active.filter((a) => !['saved', 'liked'].includes(a.key)).length;

  const resetAll = () => {
    setFilters(EMPTY_FILTERS);
    setSearchTerm('');
    setOnlyBookmarked(false);
    setOnlyLiked(false);
    setAiResult(null);
    onSelectCompany?.(null);
  };

  /* ───── AI search ───── */
  const runAiSearch = async () => {
    const query = searchTerm.trim();
    if (!query && !userCV) {
      onShowToast?.('AI axtarış üçün nə axtardığınızı yazın (məs: "Bakıda 1500+ maaşlı mühasib").');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/smart-search-vacancies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          candidateCV: userCV || null,
          vacancies: vacancies.map((v) => ({
            id: v.id,
            title: v.title,
            category: v.category,
            companyName: v.companyName,
            city: v.city,
            employmentType: v.employmentType,
            skills: v.skills,
            description: (v.description || '').slice(0, 400),
            minSalary: v.salaryMin ?? v.minSalary,
            maxSalary: v.salaryMax ?? v.maxSalary,
            currency: v.currency,
          })),
        }),
      });
      const data = await res.json();
      const matches: { id: string; matchScore: number; matchReason?: string }[] = Array.isArray(data?.matchedVacancies) ? data.matchedVacancies : [];
      const good = matches.filter((m) => m && m.id && (m.matchScore ?? 0) >= 50);
      if (good.length === 0) {
        onShowToast?.('AI uyğun vakansiya tapmadı. Sorğunu dəyişin və ya filtrlərdən istifadə edin.');
        setAiResult(null);
        return;
      }
      setAiResult({
        query: query || 'CV-nizə uyğun',
        scores: Object.fromEntries(good.map((m) => [m.id, m.matchScore])),
        reasons: Object.fromEntries(good.map((m) => [m.id, m.matchReason || ''])),
      });
    } catch {
      onShowToast?.('AI axtarış hazırda əlçatan deyil. Adi axtarış nəticələri göstərilir.');
    } finally {
      setAiLoading(false);
    }
  };

  /* ───── filter panel (shared by sidebar and mobile sheet) ───── */
  const toggleSection = (k: string) => setOpenSections((s) => ({ ...s, [k]: !s[k] }));
  const filterPanel = (
    <div>
      <Section title="Vəzifə kateqoriyaları" open={openSections.category} onToggle={() => toggleSection('category')}>
        <div className="max-h-[320px] space-y-0.5 overflow-y-auto pr-1 jx-scroll">
          <OptionRow label="Bütün kateqoriyalar" count={vacancies.length} active={filters.category === 'all'} onClick={() => setFilter('category', 'all')} />
          {categories.map(([c, n]) => (
            <OptionRow key={c} label={c} count={n} active={filters.category === c} onClick={() => setFilter('category', c)} />
          ))}
        </div>
      </Section>

      <Section title="Şirkətlər" count={companies.length} open={openSections.company} onToggle={() => toggleSection('company')}>
        <div className="max-h-[260px] space-y-0.5 overflow-y-auto pr-1 jx-scroll">
          <OptionRow label="Bütün şirkətlər" active={!selectedCompany} onClick={() => onSelectCompany?.(null)} />
          {companies.map(([c, n]) => (
            <OptionRow key={c} label={c} count={n} active={selectedCompany === c} onClick={() => onSelectCompany?.(c)} />
          ))}
        </div>
      </Section>

      <Section title="Şəhər və əməkhaqqı" open={openSections.city} onToggle={() => toggleSection('city')}>
        <div className="space-y-4">
          <div className="space-y-0.5">
            <OptionRow label="Bütün şəhərlər" active={filters.city === 'all'} onClick={() => setFilter('city', 'all')} />
            {cities.map(([c, n]) => (
              <OptionRow key={c} label={c} count={n} active={filters.city === c} onClick={() => setFilter('city', c)} />
            ))}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">Minimum maaş</p>
            <Pills
              value={String(filters.minSalary)}
              onChange={(v) => setFilter('minSalary', Number(v))}
              options={SALARY_STEPS.map((s) => ({ value: String(s), label: s === 0 ? 'Hamısı' : `${s}+` }))}
            />
          </div>
        </div>
      </Section>

      <Section title="Daha çox filtr" open={openSections.more} onToggle={() => toggleSection('more')}>
        <div className="space-y-4">
          {workplaces.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-500">İş rejimi</p>
              <Pills
                value={filters.workplace}
                onChange={(v) => setFilter('workplace', v)}
                options={[{ value: 'all', label: 'Hamısı' }, ...workplaces.map(([w]) => ({ value: w, label: WORKPLACE_LABEL[w] || w }))]}
              />
            </div>
          )}
          {employments.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-500">Məşğulluq növü</p>
              <Pills
                value={filters.employment}
                onChange={(v) => setFilter('employment', v)}
                options={[{ value: 'all', label: 'Hamısı' }, ...employments.map(([e]) => ({ value: e, label: e }))]}
              />
            </div>
          )}
          {experiences.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-500">Təcrübə</p>
              <Pills
                value={filters.experience}
                onChange={(v) => setFilter('experience', v)}
                options={[{ value: 'all', label: 'Hamısı' }, ...experiences.map(([e]) => ({ value: e, label: e }))]}
              />
            </div>
          )}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">Dərc tarixi</p>
            <Pills
              value={filters.posted}
              onChange={(v) => setFilter('posted', v as Posted)}
              options={(Object.keys(POSTED_LABEL) as Posted[]).map((k) => ({ value: k, label: POSTED_LABEL[k] }))}
            />
          </div>
        </div>
      </Section>
    </div>
  );

  const shown = filtered.slice(0, visible);

  /* ───── render ───── */
  return (
    <div className="jobs-page text-slate-900">
      <div className={`grid gap-6 ${sidebarCollapsed ? '' : 'lg:grid-cols-[272px_minmax(0,1fr)]'}`}>
        {/* ───────── desktop filter sidebar ───────── */}
        {!sidebarCollapsed && (
          <aside className="hidden lg:block">
            <div className="sticky top-4 max-h-[calc(100vh-32px)] overflow-y-auto pr-2 jx-scroll">
              <div className="flex items-center justify-between pb-3 border-b border-[#e6eee9]">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <SlidersHorizontal className="w-5 h-5 text-[#00a859]" /> Filtrlər
                </h2>
                <div className="flex items-center gap-1">
                  {filterCount > 0 && (
                    <button type="button" onClick={resetAll} className="rounded-lg px-2 py-1 text-xs font-semibold text-[#007a40] hover:bg-[#ecfdf5] cursor-pointer">
                      Sıfırla
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="Filtr panelini gizlət"
                    title="Filtr panelini gizlət"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <PanelLeftClose className="w-5 h-5" />
                  </button>
                </div>
              </div>
              {filterPanel}
            </div>
          </aside>
        )}

        {/* ───────── main column ───────── */}
        <section className="min-w-0 space-y-4">
          {/* search row */}
          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
            <label className="relative block">
              <span className="sr-only">Axtarış</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="jobs-search"
                type="search"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  if (aiResult) setAiResult(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && runAiSearch()}
                placeholder="Vəzifə, şirkət və ya açar sözlə axtarın…"
                className="h-14 w-full rounded-2xl border border-[#dce9df] bg-white pl-12 pr-10 text-base text-slate-900 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition focus:border-[#00a859] focus:outline-none focus:ring-4 focus:ring-[#00a859]/10"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setAiResult(null);
                  }}
                  aria-label="Axtarışı təmizlə"
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </label>

            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 sm:contents">
              <label className="relative block">
                <span className="sr-only">Şəhər</span>
                <MapPin className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                <select
                  id="jobs-city"
                  value={filters.city}
                  onChange={(e) => setFilter('city', e.target.value)}
                  className="h-14 w-full appearance-none rounded-2xl border border-[#dce9df] bg-white pl-12 pr-9 text-base text-slate-800 focus:border-[#00a859] focus:outline-none focus:ring-4 focus:ring-[#00a859]/10 cursor-pointer"
                >
                  <option value="all">Şəhər</option>
                  {cities.map(([c]) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </label>

              <button
                type="button"
                onClick={runAiSearch}
                disabled={aiLoading}
                className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl border border-[#a7f3d0] bg-[#ecfdf5] px-5 text-base font-semibold text-[#007a40] transition hover:bg-[#dcfce7] disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                <span>AI axtarış</span>
              </button>
            </div>
          </div>

          {/* chips row */}
          <div className="flex items-center gap-2">
            <div className="jx-chips flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => (window.matchMedia('(min-width: 1024px)').matches ? setSidebarCollapsed((c) => !c) : setSheetOpen(true))}
                className={`jx-chip ${filterCount > 0 ? 'jx-chip-on' : ''}`}
              >
                <SlidersHorizontal className="w-4 h-4" /> Filtrlər
                {filterCount > 0 && <span className="rounded-full bg-[#00a859] px-1.5 text-[11px] font-bold text-white">{filterCount}</span>}
              </button>
              <button type="button" onClick={() => setOnlyBookmarked((v) => !v)} aria-pressed={onlyBookmarked} className={`jx-chip ${onlyBookmarked ? 'jx-chip-on' : ''}`}>
                {onlyBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />} Saxlananlar
                {savedJobIds.length > 0 && <span className="text-xs text-slate-400">{savedJobIds.length}</span>}
              </button>
              <button type="button" onClick={() => setOnlyLiked((v) => !v)} aria-pressed={onlyLiked} className={`jx-chip ${onlyLiked ? 'jx-chip-on' : ''}`}>
                <Heart className={`w-4 h-4 ${onlyLiked ? 'fill-rose-500 text-rose-500' : ''}`} /> Bəyəndiklərim
                {likedIds.length > 0 && <span className="text-xs text-slate-400">{likedIds.length}</span>}
              </button>
              {onOpenNearbyMap && (
                <button type="button" onClick={onOpenNearbyMap} className="jx-chip">
                  <MapIcon className="w-4 h-4" /> Xəritədə
                </button>
              )}
            </div>

            {(onOpenSalaryTrends || onOpenCalculia || onOpenIntroTour) && (
              <div className="relative shrink-0" ref={toolsRef}>
                <button type="button" onClick={() => setToolsOpen((o) => !o)} aria-expanded={toolsOpen} className="jx-chip">
                  <Settings2 className="w-4 h-4" /> <span className="hidden sm:inline">Alətlər</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${toolsOpen ? 'rotate-180' : ''}`} />
                </button>
                {toolsOpen && (
                  <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl border border-[#dce9df] bg-white p-1.5 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.35)]">
                    {onOpenSalaryTrends && (
                      <button type="button" onClick={() => { setToolsOpen(false); onOpenSalaryTrends(); }} className="jx-menu-item">
                        <TrendingUp className="w-4 h-4 text-[#00a859]" /> Bazar maaş trendləri
                      </button>
                    )}
                    {onOpenCalculia && (
                      <button type="button" onClick={() => { setToolsOpen(false); onOpenCalculia(); }} className="jx-menu-item">
                        <Calculator className="w-4 h-4 text-[#00a859]" /> Maaş və məzuniyyət kalkulyatoru
                      </button>
                    )}
                    {onOpenIntroTour && (
                      <button type="button" onClick={() => { setToolsOpen(false); onOpenIntroTour(); }} className="jx-menu-item">
                        <HelpCircle className="w-4 h-4 text-[#00a859]" /> Platforma bələdçisi
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* heading row */}
          <div className="flex flex-col gap-3 border-b border-[#e6eee9] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="cv-studio-heading flex items-baseline gap-2.5">
              <span className="text-[26px] sm:text-[30px] font-extrabold tracking-tight">Vakansiyalar</span>
              <span className="text-base font-medium text-slate-500">{filtered.length} elan tapıldı</span>
            </h1>
            <div className="flex items-center gap-2">
              <div role="tablist" aria-label="Görünüş" className="flex rounded-2xl bg-[#f1f5f3] p-1">
                <button type="button" role="tab" aria-selected={view === 'list'} onClick={() => setView('list')} className={`jx-seg ${view === 'list' ? 'jx-seg-on' : ''}`}>
                  <Rows3 className="w-4 h-4" /> Sadə
                </button>
                <button type="button" role="tab" aria-selected={view === 'swipe'} onClick={() => setView('swipe')} className={`jx-seg ${view === 'swipe' ? 'jx-seg-on' : ''}`}>
                  <GalleryHorizontal className="w-4 h-4" /> Sürüşdür
                </button>
              </div>
              <label className="relative min-w-0 flex-1 sm:flex-none">
                <span className="sr-only">Sıralama</span>
                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <select
                  id="jobs-sort"
                  value={aiResult ? 'ai' : sortBy}
                  onChange={(e) => {
                    if (e.target.value !== 'ai') {
                      setAiResult(null);
                      setSortBy(e.target.value as SortBy);
                    }
                  }}
                  className="h-11 w-full appearance-none rounded-2xl border border-[#dce9df] bg-white pl-9 pr-9 text-[15px] font-medium text-slate-800 focus:border-[#00a859] focus:outline-none cursor-pointer sm:w-48"
                >
                  {aiResult && <option value="ai">AI uyğunluğu</option>}
                  <option value="newest">Ən yeni</option>
                  <option value="salary">Yüksək maaş</option>
                  <option value="deadline">Son tarix yaxın</option>
                  {userCV && <option value="match">CV-mə uyğun</option>}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </label>
            </div>
          </div>

          {/* AI banner */}
          {aiResult && (
            <div className="flex items-start gap-3 rounded-2xl bg-[#0b2a1c] p-4 text-white">
              <Sparkles className="mt-0.5 w-5 h-5 shrink-0 text-[#9ce8bb]" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">
                  AI “{aiResult.query}” üçün {Object.keys(aiResult.scores).length} uyğun vakansiya seçdi
                </p>
                <p className="mt-0.5 text-[#c9eed8]/80">Ən uyğun olanlar yuxarıdadır. Faiz — sorğunuza və CV-nizə uyğunluqdur.</p>
              </div>
              <button type="button" onClick={() => setAiResult(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-[#9ce8bb] hover:bg-white/10 cursor-pointer">
                Bağla
              </button>
            </div>
          )}

          {/* active filter chips */}
          {active.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {active.map((a) => (
                <span key={a.key} className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] py-1 pl-3 pr-1 text-[13px] font-medium text-[#065f46]">
                  {a.key === 'company' && <Building2 className="w-3.5 h-3.5" />}
                  {a.label}
                  <button type="button" onClick={a.clear} aria-label={`${a.label} filtrini sil`} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
              <button type="button" onClick={resetAll} className="inline-flex items-center gap-1 px-2 py-1 text-[13px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" /> Hamısını sıfırla
              </button>
            </div>
          )}

          {/* results */}
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#cfe3d6] bg-white px-6 py-14 text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ecfdf5] text-[#00a859]">
                <Briefcase className="w-7 h-7" />
              </span>
              <h3 className="text-lg font-bold">Bu filtrlərə uyğun elan yoxdur</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Bir neçə filtri götürün və ya axtarış sözünü dəyişin.</p>
              <button type="button" onClick={resetAll} className="mt-5 h-11 rounded-2xl bg-[#00a859] px-5 text-sm font-semibold text-white hover:bg-[#00914c] cursor-pointer">
                Filtrləri sıfırla
              </button>
            </div>
          ) : view === 'swipe' ? (
            <VacancySwipeDeck
              vacancies={filtered}
              likedIds={likedIds}
              savedJobIds={savedJobIds}
              onToggleLike={toggleLike}
              onToggleBookmark={onToggleBookmark}
              onSelect={onSelectVacancy}
              onQuickApply={onQuickApply}
              matchScores={scores}
              onToast={onShowToast}
            />
          ) : (
            <div onKeyDown={(e) => e.key === 'Escape' && setOpenRowId(null)}>
              {/* table header (desktop) */}
              <div className="hidden sm:flex items-center gap-5 rounded-t-2xl px-5 pb-2 pl-[84px] text-[13px] font-semibold text-slate-500">
                <span className="flex-1">Vəzifə</span>
                <span className="w-44 text-right">Maaş və tarix</span>
                <span className="w-[186px] text-right">Əməliyyat</span>
              </div>
              <div className="space-y-2.5">
                {shown.map((v, idx) => (
                  <div key={v.id}>
                    <VacancyRow
                      vacancy={v}
                      isOpen={openRowId === v.id}
                      onOpenChange={(open) => setOpenRowId(open ? v.id : null)}
                      isLiked={likedIds.includes(v.id)}
                      onToggleLike={() => toggleLike(v.id)}
                      isBookmarked={savedJobIds.includes(v.id)}
                      onToggleBookmark={() => {
                        const was = savedJobIds.includes(v.id);
                        onToggleBookmark?.(v.id);
                        onShowToast?.(was ? 'Vakansiya saxlananlardan silindi.' : 'Vakansiya yadda saxlanıldı.');
                      }}
                      onSelect={() => onSelectVacancy(v)}
                      onSelectCompany={() => onSelectCompany?.(v.companyName)}
                      onQuickApply={onQuickApply ? () => onQuickApply(v) : undefined}
                      matchScore={scores[v.id] ?? null}
                      onToast={onShowToast}
                      hintSwipe={idx === 0 && showSwipeHint}
                    />
                    {aiResult?.reasons[v.id] && (
                      <p className="mt-1 flex gap-1.5 px-4 text-xs text-[#007a40]">
                        <Sparkles className="mt-0.5 w-3 h-3 shrink-0" /> {aiResult.reasons[v.id]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {filtered.length > visible && (
                <div className="pt-5 text-center">
                  <button
                    type="button"
                    onClick={() => setVisible((n) => n + PAGE_SIZE)}
                    className="h-12 rounded-2xl border border-[#dce9df] bg-white px-6 text-sm font-semibold text-slate-800 hover:border-[#a7f3d0] hover:bg-[#f6fbf8] cursor-pointer"
                  >
                    Daha çox göstər ({filtered.length - visible})
                  </button>
                </div>
              )}
              <p className="mt-4 hidden text-center text-xs text-slate-400 sm:block">
                İpucu: sətrin sol kənarındakı ⋮⋮ tutacağa klikləyin — link, WhatsApp, Telegram və bəyən. İki klik — bəyən.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* ───────── mobile filter sheet ───────── */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtrlər">
          <button type="button" aria-label="Bağla" onClick={() => setSheetOpen(false)} className="jx-fade absolute inset-0 bg-[#0b1b14]/45 cursor-default" />
          <div className="jx-sheet absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom,0px)]">
            <div className="flex items-center justify-between px-5 pb-2 pt-3">
              <span className="mx-auto mb-1 block h-1.5 w-10 rounded-full bg-slate-200 absolute left-1/2 top-2 -translate-x-1/2" />
              <h2 className="mt-3 flex items-center gap-2 text-lg font-bold">
                <SlidersHorizontal className="w-5 h-5 text-[#00a859]" /> Filtrlər
              </h2>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Bağla" className="mt-3 flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5">{filterPanel}</div>
            <div className="flex gap-2 border-t border-[#e6eee9] p-4">
              <button type="button" onClick={resetAll} className="h-12 flex-1 rounded-2xl border border-[#dce9df] text-sm font-semibold text-slate-700 cursor-pointer">
                Sıfırla
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-12 flex-[2] items-center justify-center gap-1 rounded-2xl bg-[#00a859] text-sm font-bold text-white cursor-pointer"
              >
                {filtered.length} elanı göstər <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
