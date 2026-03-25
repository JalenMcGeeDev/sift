import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    return SecureStore.deleteItemAsync(key);
  },
};

// Use localStorage on web, SecureStore on native
const storage = Platform.OS === 'web'
  ? undefined // supabase-js uses localStorage by default on web
  : ExpoSecureStoreAdapter;

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || 'https://donwwujbyxzpcjnhwugn.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const hasSupabaseConfig = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl !== 'https://your-project.supabase.co'
);

if (!hasSupabaseConfig) {
  console.warn(
    '[supabase] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Running in demo-safe mode.'
  );
}

const clientUrl = hasSupabaseConfig ? supabaseUrl : 'https://demo.supabase.co';
const clientAnonKey = hasSupabaseConfig ? supabaseAnonKey : 'demo-anon-key';

const supabaseOptions = {
  auth: {
    storage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
};

export const supabase = (() => {
  try {
    return createClient(clientUrl, clientAnonKey, supabaseOptions);
  } catch (error) {
    console.warn('[supabase] Falling back to demo-safe client after init error.', error);
    return createClient('https://demo.supabase.co', 'demo-anon-key', supabaseOptions);
  }
})();
