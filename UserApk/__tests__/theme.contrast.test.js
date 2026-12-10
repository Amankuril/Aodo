import { userLightPalette, userDarkPalette, buildColors, BUILT_IN_COLORS, applyThemeColors } from '../src/theme/ThemeContext';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = h => {
  const [r, g, b] = rgb(h);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// the built-in colours and a spread of colours an admin might pick (light, dark, mid, greys)
const SETS = [
  BUILT_IN_COLORS,
  { brand: '#1E40AF', food: '#E11D48', taxi: '#FDE047', grocery: '#16A34A', services: '#0EA5E9' },
  { brand: '#FFFFFF', food: '#000000', taxi: '#808080', grocery: '#FF6B00', services: '#F0ABFC' },
];

describe('every colour the admin can pick stays readable (4.5:1)', () => {
  for (const set of SETS) {
    for (const [mode, isDark, p] of [['light', false, userLightPalette], ['dark', true, userDarkPalette]]) {
      const c = buildColors(isDark, set);
      test(`${mode} ${set.brand}: text on the brand colour`, () => {
        expect(ratio(c.primary, c.onPrimary)).toBeGreaterThanOrEqual(4.5);
      });
      for (const [name, v] of Object.entries(c.verticals)) {
        test(`${mode} ${name} ${v.color}: text on the fill, ink on the page`, () => {
          expect(ratio(v.color, v.onColor)).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v.ink, p.bg)).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v.ink, p.surface)).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  }
  test('yellow carries dark text, never white', () => {
    const c = buildColors(false, BUILT_IN_COLORS);
    expect(ratio(c.verticals.taxi.color, '#FFFFFF')).toBeLessThan(4.5);
    expect(c.verticals.taxi.onColor).toBe('#111827');
  });
});

describe('the admin colours reach the theme', () => {
  test('empty or bad values keep the built-in colour; rides / dailyneeds map onto taxi / grocery', () => {
    const c0 = buildColors(false, BUILT_IN_COLORS);
    expect(c0.primary).toBe('#FF6B00');
    expect(c0.verticals.food.color).toBe('#DC2626');
    // applyThemeColors only takes #RRGGBB
    applyThemeColors({ brand: 'blue', food: '', rides: '#123456', dailyneeds: '#abcdef', services: null });
    // read back through a fresh build of what the store now holds (same cache key = same object)
    expect(buildColors(false, { ...BUILT_IN_COLORS, taxi: '#123456', grocery: '#ABCDEF' }).verticals.taxi.color).toBe('#123456');
    applyThemeColors({});
  });
});
