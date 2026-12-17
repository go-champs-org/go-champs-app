import { useState } from 'react';
import { GameTabId } from '../components/game/GameTabs';
import { GamePlayByPlay } from './GameDetailViewModel';

export type GameTab = {
  activeTab: GameTabId;
  setTab: (tab: GameTabId) => void;
  // The Jogadas tab's play-by-play, null when the screen has no such tab.
  playByPlay: GamePlayByPlay | null;
};

// The game screen's tab (GC-488). The summary opens first, until a tap picks
// another. Jogadas lives only while the game is played, but whoever is reading
// it at the final whistle keeps it, with the last plays and no more waiting
// for the next one, until they pick another tab or leave the screen: it
// would otherwise vanish under them. Everyone else no longer sees it.
export const useGameTab = (live: GamePlayByPlay | null): GameTab => {
  const [tab, setTab] = useState<GameTabId>('summary');
  const [last, setLast] = useState<GamePlayByPlay | null>(live);
  // The last plays the game listed, kept from one render to the next, and let
  // go once the game is over and the reader has left the tab.
  if (live && live !== last) setLast(live);
  if (!live && last && tab !== 'plays') setLast(null);

  const kept = !live && tab === 'plays' && last ? { ...last, ended: true } : null;
  const playByPlay = live ?? kept;
  return {
    activeTab: tab === 'plays' && !playByPlay ? 'summary' : tab,
    setTab,
    playByPlay,
  };
};
