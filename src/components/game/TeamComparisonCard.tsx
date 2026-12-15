import React from 'react';
import { Text, View } from 'react-native';
import { TeamBadge } from '../competition/TeamBadge';
import { makeStyles } from '../../theme/theme';
import { ComparisonRow } from '../../domain/usecases/shared/teamComparison';
import { OverviewTeam } from './PeriodScoresCard';

type Props = {
  rows: ComparisonRow[];
  home: OverviewTeam;
  away: OverviewTeam;
};

// Each statistic with both sides' numbers and one bar split between them: the
// home side fills from the left, the away side from the right.
export const TeamComparisonCard = ({ rows, home, away }: Props) => {
  const styles = useStyles();
  return (
    <View style={styles.card} testID="team-comparison">
      <Text accessibilityRole="header" style={styles.title}>Comparação entre os times</Text>
      <View style={styles.sides}>
        <Side team={home} />
        <Side team={away} alignEnd />
      </View>
      {rows.map((row) => (
        <View
          key={row.stat}
          style={styles.row}
          accessibilityLabel={`${row.label}: ${home.shortName} ${row.home}, ${away.shortName} ${row.away}`}
          testID="comparison-row"
        >
          <View style={styles.numbers}>
            <Text style={[styles.number, row.home > row.away && styles.leading]}>{row.home}</Text>
            <Text style={styles.label} numberOfLines={1}>{row.label}</Text>
            <Text style={[styles.number, styles.numberEnd, row.away > row.home && styles.leading]}>{row.away}</Text>
          </View>
          <View style={styles.bar}>
            <View style={[styles.homeBar, { flex: row.homeShare }]} />
            <View style={[styles.awayBar, { flex: 100 - row.homeShare }]} />
          </View>
        </View>
      ))}
    </View>
  );
};

const Side = ({ team, alignEnd = false }: { team: OverviewTeam; alignEnd?: boolean }) => {
  const styles = useStyles();
  return (
    <View style={[styles.side, alignEnd && styles.sideEnd]}>
      <TeamBadge logoUrl={team.logoUrl ?? null} name={team.name} size={20} />
      <Text style={styles.sideName} numberOfLines={1}>{team.shortName}</Text>
    </View>
  );
};

const useStyles = makeStyles((theme) => ({
  card: {
    marginTop: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  title: {
    marginBottom: theme.spacing.sm,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.title,
    fontWeight: '700',
  },
  sides: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: theme.spacing.xs },
  side: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, maxWidth: '50%' },
  sideEnd: { flexDirection: 'row-reverse' },
  sideName: { flexShrink: 1, color: theme.colors.textPrimary, fontSize: theme.typography.bodySmall, fontWeight: '700' },
  row: { paddingVertical: theme.spacing.sm, gap: 6 },
  numbers: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm },
  number: {
    width: 40,
    color: theme.colors.mutedText,
    fontSize: theme.typography.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  numberEnd: { textAlign: 'right' },
  leading: { color: theme.colors.textPrimary, fontWeight: '800' },
  label: { flex: 1, textAlign: 'center', color: theme.colors.mutedText, fontSize: theme.typography.bodySmall },
  bar: { flexDirection: 'row', height: 6, gap: 2, borderRadius: theme.radius.pill, overflow: 'hidden' },
  homeBar: { backgroundColor: theme.colors.success },
  awayBar: { backgroundColor: theme.colors.inactive },
}));
