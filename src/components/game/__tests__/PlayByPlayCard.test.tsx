import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { PlayByPlayCard } from '../PlayByPlayCard';
import { GameTabs } from '../GameTabs';
import { LivePlayRow } from '../../../domain/usecases/shared/livePlays';

const home = { name: 'Clube', shortName: 'CLU', logoUrl: null };
const away = { name: 'Sociedade', shortName: 'SOC', logoUrl: null };

const row = (overrides: Partial<LivePlayRow> = {}): LivePlayRow => ({
  id: 'op-1',
  period: 1,
  clock: '09:42',
  side: 'home',
  shot: '2 PT',
  label: 'Cesta de 2 pontos',
  actor: { kind: 'athlete', name: 'Ana', number: '7', athleteId: 'athlete-1' },
  points: 2,
  athletePoints: 2,
  home: '2',
  away: '0',
  ...overrides,
});

const renderLive = (rows: LivePlayRow[] | null, onPressAthlete = jest.fn()) =>
  render(
    <PlayByPlayCard
      playByPlay={{ kind: 'live', rows }}
      home={home}
      away={away}
      regulationPeriods={4}
      onPressAthlete={onPressAthlete}
    />
  );

describe('PlayByPlayCard', () => {
  it('shows each play with its clock, shot, who did what and the score after it', () => {
    const screen = renderLive([row()]);
    expect(screen.getByText('09:42')).toBeTruthy();
    expect(screen.getByText('2 PT')).toBeTruthy();
    expect(screen.getByText('Ana · Cesta de 2 pontos (2 pts)')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getByLabelText('Aguardando o próximo lance')).toBeTruthy();
    expect(screen.queryByText('AO VIVO')).toBeNull();
  });

  it("opens the athlete's page from their play, and nothing from a team's", () => {
    const open = jest.fn();
    const screen = renderLive(
      [row(), row({ id: 'op-2', actor: { kind: 'team' }, label: 'Tempo técnico', shot: null, points: 0, athletePoints: null })],
      open
    );
    fireEvent.press(screen.getByLabelText('Ana · Cesta de 2 pontos (2 pts)'));
    expect(open).toHaveBeenCalledWith('athlete-1');
    expect(screen.queryByLabelText('CLU · Tempo técnico')).toBeNull();
    expect(screen.getByText('CLU · Tempo técnico')).toBeTruthy();
  });

  it('opens on the period being played and filters by the one picked', () => {
    const screen = renderLive([
      row({ id: 'late', period: 5, clock: '04:00', label: 'Late', actor: null, athletePoints: null }),
      row({ id: 'early', period: 1, clock: '08:00', label: 'Early', actor: null, athletePoints: null }),
    ]);
    expect(screen.getByText('P1')).toBeTruthy();
    expect(screen.getByText('Late')).toBeTruthy();
    expect(screen.queryByText('Early')).toBeNull();

    fireEvent.press(screen.getByTestId('plays-period-1'));
    expect(screen.getByText('Early')).toBeTruthy();
    expect(screen.queryByText('Late')).toBeNull();

    fireEvent.press(screen.getByTestId('plays-period-all'));
    expect(screen.getByText('1ª prorrogação')).toBeTruthy();
    expect(screen.getByText('1º quarto')).toBeTruthy();
    expect(screen.getAllByTestId('play-row')).toHaveLength(2);
  });

  it('shows no filter for a game with plays in one period', () => {
    const screen = renderLive([row()]);
    expect(screen.queryByTestId('plays-period-all')).toBeNull();
  });

  it('says so before the first play, and while the plays are not pushed', () => {
    expect(renderLive([]).getByText('Nenhuma jogada ainda.')).toBeTruthy();
    expect(renderLive(null).getByTestId('plays-unavailable')).toBeTruthy();
  });

  it("links a finished game to the public page's plays", () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const screen = render(
      <PlayByPlayCard playByPlay={{ kind: 'finished', webUrl: 'https://go-champs.com/g' }} home={home} away={away} regulationPeriods={4} />
    );
    fireEvent.press(screen.getByTestId('plays-open-web'));
    expect(openURL).toHaveBeenCalledWith('https://go-champs.com/g');
    openURL.mockRestore();
  });
});

describe('GameTabs', () => {
  it('lists Jogadas only for a game that has plays', () => {
    const onSelect = jest.fn();
    const without = render(<GameTabs active="summary" onSelect={onSelect} />);
    expect(without.queryByText('Jogadas')).toBeNull();
    const withPlays = render(<GameTabs active="summary" onSelect={onSelect} withPlays />);
    fireEvent.press(withPlays.getByText('Jogadas'));
    expect(onSelect).toHaveBeenCalledWith('plays');
  });
});
