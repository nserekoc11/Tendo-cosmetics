import { Platform, type ViewStyle } from 'react-native';

export const colors = {
  background: '#FBF6F3',
  surface: '#FFFFFF',
  blush: '#B85C67',
  blushDark: '#8C3D48',
  blushSoft: '#F4E4E6',
  ink: '#2A2324',
  muted: '#74686A',
  line: '#E7DCD7',
  success: '#2E6B4F',
  successSoft: '#E5F2EB',
  warning: '#8D5A2B',
  warningSoft: '#F8EFE4',
  danger: '#8E3B3B',
  dangerSoft: '#F8E8E8',
  white: '#FFFFFF',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radii = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
};

export const shadow: { card: ViewStyle } = {
  card: Platform.select({
    ios: {
      shadowColor: '#2A2324',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    default: { elevation: 2 },
  }) as ViewStyle,
};
