import type { MediaItem, MediaType } from '../types/media';

export type WatchImportance = 'essential' | 'recommended' | 'optional' | 'skipable' | 'alternative';

export interface WatchOrderStep {
  id: string;
  title: string;
  aliases?: string[];
  mediaType: MediaType;
  formatLabel: string;
  year?: number;
  episodes?: number;
  importance: WatchImportance;
  note: string;
}

export interface WatchOrderVariant {
  id: string;
  label: string;
  description: string;
  steps: WatchOrderStep[];
}

export interface WatchOrderGuide {
  id: string;
  franchise: string;
  category: 'anime' | 'movie_franchise';
  summary: string;
  matchKeywords: string[];
  variants: WatchOrderVariant[];
}

export const IMPORTANCE_META: Record<
  WatchImportance,
  { label: string; cssMod: string }
> = {
  essential: { label: 'Pflicht', cssMod: 'essential' },
  recommended: { label: 'Empfohlen', cssMod: 'recommended' },
  optional: { label: 'Optional', cssMod: 'optional' },
  skipable: { label: 'Recap / Skipbar', cssMod: 'skipable' },
  alternative: { label: 'Alternativ', cssMod: 'alternative' },
};

export const CURATED_WATCH_ORDERS: WatchOrderGuide[] = [
  {
    id: 'evangelion',
    franchise: 'Neon Genesis Evangelion',
    category: 'anime',
    summary: 'Erst die TV-Serie + The End of Evangelion, danach die 4 Rebuild-Filme (Death (True)² kannst du komplett überspringen).',
    matchKeywords: ['evangelion', 'end of evangelion', 'death true', 'you are not alone', 'thrice upon a time'],
    variants: [
      {
        id: 'optimal',
        label: 'Pflicht-Reihenfolge',
        description: 'Der komplette offizielle Weg ohne unnötigen Recap.',
        steps: [
          {
            id: 'eva-tv',
            title: 'Neon Genesis Evangelion',
            mediaType: 'anime',
            formatLabel: 'TV-Serie · 26 Folgen',
            year: 1995,
            episodes: 26,
            importance: 'essential',
            note: 'Folge 1–26 komplett schauen (Director’s Cut bei Ep. 21–24 bevorzugt).',
          },
          {
            id: 'eva-death',
            title: 'Evangelion: Death (True)²',
            aliases: ['Neon Genesis Evangelion: Death & Rebirth'],
            mediaType: 'anime',
            formatLabel: 'Recap-Film',
            year: 1998,
            importance: 'skipable',
            note: 'Reiner Zusammenschnitt der Serie — nach Ep. 1–26 komplett skipbar.',
          },
          {
            id: 'eva-eoe',
            title: 'The End of Evangelion',
            aliases: ['Neon Genesis Evangelion: The End of Evangelion'],
            mediaType: 'anime',
            formatLabel: 'Kinofilm · Pflicht-Finale',
            year: 1997,
            importance: 'essential',
            note: 'Direkt nach Episode 26! Zeigt das echte äußere Finale parallel zu Ep. 25–26.',
          },
          {
            id: 'eva-1',
            title: 'Evangelion: 1.0 You Are (Not) Alone',
            aliases: ['Evangelion 1.11'],
            mediaType: 'anime',
            formatLabel: 'Rebuild-Film 1',
            year: 2007,
            importance: 'essential',
            note: 'Start der neuen Rebuild-Tetralogie (noch nah an Ep. 1–6).',
          },
          {
            id: 'eva-2',
            title: 'Evangelion: 2.0 You Can (Not) Advance',
            aliases: ['Evangelion 2.22'],
            mediaType: 'anime',
            formatLabel: 'Rebuild-Film 2',
            year: 2009,
            importance: 'essential',
            note: 'Ab hier schlägt Rebuild eine eigene, neue Timeline ein.',
          },
          {
            id: 'eva-3',
            title: 'Evangelion: 3.0 You Can (Not) Redo',
            aliases: ['Evangelion 3.33'],
            mediaType: 'anime',
            formatLabel: 'Rebuild-Film 3',
            year: 2012,
            importance: 'essential',
            note: '14 Jahre Zeitsprung — Pflicht für Teil 4.',
          },
          {
            id: 'eva-4',
            title: 'Evangelion: 3.0+1.0 Thrice Upon a Time',
            aliases: ['Evangelion 3.0+1.01'],
            mediaType: 'anime',
            formatLabel: 'Rebuild-Finale',
            year: 2021,
            importance: 'essential',
            note: 'Der würdige Meta-Abschluss des gesamten Evangelion-Universums.',
          },
        ],
      },
      {
        id: 'rebuild-only',
        label: 'Nur Rebuild-Filme',
        description: 'Moderne Film-Tetralogie — inhaltlich eigenständig, aber mit weniger Tiefgang als TV + EoE.',
        steps: [
          {
            id: 'eva-1-b',
            title: 'Evangelion: 1.0 You Are (Not) Alone',
            mediaType: 'anime',
            formatLabel: 'Rebuild 1',
            year: 2007,
            importance: 'essential',
            note: 'Einstieg in die Kinofilm-Reihe.',
          },
          {
            id: 'eva-2-b',
            title: 'Evangelion: 2.0 You Can (Not) Advance',
            mediaType: 'anime',
            formatLabel: 'Rebuild 2',
            year: 2009,
            importance: 'essential',
            note: 'Wendepunkt der Story.',
          },
          {
            id: 'eva-3-b',
            title: 'Evangelion: 3.0 You Can (Not) Redo',
            mediaType: 'anime',
            formatLabel: 'Rebuild 3',
            year: 2012,
            importance: 'essential',
            note: 'Direkte Fortsetzung nach dem Timeskip.',
          },
          {
            id: 'eva-4-b',
            title: 'Evangelion: 3.0+1.0 Thrice Upon a Time',
            mediaType: 'anime',
            formatLabel: 'Rebuild Finale',
            year: 2021,
            importance: 'essential',
            note: 'Abschlussfilm.',
          },
        ],
      },
    ],
  },
  {
    id: 'star-wars',
    franchise: 'Star Wars',
    category: 'movie_franchise',
    summary: 'Wähle zwischen klassischer Release-Order (Twists bleiben erhalten), strikter Timeline-Chronologie oder der kompakten Essential-Liste.',
    matchKeywords: ['star wars', 'empire strikes back', 'return of the jedi', 'rogue one', 'andor', 'mandalorian', 'ahsoka', 'clone wars', 'revenge of the sith'],
    variants: [
      {
        id: 'release',
        label: 'Release-Order (Empfohlen)',
        description: 'Perfekt fürs erste Mal — erhält den größten Twist von Episode V.',
        steps: [
          { id: 'sw-4', title: 'Star Wars: Episode IV – A New Hope', aliases: ['Star Wars'], mediaType: 'movie', formatLabel: 'Film', year: 1977, importance: 'essential', note: 'Original-Trilogie Auftakt.' },
          { id: 'sw-5', title: 'The Empire Strikes Back', aliases: ['Star Wars: Episode V'], mediaType: 'movie', formatLabel: 'Film', year: 1980, importance: 'essential', note: 'Herzstück der Saga.' },
          { id: 'sw-6', title: 'Return of the Jedi', aliases: ['Star Wars: Episode VI'], mediaType: 'movie', formatLabel: 'Film', year: 1983, importance: 'essential', note: 'Abschluss der Original-Trilogie.' },
          { id: 'sw-1', title: 'Star Wars: Episode I – The Phantom Menace', mediaType: 'movie', formatLabel: 'Prequel 1', year: 1999, importance: 'essential', note: 'Anakin als Kind & Palpatines Aufstieg.' },
          { id: 'sw-2', title: 'Star Wars: Episode II – Attack of the Clones', mediaType: 'movie', formatLabel: 'Prequel 2', year: 2002, importance: 'essential', note: 'Ausbruch der Klonkriege.' },
          { id: 'sw-tcw', title: 'Star Wars: The Clone Wars', mediaType: 'tv', formatLabel: 'Serie · 7 Staffeln', year: 2008, importance: 'recommended', note: 'Macht Anakin, Obi-Wan & Ahsoka vor Ep. III deutlich stärker!' },
          { id: 'sw-3', title: 'Star Wars: Episode III – Revenge of the Sith', mediaType: 'movie', formatLabel: 'Prequel 3', year: 2005, importance: 'essential', note: 'Fall der Republik & Order 66.' },
          { id: 'sw-andor', title: 'Andor', mediaType: 'tv', formatLabel: 'Serie · 2 Staffeln', year: 2022, importance: 'essential', note: 'Beste Star-Wars-Serie — direkte Vorgeschichte zu Rogue One.' },
          { id: 'sw-r1', title: 'Rogue One: A Star Wars Story', mediaType: 'movie', formatLabel: 'Spin-Off Film', year: 2016, importance: 'essential', note: 'Endet Minuten vor Episode IV.' },
          { id: 'sw-solo', title: 'Solo: A Star Wars Story', mediaType: 'movie', formatLabel: 'Spin-Off Film', year: 2018, importance: 'optional', note: 'Nette Vorgeschichte von Han & Lando.' },
          { id: 'sw-mando', title: 'The Mandalorian', mediaType: 'tv', formatLabel: 'Serie', year: 2019, importance: 'recommended', note: 'Zwischen Ep. VI & VII — inkl. Grogu.' },
          { id: 'sw-ahsoka', title: 'Ahsoka', mediaType: 'tv', formatLabel: 'Serie', year: 2023, importance: 'optional', note: 'Fortsetzung von Rebels & The Mandalorian.' },
          { id: 'sw-7', title: 'Star Wars: The Force Awakens', aliases: ['Episode VII'], mediaType: 'movie', formatLabel: 'Sequel 1', year: 2015, importance: 'recommended', note: 'Auftakt der Sequel-Trilogie.' },
          { id: 'sw-8', title: 'Star Wars: The Last Jedi', aliases: ['Episode VIII'], mediaType: 'movie', formatLabel: 'Sequel 2', year: 2017, importance: 'recommended', note: 'Lukes Vermächtnis.' },
          { id: 'sw-9', title: 'Star Wars: The Rise of Skywalker', aliases: ['Episode IX'], mediaType: 'movie', formatLabel: 'Sequel 3', year: 2019, importance: 'optional', note: 'Abschluss der Skywalker-Saga.' },
        ],
      },
      {
        id: 'chronological',
        label: 'Chronologisch',
        description: 'Ideal für Rewatches — von Episode I bis IX exakt auf dem Zeitstrahl.',
        steps: [
          { id: 'sw-c-1', title: 'Star Wars: Episode I – The Phantom Menace', mediaType: 'movie', formatLabel: '32 BBY', year: 1999, importance: 'essential', note: 'Zeitlicher Start.' },
          { id: 'sw-c-2', title: 'Star Wars: Episode II – Attack of the Clones', mediaType: 'movie', formatLabel: '22 BBY', year: 2002, importance: 'essential', note: 'Beginn der Klonkriege.' },
          { id: 'sw-c-tcw', title: 'Star Wars: The Clone Wars', mediaType: 'tv', formatLabel: '22–19 BBY', year: 2008, importance: 'recommended', note: 'Bis Folge 7x09 direkt vor Ep. III; 7x10–12 parallel!' },
          { id: 'sw-c-3', title: 'Star Wars: Episode III – Revenge of the Sith', mediaType: 'movie', formatLabel: '19 BBY', year: 2005, importance: 'essential', note: 'Geburt von Darth Vader.' },
          { id: 'sw-c-solo', title: 'Solo: A Star Wars Story', mediaType: 'movie', formatLabel: '10 BBY', year: 2018, importance: 'optional', note: 'Han Solos frühe Jahre.' },
          { id: 'sw-c-kenobi', title: 'Obi-Wan Kenobi', mediaType: 'tv', formatLabel: '9 BBY', year: 2022, importance: 'optional', note: 'Zwischen Ep. III und IV.' },
          { id: 'sw-c-andor', title: 'Andor', mediaType: 'tv', formatLabel: '5–1 BBY', year: 2022, importance: 'essential', note: 'Entstehung der Rebellion.' },
          { id: 'sw-c-r1', title: 'Rogue One: A Star Wars Story', mediaType: 'movie', formatLabel: '0 BBY', year: 2016, importance: 'essential', note: 'Direkt an Episode IV anschließend.' },
          { id: 'sw-c-4', title: 'Star Wars: Episode IV – A New Hope', mediaType: 'movie', formatLabel: '0 ABY', year: 1977, importance: 'essential', note: 'Todesstern-Schlacht.' },
          { id: 'sw-c-5', title: 'The Empire Strikes Back', mediaType: 'movie', formatLabel: '3 ABY', year: 1980, importance: 'essential', note: 'Hoth & Cloud City.' },
          { id: 'sw-c-6', title: 'Return of the Jedi', mediaType: 'movie', formatLabel: '4 ABY', year: 1983, importance: 'essential', note: 'Fall des Imperators.' },
          { id: 'sw-c-mando', title: 'The Mandalorian', mediaType: 'tv', formatLabel: '9 ABY', year: 2019, importance: 'recommended', note: 'Neue Republik.' },
          { id: 'sw-c-7', title: 'Star Wars: The Force Awakens', mediaType: 'movie', formatLabel: '34 ABY', year: 2015, importance: 'recommended', note: 'Erste Ordnung.' },
          { id: 'sw-c-8', title: 'Star Wars: The Last Jedi', mediaType: 'movie', formatLabel: '34 ABY', year: 2017, importance: 'recommended', note: 'Crait.' },
          { id: 'sw-c-9', title: 'Star Wars: The Rise of Skywalker', mediaType: 'movie', formatLabel: '35 ABY', year: 2019, importance: 'optional', note: 'Exegol.' },
        ],
      },
      {
        id: 'essentials',
        label: 'Nur Essentials',
        description: 'Die 8 wichtigsten Filme & Serien für das beste Erlebnis.',
        steps: [
          { id: 'sw-e-4', title: 'Star Wars: Episode IV – A New Hope', mediaType: 'movie', formatLabel: 'Film', year: 1977, importance: 'essential', note: 'Auftakt.' },
          { id: 'sw-e-5', title: 'The Empire Strikes Back', mediaType: 'movie', formatLabel: 'Film', year: 1980, importance: 'essential', note: 'Höhepunkt.' },
          { id: 'sw-e-6', title: 'Return of the Jedi', mediaType: 'movie', formatLabel: 'Film', year: 1983, importance: 'essential', note: 'Finale Original.' },
          { id: 'sw-e-1', title: 'Star Wars: Episode I – The Phantom Menace', mediaType: 'movie', formatLabel: 'Film', year: 1999, importance: 'recommended', note: 'Oder kurzes Recap, mindestens Duel of the Fates.' },
          { id: 'sw-e-2', title: 'Star Wars: Episode II – Attack of the Clones', mediaType: 'movie', formatLabel: 'Film', year: 2002, importance: 'essential', note: 'Brücke zu Ep. III.' },
          { id: 'sw-e-3', title: 'Star Wars: Episode III – Revenge of the Sith', mediaType: 'movie', formatLabel: 'Film', year: 2005, importance: 'essential', note: 'Pflicht-Prequel.' },
          { id: 'sw-e-andor', title: 'Andor', mediaType: 'tv', formatLabel: 'Serie', year: 2022, importance: 'essential', note: 'Meisterwerk.' },
          { id: 'sw-e-r1', title: 'Rogue One: A Star Wars Story', mediaType: 'movie', formatLabel: 'Film', year: 2016, importance: 'essential', note: 'Brücke zu Ep. IV.' },
        ],
      },
    ],
  },
  {
    id: 'mcu',
    franchise: 'Marvel Cinematic Universe (MCU)',
    category: 'movie_franchise',
    summary: 'Übersichtlicher Leitfaden durch Infinity-Saga & Multiverse-Saga — inkl. klarer Trennung zwischen Pflichtfilmen und optionalen Serien.',
    matchKeywords: ['iron man', 'avengers', 'captain america', 'thor', 'guardians of the galaxy', 'spider-man: homecoming', 'no way home', 'wandavision', 'loki', 'thunderbolts', 'black panther', 'doctor strange', 'ant-man'],
    variants: [
      {
        id: 'release',
        label: 'Release-Order (Empfohlen)',
        description: 'Erhält alle Post-Credit-Teaser in genau der richtigen Reihenfolge.',
        steps: [
          { id: 'mcu-im1', title: 'Iron Man', mediaType: 'movie', formatLabel: 'Phase 1', year: 2008, importance: 'essential', note: 'Start des MCU.' },
          { id: 'mcu-cap1', title: 'Captain America: The First Avenger', mediaType: 'movie', formatLabel: 'Phase 1', year: 2011, importance: 'essential', note: 'Tesserakt & Steve Rogers.' },
          { id: 'mcu-thor1', title: 'Thor', mediaType: 'movie', formatLabel: 'Phase 1', year: 2011, importance: 'recommended', note: 'Loki-Einführung.' },
          { id: 'mcu-av1', title: 'The Avengers', mediaType: 'movie', formatLabel: 'Phase 1 Finale', year: 2012, importance: 'essential', note: 'Erstes Team-Up (Pflicht!).' },
          { id: 'mcu-cap2', title: 'Captain America: The Winter Soldier', mediaType: 'movie', formatLabel: 'Phase 2', year: 2014, importance: 'essential', note: 'SHIELD-Fall (Pflicht!).' },
          { id: 'mcu-gotg1', title: 'Guardians of the Galaxy', mediaType: 'movie', formatLabel: 'Phase 2', year: 2014, importance: 'essential', note: 'Kosmische Seite & Infinity-Steine.' },
          { id: 'mcu-av2', title: 'Avengers: Age of Ultron', mediaType: 'movie', formatLabel: 'Phase 2', year: 2015, importance: 'essential', note: 'Wanda, Vision & Sokovia.' },
          { id: 'mcu-ant1', title: 'Ant-Man', mediaType: 'movie', formatLabel: 'Phase 2', year: 2015, importance: 'recommended', note: 'Quantum Realm (wichtig für Endgame).' },
          { id: 'mcu-cap3', title: 'Captain America: Civil War', mediaType: 'movie', formatLabel: 'Phase 3', year: 2016, importance: 'essential', note: 'Avengers-Spaltung & Spider-Man-Debüt.' },
          { id: 'mcu-ds1', title: 'Doctor Strange', mediaType: 'movie', formatLabel: 'Phase 3', year: 2016, importance: 'essential', note: 'Zeitstein.' },
          { id: 'mcu-gotg2', title: 'Guardians of the Galaxy Vol. 2', mediaType: 'movie', formatLabel: 'Phase 3', year: 2017, importance: 'recommended', note: 'Nebula/Gamora/Mantis.' },
          { id: 'mcu-sp1', title: 'Spider-Man: Homecoming', mediaType: 'movie', formatLabel: 'Phase 3', year: 2017, importance: 'recommended', note: 'Peter Parkers Solo-Start.' },
          { id: 'mcu-thor3', title: 'Thor: Ragnarok', mediaType: 'movie', formatLabel: 'Phase 3', year: 2017, importance: 'essential', note: 'Endet direkt vor Infinity War!' },
          { id: 'mcu-bp1', title: 'Black Panther', mediaType: 'movie', formatLabel: 'Phase 3', year: 2018, importance: 'essential', note: 'Wakanda.' },
          { id: 'mcu-av3', title: 'Avengers: Infinity War', mediaType: 'movie', formatLabel: 'Phase 3', year: 2018, importance: 'essential', note: 'Thanos (Pflicht!).' },
          { id: 'mcu-av4', title: 'Avengers: Endgame', mediaType: 'movie', formatLabel: 'Infinity Saga Finale', year: 2019, importance: 'essential', note: 'Großes Saga-Finale (Pflicht!).' },
          { id: 'mcu-wv', title: 'WandaVision', mediaType: 'tv', formatLabel: 'Phase 4 Serie', year: 2021, importance: 'recommended', note: 'Direkt nötig für Doctor Strange 2.' },
          { id: 'mcu-loki', title: 'Loki', mediaType: 'tv', formatLabel: 'Phase 4–5 Serie', year: 2021, importance: 'essential', note: 'Wichtigste Serie der Multiverse-Saga!' },
          { id: 'mcu-shang', title: 'Shang-Chi and the Legend of the Ten Rings', mediaType: 'movie', formatLabel: 'Phase 4', year: 2021, importance: 'recommended', note: 'Sehr starker Solo-Einstieg.' },
          { id: 'mcu-et', title: 'Eternals', mediaType: 'movie', formatLabel: 'Phase 4', year: 2021, importance: 'optional', note: 'Aktuell problemlos skipbar.' },
          { id: 'mcu-sp3', title: 'Spider-Man: No Way Home', mediaType: 'movie', formatLabel: 'Phase 4', year: 2021, importance: 'essential', note: 'Multiversum-Crossover (Pflicht!).' },
          { id: 'mcu-ds2', title: 'Doctor Strange in the Multiverse of Madness', mediaType: 'movie', formatLabel: 'Phase 4', year: 2022, importance: 'recommended', note: 'Nach WandaVision.' },
          { id: 'mcu-si', title: 'Secret Invasion', mediaType: 'tv', formatLabel: 'Phase 5 Serie', year: 2023, importance: 'skipable', note: 'Schlecht bewertet & kaum relevant.' },
          { id: 'mcu-gotg3', title: 'Guardians of the Galaxy Vol. 3', mediaType: 'movie', formatLabel: 'Phase 5', year: 2023, importance: 'essential', note: 'Meisterhafter Abschluss der Trilogie.' },
          { id: 'mcu-dpw', title: 'Deadpool & Wolverine', mediaType: 'movie', formatLabel: 'Phase 5', year: 2024, importance: 'essential', note: 'Verbindet Fox-X-Men & TVA (nach Loki!).' },
          { id: 'mcu-tb', title: 'Thunderbolts*', mediaType: 'movie', formatLabel: 'Phase 5 Finale', year: 2025, importance: 'recommended', note: 'Überleitung zu Doomsday.' },
          { id: 'mcu-f4', title: 'The Fantastic Four: First Steps', mediaType: 'movie', formatLabel: 'Phase 6', year: 2025, importance: 'essential', note: 'Auftakt zu Avengers: Doomsday.' },
        ],
      },
      {
        id: 'chronological',
        label: 'Chronologisch (Timeline)',
        description: 'Vom Zweiten Weltkrieg (Captain America) bis heute.',
        steps: [
          { id: 'mcu-c-cap1', title: 'Captain America: The First Avenger', mediaType: 'movie', formatLabel: '1943', year: 2011, importance: 'essential', note: 'Chronologischer Start.' },
          { id: 'mcu-c-cm', title: 'Captain Marvel', mediaType: 'movie', formatLabel: '1995', year: 2019, importance: 'optional', note: 'Nick Furys junge Jahre.' },
          { id: 'mcu-c-im1', title: 'Iron Man', mediaType: 'movie', formatLabel: '2008', year: 2008, importance: 'essential', note: 'Ich bin Iron Man.' },
          { id: 'mcu-c-thor1', title: 'Thor', mediaType: 'movie', formatLabel: '2011', year: 2011, importance: 'recommended', note: 'Asgard.' },
          { id: 'mcu-c-av1', title: 'The Avengers', mediaType: 'movie', formatLabel: '2012', year: 2012, importance: 'essential', note: 'Schlacht von New York.' },
          { id: 'mcu-c-cap2', title: 'Captain America: The Winter Soldier', mediaType: 'movie', formatLabel: '2014', year: 2014, importance: 'essential', note: 'Hydra.' },
          { id: 'mcu-c-gotg1', title: 'Guardians of the Galaxy', mediaType: 'movie', formatLabel: '2014', year: 2014, importance: 'essential', note: 'Xandar.' },
          { id: 'mcu-c-gotg2', title: 'Guardians of the Galaxy Vol. 2', mediaType: 'movie', formatLabel: '2014', year: 2017, importance: 'recommended', note: 'Spielt direkt Monate nach Vol. 1!' },
          { id: 'mcu-c-av2', title: 'Avengers: Age of Ultron', mediaType: 'movie', formatLabel: '2015', year: 2015, importance: 'essential', note: 'Ultron.' },
          { id: 'mcu-c-cap3', title: 'Captain America: Civil War', mediaType: 'movie', formatLabel: '2016', year: 2016, importance: 'essential', note: 'Sokovia-Abkommen.' },
          { id: 'mcu-c-bw', title: 'Black Widow', mediaType: 'movie', formatLabel: '2016', year: 2021, importance: 'optional', note: 'Spielt direkt zwischen Civil War & Infinity War!' },
          { id: 'mcu-c-bp1', title: 'Black Panther', mediaType: 'movie', formatLabel: '2016', year: 2018, importance: 'essential', note: 'Woche nach Civil War.' },
          { id: 'mcu-c-thor3', title: 'Thor: Ragnarok', mediaType: 'movie', formatLabel: '2017', year: 2017, importance: 'essential', note: 'Sakaar.' },
          { id: 'mcu-c-av3', title: 'Avengers: Infinity War', mediaType: 'movie', formatLabel: '2018', year: 2018, importance: 'essential', note: 'Der Snap.' },
          { id: 'mcu-c-av4', title: 'Avengers: Endgame', mediaType: 'movie', formatLabel: '2023', year: 2019, importance: 'essential', note: '5 Jahre danach.' },
          { id: 'mcu-c-loki', title: 'Loki', mediaType: 'tv', formatLabel: 'Außerhalb der Zeit', year: 2021, importance: 'essential', note: 'Direkt nach Endgames Zeitreise.' },
          { id: 'mcu-c-sp3', title: 'Spider-Man: No Way Home', mediaType: 'movie', formatLabel: '2024', year: 2021, importance: 'essential', note: 'Multiversum.' },
          { id: 'mcu-c-gotg3', title: 'Guardians of the Galaxy Vol. 3', mediaType: 'movie', formatLabel: '2026', year: 2023, importance: 'essential', note: 'Abschied der Guardians.' },
        ],
      },
      {
        id: 'essentials',
        label: 'Infinity-Saga (Schnelldurchlauf)',
        description: 'Nur die 10 zentralen Filme bis Avengers: Endgame.',
        steps: [
          { id: 'mcu-q-1', title: 'Iron Man', mediaType: 'movie', formatLabel: 'Film', year: 2008, importance: 'essential', note: 'Ursprung.' },
          { id: 'mcu-q-2', title: 'The Avengers', mediaType: 'movie', formatLabel: 'Film', year: 2012, importance: 'essential', note: 'Erstes Team-Up.' },
          { id: 'mcu-q-3', title: 'Captain America: The Winter Soldier', mediaType: 'movie', formatLabel: 'Film', year: 2014, importance: 'essential', note: 'Polit-Thriller-Meilenstein.' },
          { id: 'mcu-q-4', title: 'Guardians of the Galaxy', mediaType: 'movie', formatLabel: 'Film', year: 2014, importance: 'essential', note: 'Infinity-Steine erklärt.' },
          { id: 'mcu-q-5', title: 'Avengers: Age of Ultron', mediaType: 'movie', formatLabel: 'Film', year: 2015, importance: 'essential', note: 'Gedankenstein & Wanda.' },
          { id: 'mcu-q-6', title: 'Captain America: Civil War', mediaType: 'movie', formatLabel: 'Film', year: 2016, importance: 'essential', note: 'Team-Bruch.' },
          { id: 'mcu-q-7', title: 'Doctor Strange', mediaType: 'movie', formatLabel: 'Film', year: 2016, importance: 'recommended', note: 'Zeitstein.' },
          { id: 'mcu-q-8', title: 'Thor: Ragnarok', mediaType: 'movie', formatLabel: 'Film', year: 2017, importance: 'essential', note: 'Thanos greift Asgard an.' },
          { id: 'mcu-q-9', title: 'Avengers: Infinity War', mediaType: 'movie', formatLabel: 'Film', year: 2018, importance: 'essential', note: 'Teil 1.' },
          { id: 'mcu-q-10', title: 'Avengers: Endgame', mediaType: 'movie', formatLabel: 'Film', year: 2019, importance: 'essential', note: 'Teil 2.' },
        ],
      },
    ],
  },
  {
    id: 'demon-slayer',
    franchise: 'Demon Slayer: Kimetsu no Yaiba',
    category: 'anime',
    summary: 'Wichtig: Nach Staffel 1 kommt Mugen Train — entweder als Kinofilm (kompakt) ODER als 7-teiliger TV-Arc (mit Rengokus Extra-Folge 1).',
    matchKeywords: ['demon slayer', 'kimetsu no yaiba', 'mugen train', 'entertainment district', 'swordsmith village', 'hashira training'],
    variants: [
      {
        id: 'compact',
        label: 'Film-Weg (Kompakt)',
        description: 'Schau Mugen Train als Kinofilm nach TV-Folge 1 des Mugen Train Arcs.',
        steps: [
          { id: 'ds-s1', title: 'Demon Slayer: Kimetsu no Yaiba', mediaType: 'anime', formatLabel: 'Staffel 1 · 26 Folgen', year: 2019, episodes: 26, importance: 'essential', note: 'Auftakt.' },
          { id: 'ds-mugen-movie', title: 'Demon Slayer: Mugen Train', mediaType: 'anime', formatLabel: 'Kinofilm', year: 2020, importance: 'essential', note: 'Tipp: Mugen Train TV-Folge 1 (Rengoku-Prolog) davor, Rest als Film!' },
          { id: 'ds-mugen-tv', title: 'Demon Slayer: Mugen Train Arc (TV)', mediaType: 'anime', formatLabel: 'TV · 7 Folgen', year: 2021, importance: 'skipable', note: 'Bis auf Ep. 1 identisch zum Film — nicht doppelt schauen!' },
          { id: 'ds-ed', title: 'Demon Slayer: Entertainment District Arc', mediaType: 'anime', formatLabel: 'Staffel 2 · 11 Folgen', year: 2021, episodes: 11, importance: 'essential', note: 'Pflicht-Fortsetzung.' },
          { id: 'ds-sv', title: 'Demon Slayer: Swordsmith Village Arc', mediaType: 'anime', formatLabel: 'Staffel 3 · 11 Folgen', year: 2023, episodes: 11, importance: 'essential', note: 'Direkte Fortsetzung.' },
          { id: 'ds-ht', title: 'Demon Slayer: Hashira Training Arc', mediaType: 'anime', formatLabel: 'Staffel 4 · 8 Folgen', year: 2024, episodes: 8, importance: 'essential', note: 'Überleitung zur Infinity-Castle-Trilogie.' },
        ],
      },
    ],
  },
  {
    id: 'jujutsu-kaisen',
    franchise: 'Jujutsu Kaisen',
    category: 'anime',
    summary: 'JJK 0 ist ein echtes Prequel — am besten zwischen Staffel 1 und Staffel 2 schauen, damit die Rückblenden in Staffel 2 maximal einschlagen.',
    matchKeywords: ['jujutsu kaisen'],
    variants: [
      {
        id: 'release',
        label: 'Empfohlen (Release)',
        description: 'Erhält das Mysterium um Gojo, Geto & Yuta perfekt.',
        steps: [
          { id: 'jjk-s1', title: 'Jujutsu Kaisen', mediaType: 'anime', formatLabel: 'Staffel 1 · 24 Folgen', year: 2020, episodes: 24, importance: 'essential', note: 'Yuji, Megumi & Gojo.' },
          { id: 'jjk-0', title: 'Jujutsu Kaisen 0', mediaType: 'anime', formatLabel: 'Kinofilm (Prequel)', year: 2021, importance: 'essential', note: 'Yuta & Getos Vorgeschichte — Pflicht vor Staffel 2!' },
          { id: 'jjk-s2', title: 'Jujutsu Kaisen Staffel 2', mediaType: 'anime', formatLabel: 'Staffel 2 · 23 Folgen', year: 2023, episodes: 23, importance: 'essential', note: 'Hidden Inventory + Shibuya Incident.' },
        ],
      },
    ],
  },
  {
    id: 'made-in-abyss',
    franchise: 'Made in Abyss',
    category: 'anime',
    summary: 'Achtung Stolperfalle: Film 1 & 2 sind nur Recaps von Staffel 1, aber Film 3 (Dawn of the Deep Soul) ist die direkte PFLICHT-Fortsetzung vor Staffel 2!',
    matchKeywords: ['made in abyss', 'dawn of the deep soul', 'golden city'],
    variants: [
      {
        id: 'optimal',
        label: 'Pflicht-Reihenfolge',
        description: 'Ohne Film 3 fehlt ein ganzer Kanon-Arc zwischen S1 und S2!',
        steps: [
          { id: 'mia-s1', title: 'Made in Abyss', mediaType: 'anime', formatLabel: 'Staffel 1 · 13 Folgen', year: 2017, episodes: 13, importance: 'essential', note: 'Start der Reise.' },
          { id: 'mia-m12', title: 'Made in Abyss: Journey’s Dawn & Wandering Twilight', mediaType: 'anime', formatLabel: '2 Recap-Filme', year: 2019, importance: 'skipable', note: 'Reine Zusammenfassungen von Staffel 1 — skipbar!' },
          { id: 'mia-m3', title: 'Made in Abyss: Dawn of the Deep Soul', mediaType: 'anime', formatLabel: 'Film 3 · Pflicht!', year: 2020, importance: 'essential', note: 'Bondrewd-Arc — zwingend vor Staffel 2 schauen!' },
          { id: 'mia-s2', title: 'Made in Abyss: The Golden City of the Scorching Sun', mediaType: 'anime', formatLabel: 'Staffel 2 · 12 Folgen', year: 2022, episodes: 12, importance: 'essential', note: 'Schließt direkt an Film 3 an.' },
        ],
      },
    ],
  },
  {
    id: 'fate',
    franchise: 'Fate / Type-Moon (Ufotable)',
    category: 'anime',
    summary: 'Die ewige Fate-Frage gelöst: Unlimited Blade Works → Heaven’s Feel I–III → Fate/Zero (so bleiben alle großen Plot-Twists ungespoilert).',
    matchKeywords: ['fate/stay night', 'fate/zero', 'unlimited blade works', 'heaven’s feel', "heaven's feel"],
    variants: [
      {
        id: 'ubw-first',
        label: 'Empfohlen (Ufotable-Pfad)',
        description: 'Folgt der gedachten Mysteriums-Kurve (Zero spoilert sonst Heaven’s Feel).',
        steps: [
          { id: 'fate-ubw', title: 'Fate/stay night: Unlimited Blade Works', mediaType: 'anime', formatLabel: 'Serie · 26 Folgen', year: 2014, episodes: 26, importance: 'essential', note: 'Inkl. Ep. 0 Prolog!' },
          { id: 'fate-hf1', title: 'Fate/stay night: Heaven’s Feel I. presage flower', mediaType: 'anime', formatLabel: 'Film 1/3', year: 2017, importance: 'essential', note: 'Sakura-Route Teil 1.' },
          { id: 'fate-hf2', title: 'Fate/stay night: Heaven’s Feel II. lost butterfly', mediaType: 'anime', formatLabel: 'Film 2/3', year: 2019, importance: 'essential', note: 'Sakura-Route Teil 2.' },
          { id: 'fate-hf3', title: 'Fate/stay night: Heaven’s Feel III. spring song', mediaType: 'anime', formatLabel: 'Film 3/3', year: 2020, importance: 'essential', note: 'Sakura-Route Finale.' },
          { id: 'fate-zero', title: 'Fate/Zero', mediaType: 'anime', formatLabel: 'Prequel-Serie · 25 Folgen', year: 2011, episodes: 25, importance: 'essential', note: '4. Heiliger Gralkrieg (Kiritsugu Emiya).' },
          { id: 'fate-2006', title: 'Fate/stay night (2006 Deen)', mediaType: 'anime', formatLabel: 'Serie', year: 2006, importance: 'optional', note: 'Sabers Route, aber veraltet & Spoiler-Mix.' },
        ],
      },
      {
        id: 'chrono',
        label: 'Chronologisch',
        description: 'Startet mit Fate/Zero, nimmt dabei allerdings Twists von Heaven’s Feel vorweg.',
        steps: [
          { id: 'fate-c-zero', title: 'Fate/Zero', mediaType: 'anime', formatLabel: 'Prequel · 25 Folgen', year: 2011, episodes: 25, importance: 'essential', note: '10 Jahre vor Fate/stay night.' },
          { id: 'fate-c-ubw', title: 'Fate/stay night: Unlimited Blade Works', mediaType: 'anime', formatLabel: 'Serie · 26 Folgen', year: 2014, episodes: 26, importance: 'essential', note: '5. Gralskrieg.' },
          { id: 'fate-c-hf', title: 'Fate/stay night: Heaven’s Feel I–III', mediaType: 'anime', formatLabel: '3 Filme', year: 2017, importance: 'essential', note: 'Düstere Parallel-Route.' },
        ],
      },
    ],
  },
  {
    id: 'attack-on-titan',
    franchise: 'Attack on Titan (Shingeki no Kyojin)',
    category: 'anime',
    summary: '4 Hauptstaffeln ohne Filler, ergänzt durch lohnenswerte OVAs (Levi: No Regrets) — die Zwischen-Kinofilme sind reine Recaps.',
    matchKeywords: ['attack on titan', 'shingeki no kyojin'],
    variants: [
      {
        id: 'optimal',
        label: 'Komplett + Beste OVAs',
        description: 'Zeigt exakt, wo die OVAs zwischen die Staffeln gehören.',
        steps: [
          { id: 'aot-s1', title: 'Attack on Titan', mediaType: 'anime', formatLabel: 'Staffel 1 · 25 Folgen', year: 2013, episodes: 25, importance: 'essential', note: 'Trost & Weiblicher Titan.' },
          { id: 'aot-ova-ilse', title: 'Attack on Titan OADs (Ilse’s Notebook & No Regrets)', mediaType: 'anime', formatLabel: 'OVAs', year: 2013, importance: 'recommended', note: 'Levis Vorgeschichte („No Regrets“) ist Pflicht-Qualität!' },
          { id: 'aot-recap', title: 'AoT Recap-Filme (Crimson Bow / Wings of Freedom)', mediaType: 'anime', formatLabel: 'Recap-Filme', year: 2014, importance: 'skipable', note: 'Reine Zusammenschnitte — skipbar.' },
          { id: 'aot-s2', title: 'Attack on Titan Staffel 2', mediaType: 'anime', formatLabel: 'Staffel 2 · 12 Folgen', year: 2017, episodes: 12, importance: 'essential', note: 'Enthüllungen!' },
          { id: 'aot-s3', title: 'Attack on Titan Staffel 3 (Part 1 & 2)', mediaType: 'anime', formatLabel: 'Staffel 3 · 22 Folgen', year: 2018, episodes: 22, importance: 'essential', note: 'Shiganshina & Keller.' },
          { id: 'aot-s4', title: 'Attack on Titan: The Final Season (inkl. Final Chapters)', mediaType: 'anime', formatLabel: 'Staffel 4 · Finale', year: 2020, importance: 'essential', note: 'Marley bis zum Serienfinale.' },
        ],
      },
    ],
  },
  {
    id: 'steins-gate',
    franchise: 'Steins;Gate',
    category: 'anime',
    summary: 'Release-Order zuerst! Ep. 23β + Steins;Gate 0 erzählen, wie das wahre Ende überhaupt möglich wurde.',
    matchKeywords: ['steins;gate', 'steins gate'],
    variants: [
      {
        id: 'release',
        label: 'Release-Order (Empfohlen)',
        description: 'Die klassische Reihenfolge fürs erste Schauen.',
        steps: [
          { id: 'sg-1', title: 'Steins;Gate', mediaType: 'anime', formatLabel: 'Serie · 24 Folgen', year: 2011, episodes: 24, importance: 'essential', note: 'Hauptserie komplett!' },
          { id: 'sg-ova', title: 'Steins;Gate: Egoistic Poriomania (Ep. 25)', mediaType: 'anime', formatLabel: 'OVA-Epilog', year: 2012, importance: 'recommended', note: 'Schöner Nachklapp in Los Angeles.' },
          { id: 'sg-movie', title: 'Steins;Gate: The Movie – Load Region of Déjà Vu', mediaType: 'anime', formatLabel: 'Kinofilm', year: 2013, importance: 'recommended', note: 'Emotionales Sequel zum Original.' },
          { id: 'sg-23b', title: 'Steins;Gate Episode 23β (Open the Missing Link)', mediaType: 'anime', formatLabel: '1 Spezial-Folge', year: 2015, importance: 'essential', note: 'Pflicht-Übergang zu Steins;Gate 0!' },
          { id: 'sg-0', title: 'Steins;Gate 0', mediaType: 'anime', formatLabel: 'Serie · 23 Folgen', year: 2018, episodes: 23, importance: 'essential', note: 'Die alternative Beta-Weltlinie.' },
        ],
      },
      {
        id: 'chrono',
        label: 'Chronologisch (für Rewatch)',
        description: 'Stoppt nach Episode 22 und springt in Steins;Gate 0 vor Folge 23–24.',
        steps: [
          { id: 'sg-c-1', title: 'Steins;Gate (Folge 1–22)', mediaType: 'anime', formatLabel: 'Ep. 1–22', year: 2011, importance: 'essential', note: 'Nach Folge 22 stoppen.' },
          { id: 'sg-c-23b', title: 'Episode 23β (Open the Missing Link)', mediaType: 'anime', formatLabel: 'Spezial', year: 2015, importance: 'essential', note: 'Verzweigt in Beta.' },
          { id: 'sg-c-0', title: 'Steins;Gate 0', mediaType: 'anime', formatLabel: '23 Folgen', year: 2018, importance: 'essential', note: 'Komplett schauen.' },
          { id: 'sg-c-end', title: 'Steins;Gate (Folge 23–24 + OVA + Film)', mediaType: 'anime', formatLabel: 'Finale', year: 2011, importance: 'essential', note: 'Das echte Finale abschließen.' },
        ],
      },
    ],
  },
  {
    id: 'cowboy-bebop',
    franchise: 'Cowboy Bebop',
    category: 'anime',
    summary: 'Der Kinofilm „Knockin’ on Heaven’s Door“ spielt direkt zwischen Episode 22 und 23 der Serie.',
    matchKeywords: ['cowboy bebop'],
    variants: [
      {
        id: 'optimal',
        label: 'Chronologisch (Serie + Film)',
        description: 'Optimale Einbettung vor den letzten 4 Finalfolgen.',
        steps: [
          { id: 'cb-1', title: 'Cowboy Bebop (Folge 1–22)', mediaType: 'anime', formatLabel: 'Serie · Teil 1', year: 1998, importance: 'essential', note: 'Die Crew auf Kopfgeldjagd bis Ep. 22.' },
          { id: 'cb-mov', title: 'Cowboy Bebop: The Movie', mediaType: 'anime', formatLabel: 'Kinofilm', year: 2001, importance: 'recommended', note: 'Spielt vor dem 2-teiligen Finale!' },
          { id: 'cb-2', title: 'Cowboy Bebop (Folge 23–26)', mediaType: 'anime', formatLabel: 'Serie · Finale', year: 1998, importance: 'essential', note: 'See you space cowboy…' },
        ],
      },
    ],
  },
  {
    id: 'chainsaw-man',
    franchise: 'Chainsaw Man',
    category: 'anime',
    summary: 'Nahtloser Übergang von Staffel 1 in den kanonischen Reze-Kinofilm.',
    matchKeywords: ['chainsaw man', 'reze'],
    variants: [
      {
        id: 'main',
        label: 'Pflicht-Reihenfolge',
        description: 'Keine Filler, keine Recaps.',
        steps: [
          { id: 'csm-1', title: 'Chainsaw Man', mediaType: 'anime', formatLabel: 'Staffel 1 · 12 Folgen', year: 2022, episodes: 12, importance: 'essential', note: 'Katana Man Arc Abschluss.' },
          { id: 'csm-reze', title: 'Chainsaw Man – The Movie: Reze Arc', mediaType: 'anime', formatLabel: 'Kinofilm · Pflicht', year: 2025, importance: 'essential', note: 'Direkte Fortsetzung ab Kapitel 40 (Bomb Girl Arc).' },
        ],
      },
    ],
  },
  {
    id: 'fma',
    franchise: 'Fullmetal Alchemist',
    category: 'anime',
    summary: 'Brotherhood folgt dem kompletten Manga bis zum Ende. Das Original von 2003 nimmt nach der Hälfte eine komplett eigene Story-Route.',
    matchKeywords: ['fullmetal alchemist', 'shamballa'],
    variants: [
      {
        id: 'fmab',
        label: 'Empfohlen (Brotherhood)',
        description: 'Die vollständige, originale Manga-Story.',
        steps: [
          { id: 'fma-b', title: 'Fullmetal Alchemist: Brotherhood', mediaType: 'anime', formatLabel: 'Serie · 64 Folgen', year: 2009, episodes: 64, importance: 'essential', note: 'Meisterwerk mit rundem Ende (0 Filler außer Ep. 27 Recap).' },
          { id: 'fma-2003', title: 'Fullmetal Alchemist (2003)', mediaType: 'anime', formatLabel: '51 Folgen · Alternativ', year: 2003, episodes: 51, importance: 'alternative', note: 'Düsterer, eigenständiger Anime-Original-Verlauf.' },
          { id: 'fma-mov', title: 'Fullmetal Alchemist: Conqueror of Shamballa', mediaType: 'anime', formatLabel: 'Film (2003-Ende)', year: 2005, importance: 'alternative', note: 'Schließt nur die 2003er-Serie ab.' },
        ],
      },
    ],
  },
  {
    id: 'naruto-universe',
    franchise: 'Naruto & Shippuden (inkl. Filme)',
    category: 'anime',
    summary: 'Fast alle Naruto-Filme sind Non-Canon — mit einer riesigen Ausnahme: „The Last“ ist Pflicht-Canon nach Shippuden!',
    matchKeywords: ['the last: naruto', 'boruto: naruto the movie', 'naruto the movie', 'road to ninja'],
    variants: [
      {
        id: 'canon',
        label: 'Canon-Order (inkl. Filme)',
        description: 'Zeigt exakt, welche Kinofilme wirklich zur Story gehören.',
        steps: [
          { id: 'nar-1', title: 'Naruto (ohne Filler 136–219)', mediaType: 'anime', formatLabel: 'Serie', year: 2002, importance: 'essential', note: 'Classic-Basis.' },
          { id: 'nar-2', title: 'Naruto Shippuden (bis Ep. 479 / 493)', mediaType: 'anime', formatLabel: 'Serie', year: 2007, importance: 'essential', note: 'Krieg bis Naruto vs. Sasuke Finale.' },
          { id: 'nar-last', title: 'The Last: Naruto the Movie', mediaType: 'anime', formatLabel: 'Film · CANON!', year: 2014, importance: 'essential', note: 'Zwischen Shippuden Ep. 493 & Ep. 494–500 (Hochzeit)!' },
          { id: 'nar-end', title: 'Naruto Shippuden (Ep. 494–500)', mediaType: 'anime', formatLabel: 'Finale', year: 2017, importance: 'essential', note: 'Konoha Hiden Hochzeit.' },
          { id: 'nar-rtn', title: 'Road to Ninja: Naruto the Movie', mediaType: 'anime', formatLabel: 'Non-Canon Film', year: 2012, importance: 'optional', note: 'Bestes „Was wäre wenn“ Special von Kishimoto.' },
          { id: 'nar-bor', title: 'Boruto: Naruto Next Generations', mediaType: 'anime', formatLabel: 'Serie', year: 2017, importance: 'optional', note: 'Ersetzt den „Boruto“-Kinofilm ab Ep. 53 besser.' },
        ],
      },
    ],
  },
  {
    id: 'dragon-ball-universe',
    franchise: 'Dragon Ball Saga (Serie + Canon-Filme)',
    category: 'anime',
    summary: 'Von Goku als Kind bis DBS: Super Hero — inkl. Überspringen der DBZ-Filler via Kai.',
    matchKeywords: ['dragon ball super: broly', 'super hero', 'dragon ball z kai', 'battle of gods', 'resurrection'],
    variants: [
      {
        id: 'canon',
        label: 'Canon-Pfad',
        description: 'Der direkte Storypfad ohne Non-Canon-Filme.',
        steps: [
          { id: 'db-og', title: 'Dragon Ball', mediaType: 'anime', formatLabel: '153 Folgen', year: 1986, importance: 'essential', note: 'Gokus Kindheit.' },
          { id: 'db-z', title: 'Dragon Ball Z Kai (oder DBZ)', mediaType: 'anime', formatLabel: '167 / 291 Folgen', year: 2009, importance: 'essential', note: 'Kai spart ~124 gestreckte DBZ-Folgen.' },
          { id: 'db-bog', title: 'Dragon Ball Z: Battle of Gods', mediaType: 'anime', formatLabel: 'Canon-Film', year: 2013, importance: 'essential', note: 'Ersetzt Super Ep. 1–14.' },
          { id: 'db-rf', title: 'Dragon Ball Z: Resurrection ‘F’', mediaType: 'anime', formatLabel: 'Canon-Film', year: 2015, importance: 'essential', note: 'Ersetzt Super Ep. 15–27.' },
          { id: 'db-s', title: 'Dragon Ball Super (ab Ep. 28)', mediaType: 'anime', formatLabel: 'Ep. 28–131', year: 2015, importance: 'essential', note: 'Goku Black & Tournament of Power.' },
          { id: 'db-broly', title: 'Dragon Ball Super: Broly', mediaType: 'anime', formatLabel: 'Kinofilm · Canon', year: 2018, importance: 'essential', note: 'Beste Dragon-Ball-Animation!' },
          { id: 'db-sh', title: 'Dragon Ball Super: Super Hero', mediaType: 'anime', formatLabel: 'Kinofilm · Canon', year: 2022, importance: 'essential', note: 'Gohan Beast & Orange Piccolo.' },
        ],
      },
    ],
  },
  {
    id: 'monogatari',
    franchise: 'Monogatari Series',
    category: 'anime',
    summary: 'Light-Novel-Reihenfolge (von Autor NisiOisiN empfohlen) — Kizumonogatari direkt nach Bakemonogatari!',
    matchKeywords: ['monogatari', 'kizumonogatari', 'bakemonogatari', 'nisemonogatari', 'owarimonogatari'],
    variants: [
      {
        id: 'novel',
        label: 'Novel-Order (Optimal)',
        description: 'Kizumonogatari wird direkt nach Bakemonogatari geschaut.',
        steps: [
          { id: 'mono-bake', title: 'Bakemonogatari', mediaType: 'anime', formatLabel: '15 Folgen', year: 2009, episodes: 15, importance: 'essential', note: 'Hinweis: Folgen 13–15 (ONA) nicht vergessen!' },
          { id: 'mono-kizu', title: 'Kizumonogatari I–III', mediaType: 'anime', formatLabel: '3 Filme', year: 2016, importance: 'essential', note: 'Prequel-Trilogie direkt nach Bake.' },
          { id: 'mono-nise', title: 'Nisemonogatari', mediaType: 'anime', formatLabel: '11 Folgen', year: 2012, episodes: 11, importance: 'essential', note: 'Feuer-Schwestern.' },
          { id: 'mono-neko', title: 'Nekomonogatari (Black)', mediaType: 'anime', formatLabel: '4 Folgen', year: 2012, episodes: 4, importance: 'essential', note: 'Hanekawas Golden Week.' },
          { id: 'mono-s2', title: 'Monogatari Series: Second Season (bis Ep. 15, dann Hana)', mediaType: 'anime', formatLabel: '26 Folgen', year: 2013, importance: 'essential', note: 'Herzstück der Reihe.' },
          { id: 'mono-owari', title: 'Tsukimonogatari → Owarimonogatari I & II', mediaType: 'anime', formatLabel: 'Serien-Finale', year: 2015, importance: 'essential', note: 'Löst alle Fäden um Ougi auf.' },
        ],
      },
    ],
  },
  {
    id: 'lotr',
    franchise: 'Der Herr der Ringe & Der Hobbit',
    category: 'movie_franchise',
    summary: 'Release-Order zuerst (HdR-Trilogie), damit der Ton perfekt sitzt — danach optional Der Hobbit als Vorgeschichte.',
    matchKeywords: ['lord of the rings', 'herr der ringe', 'fellowship of the ring', 'two towers', 'return of the king', 'the hobbit', 'der hobbit'],
    variants: [
      {
        id: 'release',
        label: 'Release-Order (Empfohlen)',
        description: 'Extended Editions beim Herr der Ringe sind legendär.',
        steps: [
          { id: 'lotr-1', title: 'The Lord of the Rings: The Fellowship of the Ring', aliases: ['Die Gefährten'], mediaType: 'movie', formatLabel: 'Film', year: 2001, importance: 'essential', note: 'Extended Edition empfohlen.' },
          { id: 'lotr-2', title: 'The Lord of the Rings: The Two Towers', aliases: ['Die zwei Türme'], mediaType: 'movie', formatLabel: 'Film', year: 2002, importance: 'essential', note: 'Helms Klamm.' },
          { id: 'lotr-3', title: 'The Lord of the Rings: The Return of the King', aliases: ['Die Rückkehr des Königs'], mediaType: 'movie', formatLabel: 'Film', year: 2003, importance: 'essential', note: '11 Oscars.' },
          { id: 'hob-1', title: 'The Hobbit: An Unexpected Journey', mediaType: 'movie', formatLabel: 'Prequel 1', year: 2012, importance: 'recommended', note: '60 Jahre zuvor.' },
          { id: 'hob-2', title: 'The Hobbit: The Desolation of Smaug', mediaType: 'movie', formatLabel: 'Prequel 2', year: 2013, importance: 'recommended', note: 'Smaug.' },
          { id: 'hob-3', title: 'The Hobbit: The Battle of the Five Armies', mediaType: 'movie', formatLabel: 'Prequel 3', year: 2014, importance: 'optional', note: 'Abschluss.' },
        ],
      },
    ],
  },
  {
    id: 'harry-potter',
    franchise: 'Harry Potter & Phantastische Tierwesen',
    category: 'movie_franchise',
    summary: 'Die 8 Harry-Potter-Filme in Release-Reihenfolge, gefolgt vom optionalen Prequel-Spin-Off.',
    matchKeywords: ['harry potter', 'fantastic beasts', 'phantastische tierwesen'],
    variants: [
      {
        id: 'main',
        label: 'Release / Pflicht',
        description: 'Jahr 1 bis 7 komplett.',
        steps: [
          { id: 'hp-1', title: 'Harry Potter and the Philosopher’s Stone', mediaType: 'movie', formatLabel: 'Jahr 1', year: 2001, importance: 'essential', note: 'Stein der Weisen.' },
          { id: 'hp-2', title: 'Harry Potter and the Chamber of Secrets', mediaType: 'movie', formatLabel: 'Jahr 2', year: 2002, importance: 'essential', note: 'Kammer des Schreckens.' },
          { id: 'hp-3', title: 'Harry Potter and the Prisoner of Azkaban', mediaType: 'movie', formatLabel: 'Jahr 3', year: 2004, importance: 'essential', note: 'Meisterwerk von Cuarón.' },
          { id: 'hp-4', title: 'Harry Potter and the Goblet of Fire', mediaType: 'movie', formatLabel: 'Jahr 4', year: 2005, importance: 'essential', note: 'Voldemorts Rückkehr.' },
          { id: 'hp-5', title: 'Harry Potter and the Order of the Phoenix', mediaType: 'movie', formatLabel: 'Jahr 5', year: 2007, importance: 'essential', note: 'Dumbledores Armee.' },
          { id: 'hp-6', title: 'Harry Potter and the Half-Blood Prince', mediaType: 'movie', formatLabel: 'Jahr 6', year: 2009, importance: 'essential', note: 'Horkruxe.' },
          { id: 'hp-7', title: 'Harry Potter and the Deathly Hallows – Part 1', mediaType: 'movie', formatLabel: 'Jahr 7.1', year: 2010, importance: 'essential', note: 'Jagd nach den Horkruxen.' },
          { id: 'hp-8', title: 'Harry Potter and the Deathly Hallows – Part 2', mediaType: 'movie', formatLabel: 'Jahr 7.2', year: 2011, importance: 'essential', note: 'Schlacht um Hogwarts.' },
          { id: 'fb-1', title: 'Fantastic Beasts and Where to Find Them', mediaType: 'movie', formatLabel: 'Prequel', year: 2016, importance: 'optional', note: 'Spielt in den 1920ern.' },
        ],
      },
    ],
  },
  {
    id: 'dune',
    franchise: 'Dune (Denis Villeneuve)',
    category: 'movie_franchise',
    summary: 'Moderne Kinoreihe plus die 10.000 Jahre früher spielende Prequel-Serie.',
    matchKeywords: ['dune'],
    variants: [
      {
        id: 'main',
        label: 'Optimal (Release)',
        description: 'Part One -> Part Two -> Serie als Erweiterung -> Messiah.',
        steps: [
          { id: 'dune-1', title: 'Dune', aliases: ['Dune: Part One'], mediaType: 'movie', formatLabel: 'Film 1', year: 2021, importance: 'essential', note: 'Arrakis-Auftakt.' },
          { id: 'dune-2', title: 'Dune: Part Two', mediaType: 'movie', formatLabel: 'Film 2', year: 2024, importance: 'essential', note: 'Paul Muad’Dib (Pflicht!).' },
          { id: 'dune-prop', title: 'Dune: Prophecy', mediaType: 'tv', formatLabel: 'Serie · Prequel', year: 2024, importance: 'optional', note: 'Ursprung der Bene Gesserit (10.000 Jahre zuvor).' },
          { id: 'dune-3', title: 'Dune: Messiah', mediaType: 'movie', formatLabel: 'Film 3 (Kommend)', year: 2026, importance: 'essential', note: 'Abschluss von Paul Atreides’ Arc.' },
        ],
      },
    ],
  },
  {
    id: 'spider-verse',
    franchise: 'Spider-Verse Trilogie',
    category: 'movie_franchise',
    summary: 'Die drei eng zusammenhängenden Animationsfilme um Miles Morales.',
    matchKeywords: ['spider-verse'],
    variants: [
      {
        id: 'main',
        label: 'Pflicht-Trilogie',
        description: 'Part 2 & 3 sind eine zweigeteilte direkte Fortsetzung.',
        steps: [
          { id: 'sv-1', title: 'Spider-Man: Into the Spider-Verse', mediaType: 'movie', formatLabel: 'Teil 1', year: 2018, importance: 'essential', note: 'Miles’ Ursprung.' },
          { id: 'sv-2', title: 'Spider-Man: Across the Spider-Verse', mediaType: 'movie', formatLabel: 'Teil 2', year: 2023, importance: 'essential', note: 'Multiversum & Cliffhanger.' },
          { id: 'sv-3', title: 'Spider-Man: Beyond the Spider-Verse', mediaType: 'movie', formatLabel: 'Teil 3 (Kommend)', year: 2027, importance: 'essential', note: 'Direktes Finale.' },
        ],
      },
    ],
  },
  {
    id: 'dark-knight',
    franchise: 'The Dark Knight Trilogie & The Batman',
    category: 'movie_franchise',
    summary: 'Nolans realistische Trilogie und Matt Reeves’ eigenes Universum sauber getrennt.',
    matchKeywords: ['batman begins', 'the dark knight', 'the batman'],
    variants: [
      {
        id: 'main',
        label: 'Nolan + Reeves',
        description: 'Chronologisch in sich geschlossen.',
        steps: [
          { id: 'dk-1', title: 'Batman Begins', mediaType: 'movie', formatLabel: 'Nolan 1', year: 2005, importance: 'essential', note: 'Ausbildung & Scarecrow.' },
          { id: 'dk-2', title: 'The Dark Knight', mediaType: 'movie', formatLabel: 'Nolan 2', year: 2008, importance: 'essential', note: 'Heath Ledgers Joker.' },
          { id: 'dk-3', title: 'The Dark Knight Rises', mediaType: 'movie', formatLabel: 'Nolan 3', year: 2012, importance: 'essential', note: 'Bane & Abschluss.' },
          { id: 'reeves-1', title: 'The Batman', mediaType: 'movie', formatLabel: 'Eigenes Universum', year: 2022, importance: 'alternative', note: 'Separat (Robert Pattinson) -> danach „The Penguin“ Serie.' },
        ],
      },
    ],
  },
  {
    id: 'alien',
    franchise: 'Alien-Universum',
    category: 'movie_franchise',
    summary: 'Alien & Aliens zuerst — danach Romulus (spielt zwischen 1 & 2!) und optional die Prequels Prometheus & Covenant.',
    matchKeywords: ['alien', 'aliens', 'prometheus', 'romulus'],
    variants: [
      {
        id: 'optimal',
        label: 'Optimal (Klassiker zuerst)',
        description: 'Alien & Aliens ohne Prequel-Vorwegnahme.',
        steps: [
          { id: 'al-1', title: 'Alien', mediaType: 'movie', formatLabel: '1979', year: 1979, importance: 'essential', note: 'Ridley Scotts Horror-Meisterwerk.' },
          { id: 'al-rom', title: 'Alien: Romulus', mediaType: 'movie', formatLabel: 'Zwischen 1 & 2', year: 2024, importance: 'recommended', note: 'Schließt zeitlich genau zwischen Alien 1 und Aliens!' },
          { id: 'al-2', title: 'Aliens', mediaType: 'movie', formatLabel: '1986', year: 1986, importance: 'essential', note: 'James Camerons Action-Fortsetzung.' },
          { id: 'al-prom', title: 'Prometheus', mediaType: 'movie', formatLabel: 'Prequel 1', year: 2012, importance: 'optional', note: 'Ursprung der Engineers.' },
          { id: 'al-cov', title: 'Alien: Covenant', mediaType: 'movie', formatLabel: 'Prequel 2', year: 2017, importance: 'optional', note: 'Davids Experimente.' },
        ],
      },
    ],
  },
  {
    id: 'john-wick',
    franchise: 'John Wick Universum',
    category: 'movie_franchise',
    summary: 'Alle 4 Kapitel hängen nahtlos aneinander; Ballerina spielt zwischen Teil 3 und Teil 4.',
    matchKeywords: ['john wick', 'ballerina'],
    variants: [
      {
        id: 'main',
        label: 'Chronologisch / Release',
        description: 'Kapitel 1–4 + Ballerina.',
        steps: [
          { id: 'jw-1', title: 'John Wick', mediaType: 'movie', formatLabel: 'Kapitel 1', year: 2014, importance: 'essential', note: 'Start.' },
          { id: 'jw-2', title: 'John Wick: Chapter 2', mediaType: 'movie', formatLabel: 'Kapitel 2', year: 2017, importance: 'essential', note: 'Rom & Excommunicado.' },
          { id: 'jw-3', title: 'John Wick: Chapter 3 – Parabellum', mediaType: 'movie', formatLabel: 'Kapitel 3', year: 2019, importance: 'essential', note: 'High Table.' },
          { id: 'jw-bal', title: 'Ballerina', aliases: ['From the World of John Wick: Ballerina'], mediaType: 'movie', formatLabel: 'Spin-Off', year: 2025, importance: 'recommended', note: 'Spielt zwischen Kapitel 3 und 4!' },
          { id: 'jw-4', title: 'John Wick: Chapter 4', mediaType: 'movie', formatLabel: 'Kapitel 4', year: 2023, importance: 'essential', note: 'Paris Finale.' },
        ],
      },
    ],
  },
];

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .replace(/['’`´:!?.,–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findCuratedWatchOrder(item: Pick<MediaItem, 'title' | 'mediaType'>): WatchOrderGuide | null {
  const norm = normalizeKey(item.title);
  if (!norm) return null;

  let best: { guide: WatchOrderGuide; score: number } | null = null;
  for (const guide of CURATED_WATCH_ORDERS) {
    for (const kw of guide.matchKeywords) {
      const kNorm = normalizeKey(kw);
      if (norm === kNorm || norm.includes(kNorm)) {
        const typeBonus =
          (guide.category === 'anime' && item.mediaType === 'anime') ||
          (guide.category === 'movie_franchise' && item.mediaType !== 'anime')
            ? 20
            : 0;
        const score = kNorm.length + typeBonus;
        if (!best || score > best.score) {
          best = { guide, score };
        }
      }
    }
  }
  return best?.guide ?? null;
}

export function buildMediaItemFromOrderStep(step: WatchOrderStep): MediaItem {
  return {
    id: `order-${step.id}`,
    title: step.title,
    mediaType: step.mediaType,
    year: step.year,
    episodes: step.episodes,
    genres: [],
    providers: [],
    source: 'curated',
    overview: step.note,
  };
}
