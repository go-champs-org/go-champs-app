import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PlayerAvatar } from '../competition/PlayerAvatar';
import { TeamBadge } from '../competition/TeamBadge';
import { makeStyles } from '../../theme/theme';
import { GameLeaders, LEADER_LABELS, TeamLeader } from '../../domain/usecases/shared/gameLeaders';
import { BoxScoreRow } from '../../models/GameDetail';
import { OverviewTeam } from './PeriodScoresCard';

type Side = 'home' | 'away';
type OpenAthlete = ((playerId: string) => void) | undefined;

type Props = {
  leaders: GameLeaders;
  home: OverviewTeam;
  away: OverviewTeam;
  onPressAthlete?: (playerId: string) => void;
};

// Who led each team, home on the left and away on the right as on the score
// card: each statistic's name in the middle, each side's value next to it and
// its athletes toward the edge. A tie stacks every tied athlete.
export const GameLeadersCard = ({ leaders, home, away, onPressAthlete }: Props) => {
  const styles = useStyles();
  return (
    <View style={styles.card} testID="game-leaders">
      <Text accessibilityRole="header" style={styles.title}>Líderes</Text>
      <View style={styles.sides}>
        <TeamLabel team={home} side="home" />
        <TeamLabel team={away} side="away" />
      </View>
      {leaders.map(({ stat, home: homeLeader, away: awayLeader }) => (
        <View key={stat} style={styles.row} testID="game-leader-row">
          <LeaderSide leader={homeLeader} side="home" onPressAthlete={onPressAthlete} />
          <Text style={styles.stat} accessibilityLabel={LEADER_LABELS[stat].description}>
            {LEADER_LABELS[stat].label}
          </Text>
          <LeaderSide leader={awayLeader} side="away" onPressAthlete={onPressAthlete} />
        </View>
      ))}
    </View>
  );
};

const TeamLabel = ({ team, side }: { team: OverviewTeam; side: Side }) => {
  const styles = useStyles();
  return (
    <View style={[styles.team, side === 'away' && styles.reversed]}>
      <TeamBadge logoUrl={team.logoUrl ?? null} name={team.name} size={20} />
      <Text style={styles.teamName} numberOfLines={1}>{team.shortName}</Text>
    </View>
  );
};

const LeaderSide = ({ leader, side, onPressAthlete }: { leader: TeamLeader; side: Side; onPressAthlete: OpenAthlete }) => {
  const styles = useStyles();
  return (
    <View style={[styles.side, side === 'away' && styles.reversed]} testID={`game-leader-${side}`}>
      <View style={styles.players}>
        {leader.players.map((player, index) => (
          <LeaderPlayer key={player.playerId || `${player.name}-${index}`} player={player} side={side} onPressAthlete={onPressAthlete} />
        ))}
      </View>
      <Text style={styles.value}>{leader.value ?? '–'}</Text>
    </View>
  );
};

const LeaderPlayer = ({ player, side, onPressAthlete }: { player: BoxScoreRow; side: Side; onPressAthlete: OpenAthlete }) => {
  const styles = useStyles();
  const content = (
    <>
      <PlayerAvatar photoUrl={player.photoUrl} name={player.name} size={28} />
      {/* The number under the name, which takes two lines rather than be cut
          down to a few letters in half a phone's width. */}
      <View style={[styles.identity, side === 'away' && styles.identityAway]}>
        <Text style={[styles.name, side === 'away' && styles.nameAway]} numberOfLines={2}>
          {player.name}
        </Text>
        {player.number ? <Text style={styles.number}>#{player.number}</Text> : null}
      </View>
    </>
  );
  const style = [styles.player, side === 'away' && styles.reversed];

  // A line without an athlete id has no page to open.
  if (!onPressAthlete || !player.playerId) {
    return <View style={style} testID="game-leader-player">{content}</View>;
  }
  const { playerId } = player;
  return (
    <TouchableOpacity
      accessibilityRole="link"
      accessibilityLabel={`Abrir atleta ${player.name}`}
      onPress={() => onPressAthlete(playerId)}
      style={style}
      testID="game-leader-player"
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
    marginBottom: theme.spacing.sm,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.title,
    fontWeight: '700',
  },
  sides: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: theme.spacing.sm },
  team: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, maxWidth: '50%' },
  teamName: { flexShrink: 1, color: theme.colors.textPrimary, fontSize: theme.typography.bodySmall, fontWeight: '700' },
  reversed: { flexDirection: 'row-reverse' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  players: { flex: 1, minWidth: 0, gap: theme.spacing.xs },
  player: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  identity: { flex: 1, minWidth: 0 },
  identityAway: { alignItems: 'flex-end' },
  name: { color: theme.colors.textPrimary, fontSize: theme.typography.bodySmall, fontWeight: '600' },
  nameAway: { textAlign: 'right' },
  number: { color: theme.colors.mutedText, fontSize: theme.typography.caption, fontVariant: ['tabular-nums'] },
  value: {
    minWidth: 28,
    textAlign: 'center',
    color: theme.colors.textPrimary,
    fontSize: theme.typography.titleSmall,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  stat: {
    width: 34,
    textAlign: 'center',
    color: theme.colors.mutedText,
    fontSize: theme.typography.caption,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
}));
