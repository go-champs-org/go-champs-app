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
  readPlaneBaseUrlFor,
  readPlaneGameUrl,
  RecordingPlatform,
  toReadPlaneLiveUpdate,
} from '../domain/usecases/shared/readPlane';
import { livePlayRows } from '../domain/usecases/shared/livePlays';
import { ReadPlaneGameResponse } from '../models/ReadPlaneGame';
import { subscribeReadPlaneGame } from './readPlaneFeed';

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
// What it showed stays until the next projection lands.
export const useReadPlaneGame = (gameId: string, readPlaneBaseUrl: string | null): ReadPlaneGameResponse | null => {
  const focused = useScreenFocused();
  const key = readPlaneBaseUrl ? readPlaneGameUrl(readPlaneBaseUrl, gameId) : null;
  const [latest, setLatest] = useState<{ key: string; game: ReadPlaneGameResponse } | null>(null);

  useEffect(() => {
    if (!readPlaneBaseUrl || !key || !focused) return;
    return subscribeReadPlaneGame(readPlaneBaseUrl, gameId, (game) => setLatest({ key, game }));
  }, [readPlaneBaseUrl, gameId, key, focused]);

  return latest && latest.key === key ? latest.game : null;
};

export type LiveGameSource = {
  // The tournament's `scoreboard_setting.recording_platform`; anything but
  // `play` keeps the scoreboard feed.
  recordingPlatform?: RecordingPlatform;
  // Basketball 5x5 fills the app's own box score columns from the Read Plane.
  sportSlug?: string;
};

// One live feed per game, from wherever its tournament records it: the Read
// Plane for a Play tournament, pushed by its live socket with the
// play-by-play, or polled every 5 s when the socket is refused; the scoreboard for every other one,
// every 10 s, exactly as before.
export const useLiveGame = (
  gameId: string,
  isLive: boolean,
  apiBaseUrl?: string,
  source: LiveGameSource = {}
): LiveScoreUpdate | null => {
  const play = source.recordingPlatform === 'play';
  const sportSlug = source.sportSlug ?? '';
  const fromScoreboard = useScoreboardGame(gameId, isLive && !play, apiBaseUrl);
  const readPlane = useReadPlaneGame(gameId, isLive && play ? readPlaneBaseUrlFor(apiBaseUrl) : null);
  const fromReadPlane = useMemo(
    () => (readPlane ? { ...toReadPlaneLiveUpdate(readPlane, sportSlug), plays: livePlayRows(readPlane) } : null),
    [readPlane, sportSlug]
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
