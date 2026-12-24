import type { ProviderCategory } from './types.ts';

export type ThemeId = 'botanical' | 'terracotta' | 'clinical' | 'indigo';
export type AppearanceMode = 'light' | 'dark';

export interface ThemePalette {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  border: string;
  primary: string;
  primaryFg: string;
  primarySoft: string;
  primarySoftBorder: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  light: ThemePalette;
  dark: ThemePalette;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  botanical: {
    id: 'botanical',
    name: 'Botanical Teal',
    description: 'Calm, trustworthy — ideal for both barbers & doctors',
    light: {
      bg: '#FAF9F6',
      surface: '#FFFFFF',
      surface2: '#F2EFE9',
      ink: '#17191C',
      muted: '#5D646E',
      border: '#E6E2DA',
      primary: '#14534B',
      primaryFg: '#FFFFFF',
      primarySoft: '#E6F2F0',
      primarySoftBorder: '#9CC7C1',
      accent: '#EA580C',
      accentSoft: '#FFF0E6',
      success: '#15803D',
      successSoft: '#E8F7EE',
      warning: '#B45309',
      warningSoft: '#FEF3C7',
      danger: '#DC2626',
      dangerSoft: '#FEE2E2',
    },
    dark: {
      bg: '#0E1114',
      surface: '#161B20',
      surface2: '#1F262D',
      ink: '#F3F5F7',
      muted: '#9AA4B0',
      border: '#27303A',
      primary: '#2DD4BF',
      primaryFg: '#062622',
      primarySoft: '#13312F',
      primarySoftBorder: '#2A7A70',
      accent: '#FB923C',
      accentSoft: '#3A2315',
      success: '#4ADE80',
      successSoft: '#143020',
      warning: '#FBBF24',
      warningSoft: '#382B11',
      danger: '#F87171',
      dangerSoft: '#3A191B',
    },
  },
  terracotta: {
    id: 'terracotta',
    name: 'Warm Studio',
    description: 'Editorial neighborhood craft with warm terracotta accents',
    light: {
      bg: '#FBF7F4',
      surface: '#FFFFFF',
      surface2: '#F3EAE4',
      ink: '#1F1A17',
      muted: '#6B5E56',
      border: '#E8DDD5',
      primary: '#9A3412',
      primaryFg: '#FFFFFF',
      primarySoft: '#FCEEE8',
      primarySoftBorder: '#E5B29E',
      accent: '#0F766E',
      accentSoft: '#E6F5F3',
      success: '#15803D',
      successSoft: '#E8F7EE',
      warning: '#B45309',
      warningSoft: '#FEF3C7',
      danger: '#B91C1C',
      dangerSoft: '#FEE2E2',
    },
    dark: {
      bg: '#13100E',
      surface: '#1D1815',
      surface2: '#27201C',
      ink: '#F7F1EC',
      muted: '#ABA097',
      border: '#342A25',
      primary: '#FB923C',
      primaryFg: '#271005',
      primarySoft: '#382114',
      primarySoftBorder: '#8D4D27',
      accent: '#2DD4BF',
      accentSoft: '#13312F',
      success: '#4ADE80',
      successSoft: '#143020',
      warning: '#FCD34D',
      warningSoft: '#382D14',
      danger: '#F87171',
      dangerSoft: '#3A191B',
    },
  },
  clinical: {
    id: 'clinical',
    name: 'Clear Sky',
    description: 'Crisp, airy utility feel inspired by modern health apps',
    light: {
      bg: '#F6F9FC',
      surface: '#FFFFFF',
      surface2: '#EAF1F8',
      ink: '#102033',
      muted: '#516275',
      border: '#DCE5EE',
      primary: '#0369A1',
      primaryFg: '#FFFFFF',
      primarySoft: '#E6F3FB',
      primarySoftBorder: '#97C9E6',
      accent: '#E11D48',
      accentSoft: '#FFE8EE',
      success: '#047857',
      successSoft: '#E6F7F1',
      warning: '#B45309',
      warningSoft: '#FEF3C7',
      danger: '#BE123C',
      dangerSoft: '#FFE4E6',
    },
    dark: {
      bg: '#0B121A',
      surface: '#131D28',
      surface2: '#1C2A39',
      ink: '#EFF5FB',
      muted: '#93A6BB',
      border: '#243447',
      primary: '#38BDF8',
      primaryFg: '#062030',
      primarySoft: '#132C3D',
      primarySoftBorder: '#266C91',
      accent: '#FB7185',
      accentSoft: '#3A1924',
      success: '#34D399',
      successSoft: '#123128',
      warning: '#FBBF24',
      warningSoft: '#382B11',
      danger: '#FB7185',
      dangerSoft: '#3A1924',
    },
  },
  indigo: {
    id: 'indigo',
    name: 'Modern Violet',
    description: 'Sleek consumer marketplace energy with soft lavender depth',
    light: {
      bg: '#F9F8FC',
      surface: '#FFFFFF',
      surface2: '#F0EDF8',
      ink: '#191624',
      muted: '#605A73',
      border: '#E4DFEE',
      primary: '#4F46E5',
      primaryFg: '#FFFFFF',
      primarySoft: '#EEEDFD',
      primarySoftBorder: '#B4B0F6',
      accent: '#D97706',
      accentSoft: '#FEF3E2',
      success: '#15803D',
      successSoft: '#E8F7EE',
      warning: '#B45309',
      warningSoft: '#FEF3C7',
      danger: '#DC2626',
      dangerSoft: '#FEE2E2',
    },
    dark: {
      bg: '#0E0D15',
      surface: '#171522',
      surface2: '#221F32',
      ink: '#F3F2F8',
      muted: '#9C96B2',
      border: '#2D2842',
      primary: '#818CF8',
      primaryFg: '#100E2A',
      primarySoft: '#222040',
      primarySoftBorder: '#504C9E',
      accent: '#FBBF24',
      accentSoft: '#382B11',
      success: '#4ADE80',
      successSoft: '#143020',
      warning: '#FBBF24',
      warningSoft: '#382B11',
      danger: '#F87171',
      dangerSoft: '#3A191B',
    },
  },
};

export const CATEGORY_ACCENTS: Record<ProviderCategory, { badgeBg: string; badgeInk: string; label: string }> = {
  Barber: { badgeBg: '#FEF3C7', badgeInk: '#78350F', label: 'Grooming' },
  Doctor: { badgeBg: '#E0F2FE', badgeInk: '#075985', label: 'Healthcare' },
  Wellness: { badgeBg: '#ECFCCB', badgeInk: '#3F6212', label: 'Wellness' },
  Repair: { badgeBg: '#FFEDD5', badgeInk: '#9A3412', label: 'Repairs' },
  Other: { badgeBg: '#F1F5F9', badgeInk: '#334155', label: 'Local Pro' },
};

export const RADII = {
  card: 20,
  button: 14,
  input: 16,
  pill: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;
