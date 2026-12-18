import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Each drawing uses the same 240 × 160 paper area and a single ink color.
const motifs = {
  // Xuan Paper — brush, ferrule and a dry stroke.
  light: {
    fill: 'M92 88 L197 13 Q205 8 207 16 L101 98 Z M89 90 L99 100 L90 108 L80 97 Z M77 99 Q57 103 54 121 Q52 129 40 133 Q81 132 88 110 Q76 121 63 123 Q77 115 77 99 Z',
    wash: 'M39 132 Q105 106 199 126 Q148 121 123 126 L213 134 Q128 131 59 145 Q22 148 39 132 Z',
    line: 'M80 137 Q128 129 172 134 M200 13 Q220 2 214 14 Q211 19 205 17',
  },
  // Ink Wash — receding ridges and a low bank of mist.
  dark: {
    wash: 'M11 117 L46 88 L62 92 L106 39 L119 52 L127 46 L162 79 L185 55 L228 116 Q125 98 11 117 Z',
    fill: 'M18 127 L67 99 L78 101 L99 84 L118 96 L152 58 L165 74 L174 72 L208 107 L234 119 Q197 111 139 121 L168 108 Q114 128 18 127 Z',
    line: 'M69 137 Q121 132 181 135 M124 144 L151 144 M139 37 Q147 35 150 40 Q155 34 162 34',
  },
  // Celadon — lotus petals above a shallow porcelain bowl.
  blue: {
    line: 'M120 95 Q86 69 120 19 Q154 69 120 95 Z M119 95 Q70 91 62 38 Q90 46 103 62 M121 95 Q170 91 178 38 Q150 46 137 62 M119 95 Q68 104 39 68 Q60 66 76 74 M121 95 Q172 104 201 68 Q180 66 164 74 M53 104 Q120 111 187 104 Q169 136 120 136 Q71 136 53 104 Z M99 136 L96 142 H144 L141 136',
    wash: 'M120 90 Q104 65 120 39 Q136 65 120 90 Z M68 111 Q120 118 172 111 Q118 152 68 111 Z',
  },
  // Bamboo — interrupted stems and pointed leaves.
  green: {
    fill: 'M168 151 L161 103 L168 102 L176 151 Z M161 99 L155 55 L161 54 L167 98 Z M155 51 L149 9 L153 9 L161 50 Z M122 78 Q84 66 59 87 Q95 86 122 78 M118 77 Q84 87 80 114 Q103 100 118 77 M106 70 Q83 44 59 48 Q74 63 106 70 M181 42 Q194 21 222 18 Q207 34 181 42 M183 42 Q211 41 226 63 Q200 57 183 42',
    line: 'M159 102 L170 100 M153 54 L163 52 M164 102 Q138 85 97 66 M159 54 Q179 41 201 35',
    wash: 'M105 150 L123 10 L128 10 L112 150 Z M120 53 Q97 35 89 13 Q114 22 120 53',
  },
  // Plum Blossom — an angular twig with three five-petalled flowers.
  pink: {
    fill: 'M231 139 L194 120 L158 83 L117 73 L86 47 L59 42 L85 51 L114 78 L154 89 L185 120 L209 140 Z M160 88 L172 50 L164 24 L176 50 L165 95 Z M131 81 L93 87 L66 78 L92 90 L140 83 Z',
    line: 'M86 49 L82 24 M172 57 L196 38 M95 88 L78 105',
    blossoms: [[60, 42, 0.9], [166, 25, 1], [76, 107, 0.8]],
  },
  // Wisteria — tapered racemes hanging from a trailing vine.
  purple: {
    line: 'M33 16 Q95 49 150 25 Q193 7 228 24 M86 31 Q74 61 85 104 M136 30 Q116 75 132 142 M181 17 Q196 53 181 87',
    fill: 'M120 32 Q80 6 62 13 Q92 31 120 32 M170 19 Q137 4 120 14 Q139 22 170 19 M183 20 Q211 27 218 51 Q199 46 183 20',
    clusters: [[81, 41, 0.72], [129, 44, 1], [186, 30, 0.65]],
  },
  // Amber — a turning koi with a forked tail.
  yellow: {
    fill: 'M185 35 C211 57 178 101 134 107 C107 111 83 105 67 114 Q55 126 36 139 Q36 116 51 108 Q30 104 22 81 Q48 85 66 100 C95 101 126 88 135 62 Q140 38 163 29 Q176 25 185 35 Z M135 63 Q111 59 105 84 Q121 76 135 63 M164 95 Q172 117 150 126 Q157 109 155 100 Z M176 42 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 Z',
    line: 'M136 40 Q160 23 173 24 M187 34 Q195 23 205 28 M185 35 Q191 18 198 19 M93 126 Q134 142 184 134',
  },
  // Night Ink — crane in flight, with trailing legs and swept wings.
  black: {
    fill: 'M69 104 Q87 90 105 85 Q76 55 73 13 Q86 33 97 39 L89 21 Q109 47 128 55 L143 81 Q169 83 181 61 Q189 47 200 59 L230 65 L198 64 Q192 61 188 68 Q170 102 139 99 L128 102 Q146 110 159 131 L135 121 L145 137 Q114 121 99 106 Q84 107 69 104 Z',
    line: 'M89 102 L16 126 M96 104 L29 131',
    wash: 'M132 64 Q154 27 189 16 Q165 42 150 81 L143 81 Z',
  },
  // Moon Lake — a crescent and ripples broken by its reflection.
  ocean: {
    fill: 'M158 13 A40 40 0 1 0 202 70 A38 38 0 0 1 158 13 Z',
    line: 'M23 104 Q66 96 106 103 T211 102 M68 116 Q98 111 127 115 T225 114 M33 130 Q54 126 85 130 M113 133 Q142 126 195 132 M130 145 H165',
    wash: 'M126 94 H186 L152 100 Z M129 109 H171 L153 112 Z M140 123 H169 L148 126 Z',
  },
};

function ThemeBackdrop({ theme, style }) {
  const motif = motifs[theme.id] ?? motifs.light;
  const ink = theme.text;
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden style={[styles.art, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 240 160" pointerEvents="none">
        {motif.wash && <Path d={motif.wash} fill={ink} opacity={0.45} />}
        {motif.fill && <Path d={motif.fill} fill={ink} fillRule="evenodd" />}
        {motif.line && <Path d={motif.line} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}
        {motif.blossoms?.map(([x, y, scale]) => (
          <Path key={x} transform={`translate(${x} ${y}) scale(${scale})`} fill={ink}
            d="M-5 -7 C-11 -22 11 -22 5 -7 C18 -17 25 3 8 3 C22 13 4 25 0 9 C-4 25 -22 13 -8 3 C-25 3 -18 -17 -5 -7 Z" />
        ))}
        {motif.clusters?.map(([x, y, scale]) => (
          <Path key={x} transform={`translate(${x} ${y}) scale(${scale})`} fill={ink}
            d="M0 0 Q-40 2 -24 22 Q-9 24 0 0 M2 2 Q40 3 25 22 Q10 26 2 2 M0 20 Q-33 23 -20 42 Q-6 44 0 20 M2 23 Q35 27 21 45 Q8 45 2 23 M0 41 Q-28 48 -13 62 Q0 59 0 41 M2 46 Q26 51 15 68 Q3 66 2 46 M0 64 Q-19 76 -6 83 Q3 78 0 64 M3 78 Q18 91 6 96 Q0 93 3 78" />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 4, right: 4, width: '48%', maxWidth: 240, aspectRatio: 1.5, opacity: 0.065 },
});

export default memo(ThemeBackdrop);
