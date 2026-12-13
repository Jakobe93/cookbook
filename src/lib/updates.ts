import * as Application from 'expo-application';
import Constants from 'expo-constants';

// Checks the public releases repo for a newer APK. The app never holds a token:
// the code repo stays private and GitHub Actions posts each build to
// github.com/<updatesRepo>/releases, which anyone can read.

export type UpdateResult =
  | { status: 'current'; build: number }
  | { status: 'available'; build: number; latest: number; title: string; notes: string; url: string }
  | { status: 'error'; build: number; message: string };

const repo: string = Constants.expoConfig?.extra?.updatesRepo ?? 'Jakobe93/cookbook-releases';

export function currentBuild(): number {
  return Number(Application.nativeBuildVersion ?? Constants.expoConfig?.extra?.buildNumber ?? 0);
}

export function currentVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';
}

type Release = {
  tag_name?: string;
  name?: string;
  body?: string;
  assets?: { name?: string; browser_download_url?: string }[];
};

export async function checkForUpdate(): Promise<UpdateResult> {
  const build = currentBuild();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.status === 404) return { status: 'error', build, message: 'No builds have been published yet.' };
    if (!res.ok) return { status: 'error', build, message: `The update server answered ${res.status}. Try again later.` };
    const rel = (await res.json()) as Release;
    const latest = Number(/b(\d+)/.exec(rel.tag_name ?? '')?.[1] ?? 0);
    const apk = rel.assets?.find((a) => a.name?.endsWith('.apk'))?.browser_download_url ?? '';
    // Only ever hand the phone a download from our own releases repo.
    const safe = apk.startsWith(`https://github.com/${repo}/releases/download/`);
    if (!latest || !safe) return { status: 'error', build, message: 'The latest release has no app file attached.' };
    if (latest <= build) return { status: 'current', build };
    return {
      status: 'available',
      build,
      latest,
      title: rel.name ?? `Build ${latest}`,
      notes: (rel.body ?? '').slice(0, 600),
      url: apk,
    };
  } catch {
    return { status: 'error', build, message: "Couldn't reach the update server. Check your connection." };
  }
}
