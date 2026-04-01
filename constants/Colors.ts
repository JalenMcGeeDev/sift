// Find color palette — clean, warm, Notion/Claude-inspired

const palette = {
  // Backgrounds — warm off-whites (light) / warm darks (dark)
  bgPrimary: '#FFFFFF',
  bgSecondary: '#F7F5F2',
  bgTertiary: '#EFEDE8',
  bgCard: '#FFFFFF',

  // Text — warm grays instead of cold
  textPrimary: '#1A1A1A',
  textSecondary: '#6B6B6B',
  textTertiary: '#9B9B9B',

  // Accent — warm terracotta/clay
  accent: '#D4714E',
  accentLight: '#E8945F',
  accentDim: '#C25D3A',
  accentSubtle: '#FDF0EB',

  // Content type colors
  article: '#D4714E',
  video: '#E25D5D',
  podcast: '#5B7FD4',

  // Reputation / Voting
  upvote: '#3B9B6D',
  downvote: '#D45B5B',

  // Semantic
  success: '#3B9B6D',
  warning: '#D4A14E',
  error: '#D45B5B',
  info: '#5B7FD4',

  // Borders — subtle warm grays
  border: '#E8E5E0',
  borderLight: '#F0EDE8',

  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',

  // Chat
  chatBubbleOwn: '#F0EDE8',
  chatBubbleOther: '#FFFFFF',
  promptBg: '#FDF8F5',
};

const light = {
  ...palette,
  text: '#1A1A1A',
  background: '#FFFFFF',
  backgroundSecondary: '#F7F5F2',
  card: '#FFFFFF',
  tint: palette.accent,
  tabIconDefault: '#9B9B9B',
  tabIconSelected: palette.accent,
};

const dark = {
  ...palette,
  bgPrimary: '#1A1A1A',
  bgSecondary: '#222222',
  bgTertiary: '#2A2A2A',
  bgCard: '#252525',
  textPrimary: '#F0EDE8',
  textSecondary: '#A0A0A0',
  textTertiary: '#6B6B6B',
  border: '#333333',
  borderLight: '#3A3A3A',
  accentSubtle: '#3A2A22',
  promptBg: '#2A2420',
  chatBubbleOwn: '#2A2A2A',
  chatBubbleOther: '#252525',
  text: '#F0EDE8',
  background: '#1A1A1A',
  backgroundSecondary: '#222222',
  card: '#252525',
  tint: palette.accentLight,
  tabIconDefault: '#6B6B6B',
  tabIconSelected: palette.accentLight,
};

export default { light, dark } as const;
export { palette };
export type ColorScheme = typeof light;
