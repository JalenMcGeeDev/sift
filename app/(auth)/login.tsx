import { AppAlert, useAppAlert } from '@/components/AppAlert';
import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

export default function LoginScreen() {
  const { signInWithPhone, verifyOtp } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const otpRef = useRef<TextInput>(null);
  const alert = useAppAlert();

  const formattedPhone = phone.startsWith('+') ? phone : `+1${phone.replace(/\D/g, '')}`;

  const handleSendCode = async () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      alert.show({ title: 'Invalid number', message: 'Please enter a valid phone number.' });
      return;
    }
    setLoading(true);
    try {
      await signInWithPhone(formattedPhone);
      setStep('otp');
      setTimeout(() => otpRef.current?.focus(), 300);
    } catch (err: any) {
      alert.show({ title: 'Error', message: err.message ?? 'Could not send verification code.' });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (code.length < 6) return;
    setLoading(true);
    try {
      await verifyOtp(formattedPhone, code);
    } catch (err: any) {
      alert.show({ title: 'Invalid code', message: err.message ?? 'Please check the code and try again.' });
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.hero}>
        <Text style={styles.logo}>find</Text>
        <Text style={styles.tagline}>
          One piece of content.{'\n'}Three strangers.{'\n'}A real conversation.
        </Text>
      </View>

      {step === 'phone' ? (
        <View style={styles.form}>
          <Text style={styles.label}>Enter your phone number</Text>
          <View style={styles.phoneRow}>
            <Text style={styles.countryCode}>+1</Text>
            <TextInput
              style={styles.phoneInput}
              value={phone}
              onChangeText={setPhone}
              placeholder="(555) 123-4567"
              placeholderTextColor={palette.textTertiary}
              keyboardType="phone-pad"
              autoFocus
              maxLength={14}
            />
          </View>
          <Pressable
            style={[styles.button, (!phone.replace(/\D/g, '').length || loading) && styles.buttonDisabled]}
            onPress={handleSendCode}
            disabled={!phone.replace(/\D/g, '').length || loading}
          >
            {loading ? (
              <ActivityIndicator color={palette.white} />
            ) : (
              <Text style={styles.buttonText}>Send verification code</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.form}>
          <Text style={styles.label}>Enter the 6-digit code</Text>
          <Text style={styles.sublabel}>Sent to {formattedPhone}</Text>
          <TextInput
            ref={otpRef}
            style={styles.otpInput}
            value={code}
            onChangeText={setCode}
            placeholder="000000"
            placeholderTextColor={palette.textTertiary}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
          />
          <Pressable
            style={[styles.button, (code.length < 6 || loading) && styles.buttonDisabled]}
            onPress={handleVerify}
            disabled={code.length < 6 || loading}
          >
            {loading ? (
              <ActivityIndicator color={palette.white} />
            ) : (
              <Text style={styles.buttonText}>Verify</Text>
            )}
          </Pressable>
          <Pressable
            style={styles.resendButton}
            onPress={() => { setCode(''); setStep('phone'); }}
          >
            <Text style={styles.resendText}>Use a different number</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.terms}>
        Invite only. By continuing, you agree to our{'\n'}Terms of Service and Privacy Policy.
      </Text>

      <AppAlert {...alert.props} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 56,
  },
  logo: {
    fontSize: 36,
    fontWeight: '600',
    color: palette.textPrimary,
    letterSpacing: -1,
    marginBottom: 20,
  },
  tagline: {
    fontSize: 20,
    fontWeight: '400',
    color: palette.textSecondary,
    textAlign: 'center',
    lineHeight: 30,
  },
  form: {
    width: '100%',
    marginBottom: 40,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: palette.textPrimary,
    marginBottom: 12,
  },
  sublabel: {
    fontSize: 14,
    color: palette.textSecondary,
    marginBottom: 16,
    marginTop: -4,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  countryCode: {
    fontSize: 17,
    fontWeight: '500',
    color: palette.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: palette.bgSecondary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  phoneInput: {
    flex: 1,
    height: 52,
    backgroundColor: palette.bgSecondary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    fontSize: 17,
    color: palette.textPrimary,
  },
  otpInput: {
    height: 56,
    backgroundColor: palette.bgSecondary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    fontSize: 24,
    fontWeight: '600',
    color: palette.textPrimary,
    letterSpacing: 8,
    textAlign: 'center',
    marginBottom: 16,
  },
  button: {
    width: '100%',
    height: 52,
    borderRadius: 10,
    backgroundColor: palette.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '500',
    color: palette.white,
  },
  resendButton: {
    alignSelf: 'center',
    marginTop: 16,
    padding: 8,
  },
  resendText: {
    fontSize: 14,
    color: palette.accent,
    fontWeight: '500',
  },
  terms: {
    fontSize: 13,
    color: palette.textTertiary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
