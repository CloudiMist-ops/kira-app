import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Card wallpapers and the profile photo. They stay on this phone and are never uploaded. */
const key = (name: string) => `picture:${name}`;
/** iOS moves the app's folder on every update, so only the file name is remembered. */
const locate = (stored: string) => (Platform.OS === 'web' ? stored : new File(Paths.document, stored).uri);

export function usePicture(name: string) {
  return useQuery({ queryKey: ['picture', name], staleTime: Infinity, queryFn: async () => { const v = await AsyncStorage.getItem(key(name)); return v ? locate(v) : null; } }).data ?? null;
}

export async function pickPicture(aspect: [number, number]) {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect });
  const photo = result.canceled ? null : result.assets[0];
  return photo ? keepable(photo.uri, photo.width) : null;
}

/** A browser's picked file address dies on reload, so the picture itself is kept, made small. */
export async function keepable(uri: string, width: number) {
  if (Platform.OS !== 'web') return uri;
  const context = ImageManipulator.manipulate(uri);
  if (width > 900) context.resize({ width: 900 });
  const small = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return `data:image/jpeg;base64,${(small.base64 ?? '').replace(/^data:[^,]*,/, '')}`;
}

export function useSetPicture() {
  const client = useQueryClient();
  return async (name: string, picked: string | null) => {
    const old = await AsyncStorage.getItem(key(name));
    if (picked === null) await AsyncStorage.removeItem(key(name));
    else if (Platform.OS === 'web') await AsyncStorage.setItem(key(name), picked);
    else {
      const file = `picture-${name}-${Date.now()}.jpg`;
      await new File(picked).copy(new File(Paths.document, file));
      await AsyncStorage.setItem(key(name), file);
    }
    if (old && Platform.OS !== 'web') { const file = new File(Paths.document, old); if (file.exists) file.delete(); }
    await client.invalidateQueries({ queryKey: ['picture', name] });
  };
}
