import { GameDetail } from '../../../models/GameDetail';
import { formatGameDateTime, formatGameInstant } from './gameDateTime';

// The game's own facts and its officials, as the public game page lists them
// (go-champs-web src/games/gameDetails.ts). They are there from the moment a
// game is scheduled, so every game has them.

export const GAME_INFO_KEYS = ['city', 'location', 'court', 'number', 'datetime', 'live_started_at', 'live_ended_at'] as const;

export type GameInfoKey = (typeof GAME_INFO_KEYS)[number];

export const GAME_INFO_LABELS: Record<GameInfoKey, string> = {
  city: 'Cidade',
  location: 'Local',
  court: 'Quadra',
  number: 'Número do jogo',
  datetime: 'Data e hora',
  live_started_at: 'Início',
  live_ended_at: 'Término',
};

// By the role the CMS stores; a role with no label reads as stored.
export const OFFICIAL_ROLE_LABELS: Record<string, string> = {
  crew_chief: 'Crew Chief (Árbitro Principal)',
  umpire_1: 'Fiscal 1',
  umpire_2: 'Fiscal 2',
  scorer: 'Apontador',
  timekeeper: 'Cronometrista',
  shot_clock_operator: 'Operador do cronômetro de posse',
  assistant_scorer: 'Representante',
  referee_1: 'Árbitro 1',
  referee_2: 'Árbitro 2',
  supervisor: 'Supervisor',
  timer: 'Cronometrista',
};

export type GameInfoItem = {
  key: GameInfoKey;
  label: string;
  // Empty when the game does not say: the card draws a dash.
  value: string;
};

export type GameOfficialItem = {
  id: string;
  // Empty when the tournament no longer has the official.
  name: string;
  role: string;
};

export type GameDetailsSection = {
  info: GameInfoItem[];
  officials: GameOfficialItem[];
};

type Source = Pick<GameDetail, GameInfoKey | 'officials'>;

const infoValue = (game: Source, key: GameInfoKey): string => {
  switch (key) {
    case 'datetime':
      return game.datetime ? formatGameDateTime(game.datetime) : '';
    case 'live_started_at':
    case 'live_ended_at':
      return formatGameInstant(game[key]);
    default:
      return (game[key] ?? '').trim();
  }
};

export const gameDetails = (game: Source): GameDetailsSection => ({
  info: GAME_INFO_KEYS.map((key) => ({ key, label: GAME_INFO_LABELS[key], value: infoValue(game, key) })),
  officials: (game.officials ?? []).map((official) => ({
    id: official.id,
    name: official.official?.name ?? '',
    role: OFFICIAL_ROLE_LABELS[official.role ?? ''] ?? official.role ?? '',
  })),
});
