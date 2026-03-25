import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export default function LoginScreen() {
  const { signInWithGoogle, signInWithApple, signInWithGithub } = useAuth();
  const [loading, setLoading] = useState<string | null>(null);

  const handlePress = async (provider: string, fn: () => Promise<void>) => {
    setLoading(provider);
    try {
      await fn();
    } catch (err) {
      console.error(`${provider} sign-in error:`, err);
    } finally {
      setLoading(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.logo}>sift</Text>
        <Text style={styles.tagline}>
          Your visual knowledge{'\n'}curation engine
        </Text>
        <Text style={styles.description}>
          Pick topics, discover content daily, and build{'\n'}a living map of everything worth knowing.
        </Text>
      </View>

      <View style={styles.buttons}>
        <Pressable
          style={[styles.button, styles.googleButton]}
          onPress={() => handlePress('google', signInWithGoogle)}
          disabled={!!loading}
        >
          {loading === 'google' ? (
            <ActivityIndicator color={palette.bgPrimary} />
          ) : (
            <Text style={styles.buttonText}>Continue with Google</Text>
          )}
        </Pressable>

        {Platform.OS === 'ios' && (
          <Pressable
            style={[styles.button, styles.appleButton]}
            onPress={() => handlePress('apple', signInWithApple)}
            disabled={!!loading}
          >
            {loading === 'apple' ? (
              <ActivityIndicator color={palette.black} />
            ) : (
              <Text style={[styles.buttonText, styles.appleButtonText]}>
                Continue with Apple
              </Text>
            )}
          </Pressable>
        )}

        <Pressable
          style={[styles.button, styles.githubButton]}
          onPress={() => handlePress('github', signInWithGithub)}
          disabled={!!loading}
        >
          {loading === 'github' ? (
            <ActivityIndicator color={palette.white} />
          ) : (
            <Text style={[styles.buttonText, styles.githubButtonText]}>Continue with GitHub</Text>
          )}
        </Pressable>
      </View>

      <Text style={styles.terms}>
        By continuing, you agree to our Terms of Service and Privacy Policy
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logo: {
    fontSize: 56,
    fontWeight: '700',
    color: palette.accentLight,
    letterSpacing: -2,
    marginBottom: 16,
  },
  tagline: {
    fontSize: 24,
    fontWeight: '600',
    color: palette.textPrimary,
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: palette.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  buttons: {
    width: '100%',
    gap: 12,
    marginBottom: 32,
  },
  button: {
    width: '100%',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleButton: {
    backgroundColor: palette.white,
  },
  appleButton: {
    backgroundColor: palette.white,
  },
  githubButton: {
    backgroundColor: '#24292e',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.bgPrimary,
  },
  appleButtonText: {
    color: palette.black,
  },
  githubButtonText: {
    color: palette.white,
  },
  terms: {
    fontSize: 12,
    color: palette.textTertiary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
