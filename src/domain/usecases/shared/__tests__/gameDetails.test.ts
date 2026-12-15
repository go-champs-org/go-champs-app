import { gameDetails } from '../gameDetails';

const game = {
  city: 'Campinas ',
  location: 'Ginásio do Regatas',
  court: null,
  number: '41',
  datetime: '2026-12-13T14:00:00Z',
  live_started_at: '2026-12-13T16:36:00Z',
  live_ended_at: null,
  officials: [
    { id: 'o1', official_id: 'x', role: 'crew_chief', official: { id: 'x', name: 'Thiago' } },
    { id: 'o2', official_id: null, role: 'commissioner', official: null },
  ],
};

describe('gameDetails', () => {
  it('lists the game info in order, blank where the game does not say', () => {
    expect(gameDetails(game).info.map(({ label, value }) => [label, value])).toEqual([
      ['Cidade', 'Campinas'],
      ['Local', 'Ginásio do Regatas'],
      ['Quadra', ''],
      ['Número do jogo', '41'],
      ['Data e hora', '13/12/2026, 14:00'],
      // A stamped instant reads on São Paulo's clock.
      ['Início', '13/12/2026, 13:36'],
      ['Término', ''],
    ]);
  });

  it('names each official by role, a role without a label as stored', () => {
    expect(gameDetails(game).officials).toEqual([
      { id: 'o1', name: 'Thiago', role: 'Crew Chief (Árbitro Principal)' },
      { id: 'o2', name: '', role: 'commissioner' },
    ]);
  });
});
