import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';

export default function OnboardingScreen() {
  const { user, updateProfile } = useAuth();
  const [username, setUsername] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateUsername = (value: string) => {
    if (value.length < 3) return 'Username must be at least 3 characters';
    if (value.length > 30) return 'Username must be 30 characters or less';
    if (!/^[a-zA-Z0-9_]+$/.test(value)) return 'Only letters, numbers, and underscores';
    return null;
  };

  const checkAvailability = async (value: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', value.toLowerCase())
      .maybeSingle();
    return !data;
  };

  const handleSubmit = async () => {
    const validationError = validateUsername(username);
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsChecking(true);
    setError(null);

    try {
      const available = await checkAvailability(username);
      if (!available) {
        setError('Username is already taken');
        setIsChecking(false);
        return;
      }

      setIsChecking(false);
      setIsSaving(true);

      await updateProfile({ username: username.toLowerCase() });
      router.replace('/(tabs)');
    } catch (err) {
      setError('Something went wrong. Please try again.');
    } finally {
      setIsChecking(false);
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.content}>
        <Text style={styles.title}>Choose your username</Text>
        <Text style={styles.subtitle}>
          This is how others will find you on sift
        </Text>

        <View style={styles.inputWrapper}>
          <Text style={styles.atSign}>@</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={(text) => {
              setUsername(text);
              setError(null);
            }}
            placeholder="username"
            placeholderTextColor={palette.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            maxLength={30}
          />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[
            styles.button,
            (!username || isChecking || isSaving) && styles.buttonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!username || isChecking || isSaving}
        >
          <Text style={styles.buttonText}>
            {isChecking ? 'Checking...' : isSaving ? 'Saving...' : 'Continue'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bgPrimary,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: palette.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: palette.textSecondary,
    marginBottom: 32,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.bgSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  atSign: {
    fontSize: 18,
    color: palette.textTertiary,
    marginRight: 4,
  },
  input: {
    flex: 1,
    height: 52,
    fontSize: 18,
    color: palette.textPrimary,
  },
  error: {
    fontSize: 14,
    color: palette.error,
    marginBottom: 12,
  },
  button: {
    height: 52,
    borderRadius: 12,
    backgroundColor: palette.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.white,
  },
});
