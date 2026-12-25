import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { saveFile } from './files';

/** Hands a file to the share sheet and leaves no copy behind. */
export async function shareText(name: string, text: string, mimeType: string, UTI: string) {
  if (Platform.OS === 'web') return saveFile(name, text, mimeType);
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  try {
    await file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType, UTI });
  } finally { if (file.exists) file.delete(); }
}
