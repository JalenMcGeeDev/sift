import { supabase } from '@/lib/supabase';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

// ── Default Avatars ─────────────────────────────────────────
// Emoji-based defaults: mix of animals, abstract shapes, and faces

export interface DefaultAvatar {
  id: string;
  emoji: string;
  bg: string;
  label: string;
}

export const DEFAULT_AVATARS: DefaultAvatar[] = [
  // Animals
  { id: 'fox',       emoji: '🦊', bg: '#F4845F', label: 'Fox' },
  { id: 'owl',       emoji: '🦉', bg: '#8D6E63', label: 'Owl' },
  { id: 'bear',      emoji: '🐻', bg: '#A1887F', label: 'Bear' },
  { id: 'cat',       emoji: '🐱', bg: '#90A4AE', label: 'Cat' },
  // Abstract / nature
  { id: 'crystal',   emoji: '💎', bg: '#7E57C2', label: 'Crystal' },
  { id: 'sunset',    emoji: '🌅', bg: '#FF7043', label: 'Sunset' },
  { id: 'wave',      emoji: '🌊', bg: '#42A5F5', label: 'Wave' },
  { id: 'leaf',      emoji: '🌿', bg: '#66BB6A', label: 'Leaf' },
  // Faces
  { id: 'smile',     emoji: '😊', bg: '#FFB74D', label: 'Smile' },
  { id: 'cool',      emoji: '😎', bg: '#5C6BC0', label: 'Cool' },
  { id: 'spark',     emoji: '✨', bg: '#AB47BC', label: 'Spark' },
  { id: 'fire',      emoji: '🔥', bg: '#EF5350', label: 'Fire' },
];

const DEFAULT_PREFIX = 'default:';

// ── Helpers ─────────────────────────────────────────────────

/** Check if an avatar_url is a bundled default */
export function isDefaultAvatar(avatarUrl: string | null | undefined): boolean {
  return !!avatarUrl?.startsWith(DEFAULT_PREFIX);
}

/** Get the default avatar object for a default: prefixed URL */
export function getDefaultAvatarById(avatarUrl: string): DefaultAvatar | undefined {
  if (!avatarUrl.startsWith(DEFAULT_PREFIX)) return undefined;
  const id = avatarUrl.slice(DEFAULT_PREFIX.length);
  return DEFAULT_AVATARS.find((a) => a.id === id);
}

/** Build a default avatar URL string from an avatar id */
export function makeDefaultAvatarUrl(id: string): string {
  return `${DEFAULT_PREFIX}${id}`;
}

/**
 * Resolve an avatar_url into display props:
 * - For defaults: { type: 'default', avatar: DefaultAvatar }
 * - For remote URLs: { type: 'remote', uri: string }
 * - For null/empty: { type: 'none' }
 */
export function resolveAvatar(avatarUrl: string | null | undefined):
  | { type: 'default'; avatar: DefaultAvatar }
  | { type: 'remote'; uri: string }
  | { type: 'none' } {
  if (!avatarUrl) return { type: 'none' };
  if (avatarUrl.startsWith(DEFAULT_PREFIX)) {
    const avatar = getDefaultAvatarById(avatarUrl);
    return avatar ? { type: 'default', avatar } : { type: 'none' };
  }
  return { type: 'remote', uri: avatarUrl };
}

// ── Image Picker ────────────────────────────────────────────

export async function pickImageFromLibrary(): Promise<string | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
  });

  if (result.canceled || !result.assets[0]) return null;
  return result.assets[0].uri;
}

export async function pickImageFromCamera(): Promise<string | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') return null;

  const result = await ImagePicker.launchCameraAsync({
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
  });

  if (result.canceled || !result.assets[0]) return null;
  return result.assets[0].uri;
}

// ── Upload ──────────────────────────────────────────────────

export async function uploadAvatar(userId: string, localUri: string): Promise<string> {
  const ext = localUri.split('.').pop()?.toLowerCase() ?? 'jpg';
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';
  const fileName = `${userId}/${Date.now()}.${ext}`;

  // Read the file as base64
  const base64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: 'base64',
  });
  const arrayBuffer = decode(base64);

  const { error } = await supabase.storage
    .from('avatars')
    .upload(fileName, arrayBuffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) throw error;

  const { data: urlData } = supabase.storage
    .from('avatars')
    .getPublicUrl(fileName);

  return urlData.publicUrl;
}
