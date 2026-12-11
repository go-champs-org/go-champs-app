import { act, renderHook, waitFor } from '@testing-library/react-native';
import { container } from '../../di/container';
import { deferred } from '../../test/deferred';
import { useAccountViewModel } from '../AccountViewModel';
import { useGameDetailViewModel } from '../GameDetailViewModel';
import { useMyGamesViewModel } from '../MyGamesViewModel';
import { useAthleteHomeViewModel } from '../AthleteHomeViewModel';
import { useProfileViewModel } from '../ProfileViewModel';

// The live feed reads whether its screen is in front; outside a navigator it is.
jest.mock('@react-navigation/native', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined) }));
jest.mock('../../di/container', () => ({ container: {
  getGameOverview: { execute: jest.fn() },
  getAthleteGames: { execute: jest.fn() },
  getAthleteHome: { execute: jest.fn() },
  getAccountProfile: { execute: jest.fn() },
  getAthleteProfileByUsername: { execute: jest.fn() },
  getAccountIdentity: { execute: jest.fn() },
} }));

const cases = [
  { name: 'game', useModel: (id: string) => useGameDetailViewModel(id),
    service: container.getGameOverview, value: { game: null, sportSlug: '', liveSiteUpdate: null, boxScore: null } },
  { name: 'my games', useModel: (id: string) => useMyGamesViewModel(id),
    service: container.getAthleteGames, value: { profile: null, teamGames: [], recentGames: [] } },
  { name: 'athlete home', useModel: (id: string) => useAthleteHomeViewModel(id),
    service: container.getAthleteHome, value: { profile: null, recentGames: [] } },
  { name: 'account', useModel: (id: string) => useAccountViewModel(id),
    service: container.getAccountProfile, value: { username: 'ana', email: 'ana@example.com' } },
  { name: 'profile', useModel: (id: string) => useProfileViewModel(id),
    service: container.getAthleteProfileByUsername, value: { id: 'a1', username: 'ana', name: 'Ana' } },
];

describe.each(cases)('$name request lifecycle', ({ useModel, service, value }) => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(container.getAccountIdentity.execute).mockResolvedValue(null);
  });

  it.each(['resolve', 'reject'] as const)('ignores a stale request that will %s after a refresh', async (settle) => {
    const stale = deferred<unknown>();
    const execute = service.execute as jest.Mock;
    execute.mockReturnValueOnce(stale.promise).mockResolvedValue(value);
    const { result } = renderHook(() => useModel('ana'));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const settledState = result.current;
    await act(async () => {
      if (settle === 'resolve') stale.resolve(value);
      else stale.reject(new Error('stale request'));
    });
    expect(result.current).toEqual(settledState);
    expect(result.current.error).toBeNull();
    expect(execute).toHaveBeenCalledTimes(2);
  });
});
