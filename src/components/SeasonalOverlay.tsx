import { useEffect, useState } from 'react';
import type { ResolvedSeason } from '../types/media';
import { SEASON_META } from '../utils/seasons';

interface SeasonalOverlayProps {
  season: ResolvedSeason;
  particlesEnabled: boolean;
}

const PARTICLES = [
  { left: '6%', delay: '0s', duration: '15s', size: '0.9rem', opacity: 0.45 },
  { left: '14%', delay: '-4s', duration: '18s', size: '1.1rem', opacity: 0.35 },
  { left: '23%', delay: '-9s', duration: '14s', size: '0.75rem', opacity: 0.5 },
  { left: '34%', delay: '-2s', duration: '20s', size: '1rem', opacity: 0.32 },
  { left: '46%', delay: '-11s', duration: '16s', size: '0.85rem', opacity: 0.4 },
  { left: '57%', delay: '-6s', duration: '19s', size: '1.05rem', opacity: 0.34 },
  { left: '68%', delay: '-13s', duration: '15s', size: '0.8rem', opacity: 0.46 },
  { left: '78%', delay: '-3s', duration: '21s', size: '1.15rem', opacity: 0.3 },
  { left: '86%', delay: '-8s', duration: '17s', size: '0.9rem', opacity: 0.42 },
  { left: '94%', delay: '-12s', duration: '16s', size: '0.85rem', opacity: 0.38 },
];

export function SeasonalOverlay({ season, particlesEnabled }: SeasonalOverlayProps) {
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (season === 'none') return null;
  const meta = SEASON_META[season];

  return (
    <div
      className={`seasonal-overlay seasonal-overlay--${season}${pageHidden ? ' seasonal-overlay--paused' : ''}`}
      aria-hidden="true"
    >
      <div className="seasonal-glow" />
      {particlesEnabled && (
        <div className="seasonal-particles">
          {PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="seasonal-particle"
              style={{
                left: p.left,
                animationDelay: p.delay,
                animationDuration: p.duration,
                fontSize: p.size,
                opacity: p.opacity,
              }}
            >
              {meta.particleSymbol}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
