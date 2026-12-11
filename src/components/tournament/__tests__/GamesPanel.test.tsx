import React from 'react';
import { act, render } from '@testing-library/react-native';
import { container } from '../../../di/container';
import { Game } from '../../../models/GameModel';
import { readPlaneGame } from '../../../test/fixtures/readPlaneFixtures';
import { gamesFixture } from '../../../test/fixtures/tournamentFixtures';
import { resetReadPlaneFeeds } from '../../../viewmodels/readPlaneFeed';
import { GamesPanel } from '../GamesPanel';

jest.mock('@react-navigation/native', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('../../../di/container', () => ({
  container: { getLiveScore: { execute: jest.fn() }, getReadPlaneGame: { execute: jest.fn() } },
}));

const getLive = container.getLiveScore.execute as jest.Mock;
const getReadPlane = container.getReadPlaneGame.execute as jest.Mock;

const liveGame: Game = { ...gamesFixture[1], is_finished: false, live_state: 'in_progress' };

const renderPanel = (props: Partial<React.ComponentProps<typeof GamesPanel>> = {}) =>
  render(
    <GamesPanel
      phaseTitle="Fase"
      dateKeys={['2026-01-01']}
      selectedDate="2026-01-01"
      onSelectDate={jest.fn()}
      games={[liveGame]}
      onPressGame={jest.fn()}
      onPressTeam={jest.fn()}
      {...props}
    />
  );

const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });

describe('GamesPanel live card', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => resetReadPlaneFeeds());

  it("shows a Play 5x5 game's period and time beside the badge, as the Read Plane serves it", async () => {
    getReadPlane.mockResolvedValue({
      status: 'updated',
      game: readPlaneGame({ clock: { period: 5, remaining_ms: 61500, running: true } }),
      etag: null,
    });
    const screen = renderPanel({ recordingPlatform: 'play', sportSlug: 'basketball_5x5' });
    await settle();
    expect(screen.getByTestId('card-live-clock').props.children).toBe('1ª prorrogação · 01:02');
    expect(screen.getByText('42')).toBeTruthy();
    expect(getLive).not.toHaveBeenCalled();
  });

  it('shows the time alone for a sport whose periods the card does not name', async () => {
    getReadPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame(), etag: null });
    const screen = renderPanel({ recordingPlatform: 'play', sportSlug: 'basketball_3x3' });
    await settle();
    expect(screen.getByTestId('card-live-clock').props.children).toBe('05:12');
  });

  it('shows nothing beside the badge without a clock', async () => {
    getReadPlane.mockResolvedValue({ status: 'updated', game: readPlaneGame({ clock: null }), etag: null });
    const screen = renderPanel({ recordingPlatform: 'play', sportSlug: 'basketball_5x5' });
    await settle();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.queryByTestId('card-live-clock')).toBeNull();
  });

  it('keeps the badge alone on a scoreboard card', async () => {
    getLive.mockResolvedValue({ score: { homeScore: 5, awayScore: 3 }, ended: false, period: { type: 'quarter', number: 2 }, timeLeft: '07:32' });
    const screen = renderPanel({ sportSlug: 'basketball_5x5' });
    await settle();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByLabelText('Ao vivo')).toBeTruthy();
    expect(screen.queryByTestId('card-live-clock')).toBeNull();
    expect(getReadPlane).not.toHaveBeenCalled();
  });
});
