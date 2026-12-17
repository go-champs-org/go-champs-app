import { act, renderHook } from '@testing-library/react-native';
import { GamePlayByPlay } from '../GameDetailViewModel';
import { useGameTab } from '../useGameTab';

const rows = [] as NonNullable<GamePlayByPlay['rows']>;
const live: GamePlayByPlay = { rows };
type Props = { plays: GamePlayByPlay | null };
const renderTab = () =>
  renderHook(({ plays }: Props) => useGameTab(plays), { initialProps: { plays: live } as Props });

describe('useGameTab', () => {
  it('opens on the summary and follows the tab picked', () => {
    const { result } = renderHook(() => useGameTab(live));
    expect(result.current.activeTab).toBe('summary');
    act(() => result.current.setTab('plays'));
    expect(result.current.activeTab).toBe('plays');
    expect(result.current.playByPlay).toBe(live);
  });

  it('keeps Jogadas, ended, for whoever reads it at the final whistle', () => {
    const { result, rerender } = renderTab();
    act(() => result.current.setTab('plays'));
    rerender({ plays: null });
    expect(result.current.activeTab).toBe('plays');
    expect(result.current.playByPlay).toEqual({ rows, ended: true });

    act(() => result.current.setTab('summary'));
    expect(result.current.playByPlay).toBeNull();
    act(() => result.current.setTab('plays'));
    expect(result.current.activeTab).toBe('summary');
  });

  it('drops Jogadas at the final whistle for a reader on another tab', () => {
    const { result, rerender } = renderTab();
    act(() => result.current.setTab('box-score'));
    rerender({ plays: null });
    expect(result.current.activeTab).toBe('box-score');
    expect(result.current.playByPlay).toBeNull();
  });

  it('never has Jogadas for a game that was not played live here', () => {
    const { result } = renderHook(() => useGameTab(null));
    act(() => result.current.setTab('plays'));
    expect(result.current.activeTab).toBe('summary');
    expect(result.current.playByPlay).toBeNull();
  });
});
