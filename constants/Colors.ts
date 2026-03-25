// sift color palette — dark-first design with accent colors for content types

const palette = {
  // Backgrounds
  bgPrimary: '#0A0A0F',
  bgSecondary: '#14141F',
  bgTertiary: '#1E1E2E',
  bgCard: '#1A1A2A',

  // Text
  textPrimary: '#F5F5F7',
  textSecondary: '#A0A0B0',
  textTertiary: '#6B6B7B',

  // Accent
  accent: '#6C5CE7',
  accentLight: '#A29BFE',
  accentDim: '#3D3580',

  // Content type colors
  article: '#FF6B6B',
  video: '#FF8E53',
  podcast: '#54A0FF',
  paper: '#5F27CD',
  tool: '#01D277',

  // Status
  pinned: '#FFD93D',
  dismissed: '#6B6B7B',
  new: '#6C5CE7',
  boosted: '#FF6B6B',

  // Semantic
  success: '#01D277',
  warning: '#FFD93D',
  error: '#FF6B6B',
  info: '#54A0FF',

  // Borders
  border: '#2A2A3A',
  borderLight: '#3A3A4A',

  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
};

const light = {
  ...palette,
  // Override palette values for light mode
  text: '#1A1A2A',
  textPrimary: '#1A1A2A',
  textSecondary: '#6B6B7B',
  textTertiary: '#A0A0B0',
  background: '#F5F5F7',
  backgroundSecondary: '#FFFFFF',
  card: '#FFFFFF',
  border: '#E0E0E8',
  borderLight: '#D0D0D8',
  tint: palette.accent,
  tabIconDefault: '#A0A0B0',
  tabIconSelected: palette.accent,
  bgPrimary: '#F5F5F7',
  bgSecondary: '#FFFFFF',
  bgTertiary: '#EEEEF0',
  bgCard: '#FFFFFF',
};

const dark = {
  ...palette,
  text: palette.textPrimary,
  background: palette.bgPrimary,
  backgroundSecondary: palette.bgSecondary,
  card: palette.bgCard,
  tint: palette.accentLight,
  tabIconDefault: palette.textTertiary,
  tabIconSelected: palette.accentLight,
};

export default { light, dark } as const;
export { palette };
export type ColorScheme = typeof light;
