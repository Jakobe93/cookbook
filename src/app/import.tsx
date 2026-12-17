import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, IconButton, Label, Screen, Segmented } from '@/components/ui';
import { hostOf, isTikTok, isYouTube, parseRecipePage, parseRecipeText, recipeLinks, unsupportedReason, youtubeInfo, type Imported } from '@/lib/importParse';
import { minutesLabel } from '@/lib/library';
import { useApp, useTheme } from '@/lib/store';
import { F, R } from '@/lib/theme';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

// Reading the page happens on the phone: the link goes straight to the recipe site, nowhere else.
async function getPage(url: string, accept = 'text/html,application/xhtml+xml'): Promise<{ text: string; url: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal, headers: { Accept: accept, 'User-Agent': UA, 'Accept-Language': 'en-CA,en;q=0.9' } });
  } catch {
    throw new Error("Couldn't reach that page. Check your connection and the link.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 403 || res.status === 429) throw new Error('That site blocked ReadyMade from reading the page. Try another site for the same dish.');
  if (!res.ok) throw new Error(`That page didn't load (error ${res.status}).`);
  return { text: await res.text(), url: res.url || url };
}

const NO_RECIPE_IN_VIDEO = "That video's description doesn't include the written recipe or a link to it. If the recipe is shown in the video, you can type it into \"Paste text\".";

async function fetchRecipe(url: string): Promise<Imported> {
  const host = hostOf(url) ?? '';
  if (isYouTube(host)) {
    const page = await getPage(url);
    const info = youtubeInfo(page.text);
    // Most cooking channels link the full recipe on their site: that's the best copy.
    for (const link of recipeLinks(info.description)) {
      try {
        const blog = await getPage(link);
        const found = parseRecipePage(blog.text, blog.url);
        if (found) return { ...found, dish: { ...found.dish, image: found.dish.image ?? info.image } };
      } catch {
        // Try the next link, then the description itself.
      }
    }
    const found = parseRecipeText(info.description, { url, title: info.title, image: info.image, fallbackStep: `Follow along with the video for the method: ${url}` });
    if (!found) throw new Error(NO_RECIPE_IN_VIDEO);
    return found;
  }
  if (isTikTok(host)) {
    const page = await getPage(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, 'application/json');
    let info: { title?: string; thumbnail_url?: string } = {};
    try {
      info = JSON.parse(page.text);
    } catch {
      throw new Error("Couldn't read that TikTok. Copy the caption and use \"Paste text\" instead.");
    }
    const caption = (info.title ?? '').replace(/#\S+/g, '').trim();
    const found = parseRecipeText(caption.replace(/\s{2,}/g, '\n').replace(/([.!])\s+(?=\d)/g, '$1\n'), {
      url, image: info.thumbnail_url, fallbackStep: `Follow along with the video for the method: ${url}`,
    });
    if (!found) throw new Error("That TikTok's caption doesn't include the recipe. If it's shown in the video, you can type it into \"Paste text\".");
    return found;
  }
  const page = await getPage(url);
  const found = parseRecipePage(page.text, page.url);
  if (!found) throw new Error("Couldn't find a recipe on that page. It works with most recipe blogs, which include the recipe in a format apps can read. You can also copy the recipe and use \"Paste text\".");
  return found;
}

export default function ImportScreen() {
  const params = useLocalSearchParams<{ url?: string; auto?: string }>();
  const c = useTheme();
  const { update } = useApp();
  const [url, setUrl] = useState(params.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<Imported | null>(null);
  const [mode, setMode] = useState<'link' | 'text'>('link');
  const [pasted, setPasted] = useState('');
  const readText = () => {
    setError('');
    const r = parseRecipeText(pasted);
    if (r) setFound(r);
    else {
      setFound(null);
      setError('Couldn\'t find a recipe in that text. It needs at least three ingredients (one per line) and the steps, ideally under "Ingredients" and "Instructions" headings.');
    }
  };

  const go = async (from = url) => {
    const link = from.trim().match(/https?:\/\/\S+/)?.[0] ?? (url.trim().includes('.') ? `https://${url.trim()}` : '');
    setError('');
    setFound(null);
    const why = link ? unsupportedReason(link) : 'Paste a link that starts with https://';
    if (from !== url) setUrl(link || from);
    if (why) return setError(why);
    setBusy(true);
    try {
      setFound(await fetchRecipe(link));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!found) return;
    update((s) => ({ custom: [...s.custom, { ...found, addedAt: Date.now() }], saved: [...s.saved, found.dish.id] }));
    router.replace({ pathname: '/recipe/[id]', params: { id: found.dish.id } });
  };

  // Shared from another app (Chrome's Share → ReadyMade): read the page straight away.
  const sharedUrl = useRef('');
  useEffect(() => {
    if (params.auto === '1' && params.url && sharedUrl.current !== params.url) {
      sharedUrl.current = params.url;
      go(params.url);
    }
  }, [params.auto, params.url]); // eslint-disable-line react-hooks/exhaustive-deps

  const host = found?.dish.source ? found.dish.source.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : '';

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} />
          <Text style={{ flex: 1, fontFamily: F.display, fontSize: 28, lineHeight: 28, color: c.text }}>ADD FROM A LINK</Text>
        </View>

        <Segmented<'link' | 'text'> options={[{ id: 'link', label: 'Link' }, { id: 'text', label: 'Paste text' }]} value={mode} onChange={(m) => { setMode(m); setError(''); }} />
        <Card style={{ padding: 14, gap: 10 }}>
          {mode === 'link' ? (
            <>
            <Body style={{ fontSize: 14, color: c.muted }}>Paste a link to a recipe page or a YouTube or TikTok video, or in Chrome or YouTube tap Share and pick ReadyMade. ReadyMade reads the recipe and saves a clean copy you can plan, shop and price like any other.</Body>
            <View style={{ minHeight: 50, borderRadius: 12, backgroundColor: c.field, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name="link" size={18} color={c.muted} />
              <TextInput
                value={url}
                onChangeText={setUrl}
                onSubmitEditing={() => go()}
                placeholder="https://"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                accessibilityLabel="Recipe link"
                style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: c.text, paddingVertical: 10 }}
              />
            </View>
            <Button label={busy ? 'Reading the page…' : 'Get recipe'} icon="download" onPress={() => go()} disabled={busy || !url.trim()} />
            </>
          ) : (
            <>
              <Body style={{ fontSize: 14, color: c.muted }}>Paste a recipe from anywhere: an Instagram caption, a note, a message. Ingredients one per line, then the steps.</Body>
              <TextInput
                value={pasted}
                onChangeText={setPasted}
                multiline
                placeholder={'Garlic noodles\n\nIngredients\n200 g spaghetti\n3 tbsp butter\n4 cloves garlic\n\nInstructions\n1. Boil the pasta…'}
                placeholderTextColor={c.muted}
                accessibilityLabel="Recipe text"
                style={{ minHeight: 180, maxHeight: 320, borderRadius: 12, backgroundColor: c.field, borderWidth: 1, borderColor: c.line, padding: 12, fontFamily: F.body, fontSize: 15, lineHeight: 21, color: c.text, textAlignVertical: 'top' }}
              />
              <Button label="Read recipe" icon="file-text" onPress={readText} disabled={pasted.trim().length < 20} />
            </>
          )}
          {busy ? <ActivityIndicator color={c.link} /> : null}
          {error ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Feather name="alert-circle" size={16} color={c.danger} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontFamily: F.body, fontSize: 14, lineHeight: 20, color: c.body }}>{error}</Text>
            </View>
          ) : null}
        </Card>

        {found ? (
          <Card style={{ overflow: 'hidden' }}>
            {found.dish.image ? <Image source={{ uri: found.dish.image }} style={{ height: 190, backgroundColor: c.field }} resizeMode="cover" /> : null}
            <View style={{ padding: 14, gap: 8 }}>
              <Label style={{ fontSize: 12 }}>{host ? `From ${host}` : 'From your text'}</Label>
              <Text style={{ fontFamily: F.display, fontSize: 26, lineHeight: 27, color: c.text }}>{found.dish.name.toUpperCase()}</Text>
              <Body style={{ fontSize: 14, color: c.muted }}>
                Serves {found.recipe.serves} · {minutesLabel(found.dish.minutes)} · {found.recipe.ingredients.length} ingredients · {found.recipe.steps.length} steps
              </Body>
              <View style={{ gap: 2 }}>
                {found.recipe.ingredients.slice(0, 6).map((i) => (
                  <Text key={i.key} numberOfLines={1} style={{ fontFamily: F.body, fontSize: 13, color: c.body }}>• {i.name}</Text>
                ))}
                {found.recipe.ingredients.length > 6 ? <Text style={{ fontFamily: F.body, fontSize: 13, color: c.muted }}>and {found.recipe.ingredients.length - 6} more</Text> : null}
              </View>
              <Button label="Save to my recipes" icon="check" onPress={save} />
            </View>
          </Card>
        ) : null}

        <View style={{ gap: 6, padding: 4 }}>
          <Label style={{ fontSize: 12 }}>Works with</Label>
          <Body style={{ fontSize: 13, color: c.muted }}>
            Most recipe blogs and recipe sites. YouTube and TikTok, when the recipe is in the description or caption, or linked from it. For Instagram, copy the caption into Paste text. For Pinterest, tap through to the recipe site first.
          </Body>
        </View>
        <View style={{ height: 1, borderRadius: R.tag }} />
      </ScrollView>
    </Screen>
  );
}
