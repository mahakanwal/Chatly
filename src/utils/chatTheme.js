export const wallpapers = {
  dusk: require('../../assets/wallpapers/dusk.png'),
  aurora: require('../../assets/wallpapers/aurora.png'),
  dunes: require('../../assets/wallpapers/dunes.png'),
  lagoon: require('../../assets/wallpapers/lagoon.png'),
  orchid: require('../../assets/wallpapers/orchid.png'),
  alpine: require('../../assets/wallpapers/alpine.png'),
};

// Keep incoming text readable in both light and dark mode.
export function bubbleColor(value, mine, { colors, isDark }) {
  if (!value) return mine ? (colors.accentFill || colors.accent) : colors.raised;
  if (mine || isDark) return value;
  return '#' + value.slice(1).match(/../g)
    .map(channel => Math.round(204 + parseInt(channel, 16) * 0.2).toString(16)).join('');
}
