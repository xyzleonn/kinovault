import { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { AppLanguage, MediaItem, MediaType, WatchStatus } from '../types/media';
import { AppSelect } from './AppSelect';
import { useDialogModal } from '../hooks/useDialogModal';
import { makeProvider, SUBSCRIPTION_OPTIONS } from '../services/streamingHelpers';
import { extractYoutubeId } from '../utils/formatters';
import { tr, tx } from '../utils/i18n';

interface AddCustomModalProps {
  isOpen: boolean;
  language?: AppLanguage;
  onClose: () => void;
  onAddCustom: (item: MediaItem, status: WatchStatus) => void;
}

export function AddCustomModal({ isOpen, language = 'de', onClose, onAddCustom }: AddCustomModalProps) {
  const titleId = useId();
  const { dialogRef, requestClose } = useDialogModal(isOpen, onClose);

  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('movie');
  const [status, setStatus] = useState<WatchStatus>('watchlist');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [releaseDate, setReleaseDate] = useState('');
  const [episodes, setEpisodes] = useState('');
  const [genresText, setGenresText] = useState('');
  const [providerId, setProviderId] = useState('netflix');
  const [trailerInput, setTrailerInput] = useState('');
  const [overview, setOverview] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedYear = year ? Number.parseInt(year, 10) : undefined;
    const parsedEps = episodes ? Number.parseInt(episodes, 10) : undefined;
    const ytId = extractYoutubeId(trailerInput);

    const item: MediaItem = {
      id: `manual-${Date.now()}`,
      title: title.trim(),
      mediaType,
      year: Number.isFinite(parsedYear) ? parsedYear : undefined,
      releaseDate: releaseDate || (parsedYear ? `${parsedYear}-01-01` : undefined),
      episodes: Number.isFinite(parsedEps) ? parsedEps : undefined,
      genres: genresText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean),
      overview: overview.trim() || undefined,
      trailerYoutubeId: ytId,
      providers: providerId ? [makeProvider(providerId, 'flatrate', title.trim())] : [],
      statusTag:
        releaseDate && releaseDate > new Date().toISOString().slice(0, 10) ? 'upcoming' : 'released',
      source: 'manual',
    };

    onAddCustom(item, status);
    setTitle('');
    setOverview('');
    setTrailerInput('');
    setEpisodes('');
    setGenresText('');
    setReleaseDate('');
    void requestClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog--narrow"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          {tr('Eigenen Titel hinzufügen', 'Add your own title')}
        </h1>
        <button
          type="button"
          className="btn btn--icon btn--ghost"
          onClick={() => void requestClose()}
          aria-label={tr('Schließen', 'Close')}
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="custom-title">{tr('Titel *', 'Title *')}</label>
            <input
              id="custom-title"
              className="input"
              required
              placeholder={tr('z. B. Perfect Days, Arcane, Vinland Saga…', 'e.g. Perfect Days, Arcane, Vinland Saga…')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="custom-type">{tx(language, 'Kategorie', 'Category')}</label>
              <AppSelect
                id="custom-type"
                fullWidth
                ariaLabel={tx(language, 'Kategorie', 'Category')}
                value={mediaType}
                onChange={(v) => setMediaType(v as MediaType)}
                options={[
                  { value: 'movie', label: tx(language, 'Film', 'Movie') },
                  { value: 'tv', label: tx(language, 'Serie', 'Series') },
                  { value: 'anime', label: 'Anime' },
                ]}
              />
            </div>

            <div className="field">
              <label htmlFor="custom-status">Status</label>
              <AppSelect
                id="custom-status"
                fullWidth
                ariaLabel="Status"
                value={status}
                onChange={(v) => setStatus(v as WatchStatus)}
                options={[
                  { value: 'watchlist', label: 'Watchlist' },
                  { value: 'watching', label: tx(language, 'Schaue ich', 'Watching') },
                  { value: 'watched', label: tx(language, 'Gesehen', 'Watched') },
                  { value: 'on_hold', label: tx(language, 'Pausiert', 'On Hold') },
                ]}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="custom-year">{tx(language, 'Jahr', 'Year')}</label>
              <input
                id="custom-year"
                type="number"
                className="input"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="custom-release">{tr('Release-Datum (optional)', 'Release date (optional)')}</label>
              <input
                id="custom-release"
                type="date"
                className="input"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="custom-provider">{tr('Streaming-Anbieter', 'Streaming provider')}</label>
              <AppSelect
                id="custom-provider"
                fullWidth
                ariaLabel={tx(language, 'Streaming-Anbieter', 'Streaming provider')}
                value={providerId}
                onChange={(v) => setProviderId(v)}
                options={[
                  { value: '', label: tx(language, 'Noch offen', 'Not decided') },
                  ...SUBSCRIPTION_OPTIONS.map((p) => ({ value: p.id, label: p.name })),
                  { value: 'kino', label: tx(language, 'Im Kino', 'In cinemas') },
                ]}
              />
            </div>

            <div className="field">
              <label htmlFor="custom-episodes">{tr('Folgenanzahl (Serien/Anime)', 'Episode count (series/anime)')}</label>
              <input
                id="custom-episodes"
                type="number"
                min={1}
                className="input"
                placeholder={tr('z. B. 12 oder 24', 'e.g. 12 or 24')}
                value={episodes}
                onChange={(e) => setEpisodes(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="custom-genres">{tr('Genres (kommagetrennt)', 'Genres (comma-separated)')}</label>
            <input
              id="custom-genres"
              className="input"
              placeholder="Sci-Fi, Thriller, Drama"
              value={genresText}
              onChange={(e) => setGenresText(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="custom-trailer">{tr('YouTube Trailer-Link oder Video-ID (optional)', 'YouTube trailer link or video ID (optional)')}</label>
            <input
              id="custom-trailer"
              className="input"
              placeholder="https://www.youtube.com/watch?v=..."
              value={trailerInput}
              onChange={(e) => setTrailerInput(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="custom-overview">{tr('Kurzbeschreibung / Notiz', 'Short description / note')}</label>
            <textarea
              id="custom-overview"
              className="textarea"
              rows={2}
              value={overview}
              onChange={(e) => setOverview(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn" onClick={() => void requestClose()}>
              {tr('Abbrechen', 'Cancel')}
            </button>
            <button type="submit" className="btn btn--primary">
              <Plus size={15} /> {tr('Hinzufügen', 'Add')}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
