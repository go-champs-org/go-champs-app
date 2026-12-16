import React, { memo, useEffect, useState } from 'react';
import { Animated, Easing, Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TeamBadge } from '../competition/TeamBadge';
import { OverviewTeam } from './PeriodScoresCard';
import { makeStyles, useTheme } from '../../theme/theme';
import {
  LivePlayRow,
  livePlayPeriods,
  playDescription,
  PlayPeriodFilter,
  playPeriodChip,
  playPeriodTitle,
  playsInPeriod,
} from '../../domain/usecases/shared/livePlays';
import { GamePlayByPlay } from '../../viewmodels/GameDetailViewModel';

type OpenAthlete = ((athleteId: string) => void) | undefined;

type Props = {
  playByPlay: GamePlayByPlay;
  home: OverviewTeam;
  away: OverviewTeam;
  regulationPeriods: number;
  onPressAthlete?: OpenAthlete;
};

// The "Jogadas" tab (GC-488). A live game lists its plays as the Read Plane's
// socket pushes them, newest first: the team's badge, the clock and the
// shot, who did what, and the score after it, the scoring side's number
// standing out. A finished game links to the public game page, which reads
// the sealed play-by-play.
export const PlayByPlayCard = ({ playByPlay, home, away, regulationPeriods, onPressAthlete }: Props) => {
  if (playByPlay.kind === 'finished') return <FinishedPlays webUrl={playByPlay.webUrl} />;
  return (
    <LivePlays
      rows={playByPlay.rows}
      home={home}
      away={away}
      regulationPeriods={regulationPeriods}
      onPressAthlete={onPressAthlete}
    />
  );
};

const FinishedPlays = ({ webUrl }: { webUrl: string }) => {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View style={styles.card} testID="plays-finished">
      <Text style={styles.message}>O lance a lance completo deste jogo está no site do Go Champs.</Text>
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel="Ver as jogadas no navegador"
        onPress={() => void Linking.openURL(webUrl)}
        style={styles.linkButton}
        testID="plays-open-web"
      >
        <Ionicons name="open-outline" size={16} color={theme.colors.success} />
        <Text style={styles.linkText}>Ver as jogadas no navegador</Text>
      </TouchableOpacity>
    </View>
  );
};

type LiveProps = Omit<Props, 'playByPlay'> & { rows: LivePlayRow[] | null };

