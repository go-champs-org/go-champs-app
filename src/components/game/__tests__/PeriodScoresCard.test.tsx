import React from 'react';
import { render } from '@testing-library/react-native';
import { PeriodScoresCard } from '../PeriodScoresCard';

const home = { name: 'Clube', shortName: 'CLU', logoUrl: null };
const away = { name: 'Sociedade', shortName: 'SOC', logoUrl: null };

describe('PeriodScoresCard', () => {
  it("draws a live game's period not started yet as a dash", () => {
    const screen = render(
      <PeriodScoresCard
        table={{ headers: ['1º', '2º', 'T'], home: { scores: [10, null], total: 10 }, away: { scores: [6, null], total: 6 } }}
        home={home}
        away={away}
      />
    );
    expect(screen.getAllByText('–')).toHaveLength(2);
    expect(screen.getByLabelText('CLU: 10, –; total 10')).toBeTruthy();
  });
});
