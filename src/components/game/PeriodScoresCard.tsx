import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TeamBadge } from '../competition/TeamBadge';
import { makeStyles } from '../../theme/theme';
import { PeriodScoreSide, PeriodScoreTable } from '../../domain/usecases/shared/periodScores';

// The short name labels the side; the full name gives a badge without a
// logo its initials.
export type OverviewTeam = { name: string; shortName: string; logoUrl: string | null | undefined };

type Props = {
  table: PeriodScoreTable;
  home: OverviewTeam;
  away: OverviewTeam;
};

const ROW_HEIGHT = 40;
// A live game's period the clock has not reached yet.
const NOT_STARTED = '–';
const CELL_WIDTH = 38;
const TEAM_WIDTH = 92;

// The game's score period by period, overtimes after the regulation periods,
// then the total. The columns share the card's width; every period keeps a
// readable width, so a game with several overtimes scrolls sideways with the
// team column pinned at the left.
export const PeriodScoresCard = ({ table, home, away }: Props) => {
  const styles = useStyles();
  const sides: [OverviewTeam, PeriodScoreSide][] = [
    [home, table.home],
    [away, table.away],
  ];

  return (
    <View style={styles.card} testID="period-scores">
      <Text style={styles.title}>Placar por período</Text>
      <View style={styles.table}>
        <View style={{ width: TEAM_WIDTH }}>
          <View style={styles.headerRow} />
          {sides.map(([team], index) => (
            <View key={index} style={[styles.row, styles.teamCell]}>
              <TeamBadge logoUrl={team.logoUrl ?? null} name={team.name} size={20} />
              <Text style={styles.teamName} numberOfLines={1}>
                {team.shortName}
              </Text>
            </View>
          ))}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          testID="period-scores-scroll"
        >
          <View style={styles.columns}>
            <View style={styles.headerRow}>
              {table.headers.map((header) => (
                <Text key={header} style={[styles.cell, styles.headerCell]}>
                  {header}
                </Text>
              ))}
            </View>
            {sides.map(([team, side], index) => (
              <View
                key={index}
                style={styles.row}
                accessibilityLabel={`${team.shortName}: ${side.scores.map((score) => score ?? NOT_STARTED).join(', ')}; total ${side.total}`}
                testID="period-scores-row"
              >
                {side.scores.map((score, period) => (
                  <Text key={period} style={styles.cell}>
                    {score ?? NOT_STARTED}
                  </Text>
                ))}
                <Text style={[styles.cell, styles.totalCell]}>{side.total}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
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
  table: { flexDirection: 'row' },
  scrollContent: { flexGrow: 1 },
  columns: { flex: 1 },
  headerRow: { height: 28, flexDirection: 'row', alignItems: 'center' },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  teamCell: { gap: theme.spacing.xs, paddingRight: theme.spacing.sm },
  teamName: {
    flexShrink: 1,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.bodySmall,
    fontWeight: '700',
  },
  cell: {
    flex: 1,
    minWidth: CELL_WIDTH,
    textAlign: 'center',
    color: theme.colors.mutedText,
    fontSize: theme.typography.bodySmall,
    fontVariant: ['tabular-nums'],
  },
  headerCell: {
    fontSize: theme.typography.caption,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  totalCell: { color: theme.colors.textPrimary, fontWeight: '800' },
}));
