import { useId, useMemo, useState } from 'react';
import { Award, Check, ListPlus, Plus, Search, Trash2, X } from 'lucide-react';
import type { CustomList, MediaItem, WatchlistEntry } from '../types/media';
import { AppCheckbox } from './AppCheckbox';
import { useDialogModal } from '../hooks/useDialogModal';
import { MEDIA_TYPE_LABELS } from '../utils/formatters';

const LIST_EMOJIS = ['🎬', '🍿', '🔥', '👻', '🌸', '⭐', '🏆', '🛋️', '🇯🇵', '❤️'];

interface TopFourShowcaseProps {
  entries: WatchlistEntry[];
  topFourIds: string[];
  onOpenDetail: (item: MediaItem, autoPlayTrailer?: boolean) => void;
  onToggleTopFour: (entryId: string) => void;
}

export function TopFourShowcase({
  entries,
  topFourIds,
  onOpenDetail,
  onToggleTopFour,
}: TopFourShowcaseProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(pickerOpen, () => setPickerOpen(false));

  const entryMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const pinnedEntries = useMemo(
    () =>
      topFourIds
        .map((id) => entryMap.get(id))
        .filter((e): e is WatchlistEntry => Boolean(e)),
    [topFourIds, entryMap],
  );

  const pickerResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.genres.some((g) => g.toLowerCase().includes(q)))
      .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0))
      .slice(0, 24);
  }, [entries, query]);

  if (entries.length === 0) return null;

  return (
    <div className="top4-panel">
      <div className="top4-header">
        <div className="top4-title">
          <Award size={15} color="var(--gold)" />
          <span>Meine Top 4 Favoriten</span>
        </div>
        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={() => setPickerOpen(true)}
        >
          Bearbeiten
        </button>
      </div>

      <div className="top4-slots">
        {[0, 1, 2, 3].map((slotIdx) => {
          const item = pinnedEntries[slotIdx];
          if (!item) {
            return (
              <button
                key={`empty-${slotIdx}`}
                type="button"
                className="top4-slot top4-slot--empty"
                onClick={() => setPickerOpen(true)}
              >
                <Plus size={18} />
                <span>Top {slotIdx + 1} wählen</span>
              </button>
            );
          }
          return (
            <div key={item.id} className="top4-slot">
              <button
                type="button"
                className="top4-slot__trigger"
                onClick={() => onOpenDetail(item, false)}
                title={item.title}
              >
                {item.posterUrl ? (
                  <img src={item.posterUrl} alt={item.title} className="top4-slot__img" loading="lazy" />
                ) : (
                  <div className="top4-slot__fallback">{item.title}</div>
                )}
                <span className="top4-slot__title">{item.title}</span>
              </button>
              <button
                type="button"
                className="top4-slot__remove"
                onClick={() => onToggleTopFour(item.id)}
                aria-label={`${item.title} aus Top 4 entfernen`}
                title="Aus Top 4 entfernen"
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>

      <dialog
        ref={dialogRef}
        className="dialog--narrow"
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="dialog-header">
          <h1 id={titleId} className="dialog-title">
            <Award size={18} color="var(--gold)" /> Top 4 Favoriten wählen ({pinnedEntries.length}/4)
          </h1>
          <button
            type="button"
            className="btn btn--icon btn--ghost"
            onClick={() => void requestClose()}
            aria-label="Schließen"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="search-box" style={{ marginBottom: '0.9rem' }}>
            <Search size={15} />
            <input
              type="search"
              className="input"
              placeholder="Nach Titel oder Genre filtern…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <div className="top4-picker-list">
            {pickerResults.map((entry) => {
              const pinned = topFourIds.includes(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={`top4-picker-row ${pinned ? 'top4-picker-row--active' : ''}`}
                  onClick={() => onToggleTopFour(entry.id)}
                >
                  {entry.posterUrl ? (
                    <img src={entry.posterUrl} alt="" className="top4-picker-thumb" />
                  ) : (
                    <div className="top4-picker-thumb top4-picker-thumb--empty" />
                  )}
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <strong style={{ display: 'block', fontSize: '0.88rem' }}>{entry.title}</strong>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {MEDIA_TYPE_LABELS[entry.mediaType]}
                      {entry.year ? ` · ${entry.year}` : ''}
                      {entry.userRating ? ` · ${entry.userRating.toFixed(1)}★` : ''}
                    </span>
                  </div>
                  <span className={`chip`} aria-pressed={pinned}>
                    {pinned ? <Check size={13} /> : <Plus size={13} />}
                    {pinned ? 'In Top 4' : 'Pinnen'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </dialog>
    </div>
  );
}

interface CustomListsStripProps {
  lists: CustomList[];
  activeListId: string | 'all';
  onSelectList: (listId: string | 'all') => void;
  onCreateList: (name: string, emoji: string, ranked: boolean, description?: string) => void;
  onDeleteList: (listId: string) => void;
}

export function CustomListsStrip({
  lists,
  activeListId,
  onSelectList,
  onCreateList,
  onDeleteList,
}: CustomListsStripProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🎬');
  const [ranked, setRanked] = useState(true);
  const [description, setDescription] = useState('');

  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(createOpen, () => setCreateOpen(false));

  const activeList = lists.find((l) => l.id === activeListId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateList(name, emoji, ranked, description);
    setName('');
    setDescription('');
    setRanked(true);
    void requestClose();
  };

  return (
    <div className="lists-strip-wrap">
      <div className="lists-strip">
        <button
          type="button"
          className="chip"
          aria-pressed={activeListId === 'all'}
          onClick={() => onSelectList('all')}
        >
          Alle Titel
        </button>

        {lists.map((list) => (
          <button
            key={list.id}
            type="button"
            className="chip"
            aria-pressed={activeListId === list.id}
            onClick={() => onSelectList(list.id)}
            title={list.description || list.name}
          >
            <span>{list.emoji}</span>
            <span>{list.name}</span>
            <span className="status-pill__count">{list.itemIds.length}</span>
          </button>
        ))}

        <button
          type="button"
          className="btn btn--sm"
          onClick={() => setCreateOpen(true)}
        >
          <ListPlus size={14} /> Neue Liste
        </button>

        {activeList && (
          <button
            type="button"
            className="btn btn--sm btn--danger"
            onClick={() => {
              onDeleteList(activeList.id);
              onSelectList('all');
            }}
            title={`Liste „${activeList.name}“ löschen`}
          >
            <Trash2 size={13} /> Liste löschen
          </button>
        )}
      </div>

      {activeList?.description && (
        <p className="lists-active-desc">
          {activeList.emoji} <strong>{activeList.name}</strong>
          {activeList.ranked ? ' (Gerankt)' : ''} — {activeList.description}
        </p>
      )}

      <dialog
        ref={dialogRef}
        className="dialog--narrow"
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="dialog-header">
          <h1 id={titleId} className="dialog-title">
            <ListPlus size={18} color="var(--accent)" /> Neue eigene Liste anlegen
          </h1>
          <button
            type="button"
            className="btn btn--icon btn--ghost"
            onClick={() => void requestClose()}
            aria-label="Schließen"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dialog-body">
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="field">
              <label>Icon / Emoji</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {LIST_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className="chip"
                    aria-pressed={emoji === em}
                    onClick={() => setEmoji(em)}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="new-list-name">Listenname *</label>
              <input
                id="new-list-name"
                className="input"
                required
                placeholder="z. B. Cozy Filmabend, Top 10 Sci-Fi, Anime-Essentials…"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="field">
              <label htmlFor="new-list-desc">Beschreibung (optional)</label>
              <input
                id="new-list-desc"
                className="input"
                placeholder="Worum geht es in dieser Sammlung?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem' }}>
              <AppCheckbox
                checked={ranked}
                onChange={(v) => setRanked(v)}
                ariaLabel="Gerankte Liste"
              />
              Gerankte Liste (1, 2, 3… mit Reihenfolge-Pfeilen)
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn" onClick={() => void requestClose()}>
                Abbrechen
              </button>
              <button type="submit" className="btn btn--primary">
                <Plus size={15} /> Liste erstellen
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}
