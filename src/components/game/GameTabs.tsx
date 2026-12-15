import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { makeStyles } from '../../theme/theme';

export type GameTabId = 'summary' | 'box-score';

export const GAME_TABS: { id: GameTabId; label: string }[] = [
  { id: 'summary', label: 'Resumo' },
  { id: 'box-score', label: 'Estatísticas' },
];

type Props = {
  active: GameTabId;
  onSelect: (tab: GameTabId) => void;
};

// The game's two sections under the score card, with the public game page's
// underline look (go-champs-web GameTabs).
export const GameTabs = ({ active, onSelect }: Props) => {
  const styles = useStyles();
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Seções do jogo" style={styles.bar}>
      {GAME_TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <TouchableOpacity
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onSelect(tab.id)}
            style={[styles.tab, selected && styles.tabSelected]}
            testID={`game-tab-${tab.id}`}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const useStyles = makeStyles((theme) => ({
  bar: {
    flexDirection: 'row',
    marginTop: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    minHeight: theme.layout.touchTarget,
    justifyContent: 'center',
    marginBottom: -1,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabSelected: { borderBottomColor: theme.colors.success },
  text: { color: theme.colors.mutedText, fontSize: theme.typography.body, fontWeight: '700' },
  textSelected: { color: theme.colors.success },
}));