const LivePlays = ({ rows, home, away, regulationPeriods, onPressAthlete }: LiveProps) => {
  const styles = useStyles();
  // Untouched, the filter follows the period being played.
  const [picked, setPicked] = useState<PlayPeriodFilter | null>(null);

  if (!rows) {
    return (
      <View style={styles.card} testID="plays-unavailable">
        <Text style={styles.message}>As jogadas ao vivo não estão disponíveis agora. O placar continua atualizando.</Text>
      </View>
    );
  }

  const periods = livePlayPeriods(rows);
  const current = rows[0]?.period ?? null;
  const filter: PlayPeriodFilter = picked ?? current ?? 'all';
  const shown = playsInPeriod(rows, filter);
  // A period's heading only helps when the list runs across several.
  const headed = filter === 'all' && periods.length > 1;
  const teamNames = { home: home.shortName, away: away.shortName };

  return (
    <View style={styles.card} testID="plays">
      {periods.length > 1 ? (
        <View style={styles.chips}>
          {[...periods, 'all' as const].map((period) => {
            const selected = period === filter;
            const label = period === 'all' ? 'Todos' : playPeriodChip(period, regulationPeriods);
            return (
              <TouchableOpacity
                key={String(period)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setPicked(period)}
                style={[styles.chip, selected && styles.chipSelected]}
                testID={`plays-period-${period}`}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      <View style={styles.header}>
        <View style={styles.liveRow}>
          <WaitingDots />
        </View>
        <View style={styles.scoreCell}>
          <TeamBadge logoUrl={home.logoUrl ?? null} name={home.name} size={20} />
        </View>
        <View style={styles.scoreCell}>
          <TeamBadge logoUrl={away.logoUrl ?? null} name={away.name} size={20} />
        </View>
      </View>

      {shown.length === 0 ? <Text style={[styles.message, styles.empty]}>Nenhuma jogada ainda.</Text> : null}
      {shown.map((row, index) => (
        <React.Fragment key={row.id}>
          {headed && row.period !== shown[index - 1]?.period ? (
            <Text style={styles.periodTitle}>{playPeriodTitle(row.period, regulationPeriods)}</Text>
          ) : null}
          <PlayRow
            row={row}
            team={row.side === 'home' ? home : row.side === 'away' ? away : null}
            description={playDescription(row, teamNames)}
            onPressAthlete={onPressAthlete}
          />
        </React.Fragment>
      ))}
    </View>
  );
};

// The game is still being played: three dots float one after the other, as
// a chat's "typing" does, while the next play is awaited.
const DOT_RISE = -4;
const DOT_STEP_MS = 300;
const DOT_COUNT = 3;

const WaitingDots = () => {
  const styles = useStyles();
  const [offsets] = useState(() => Array.from({ length: DOT_COUNT }, () => new Animated.Value(0)));

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const easing = Easing.inOut(Easing.quad);
    const loop = Animated.loop(
      Animated.stagger(
        DOT_STEP_MS / 2,
        offsets.map((offset) =>
          Animated.sequence([
            Animated.timing(offset, { toValue: DOT_RISE, duration: DOT_STEP_MS, easing, useNativeDriver }),
            Animated.timing(offset, { toValue: 0, duration: DOT_STEP_MS, easing, useNativeDriver }),
            Animated.delay(DOT_STEP_MS),
          ])
        )
      )
    );
    loop.start();
    return () => loop.stop();
  }, [offsets]);

  return (
    <View accessibilityLabel="Aguardando o próximo lance" style={styles.dots} testID="plays-waiting">
      {offsets.map((offset, index) => (
        <Animated.View key={index} style={[styles.dot, { transform: [{ translateY: offset }] }]} />
      ))}
    </View>
  );
};

type RowProps = {
  row: LivePlayRow;
  team: OverviewTeam | null;
  description: string;
  onPressAthlete?: OpenAthlete;
};

const BADGE_SIZE = 28;

const PlayRow = memo(({ row, team, description, onPressAthlete }: RowProps) => {
  const styles = useStyles();
  const scored = row.points > 0;
  const athleteId = row.actor?.kind === 'athlete' ? row.actor.athleteId : null;
  const open = athleteId && onPressAthlete ? () => onPressAthlete(athleteId) : undefined;

  const body = (
    <>
      <View style={styles.badge}>
        {team ? <TeamBadge logoUrl={team.logoUrl ?? null} name={team.name} size={BADGE_SIZE} /> : null}
      </View>
      <View style={styles.play}>
        <View style={styles.clockLine}>
          {row.clock ? <Text style={styles.clock}>{row.clock}</Text> : null}
          {row.shot ? <Text style={styles.shot}>{row.shot}</Text> : null}
        </View>
        <Text style={styles.description} numberOfLines={2}>
          {description}
        </Text>
      </View>
      <Text style={[styles.score, scored && row.side === 'home' && styles.scoreLeading]}>{row.home}</Text>
      <Text style={[styles.score, scored && row.side === 'away' && styles.scoreLeading]}>{row.away}</Text>
    </>
  );

  return open ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={description}
      onPress={open}
      style={styles.row}
      testID="play-row"
    >
      {body}
    </TouchableOpacity>
  ) : (
    <View style={styles.row} testID="play-row">
      {body}
    </View>
  );
});
PlayRow.displayName = 'PlayRow';

const SCORE_WIDTH = 36;

const useStyles = makeStyles((theme) => ({
  card: {
    marginTop: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  message: { color: theme.colors.mutedText, fontSize: theme.typography.body, paddingVertical: theme.spacing.sm },
  empty: { textAlign: 'center' },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: theme.spacing.xs,
    minHeight: theme.layout.touchTarget,
  },
  linkText: { color: theme.colors.success, fontSize: theme.typography.body, fontWeight: '700' },
  // Every chip takes the same share of the card's width.
  chips: { flexDirection: 'row', gap: theme.spacing.xs, paddingVertical: theme.spacing.xs },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipSelected: { backgroundColor: theme.colors.success, borderColor: theme.colors.success },
  chipText: { color: theme.colors.mutedText, fontSize: theme.typography.bodySmall, fontWeight: '700' },
  chipTextSelected: { color: theme.colors.card },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  liveRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 20, paddingLeft: 2 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: theme.colors.mutedText },
  scoreCell: { width: SCORE_WIDTH, alignItems: 'center' },
  periodTitle: {
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.bodySmall,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.subtleBorder,
    gap: theme.spacing.sm,
  },
  badge: { width: BADGE_SIZE, alignItems: 'center' },
  play: { flex: 1, gap: 2 },
  clockLine: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.xs },
  clock: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.body,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  shot: { color: theme.colors.mutedText, fontSize: theme.typography.bodySmall, fontWeight: '700' },
  description: { color: theme.colors.textPrimary, fontSize: theme.typography.body },
  score: {
    width: SCORE_WIDTH,
    textAlign: 'center',
    color: theme.colors.mutedText,
    fontSize: theme.typography.body,
    fontVariant: ['tabular-nums'],
  },
  scoreLeading: { color: theme.colors.textPrimary, fontWeight: '800' },
}));
