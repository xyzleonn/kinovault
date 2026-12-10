import type { MediaItem } from '../types/media';

export type EpisodeClassification = 'canon' | 'mixed' | 'anime_canon' | 'filler';

export interface FillerRange {
  from: number;
  to: number;
  type: EpisodeClassification;
  arc: string;
  worthWatching?: boolean;
  note?: string;
}

export interface FillerGuide {
  id: string;
  title: string;
  aliases: string[];
  anilistIds?: number[];
  totalEpisodes: number;
  summary: string;
  proTip?: string;
  ranges: FillerRange[];
}

export const FILLER_TYPE_META: Record<
  EpisodeClassification,
  { label: string; shortLabel: string; cssMod: string }
> = {
  canon: { label: 'Manga Canon', shortLabel: 'Canon', cssMod: 'canon' },
  mixed: { label: 'Mixed Canon/Filler', shortLabel: 'Mixed', cssMod: 'mixed' },
  anime_canon: { label: 'Anime Canon', shortLabel: 'Anime Canon', cssMod: 'anime' },
  filler: { label: 'Filler (Skipbar)', shortLabel: 'Filler', cssMod: 'filler' },
};

export const CURATED_FILLER_GUIDES: FillerGuide[] = [
  {
    id: 'naruto',
    title: 'Naruto',
    aliases: ['naruto', 'naruto classic'],
    anilistIds: [20],
    totalEpisodes: 220,
    summary: '41 % reine Filler — nach Episode 135 fast komplett skipbar bis zum Mixed-Finale in Episode 220.',
    proTip: 'Folge 101 („Kakashi-Senseis wahres Gesicht!“) ist ein kultiger Lohnenswert-Filler.',
    ranges: [
      { from: 1, to: 25, type: 'canon', arc: 'Land of Waves & Chunin-Vorbereitung' },
      { from: 26, to: 26, type: 'filler', arc: 'Chunin-Examen Recap-Spezial' },
      { from: 27, to: 96, type: 'canon', arc: 'Chunin-Examen, Konoha Crush & Tsunade-Suche' },
      { from: 97, to: 97, type: 'filler', arc: 'Kiba/Akamaru Hot Springs Filler' },
      { from: 98, to: 100, type: 'canon', arc: 'Tsunades Rückkehr & Lee' },
      { from: 101, to: 101, type: 'filler', arc: 'Kakashi-Masken-Special', worthWatching: true, note: 'Sehr witzige Kultfolge!' },
      { from: 102, to: 106, type: 'filler', arc: 'Land of Tea Escort Mission' },
      { from: 107, to: 135, type: 'canon', arc: 'Sasuke Retrieval Arc (Pflicht!)' },
      { from: 136, to: 219, type: 'filler', arc: 'Post-Sasuke Filler-Staffeln (komplett skipbar)', note: 'Du kannst nach 135 direkt zu Episode 220 (letzte Hälfte) + Shippuden springen.' },
      { from: 220, to: 220, type: 'mixed', arc: 'Aufbruch zum Training mit Jiraiya', note: 'Zweite Hälfte ist Manga Canon (Übergang zu Shippuden).' },
    ],
  },
  {
    id: 'naruto-shippuden',
    title: 'Naruto Shippuden',
    aliases: ['naruto shippuden', 'naruto: shippuden', 'naruto shippuuden'],
    anilistIds: [1735],
    totalEpisodes: 500,
    summary: '40 % Filler (203 Folgen) — ohne Filler verkürzt sich Shippuden um rund 75 Stunden.',
    proTip: 'Die Anime-Canon/Filler-Arcs „Chikara“ (290–295) und „Kakashi Anbu“ (349–361) lohnen sich auch für Puristen.',
    ranges: [
      { from: 1, to: 56, type: 'canon', arc: 'Kazekage-Rettung & Tenchi Bridge' },
      { from: 57, to: 71, type: 'filler', arc: 'Twelve Guardian Ninja Arc' },
      { from: 72, to: 89, type: 'canon', arc: 'Akatsuki Suppression (Hidan & Kakuzu)' },
      { from: 90, to: 112, type: 'filler', arc: 'Three-Tails Arrival Arc' },
      { from: 113, to: 143, type: 'canon', arc: 'Itachi Pursuit & Jiraiya vs. Pain (Pflicht!)' },
      { from: 144, to: 151, type: 'filler', arc: 'Six-Tails Unleashed Arc' },
      { from: 152, to: 175, type: 'canon', arc: 'Pain’s Assault (Pflicht!)' },
      { from: 176, to: 196, type: 'filler', arc: 'Past Arc: Locus of Konoha (Flashbacks)' },
      { from: 197, to: 222, type: 'canon', arc: 'Five Kage Summit' },
      { from: 223, to: 242, type: 'filler', arc: 'Paradise Life on a Boat' },
      { from: 243, to: 256, type: 'canon', arc: 'Naruto zähmt Kurama (Turtle Island)' },
      { from: 257, to: 260, type: 'filler', arc: 'Naruto vs. Sasuke Recap' },
      { from: 261, to: 278, type: 'canon', arc: 'Vierter Ninjaweltkrieg: Auftakt' },
      { from: 279, to: 281, type: 'filler', arc: 'White Zetsu Klon-Filler' },
      { from: 282, to: 283, type: 'canon', arc: 'Darui & Kinkaku/Ginkaku' },
      { from: 284, to: 289, type: 'filler', arc: 'Seven Ninja Swordsmen / Kriegs-Filler' },
      { from: 290, to: 295, type: 'filler', arc: 'Power (Chikara) Mini-Movie Arc', worthWatching: true, note: 'Kinoreife Animation!' },
      { from: 296, to: 302, type: 'canon', arc: 'Naruto betritt das Schlachtfeld' },
      { from: 303, to: 320, type: 'filler', arc: 'Sound Four & Konoha-Kriegs-Filler' },
      { from: 321, to: 346, type: 'canon', arc: 'Madara Uchiha & Obito-Enthüllung' },
      { from: 347, to: 361, type: 'anime_canon', arc: 'Kakashi’s Anbu Arc', worthWatching: true, note: 'Tiefe Hintergrundstory zu Kakashi & Itachi.' },
      { from: 362, to: 375, type: 'canon', arc: 'Team 7 wiedervereint & Ten-Tails' },
      { from: 376, to: 377, type: 'filler', arc: 'Mecha-Naruto Special' },
      { from: 378, to: 388, type: 'canon', arc: 'Ten-Tails Jinchuriki Obito' },
      { from: 389, to: 390, type: 'filler', arc: 'Hanabi & Hinata Schwestern-Special' },
      { from: 391, to: 393, type: 'canon', arc: 'Madara steigt wieder auf' },
      { from: 394, to: 413, type: 'filler', arc: 'Neues Chunin-Examen in der Wüste' },
      { from: 414, to: 426, type: 'canon', arc: 'Might Guy Eight Gates & Kaguya-Start' },
      { from: 427, to: 450, type: 'filler', arc: 'Infinite Tsukuyomi Traum-Filler (skipbar)' },
      { from: 451, to: 458, type: 'anime_canon', arc: 'Itachi Shinden Buch: Licht & Dunkelheit', worthWatching: true },
      { from: 459, to: 479, type: 'canon', arc: 'Kaguya Finale & Naruto vs. Sasuke (Pflicht!)' },
      { from: 480, to: 483, type: 'filler', arc: 'Kindheitserinnerungen' },
      { from: 484, to: 500, type: 'anime_canon', arc: 'Sasuke Shinden, Shikamaru Hiden & Hochzeit (Epilog)', worthWatching: true },
    ],
  },
  {
    id: 'boruto',
    title: 'Boruto: Naruto Next Generations',
    aliases: ['boruto', 'boruto: naruto next generations'],
    anilistIds: [97938],
    totalEpisodes: 293,
    summary: 'Sehr hoher Anime-Canon-Anteil (~72 % Anime-Originale vs. ~23 % reiner Manga Canon).',
    proTip: 'Kara Actuation (157–176) ergänzt den Manga-Arc um Ao & Kawaki hervorragend.',
    ranges: [
      { from: 1, to: 15, type: 'anime_canon', arc: 'Academy Entrance & Nue Arc' },
      { from: 16, to: 17, type: 'filler', arc: 'Denki & Chocho Nebengeschichten' },
      { from: 18, to: 24, type: 'canon', arc: 'Naruto Gaiden: Saradas Herkunft' },
      { from: 25, to: 52, type: 'anime_canon', arc: 'School Trip, Graduation & Genin' },
      { from: 53, to: 66, type: 'canon', arc: 'Chunin-Examen & Momoshiki Otsutsuki (Pflicht!)' },
      { from: 67, to: 69, type: 'filler', arc: 'Chocho Super-Modus' },
      { from: 70, to: 92, type: 'anime_canon', arc: 'Mitsukis Verschwinden (Iwagakure)' },
      { from: 93, to: 95, type: 'canon', arc: 'Naruto Shinden: Parent and Child Day' },
      { from: 96, to: 127, type: 'anime_canon', arc: 'Jugo, Mirai Steam Ninja & Urashiki-Start' },
      { from: 128, to: 136, type: 'anime_canon', arc: 'Time Slip Arc (Zeitreise ins alte Konoha)', worthWatching: true },
      { from: 137, to: 147, type: 'anime_canon', arc: 'Hozuki Castle Gefängnis-Vorspiel' },
      { from: 148, to: 151, type: 'canon', arc: 'Mujina Bandits (Shojoji)' },
      { from: 152, to: 156, type: 'filler', arc: 'Team-Slice-of-Life Filler' },
      { from: 157, to: 176, type: 'anime_canon', arc: 'Kara Actuation Arc (Victor & Deepa)', worthWatching: true },
      { from: 177, to: 220, type: 'canon', arc: 'Ao, Kawaki, Kurama & Isshiki Otsutsuki (Pflicht!)' },
      { from: 221, to: 255, type: 'anime_canon', arc: 'Neues Chunin-Examen & Funato-Piraten-Arc (längere Pause)' },
      { from: 256, to: 281, type: 'filler', arc: 'Kawaki Himawari Academy & Labyrinth Game' },
      { from: 282, to: 286, type: 'canon', arc: 'Sasuke Retsuden (Manga/Novel-Adaption)' },
      { from: 287, to: 293, type: 'canon', arc: 'Code Assault Arc & Timeskip-Cliffhanger (Pflicht!)' },
    ],
  },
  {
    id: 'one-piece',
    title: 'One Piece',
    aliases: ['one piece'],
    anilistIds: [21],
    totalEpisodes: 1122,
    summary: 'Nur ~9 % klassische Filler (~95 Folgen), aber im späten Verlauf gestrecktes Pacing.',
    proTip: 'Den G-8 Marine-Basis-Filler (196–206) unbedingt schauen — er gilt als bester Anime-Filler überhaupt!',
    ranges: [
      { from: 1, to: 53, type: 'canon', arc: 'East Blue Saga (Romance Dawn bis Loguetown)' },
      { from: 54, to: 60, type: 'filler', arc: 'Warship Island (Apis & der Drache)' },
      { from: 61, to: 130, type: 'canon', arc: 'Reverse Mountain, Drum Island & Alabasta' },
      { from: 131, to: 143, type: 'filler', arc: 'Post-Alabasta & Rainbow Mist' },
      { from: 144, to: 195, type: 'canon', arc: 'Jaya & Skypiea Saga' },
      { from: 196, to: 206, type: 'filler', arc: 'G-8 Marinefortress Arc', worthWatching: true, note: 'Legendär guter Comedy-/Taktik-Filler direkt nach Skypiea!' },
      { from: 207, to: 219, type: 'canon', arc: 'Long Ring Long Land & Aokiji' },
      { from: 220, to: 226, type: 'filler', arc: 'Ocean’s Dream (Gedächtnisverlust) & Foxy-Rückkehr' },
      { from: 227, to: 278, type: 'canon', arc: 'Water 7 & Enies Lobby (Meisterwerk!)' },
      { from: 279, to: 283, type: 'filler', arc: 'Strohhut-Theater Recaps' },
      { from: 284, to: 325, type: 'canon', arc: 'Enies Lobby Finale & Post-Enies' },
      { from: 326, to: 336, type: 'filler', arc: 'Ice Hunter Arc & Chopperman Special' },
      { from: 337, to: 381, type: 'canon', arc: 'Thriller Bark' },
      { from: 382, to: 384, type: 'filler', arc: 'Spa Island Arc' },
      { from: 385, to: 425, type: 'canon', arc: 'Sabaody Archipelago, Amazon Lily & Impel Down' },
      { from: 426, to: 429, type: 'filler', arc: 'Little East Blue (Film Strong World Prolog)' },
      { from: 430, to: 574, type: 'canon', arc: 'Marineford Krieg, Timeskip & Fischmenscheninsel' },
      { from: 575, to: 578, type: 'filler', arc: 'Z’s Ambition (Film Z Prolog)' },
      { from: 579, to: 625, type: 'canon', arc: 'Punk Hazard' },
      { from: 626, to: 628, type: 'filler', arc: 'Caesar Retrieval' },
      { from: 629, to: 746, type: 'canon', arc: 'Dressrosa Saga' },
      { from: 747, to: 750, type: 'filler', arc: 'Silver Mine (Film Gold Prolog)' },
      { from: 751, to: 779, type: 'canon', arc: 'Zou Arc' },
      { from: 780, to: 782, type: 'filler', arc: 'Marine Rookie Arc' },
      { from: 783, to: 894, type: 'canon', arc: 'Whole Cake Island & Levely' },
      { from: 895, to: 896, type: 'filler', arc: 'Cidre Guild (Film Stampede Prolog)' },
      { from: 897, to: 1028, type: 'canon', arc: 'Wano Kuni Saga' },
      { from: 1029, to: 1030, type: 'filler', arc: 'Uta’s Past (Film Red Special)' },
      { from: 1031, to: 1122, type: 'canon', arc: 'Wano Kuni Finale (Gear 5) & Egghead Island', note: 'Vereinzelte Recap-Folgen wie 1084.5 / 1100.5 sind im Stream klar markiert.' },
    ],
  },
  {
    id: 'bleach',
    title: 'Bleach',
    aliases: ['bleach'],
    anilistIds: [269],
    totalEpisodes: 366,
    summary: '45 % Filler (163 Folgen) — ganze Staffeln wie der Bount-Arc lassen sich restlos überspringen.',
    proTip: 'Nach Folge 366 geht es nahtlos und komplett fillerfrei mit „Bleach: Thousand-Year Blood War“ weiter!',
    ranges: [
      { from: 1, to: 32, type: 'canon', arc: 'Agent of the Shinigami & Soul Society Auftakt' },
      { from: 33, to: 33, type: 'filler', arc: 'Don Kanonji Karakuras Heroes' },
      { from: 34, to: 49, type: 'canon', arc: 'Soul Society Rescue Arc' },
      { from: 50, to: 50, type: 'filler', arc: 'Karakuras Heroes Returns' },
      { from: 51, to: 63, type: 'canon', arc: 'Soul Society Finale & Aizen-Enthüllung (Pflicht!)' },
      { from: 64, to: 108, type: 'filler', arc: 'Bount Arc (kompletter 45-Folgen-Filler — skipbar!)' },
      { from: 109, to: 127, type: 'canon', arc: 'Arrancar Auftakt' },
      { from: 128, to: 137, type: 'filler', arc: 'Hitsugaya Advance / Hueco Mundo Filler' },
      { from: 138, to: 146, type: 'canon', arc: 'Hueco Mundo Invasion' },
      { from: 147, to: 149, type: 'filler', arc: 'Menos Forest (Rukia Side Story)' },
      { from: 150, to: 167, type: 'canon', arc: 'Ichigo vs. Grimmjow & Espada' },
      { from: 168, to: 189, type: 'filler', arc: 'New Captain Shusuke Amagai Arc (mitten im Kampf unterbrochen!)' },
      { from: 190, to: 203, type: 'canon', arc: 'Kenpachi, Byakuya & Hueco Mundo Kämpfe' },
      { from: 204, to: 205, type: 'filler', arc: 'Turn Back the Pendulum Break' },
      { from: 206, to: 212, type: 'canon', arc: 'Turn Back the Pendulum (100 Jahre Vergangenheit — Pflicht!)' },
      { from: 213, to: 214, type: 'filler', arc: 'Karakuraizer Comedy Filler' },
      { from: 215, to: 226, type: 'canon', arc: 'Fake Karakura Town Start' },
      { from: 227, to: 229, type: 'filler', arc: 'Shinigami Side Stories' },
      { from: 230, to: 265, type: 'filler', arc: 'Zanpakuto Unknown Tales Arc', worthWatching: true, note: 'Storymäßig skipbar, aber beliebt wegen der Zanpakuto-Geister (von Kubo designt).' },
      { from: 266, to: 286, type: 'canon', arc: 'Ichigo vs. Ulquiorra & Aizen-Schlacht' },
      { from: 287, to: 287, type: 'filler', arc: 'Magic Lamp Comedy' },
      { from: 288, to: 297, type: 'canon', arc: 'Fake Karakura Town Eskalation' },
      { from: 298, to: 299, type: 'filler', arc: 'Hell Verse Movie Special' },
      { from: 300, to: 302, type: 'canon', arc: 'Urahara, Isshin & Mugetsu-Vorbereitung' },
      { from: 303, to: 305, type: 'filler', arc: 'Shinigami Women’s Association' },
      { from: 306, to: 310, type: 'canon', arc: 'Final Getsuga Tensho vs. Aizen (Pflicht!)' },
      { from: 311, to: 316, type: 'filler', arc: 'Standalone Side Stories' },
      { from: 317, to: 341, type: 'filler', arc: 'Gotei 13 Invading Army (Reigai Arc)', worthWatching: true, note: 'Starke Animationen, aber rein Non-Canon.' },
      { from: 342, to: 354, type: 'canon', arc: 'The Lost Agent / Fullbring Arc' },
      { from: 355, to: 355, type: 'filler', arc: 'New Year Special' },
      { from: 356, to: 366, type: 'canon', arc: 'Fullbring Finale -> Übergang zu TYBW!' },
    ],
  },
  {
    id: 'dragon-ball',
    title: 'Dragon Ball',
    aliases: ['dragon ball', 'dragonball'],
    anilistIds: [223],
    totalEpisodes: 153,
    summary: 'Nur ~14 % reine Filler-Folgen (kleinere Trainings-Umwege vor und zwischen den Turnieren).',
    ranges: [
      { from: 1, to: 28, type: 'canon', arc: 'Pilaf & 21. Tenkaichi Budokai' },
      { from: 29, to: 33, type: 'filler', arc: 'Red Ribbon Übergangs-Filler' },
      { from: 34, to: 78, type: 'canon', arc: 'Red Ribbon Army & Wahrsagerin Baba' },
      { from: 79, to: 83, type: 'filler', arc: 'Gokus Solo-Trainingsreise' },
      { from: 84, to: 126, type: 'canon', arc: '22. Turnier & König Piccolo Saga' },
      { from: 127, to: 132, type: 'filler', arc: 'Training bei Gott (Filler)' },
      { from: 133, to: 148, type: 'canon', arc: '23. Tenkaichi Budokai (Goku vs. Piccolo)' },
      { from: 149, to: 153, type: 'filler', arc: 'Hochzeit & Feuerberg' },
    ],
  },
  {
    id: 'dragon-ball-z',
    title: 'Dragon Ball Z',
    aliases: ['dragon ball z', 'dbz'],
    anilistIds: [813],
    totalEpisodes: 291,
    summary: 'Neben ~39 reinen Filler-Episoden gibt es extrem viele gestreckte Blickduelle.',
    proTip: 'Alternative: „Dragon Ball Z Kai“ (167 Folgen) schneidet fast alle Filler und das träge Pacing komplett heraus.',
    ranges: [
      { from: 1, to: 8, type: 'canon', arc: 'Saiyajin-Auftakt (Raditz)' },
      { from: 9, to: 17, type: 'filler', arc: 'Gohans Überlebenstraining & Fake Namek' },
      { from: 18, to: 38, type: 'canon', arc: 'Vegeta & Nappa auf der Erde' },
      { from: 39, to: 44, type: 'filler', arc: 'Reise nach Namek (Fake Namek)' },
      { from: 45, to: 107, type: 'canon', arc: 'Namek, Ginyu Force & Freezer Saga' },
      { from: 108, to: 117, type: 'filler', arc: 'Garlic Jr. Saga (komplett skipbar)' },
      { from: 118, to: 124, type: 'canon', arc: 'Future Trunks Ankunft' },
      { from: 125, to: 125, type: 'filler', arc: 'Goku & Piccolo machen den Führerschein', worthWatching: true, note: 'Legendäre Kult-Comedy-Folge!' },
      { from: 126, to: 170, type: 'canon', arc: 'Cyborgs & Imperfect/Perfect Cell' },
      { from: 171, to: 174, type: 'filler', arc: 'Pre-Cell Games Memories' },
      { from: 175, to: 194, type: 'canon', arc: 'Cell Games & Gohan SSJ2' },
      { from: 195, to: 199, type: 'filler', arc: 'Other World Tournament (Jenseits-Turnier)' },
      { from: 200, to: 287, type: 'canon', arc: 'Great Saiyaman bis Kid Buu Finale' },
      { from: 288, to: 288, type: 'filler', arc: 'Bulmas Gartenparty' },
      { from: 289, to: 291, type: 'canon', arc: '10 Jahre später (Uub Epilog)' },
    ],
  },
  {
    id: 'dragon-ball-super',
    title: 'Dragon Ball Super',
    aliases: ['dragon ball super', 'dbs'],
    anilistIds: [21175],
    totalEpisodes: 131,
    summary: 'Wenig klassischer Filler — allerdings sind Folgen 1–27 eine gestreckte TV-Version der zwei Kinofilme.',
    proTip: 'Schau „Kampf der Götter“ + „Resurrection F“ als Filme und starte die Serie direkt ab Folge 28!',
    ranges: [
      { from: 1, to: 27, type: 'anime_canon', arc: 'Beerus & Golden Freezer (Movie-Retellings)', note: 'Schneller & besser als Kinofilme zu schauen.' },
      { from: 28, to: 41, type: 'canon', arc: 'Universe 6 Champa Turnier' },
      { from: 42, to: 46, type: 'filler', arc: 'Copy-Vegeta / Potaufeu Mini-Arc' },
      { from: 47, to: 67, type: 'canon', arc: 'Future Trunks & Goku Black Saga' },
      { from: 68, to: 76, type: 'filler', arc: 'Arale Crossover (69), Baseball-Match (70)', worthWatching: true, note: 'Folge 70 (Universum 6 vs. 7 Baseball) ist extrem witzig!' },
      { from: 77, to: 131, type: 'canon', arc: 'Tournament of Power (Pflicht!)' },
    ],
  },
  {
    id: 'fairy-tail',
    title: 'Fairy Tail',
    aliases: ['fairy tail'],
    anilistIds: [6702],
    totalEpisodes: 328,
    summary: 'Rund 20 % Filler — vor allem „Key of the Starry Sky“ & „Eclipse Celestial Spirits“ sind reine Anime-Arcs.',
    ranges: [
      { from: 1, to: 68, type: 'canon', arc: 'Phantom Lord, Tower of Heaven & Oración Seis' },
      { from: 69, to: 75, type: 'filler', arc: 'Daphne Arc (komplett skipbar)' },
      { from: 76, to: 124, type: 'canon', arc: 'Edolas & Tenrou Island' },
      { from: 125, to: 150, type: 'filler', arc: 'Key of the Starry Sky (Zentopia Arc)' },
      { from: 151, to: 201, type: 'canon', arc: 'Grand Magic Games' },
      { from: 202, to: 226, type: 'filler', arc: 'Eclipse Celestial Spirits & Standalone Specials' },
      { from: 227, to: 328, type: 'canon', arc: 'Sun Village, Tartaros, Zero & Alvarez Empire' },
    ],
  },
  {
    id: 'black-clover',
    title: 'Black Clover',
    aliases: ['black clover'],
    anilistIds: [97940],
    totalEpisodes: 170,
    summary: 'Nur ~10 % klassischer Filler; Folgen 130–157 bilden den von Tabata überwachten Timeskip-Trainingsbogen.',
    ranges: [
      { from: 1, to: 28, type: 'canon', arc: 'Magic Knights & Eye of the Midnight Sun' },
      { from: 29, to: 29, type: 'filler', arc: 'Recap-Special' },
      { from: 30, to: 129, type: 'canon', arc: 'Water Temple bis Elf Reincarnation & Zagred' },
      { from: 130, to: 157, type: 'anime_canon', arc: 'Heart Kingdom 6-Monate-Training & Devil Believers', note: '130–141 & 151–157 sind gutes Training; 142–148 kann man bei Bedarf skippen.' },
      { from: 158, to: 170, type: 'canon', arc: 'Spade Kingdom Raid Auftakt (Pflicht!)' },
    ],
  },
  {
    id: 'detective-conan',
    title: 'Detektiv Conan',
    aliases: ['detektiv conan', 'detective conan', 'case closed'],
    anilistIds: [235],
    totalEpisodes: 1145,
    summary: 'Fast die Hälfte der 1.140+ Folgen sind eigenständige Anime-Originalfälle. Wer nur die Haupthandlung will, hält sich an die Black-Organization- & Haibara-Meilensteine.',
    proTip: 'Schlüssel-Arcs der Schwarzen Organisation: 1–2, 54, 128–129, 176–178, 230–231, 345, 425, 491–504, 701–704, 779–783, 941–942, 1077–1079.',
    ranges: [
      { from: 1, to: 5, type: 'canon', arc: 'Schrumpfung zu Conan & erste Kriminalfälle' },
      { from: 6, to: 6, type: 'filler', arc: 'Valentinstags-Mord (Anime Original)' },
      { from: 128, to: 129, type: 'canon', arc: '1-Milliarden-Yen-Raub & Ai Haibaras Debüt (Pflicht!)' },
      { from: 176, to: 178, type: 'canon', arc: 'Wiedersehen mit der Schwarzen Organisation (Pflicht!)' },
      { from: 345, to: 345, type: 'canon', arc: 'Halloween-Party: Konfrontation mit Vermouth (2,5h Special)' },
      { from: 491, to: 504, type: 'canon', arc: 'Aufprall von Rot und Schwarz (Akai & Kir)' },
      { from: 701, to: 704, type: 'canon', arc: 'The Jet-Black Mystery Train (Bourbon-Arc)' },
      { from: 779, to: 783, type: 'canon', arc: 'The Scarlet Return (Scharlachrote Rückkehr)' },
      { from: 1077, to: 1079, type: 'canon', arc: 'Schwarze-Organisation-Strategie (Kuroda/Wakasa/Rum)' },
    ],
  },
  {
    id: 'gintama',
    title: 'Gintama',
    aliases: ['gintama'],
    anilistIds: [918],
    totalEpisodes: 367,
    summary: 'Nur ~6 % Filler (ca. 22 Folgen über die gesamte Laufzeit) — und fast alle Parodie-Filler sind genauso stark wie der Canon.',
    ranges: [
      { from: 1, to: 2, type: 'filler', arc: 'Feierliches Anime-Startspecial (kann direkt bei Folge 3 gestartet werden)' },
      { from: 3, to: 49, type: 'canon', arc: 'Episodische Einführung & erste Arcs' },
      { from: 50, to: 50, type: 'filler', arc: 'Anime-Verlängerungs-Parodie', worthWatching: true },
      { from: 51, to: 367, type: 'canon', arc: 'Benizakura, Yoshiwara, Four Devas bis Silver Soul (nahezu fillerfrei!)' },
    ],
  },
  {
    id: 'inuyasha',
    title: 'InuYasha',
    aliases: ['inuyasha'],
    anilistIds: [249],
    totalEpisodes: 167,
    summary: '~16 % Filler (rund 26 Einzelfolgen) — gefolgt von „InuYasha: The Final Act“ (26 Folgen, komplett Canon).',
    ranges: [
      { from: 1, to: 58, type: 'canon', arc: 'Juwel der vier Seelen & Naraku-Jagd' },
      { from: 59, to: 59, type: 'filler', arc: 'Lehrling-Filler' },
      { from: 60, to: 62, type: 'canon', arc: 'Schwarze Miko Tsubaki' },
      { from: 63, to: 65, type: 'filler', arc: 'Rote/Weiße Miko & Shippo-Duell' },
      { from: 66, to: 74, type: 'canon', arc: 'Sicheres Durchbrechen von Narakus Barriere' },
      { from: 75, to: 78, type: 'filler', arc: 'Panther-Dämonen-Arc' },
      { from: 79, to: 88, type: 'canon', arc: 'Band der Sieben Vorspiel' },
      { from: 89, to: 101, type: 'filler', arc: 'Standalone-Kämpfe & Hojo-Vorfahr' },
      { from: 102, to: 126, type: 'canon', arc: 'Band der Sieben & Mount Hakurei (Pflicht!)' },
      { from: 127, to: 140, type: 'filler', arc: 'Kulturfest-Comedy & Side-Stories' },
      { from: 141, to: 167, type: 'canon', arc: 'Übergang zu InuYasha: The Final Act' },
    ],
  },
  {
    id: 'mha',
    title: 'My Hero Academia',
    aliases: ['my hero academia', 'boku no hero academia'],
    anilistIds: [21459],
    totalEpisodes: 159,
    summary: 'Nahezu komplett Canon — lediglich ca. 6–8 Saisonauftakt-Recaps und einzelne Film-Tie-In-Folgen.',
    ranges: [
      { from: 1, to: 38, type: 'canon', arc: 'Staffel 1–2 & Heldenmörder Stain' },
      { from: 39, to: 39, type: 'filler', arc: 'Staffel-3-Auftakt Schwimmbad-Recap' },
      { from: 40, to: 57, type: 'canon', arc: 'Trainingslager & All Might vs. All For One' },
      { from: 58, to: 58, type: 'filler', arc: 'Two-Heroes Movie Special' },
      { from: 59, to: 88, type: 'canon', arc: 'Overhaul, Schul-Festival & Endeavor vs. High-End' },
      { from: 89, to: 89, type: 'filler', arc: 'Staffel-5-Recap / Training' },
      { from: 90, to: 103, type: 'canon', arc: 'Class A vs. Class B & Endeavor Agency' },
      { from: 104, to: 104, type: 'filler', arc: 'World Heroes Mission Special' },
      { from: 105, to: 159, type: 'canon', arc: 'My Villain Academia, Dark Deku & Final War' },
    ],
  },
  {
    id: 'demon-slayer',
    title: 'Demon Slayer: Kimetsu no Yaiba',
    aliases: ['demon slayer', 'kimetsu no yaiba'],
    anilistIds: [101922],
    totalEpisodes: 63,
    summary: 'Praktisch 0 % Filler — selbst die wenigen Anime-Originale (z. B. Rengokus Prolog-Folge) sind direkt eingebettet.',
    ranges: [
      { from: 1, to: 26, type: 'canon', arc: 'Unwavering Resolve (Staffel 1)' },
      { from: 27, to: 27, type: 'anime_canon', arc: 'Rengokus Prolog (Mugen Train Ep. 1)', worthWatching: true },
      { from: 28, to: 63, type: 'canon', arc: 'Mugen Train TV, Entertainment District, Swordsmith Village & Hashira Training' },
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

export function findCuratedFillerGuide(item: Pick<MediaItem, 'title' | 'mediaType' | 'anilistId'>): FillerGuide | null {
  if (item.mediaType !== 'anime') return null;

  if (item.anilistId) {
    const byId = CURATED_FILLER_GUIDES.find((g) => g.anilistIds?.includes(item.anilistId!));
    if (byId) return byId;
  }

  const norm = normalizeKey(item.title);
  if (!norm) return null;

  // Prefer longest alias match so "naruto shippuden" beats "naruto"
  let best: { guide: FillerGuide; score: number } | null = null;
  for (const guide of CURATED_FILLER_GUIDES) {
    for (const alias of guide.aliases) {
      const aNorm = normalizeKey(alias);
      if (norm === aNorm) {
        return guide;
      }
      if (norm.includes(aNorm)) {
        const score = aNorm.length;
        if (!best || score > best.score) {
          best = { guide, score };
        }
      }
    }
  }
  return best?.guide ?? null;
}

export function classifyEpisode(guide: FillerGuide, episodeNum: number): FillerRange | null {
  if (episodeNum < 1) return null;
  for (const range of guide.ranges) {
    if (episodeNum >= range.from && episodeNum <= range.to) {
      return range;
    }
  }
  return null;
}

export function findNextCanonEpisode(guide: FillerGuide, watchedEpisodes: number): number | null {
  const start = Math.max(1, watchedEpisodes + 1);
  for (let ep = start; ep <= guide.totalEpisodes; ep++) {
    const hit = classifyEpisode(guide, ep);
    if (!hit || hit.type !== 'filler') {
      return ep;
    }
  }
  return null;
}

export function computeFillerSavings(
  guide: FillerGuide,
  watchedEpisodes = 0,
  minutesPerEp = 24,
): {
  totalFillerEps: number;
  canonEps: number;
  mixedOrAnimeCanonEps: number;
  remainingFillerEps: number;
  hoursSavedTotal: number;
  hoursSavedRemaining: number;
  fillerPercent: number;
} {
  let totalFillerEps = 0;
  let canonEps = 0;
  let mixedOrAnimeCanonEps = 0;
  let remainingFillerEps = 0;

  for (const r of guide.ranges) {
    const span = Math.max(0, r.to - r.from + 1);
    if (r.type === 'filler') {
      totalFillerEps += span;
      if (r.to > watchedEpisodes) {
        remainingFillerEps += r.to - Math.max(r.from - 1, watchedEpisodes);
      }
    } else if (r.type === 'canon') {
      canonEps += span;
    } else {
      mixedOrAnimeCanonEps += span;
    }
  }

  const denom = Math.max(1, canonEps + mixedOrAnimeCanonEps + totalFillerEps);
  return {
    totalFillerEps,
    canonEps,
    mixedOrAnimeCanonEps,
    remainingFillerEps,
    hoursSavedTotal: Number(((totalFillerEps * minutesPerEp) / 60).toFixed(1)),
    hoursSavedRemaining: Number(((remainingFillerEps * minutesPerEp) / 60).toFixed(1)),
    fillerPercent: Math.round((totalFillerEps / denom) * 100),
  };
}
