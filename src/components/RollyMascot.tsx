import { useEffect, useId, useRef, useState } from 'react';
import { Dices, Loader2, Play, Plus, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import type {
  AppSettings,
  MediaItem,
  ResolvedSeason,
  TasteProfile,
  WatchlistEntry,
} from '../types/media';
import {
  askRollyAi,
  INITIAL_ROLLY_MEMORY,
  type AiRecommendationCard,
  type RollyConversationMemory,
} from '../services/aiCurator';
import { resolveCardRating } from '../utils/ratingsHelper';
import { getMediaTypeLabel } from '../utils/formatters';
import { tr } from '../utils/i18n';

interface RollyMascotProps {
  season: ResolvedSeason;
  entries: WatchlistEntry[];
  liveDiscoverPool: MediaItem[];
  profile: TasteProfile;
  settings: AppSettings;
  openSignal?: number;
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onQuickAdd: (item: MediaItem) => void;
  onGoPickForMe: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  picks?: AiRecommendationCard[];
  followUps?: string[];
  usedGemini?: boolean;
}

function starterPrompts(): string[] {
  return [
    tr('Ähnlich wie Drive', 'Similar to Drive'),
    tr('Komödie wie Kindsköpfe', 'Comedy like Grown Ups'),
    tr('Anime wie Vinland Saga', 'Anime like Vinland Saga'),
    tr('Bester ungesehener Film auf meiner Watchlist', 'Best unwatched movie on my watchlist'),
  ];
}

function RollyLogoSvg({ thinking }: { thinking: boolean }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `rolly-grad-${uid}`;
  const glowId = `rolly-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      className={`rolly-svg ${thinking ? 'rolly-svg--thinking' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="8%" y1="6%" x2="92%" y2="94%">
          <stop offset="0%" stopColor="#00e054" />
          <stop offset="55%" stopColor="#10d494" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={glowId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g className="rolly-mark">
        <circle cx="16.5" cy="14" r="5.2" fill={`url(#${gradId})`} />
        <circle cx="31.5" cy="14" r="5.2" fill={`url(#${gradId})`} />
        <circle cx="16.5" cy="14" r="1.8" fill="#0b0f17" />
        <circle cx="31.5" cy="14" r="1.8" fill="#0b0f17" />
        <rect x="9" y="17" width="30" height="21" rx="8.5" fill={`url(#${gradId})`} />
        <rect x="11" y="18.5" width="26" height="8" rx="4" fill={`url(#${glowId})`} />
        <g className="rolly-eyes">
          <rect x="17.2" y="23.5" width="3.6" height="7" rx="1.8" fill="#090d14" />
          <rect x="27.2" y="23.5" width="3.6" height="7" rx="1.8" fill="#090d14" />
        </g>
        <path
          className="rolly-sparkle"
          d="M 41 6 C 41.3 8.8 42.2 9.7 45 10 C 42.2 10.3 41.3 11.2 41 14 C 40.7 11.2 39.8 10.3 37 10 C 39.8 9.7 40.7 8.8 41 6 Z"
          fill="#f8fafc"
        />
      </g>
    </svg>
  );
}

export function RollyMascot({
  entries,
  liveDiscoverPool,
  profile,
  settings,
  openSignal = 0,
  onOpenDetail,
  onQuickAdd,
  onGoPickForMe,
}: RollyMascotProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memory, setMemory] = useState<RollyConversationMemory>(INITIAL_ROLLY_MEMORY);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settings.mascotEnabled) {
      setOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, settings.mascotEnabled]);

  useEffect(() => {
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    if (open && !isCoarsePointer) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (openSignal > 0 && settings.mascotEnabled) {
      setOpen(true);
    }
  }, [openSignal, settings.mascotEnabled]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  if (!settings.mascotEnabled) return null;

  const entryMap = new Map(entries.map((e) => [e.id, e]));

  const runPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await askRollyAi(clean, entries, liveDiscoverPool, profile, settings, memory);
      setMemory(res.memory);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply.replace(/\*\*/g, ''),
          picks: res.picks,
          followUps: res.followUpChips,
          usedGemini: res.usedGemini,
        },
      ]);
    } finally {
      setLoading(false);
      if (!window.matchMedia?.('(pointer: coarse)').matches) {
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    }
  };

  const resetChat = () => {
    setMessages([]);
    setMemory(INITIAL_ROLLY_MEMORY);
    setInput('');
  };

  const latestFollowUps =
    messages.length > 0 ? messages[messages.length - 1].followUps : undefined;

  return (
    <div className="rolly-root">
      {open && (
        <div
          className="rolly-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      {open && (
        <aside className="rolly-drawer" aria-label={tr('Rolly AI Film-Assistent', 'Rolly AI movie assistant')}>
          <div className="rolly-drawer__header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <div style={{ width: 32, height: 32, flexShrink: 0 }}>
                <RollyLogoSvg thinking={loading} />
              </div>
              <div>
                <div className="rolly-drawer__title">
                  Rolly AI
                  <span className="rolly-mode-badge">
                    <Sparkles size={10} />
                    {settings.geminiApiKey ? 'Gemini 4' : 'Live Vibe-AI'}
                  </span>
                </div>
                <div className="rolly-drawer__sub">
                  {tr('Ähnliche Filme & Anime live · Watchlist-Q&A (⌘K)', 'Similar movies & anime live · Watchlist Q&A (⌘K)')}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.2rem' }}>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="btn btn--icon btn--ghost"
                  onClick={resetChat}
                  aria-label={tr('Chat zurücksetzen', 'Reset chat')}
                  title={tr('Neuen Chat starten', 'Start a new chat')}
                >
                  <RotateCcw size={15} />
                </button>
              )}
              <button
                type="button"
                className="btn btn--icon btn--ghost"
                onClick={() => setOpen(false)}
                aria-label={tr('Rolly schließen', 'Close Rolly')}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Scrollable Chat Thread */}
          <div className="rolly-results">
            {messages.length === 0 && !loading && (
              <div className="rolly-welcome">
                {settings.language === 'en' ? (
                  <p>
                    Ask me about <strong>any movie, anime or your watchlist</strong> — e.g.
                    <em> “Similar to Drive”</em>, <em>“Anime like Vinland Saga”</em>,{' '}
                    <em>“What is Coraline about?”</em> or <em>“What is my taste?”</em>. You can follow up
                    right away (e.g. <em>“More”</em> or <em>“But under 100 min”</em>).
                  </p>
                ) : (
                  <p>
                    Frag mich nach <strong>jedem beliebigen Film, Anime oder deiner Watchlist</strong> — z. B.
                    <em> „Ähnlich wie Drive“</em>, <em>„Anime wie Vinland Saga“</em>,{' '}
                    <em>„Worum geht es in Coraline?“</em> oder <em>„Wie ist mein Geschmack?“</em>. Du kannst
                    danach direkt nachhaken (z. B. <em>„Noch andere“</em> oder <em>„Aber unter 100 Min.“</em>).
                  </p>
                )}

                <div className="rolly-prompts" style={{ padding: 0, marginBottom: '0.75rem' }}>
                  {starterPrompts().map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="rolly-prompt-chip"
                      onClick={() => void runPrompt(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => {
                    setOpen(false);
                    onGoPickForMe();
                  }}
                >
                  <Dices size={14} /> {tr('Oder Filmrolle im „Pick for Me“ drehen', 'Or spin the film reel in “Pick for Me”')}
                </button>
              </div>
            )}

            <div className="rolly-chat-thread">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rolly-msg ${msg.role === 'user' ? 'rolly-msg--user' : 'rolly-msg--ai'}`}
                >
                  <div className="rolly-bubble">{msg.text}</div>

                  {msg.picks && msg.picks.length > 0 && (
                    <div className="rolly-picks">
                      {msg.picks.map(({ item, reason, matchBadge }) => {
                        const entry = entryMap.get(item.id);
                        const r = resolveCardRating(item, entry, settings.preferredRatingSource);
                        return (
                          <div key={`${msg.id}-${item.id}`} className="rolly-pick-item">
                            {item.posterUrl ? (
                              <img
                                src={item.posterUrl}
                                alt=""
                                className="rolly-pick-poster"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="rolly-pick-poster rolly-pick-poster--fallback">
                                {getMediaTypeLabel(item.mediaType, settings.language)}
                              </div>
                            )}
                            <div className="rolly-pick-info">
                              <div className="rolly-pick-top">
                                <strong>
                                  {item.title}
                                  {item.year ? ` (${item.year})` : ''}
                                </strong>
                                {r && (
                                  <span className={`score-pill score-pill--${r.source}`}>
                                    <span className="score-pill__src">{r.shortLabel}</span>
                                    <span>{r.displayValue}</span>
                                  </span>
                                )}
                              </div>
                              <div className="rolly-pick-reason">
                                {matchBadge ? (
                                  <span className="rolly-badge-inline">{matchBadge}</span>
                                ) : null}
                                {reason}
                              </div>
                              <div className="rolly-pick-actions">
                                <button
                                  type="button"
                                  className="btn btn--sm"
                                  onClick={() => onOpenDetail(item, false)}
                                >
                                  Details
                                </button>
                                {(item.trailerYoutubeId || item.trailerUrl) && (
                                  <button
                                    type="button"
                                    className="btn btn--sm"
                                    onClick={() => onOpenDetail(item, true)}
                                  >
                                    <Play size={11} fill="currentColor" /> Trailer
                                  </button>
                                )}
                                {!entry && (
                                  <button
                                    type="button"
                                    className="btn btn--sm btn--primary"
                                    onClick={() => onQuickAdd(item)}
                                  >
                                    <Plus size={11} /> {tr('Merken', 'Save')}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="rolly-thinking">
                  <Loader2 size={15} className="spin" color="var(--accent)" />
                  <span>{tr('Rolly fragt Letterboxd, AniList & deine Liste live ab…', 'Rolly is checking Letterboxd, AniList & your list live…')}</span>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          </div>

          {/* Contextual Follow-up Chips */}
          {!loading && latestFollowUps && latestFollowUps.length > 0 && (
            <div className="rolly-followups">
              {latestFollowUps.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="rolly-prompt-chip"
                  onClick={() => void runPrompt(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Composer Input */}
          <form
            className="rolly-form rolly-form--bottom"
            onSubmit={(e) => {
              e.preventDefault();
              void runPrompt(input);
            }}
          >
            <input
              ref={inputRef}
              type="text"
              className="input"
              style={{ flex: 1 }}
              placeholder={
                messages.length > 0
                  ? tr('Nachhaken (z. B. „Noch andere“, „Unter 100 Min.“)…', 'Follow up (e.g. “More”, “Under 100 min”)…')
                  : tr('z. B. „Ähnlich wie Drive“ oder „Anime wie Vinland Saga“…', 'e.g. “Similar to Drive” or “Anime like Vinland Saga”…')
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn--primary btn--icon"
              disabled={loading || !input.trim()}
              aria-label={tr('Senden', 'Send')}
            >
              {loading ? <Loader2 size={16} className="spin" /> : <Send size={15} />}
            </button>
          </form>
        </aside>
      )}

      {/* Sleek Minimal Floating Rolly AI Button */}
      <button
        type="button"
        className={`rolly-fab ${open ? 'rolly-fab--open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={tr('Rolly AI öffnen (⌘K)', 'Open Rolly AI (⌘K)')}
        title="Rolly AI (⌘K)"
      >
        {!open && (
          <span className="rolly-tooltip" aria-hidden="true">
            Rolly AI · ⌘K
          </span>
        )}
        <RollyLogoSvg thinking={loading} />
      </button>
    </div>
  );
}
