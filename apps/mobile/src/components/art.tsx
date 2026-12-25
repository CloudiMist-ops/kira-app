import { Image } from 'react-native';
import { usePicture } from '@/lib/pictures';
import { plantStage } from '@olw/core';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { useTheme } from '@/theme/theme';

/** Original artwork for this app: a honey-coloured bear with a strawberry-leaf cap and a scarf. */
function BearArt({ size = 96, asleep = false }: { size?: number; asleep?: boolean }) {
  const { colors } = useTheme();
  const fur = '#D9A877', shade = '#C08C5C', face = '#5A3A2C';
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={23} cy={31} r={12} fill={fur} /><Circle cx={77} cy={31} r={12} fill={fur} />
      <Circle cx={23} cy={31} r={6} fill="#F3D3B0" /><Circle cx={77} cy={31} r={6} fill="#F3D3B0" />
      <Path d="M22 100c0-17 12-25 28-25s28 8 28 25z" fill={fur} />
      <Ellipse cx={50} cy={50} rx={35} ry={31} fill={fur} />
      <Path d="M50 21c-5-9-16-9-21-3 5 0 6 4 11 6-6 0-10 3-11 8 8-4 14-3 21-3s13-1 21 3c-1-5-5-8-11-8 5-2 6-6 11-6-5-6-16-6-21 3z" fill="#6FA66B" />
      <Path d="M50 22c0-5 1-8 5-10" stroke="#558552" strokeWidth={3} strokeLinecap="round" fill="none" />
      <Ellipse cx={50} cy={60} rx={14} ry={11} fill="#FBE9D6" />
      <Ellipse cx={50} cy={55} rx={5} ry={3.6} fill={face} />
      <Path d="M50 58v3m0 0c-1 4-6 4-7 1m7-1c1 4 6 4 7 1" stroke={face} strokeWidth={2} strokeLinecap="round" fill="none" />
      {asleep
        ? <Path d="M29 48c2 3 7 3 9 0m24 0c2 3 7 3 9 0" stroke={face} strokeWidth={2.4} strokeLinecap="round" fill="none" />
        : <G><Circle cx={34} cy={47} r={3.4} fill={face} /><Circle cx={66} cy={47} r={3.4} fill={face} /><Circle cx={35} cy={46} r={1.1} fill="#fff" /><Circle cx={67} cy={46} r={1.1} fill="#fff" /></G>}
      <Ellipse cx={25} cy={58} rx={5} ry={3.4} fill={colors.accent} opacity={0.35} /><Ellipse cx={75} cy={58} rx={5} ry={3.4} fill={colors.accent} opacity={0.35} />
      <Path d="M25 77c14 8 36 8 50 0l2 8c-15 8-39 8-54 0z" fill={colors.accent} />
      <Path d="M60 84l9-2 3 15-10 2z" fill={colors.accent} /><Path d="M61 94l10-2" stroke="#fff" strokeWidth={2} opacity={0.6} />
      <Path d="M22 100c0-5 1-9 3-12" stroke={shade} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export const HEART = 'M50 88C20 66 8 50 8 33 8 19 18 10 30 10c9 0 16 5 20 12 4-7 11-12 20-12 12 0 22 9 22 23 0 17-12 33-42 55z';

export function Heart({ size, filled }: { size: number; filled: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d={HEART} fill={filled ? colors.accent : colors.soft} stroke={colors.accent} strokeWidth={filled ? 0 : 4} strokeDasharray={filled ? undefined : '7 6'} strokeLinejoin="round" />
      {filled && <Path d="M22 34c0-7 4-11 9-12" stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.7} />}
    </Svg>
  );
}

function Berry({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Path d="M0 18C-10 12-11 3-9-1-6-6 6-6 9-1c2 4 1 13-9 19z" fill="#E1465F" />
      <Path d="M0-3l-8-2 4-2-1-4 5 3 5-3-1 4 4 2z" fill="#5C9A58" />
      <Circle cx={-4} cy={4} r={0.9} fill="#FFE7A8" /><Circle cx={3} cy={3} r={0.9} fill="#FFE7A8" /><Circle cx={-1} cy={9} r={0.9} fill="#FFE7A8" /><Circle cx={4} cy={9} r={0.9} fill="#FFE7A8" />
    </G>
  );
}
function Leaf({ x, y, r, s = 1 }: { x: number; y: number; r: number; s?: number }) {
  return <Path d="M0 0c-9-5-11-15-5-24 3 1 4 2 5 4 1-2 2-3 5-4 6 9 4 19-5 24z" fill="#79B174" stroke="#5C9A58" strokeWidth={1} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} />;
}
function Flower({ x, y }: { x: number; y: number }) {
  return <G transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map((a) => <Circle key={a} cx={0} cy={-4.6} r={3.8} fill="#fff" stroke="#F3C9D2" strokeWidth={0.7} transform={`rotate(${a})`} />)}<Circle r={2.8} fill="#F4C64E" /></G>;
}

