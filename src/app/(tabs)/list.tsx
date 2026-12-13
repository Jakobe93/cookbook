import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Label, Screen, Title } from '@/components/ui';
import { useApp, useTheme, type ListItem } from '@/lib/store';
import { F } from '@/lib/theme';

const AISLES = ['Produce', 'Bakery', 'Meat', 'Dairy', 'Frozen', 'Pantry', 'Other'];

export default function ListScreen() {
  const c = useTheme();
  const { state, update } = useApp();
  const [text, setText] = useState('');

  const add = () => {
    const t = text.trim().slice(0, 120);
    if (!t) return;
    update((s) => ({ list: [...s.list, { id: `own-${Date.now()}`, text: t, aisle: 'Other', done: false }] }));
    setText('');
  };
  const toggle = (i: ListItem) => update((s) => ({ list: s.list.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)) }));
  const remove = (i: ListItem) => update((s) => ({ list: s.list.filter((x) => x.id !== i.id) }));
  const clearDone = () => update((s) => ({ list: s.list.filter((x) => !x.done) }));

  const left = state.list.filter((i) => !i.done).length;
  const done = state.list.length - left;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 2 }}>
          <Label>{left ? `${left} to buy` : 'All caught up'}</Label>
          <Title>Grocery list</Title>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, minHeight: 50, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, justifyContent: 'center' }}>
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={add}
              placeholder="Add an item"
              placeholderTextColor={c.muted}
              returnKeyType="done"
              maxLength={120}
              accessibilityLabel="Add an item"
              style={{ fontFamily: F.body, fontSize: 16, color: c.text, paddingVertical: 10 }}
            />
          </View>
          <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add item"
            style={{ width: 50, height: 50, borderRadius: 12, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="plus" size={22} color={c.onAccent} />
          </Pressable>
        </View>

        {!state.list.length ? (
          <Card style={{ padding: 18, gap: 8 }}>
            <Text style={{ fontFamily: F.display, fontSize: 20, color: c.text }}>YOUR LIST IS EMPTY</Text>
            <Body style={{ color: c.muted }}>Open a full recipe and tap Add to list, or type items above.</Body>
            <Button label="Browse recipes" kind="secondary" icon="book-open" onPress={() => router.push('/browse')} />
          </Card>
        ) : (
          AISLES.map((a) => {
            const items = state.list.filter((i) => (i.aisle ?? 'Other') === a);
            if (!items.length) return null;
            return (
              <View key={a} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.aisle[a] ?? c.muted }} />
                  <Label>{a}</Label>
                </View>
                {items.map((i) => (
                  <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingLeft: 12, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: i.done ? c.field : c.surface }}>
                    <Pressable onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: i.done }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                      <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: i.done ? c.check : c.line, backgroundColor: i.done ? c.check : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                        {i.done ? <Feather name="check" size={16} color={c.onCheck} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: F.bodyMedium, fontSize: 15, color: i.done ? c.muted : c.text, textDecorationLine: i.done ? 'line-through' : 'none' }}>{i.text}</Text>
                        {i.from ? <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>For {i.from}</Text> : null}
                      </View>
                    </Pressable>
                    <Pressable onPress={() => remove(i)} accessibilityRole="button" accessibilityLabel={`Remove ${i.text}`} hitSlop={6}
                      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                      <Feather name="x" size={18} color={c.muted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            );
          })
        )}

        {done ? <Button label={`Clear ${done} checked`} kind="secondary" icon="trash-2" onPress={clearDone} /> : null}
      </ScrollView>
    </Screen>
  );
}
