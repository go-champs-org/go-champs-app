import { useContext, useEffect, useMemo, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { container } from '../di/container';
import {
  hasLiveScoreboard,
  LIVE_SCORE_POLLING_INTERVAL_MS,
  LiveScore,
  LiveScoreUpdate,
} from '../domain/usecases/shared/liveScore';
import {
  formatRemainingMs,
  readPlaneBaseUrlFor,
  readPlaneGameUrl,
  readPlaneNextTickMs,
  readPlaneRemainingMs,
  RecordingPlatform,
  toReadPlaneLiveUpdate,
} from '../domain/usecases/shared/readPlane';
import { livePlayRows } from '../domain/usecases/shared/livePlays';
import { livePeriodScores } from '../domain/usecases/shared/livePeriodScores';
import { DEFAULT_REGULATION_PERIODS } from '../domain/usecases/shared/periodScores';
import { ReadPlaneGameResponse } from '../models/ReadPlaneGame';
import { ReadPlaneTransport, subscribeReadPlaneGame } from './readPlaneFeed';

// A live game's scoreboard feed, polled like the public site's live game
// store: one request in flight, re-armed every 10s. A game that isn't live
// never polls; the scoreboard reporting the game ended stops the loop, and a
// failed request keeps the last update. Null until the first response lands.
const useScoreboardGame = (gameId: string, isLive: boolean, apiBaseUrl?: string): LiveScoreUpdate | null => {
  // Keyed by the game, so a screen reused for another game never shows the
  // previous one's feed.
  const [latest, setLatest] = useState<{ gameId: string; update: LiveScoreUpdate } | null>(null);

  useEffect(() => {
    if (!isLive || !hasLiveScoreboard(apiBaseUrl)) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const next = await container.getLiveScore.execute(gameId);
        if (!active) return;
        setLatest({ gameId, update: next });
        if (next.ended) return;
      } catch {
        if (!active) return;
      }
      timer = setTimeout(poll, LIVE_SCORE_POLLING_INTERVAL_MS);
    };
    void poll();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [gameId, isLive, apiBaseUrl]);

  return latest?.gameId === gameId ? latest.update : null;
};

// Whether the screen showing the hook is the one in front. Outside a
// navigator (a test, a preview) there is no other screen, so it is.
const useScreenFocused = (): boolean => {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);

  useEffect(() => {
    if (!navigation) return;
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  return focused;
};

// A game the Play client records, read from the Read Plane through the shared
// per-game feed (readPlaneFeed.ts). A screen behind another one subscribes
// nothing, and coming back to it subscribes again, which fetches at once.
// What it showed stays until the next projection lands. `receivedAt` is when
// the socket delivered it; null for a poll's.
export type ReadPlaneReading = { game: ReadPlaneGameResponse; receivedAt: number | null };

export const useReadPlaneGame = (
  gameId: string,
  readPlaneBaseUrl: string | null,
  transport: ReadPlaneTransport = 'poll'
): ReadPlaneReading | null => {
  const focused = useScreenFocused();
  const key = readPlaneBaseUrl ? `${readPlaneGameUrl(readPlaneBaseUrl, gameId)}|${transport}` : null;
  const [latest, setLatest] = useState<({ key: string } & ReadPlaneReading) | null>(null);

  useEffect(() => {
    if (!readPlaneBaseUrl || !key || !focused) return;
    return subscribeReadPlaneGame(readPlaneBaseUrl, gameId, (game, receivedAt) => setLatest({ key, game, receivedAt }), transport);
  }, [readPlaneBaseUrl, gameId, key, focused, transport]);

  return latest && latest.key === key ? latest : null;
};

// The Read Plane's clock as shown: counting down while it runs and the socket
// pushed it, re-rendering only when the shown second changes; as served
// otherwise. Null without a clock.
const useReadPlaneTimeLeft = (reading: ReadPlaneReading | null): string | null => {
  const [now, setNow] = useState(() => Date.now());
  const clock = reading?.game.clock ?? null;
  const receivedAt = reading?.receivedAt ?? null;
  const remaining = clock ? readPlaneRemainingMs(clock, receivedAt, now) : null;
  const counting = Boolean(clock?.running) && receivedAt !== null;
  const delay = counting && remaining !== null ? readPlaneNextTickMs(remaining) : null;

  useEffect(() => {
    if (delay === null) return;
    const timer = setTimeout(() => setNow(Date.now()), delay + 1);
    return () => clearTimeout(timer);
  }, [delay, now, receivedAt]);

  return remaining === null ? null : formatRemainingMs(remaining);
};

export type LiveGameSource = {
  // The tournament's `scoreboard_setting.recording_platform`; anything but
  // `play` keeps the scoreboard feed.
  recordingPlatform?: RecordingPlatform;
  // Basketball 5x5 fills the app's own box score columns from the Read Plane.
  sportSlug?: string;
  // The tournament's regulation periods, every one of which the live score by
  // period shows from the start.
  regulationPeriods?: number;
  // How a Play game is read: the game screen alone is pushed by the live
  // socket (`live`); a card, or any other screen, polls.
  transport?: ReadPlaneTransport;
};

// One live feed per game, from wherever its tournament records it: the Read
// Plane for a Play tournament, polled every 5 s, or on the game screen pushed
// by its live socket with the play-by-play (polled when the socket is
// refused); the scoreboard for every other one, every 10 s, exactly as before.
export const useLiveGame = (
  gameId: string,
  isLive: boolean,
  apiBaseUrl?: string,
  source: LiveGameSource = {}
): LiveScoreUpdate | null => {
  const play = source.recordingPlatform === 'play';
  const sportSlug = source.sportSlug ?? '';
  const regulationPeriods = source.regulationPeriods ?? DEFAULT_REGULATION_PERIODS;
  const fromScoreboard = useScoreboardGame(gameId, isLive && !play, apiBaseUrl);
  const readPlane = useReadPlaneGame(gameId, isLive && play ? readPlaneBaseUrlFor(apiBaseUrl) : null, source.transport);
  const served = useMemo(
    () =>
      readPlane
        ? {
            ...toReadPlaneLiveUpdate(readPlane.game, sportSlug),
            plays: livePlayRows(readPlane.game),
            periodScores: livePeriodScores(readPlane.game, regulationPeriods),
          }
        : null,
    [readPlane, sportSlug, regulationPeriods]
  );
  // Only the time moves between two states: the score, the box score and
  // the plays keep their identity, so what is worked out of them is not.
  const timeLeft = useReadPlaneTimeLeft(readPlane);
  const fromReadPlane = useMemo(
    () => (served && served.timeLeft !== timeLeft ? { ...served, timeLeft } : served),
    [served, timeLeft]
  );

  return play ? fromReadPlane : fromScoreboard;
};

// Just the running score, for a card that shows nothing else of the feed.
export const useLiveScore = (
  gameId: string,
  isLive: boolean,
  initialScore: LiveScore,
  apiBaseUrl?: string,
  recordingPlatform?: RecordingPlatform
): LiveScore => useLiveGame(gameId, isLive, apiBaseUrl, { recordingPlatform })?.score ?? initialScore;
