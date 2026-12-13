import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { F, R } from '@/lib/theme';

export type IconName = ComponentProps<typeof Feather>['name'];

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[{ flex: 1, backgroundColor: c.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

type TxtProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export function Title({ children, style, numberOfLines }: TxtProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F.display, fontSize: 34, lineHeight: 34, color: c.text, textTransform: 'uppercase' }, style]}>
      {children}
    </Text>
  );
}

export function Label({ children, style, numberOfLines }: TxtProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F.label, fontSize: 14, letterSpacing: 1.6, color: c.muted, textTransform: 'uppercase' }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, numberOfLines }: TxtProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F.body, fontSize: 15, lineHeight: 22, color: c.body }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View style={[{ backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: R.card }, style]}>
      {children}
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={({ pressed }) => ({
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: R.chip,
        borderWidth: 1,
        borderColor: on ? c.selLine : c.line,
        backgroundColor: on ? c.accentSoft : c.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Feather name={icon} size={15} color={on ? c.selText : c.muted} /> : null}
      <Text style={{ fontFamily: F.display, fontSize: 15, letterSpacing: 1, color: on ? c.selText : c.text, textTransform: 'uppercase' }}>{label}</Text>
    </Pressable>
  );
}

export function Button({
  label, onPress, icon, kind = 'primary', disabled, style,
}: { label: string; onPress?: () => void; icon?: IconName; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.accent : c.surface;
  const fg = kind === 'primary' ? c.onAccent : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          minHeight: 52,
          borderRadius: R.button,
          paddingHorizontal: 18,
          backgroundColor: bg,
          borderWidth: kind === 'primary' ? 0 : 1,
          borderColor: c.line,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon ? <Feather name={icon} size={18} color={fg} /> : null}
      <Text style={{ fontFamily: F.display, fontSize: 18, letterSpacing: 1, color: fg, textTransform: 'uppercase' }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color }: { icon: IconName; onPress?: () => void; label: string; color?: string }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.8 : 1,
      })}
    >
      <Feather name={icon} size={20} color={color ?? c.text} />
    </Pressable>
  );
}

/** A tappable settings row with an icon, title, optional detail text and chevron. */
export function Row({
  icon, title, detail, onPress, right, danger,
}: { icon: IconName; title: string; detail?: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ minHeight: 60, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: danger ? 'transparent' : c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={18} color={danger ? c.danger : c.link} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.bodySemi, fontSize: 15, color: danger ? c.danger : c.text }}>{title}</Text>
        {detail ? <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Feather name="chevron-right" size={20} color={c.muted} /> : null)}
    </Pressable>
  );
}

export function ToggleRow({ icon, title, detail, value, onChange }: { icon: IconName; title: string; detail?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useTheme();
  return (
    <Row
      icon={icon}
      title={title}
      detail={detail}
      onPress={() => onChange(!value)}
      right={<Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.line }} thumbColor={c.surface} />}
    />
  );
}

export function Divider() {
  const c = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line, marginLeft: 66 }} />;
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: R.button, borderWidth: 1, borderColor: c.line, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 44, borderRadius: R.chip, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accentSoft : 'transparent', borderWidth: 1, borderColor: on ? c.selLine : 'transparent' }}
          >
            <Text numberOfLines={1} style={{ fontFamily: F.display, fontSize: 15, letterSpacing: 0.8, color: on ? c.selText : c.muted, textTransform: 'uppercase' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
