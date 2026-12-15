import React, { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { makeStyles } from '../../theme/theme';
import { GameDetailsSection } from '../../domain/usecases/shared/gameDetails';

// Whatever the game leaves blank reads as a dash, so every line keeps its place.
const NO_VALUE = '–';

const DetailLine = ({ label, value, testID }: { label: string; value: string; testID: string }) => {
  const styles = useStyles();
  return (
    <View style={styles.line} testID={testID}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value || NO_VALUE}</Text>
    </View>
  );
};

const DetailsCard = ({ title, testID, children }: { title: string; testID: string; children: ReactNode }) => {
  const styles = useStyles();
  return (
    <View style={styles.card} testID={testID}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {children}
    </View>
  );
};

// The game's facts, then each official under the role they had in this game.
export const GameDetailsCards = ({ details }: { details: GameDetailsSection }) => {
  const styles = useStyles();
  return (
    <>
      <DetailsCard title="Informações do jogo" testID="game-info">
        {details.info.map((item) => (
          <DetailLine key={item.key} label={item.label} value={item.value} testID="game-info-item" />
        ))}
      </DetailsCard>
      <DetailsCard title="Arbitragem" testID="game-officials">
        {details.officials.length === 0 ? (
          <Text style={styles.empty}>Nenhuma arbitragem escalada para este jogo</Text>
        ) : (
          details.officials.map((official) => (
            <DetailLine key={official.id} label={official.role} value={official.name} testID="game-official" />
          ))
        )}
      </DetailsCard>
    </>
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
    marginBottom: theme.spacing.xs,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.title,
    fontWeight: '700',
  },
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  label: { flexShrink: 0, maxWidth: '50%', color: theme.colors.mutedText, fontSize: theme.typography.bodySmall },
  value: {
    flex: 1,
    textAlign: 'right',
    color: theme.colors.textPrimary,
    fontSize: theme.typography.bodySmall,
    fontWeight: '600',
  },
  empty: {
    paddingVertical: 10,
    textAlign: 'center',
    color: theme.colors.mutedText,
    fontSize: theme.typography.bodySmall,
  },
}));
