// Backup and restore: everything the app remembers, as one JSON file the user keeps
// wherever they like (Google Drive, email, Files). Nothing is uploaded by the app itself.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { makeBackup, readBackup, type Backup } from './backupFormat';
import type { AppState } from './store';

export type { Backup };

/** Writes the backup file and opens the share sheet to save or send it. */
export async function shareBackup(state: AppState) {
  const day = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `mise-backup-${day}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(makeBackup(state));
  if (!(await Sharing.isAvailableAsync())) throw new Error("This phone can't share files.");
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your ReadyMade backup' });
}

/** Null if the user backed out of the picker. */
export async function pickBackup(): Promise<Backup | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  return readBackup(await new File(res.assets[0].uri).text());
}