/** The strawberry plant. It only ever grows. */
export function Plant({ total, size = 180 }: { total: number; size?: number }) {
  const { index } = plantStage(total);
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 150 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {index >= 5 && <G><Leaf x={34} y={84} r={-35} s={0.9} /><Leaf x={34} y={84} r={15} s={1} /><Leaf x={116} y={84} r={35} s={0.9} /><Leaf x={116} y={84} r={-15} s={1} /><Berry x={24} y={84} s={0.8} /><Berry x={126} y={84} s={0.8} /></G>}
      {index >= 1 && <Path d="M75 88V62" stroke="#5C9A58" strokeWidth={3} strokeLinecap="round" />}
      {index === 1 && <G><Leaf x={75} y={66} r={-50} s={0.7} /><Leaf x={75} y={66} r={50} s={0.7} /></G>}
      {index >= 2 && <G><Leaf x={75} y={82} r={-72} s={1.35} /><Leaf x={75} y={82} r={72} s={1.35} /><Leaf x={75} y={70} r={-32} s={1.45} /><Leaf x={75} y={70} r={32} s={1.45} /><Leaf x={75} y={62} r={0} s={1.4} /></G>}
      {index >= 3 && <G><Flower x={56} y={44} /><Flower x={96} y={50} /><Flower x={77} y={30} /></G>}
      {index >= 4 && <G><Berry x={48} y={76} /><Berry x={103} y={74} s={1.1} /></G>}
      <Path d="M18 90c14-6 100-6 114 0-6 12-20 18-57 18s-51-6-57-18z" fill="#A87558" />
      <Path d="M30 93c16-3 74-3 90 0" stroke="#8E5F46" strokeWidth={3} strokeLinecap="round" fill="none" />
      {index === 0 && <Ellipse cx={75} cy={88} rx={6} ry={4} fill="#F0D9A6" />}
    </Svg>
  );
}

/** Other original friends the user can pick instead of the bear. */
function Animal({ kind, size, asleep }: { kind: 'piggy' | 'cat' | 'bunny'; size: number; asleep: boolean }) {
  const { colors } = useTheme();
  const fur = { piggy: '#F8B9C4', cat: '#F6C58B', bunny: '#F4ECEA' }[kind], inner = { piggy: '#E88DA0', cat: '#F9E0C4', bunny: '#F6BCC8' }[kind], face = '#5A3A2C';
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kind === 'piggy' && <G><Path d="M17 42L20 14l24 14zM83 42L80 14 56 28z" fill={fur} /><Path d="M23 34l1-13 12 8zM77 34l-1-13-12 8z" fill={inner} /></G>}
      {kind === 'cat' && <G><Path d="M15 50L17 12l29 18zM85 50l-2-38-29 18z" fill={fur} /><Path d="M21 37l1-16 14 10zM79 37l-1-16-14 10z" fill={inner} /></G>}
      {kind === 'bunny' && <G><Ellipse cx={33} cy={22} rx={10} ry={22} fill={fur} stroke="#E3D3D0" /><Ellipse cx={67} cy={22} rx={10} ry={22} fill={fur} stroke="#E3D3D0" /><Ellipse cx={33} cy={23} rx={4.5} ry={15} fill={inner} /><Ellipse cx={67} cy={23} rx={4.5} ry={15} fill={inner} /></G>}
      <Ellipse cx={50} cy={58} rx={36} ry={32} fill={fur} stroke={kind === 'bunny' ? '#E3D3D0' : 'none'} />
      {asleep ? <Path d="M29 52c2 3 7 3 9 0m24 0c2 3 7 3 9 0" stroke={face} strokeWidth={2.4} strokeLinecap="round" fill="none" />
        : <G><Circle cx={33} cy={52} r={3.6} fill={face} /><Circle cx={67} cy={52} r={3.6} fill={face} /><Circle cx={34.2} cy={50.8} r={1.2} fill="#fff" /><Circle cx={68.2} cy={50.8} r={1.2} fill="#fff" /></G>}
      {kind === 'piggy'
        ? <G><Ellipse cx={50} cy={64} rx={13} ry={9} fill={inner} /><Ellipse cx={45} cy={64} rx={2.2} ry={3.2} fill={face} /><Ellipse cx={55} cy={64} rx={2.2} ry={3.2} fill={face} /><Path d="M43 77c4 4 10 4 14 0" stroke={face} strokeWidth={2} fill="none" strokeLinecap="round" /></G>
        : <G><Path d="M46 62h8l-4 4z" fill="#C9687A" /><Path d="M50 66c-1 5-7 5-9 1m9-1c1 5 7 5 9 1" stroke={face} strokeWidth={2} fill="none" strokeLinecap="round" /></G>}
      {kind === 'cat' && <Path d="M8 58l15 3M9 69l14-2M92 58l-15 3M91 69l-14-2" stroke={face} strokeWidth={1.6} strokeLinecap="round" />}
      <Ellipse cx={24} cy={64} rx={5.5} ry={3.6} fill={colors.accent} opacity={0.35} /><Ellipse cx={76} cy={64} rx={5.5} ry={3.6} fill={colors.accent} opacity={0.35} />
      <G transform="translate(74 30) scale(0.75)"><Berry x={0} y={0} /></G>
    </Svg>
  );
}

/** The chosen mascot. Named Bear because the bear is the default. */
export function Bear({ size = 96, asleep = false, kind }: { size?: number; asleep?: boolean; kind?: 'bear' | 'piggy' | 'cat' | 'bunny' | 'mine' }) {
  const chosen = useTheme().settings.mascot;
  const own = usePicture('mascot'); // the user's own picture, kept on this phone only
  let which = kind ?? chosen;
  if (which === 'mine') {
    if (own) return <Image source={{ uri: own }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityIgnoresInvertColors accessibilityElementsHidden />;
    which = 'bear';
  }
  return which === 'bear' ? <BearArt size={size} asleep={asleep} /> : <Animal kind={which} size={size} asleep={asleep} />;
}
