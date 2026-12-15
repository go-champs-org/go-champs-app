import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PlayerAvatar } from '../competition/PlayerAvatar';
import { TeamBadge } from '../competition/TeamBadge';
import { makeStyles } from '../../theme/theme';
import {
  GameHighlight,
  HIGHLIGHT_KIND_LABELS,
  HIGHLIGHT_STAT_LABELS,
  highlightValue,
} from '../../domain/usecases/shared/gameHighlights';
import { OverviewTeam } from './PeriodScoresCard';

type Props = {
  highlights: GameHighlight[];
  home: OverviewTeam;
  away: OverviewTeam;
  // Undefined when the game's tournament is unknown: no athlete page to open.
  onPressAthlete?: (playerId: string) => void;
};

// The game's standout athletes, one per statistic, side by side; each opens
// the athlete's page.
export const GameHighlightsCard = ({ highlights, home, away, onPressAthlete }: Props) => {
  const styles = useStyles();
  return (
    <View style={styles.card} testID="game-highlights">
      <Text style={styles.title}>Destaques</Text>
      <View style={styles.list}>
        {highlights.map((highlight) => (
          <HighlightItem
            key={highlight.stat}
            highlight={highlight}
            team={highlight.team === 'home' ? home : away}
            onPressAthlete={onPressAthlete}
          />
        ))}
      </View>
    </View>
  );
};

type ItemProps = {
  highlight: GameHighlight;
  team: OverviewTeam;
  onPressAthlete?: (playerId: string) => void;
};

const HighlightItem = ({ highlight, team, onPressAthlete }: ItemProps) => {
  const styles = useStyles();
  const { player, stat } = highlight;
  const kind = HIGHLIGHT_KIND_LABELS[stat];
  const value = highlightValue(highlight);
  const content = (
    <>
      {/* "Saldo em quadra" is wider than a third of a phone: it shrinks to fit. */}
      <Text style={styles.kind} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {kind}
      </Text>
      <PlayerAvatar photoUrl={player.photoUrl} name={player.name} size={56} />
      <Text style={styles.name} numberOfLines={1}>
        {player.name}
      </Text>
      <View style={styles.team}>
        <TeamBadge logoUrl={team.logoUrl ?? null} name={team.name} size={16} />
        <Text style={styles.teamName} numberOfLines={1}>
          {team.shortName}
        </Text>
      </View>
      <View style={styles.valueRow}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.statLabel}>{HIGHLIGHT_STAT_LABELS[stat]}</Text>
      </View>
    </>
  );
  const label = `${kind}: ${player.name}, ${team.shortName}, ${value} ${HIGHLIGHT_STAT_LABELS[stat]}`;

  // A line without an athlete id has no page to open.
  if (!onPressAthlete || !player.playerId) {
    return (
      <View style={styles.item} accessibilityLabel={label} testID="game-highlight">
        {content}
      </View>
    );
  }
  const { playerId } = player;
  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => onPressAthlete(playerId)}
      style={styles.item}
      testID="game-highlight"
    >
      {content}
    </TouchableOpacity>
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
    marginBottom: theme.spacing.md,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.title,
    fontWeight: '700',
  },
  list: { flexDirection: 'row', gap: theme.spacing.sm },
  item: { flex: 1, minWidth: 0, alignItems: 'center', gap: theme.spacing.xs },
  // A fixed height keeps the three columns level when one label shrinks.
  kind: {
    height: 16,
    alignSelf: 'stretch',
    color: theme.colors.mutedText,
    fontSize: theme.typography.caption,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  name: {
    alignSelf: 'stretch',
    textAlign: 'center',
    color: theme.colors.textPrimary,
    fontSize: theme.typography.bodySmall,
    fontWeight: '700',
  },
  team: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  teamName: { flexShrink: 1, color: theme.colors.mutedText, fontSize: theme.typography.caption },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: {
    color: theme.colors.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: theme.colors.mutedText,
    fontSize: theme.typography.caption,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
}));
