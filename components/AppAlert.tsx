import { palette } from '@/constants/Colors';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

export interface AppAlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface AppAlertProps {
  visible: boolean;
  title: string;
  message?: string;
  buttons?: AppAlertButton[];
  onDismiss?: () => void;
}

export function AppAlert({ visible, title, message, buttons, onDismiss }: AppAlertProps) {
  const resolvedButtons = buttons ?? [{ text: 'OK', style: 'default', onPress: onDismiss }];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.buttonRow}>
            {resolvedButtons.map((btn, i) => {
              const isDestructive = btn.style === 'destructive';
              const isCancel = btn.style === 'cancel';
              return (
                <Pressable
                  key={i}
                  style={[
                    styles.button,
                    isDestructive && styles.destructiveButton,
                    isCancel && styles.cancelButton,
                    !isDestructive && !isCancel && styles.defaultButton,
                    resolvedButtons.length === 1 && styles.singleButton,
                  ]}
                  onPress={btn.onPress ?? onDismiss}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      isDestructive && styles.destructiveText,
                      isCancel && styles.cancelText,
                      !isDestructive && !isCancel && styles.defaultText,
                    ]}
                  >
                    {btn.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Hook-friendly alert state manager.
 * Usage:
 *   const alert = useAppAlert();
 *   alert.show({ title: '...', message: '...' });
 *   <AppAlert {...alert.props} />
 */
import { useCallback, useState } from 'react';

interface AlertConfig {
  title: string;
  message?: string;
  buttons?: AppAlertButton[];
}

export function useAppAlert() {
  const [config, setConfig] = useState<AlertConfig | null>(null);

  const show = useCallback((cfg: AlertConfig) => setConfig(cfg), []);
  const dismiss = useCallback(() => setConfig(null), []);

  const props: AppAlertProps = {
    visible: !!config,
    title: config?.title ?? '',
    message: config?.message,
    buttons: config?.buttons?.map((btn) => ({
      ...btn,
      onPress: () => {
        btn.onPress?.();
        dismiss();
      },
    })),
    onDismiss: dismiss,
  };

  return { show, dismiss, props };
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: palette.bgPrimary,
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: palette.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 15,
    color: palette.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  button: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  singleButton: {
    flex: 1,
  },
  defaultButton: {
    backgroundColor: palette.accent,
  },
  cancelButton: {
    backgroundColor: palette.bgSecondary,
    borderWidth: 1,
    borderColor: palette.border,
  },
  destructiveButton: {
    backgroundColor: palette.error,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  defaultText: {
    color: palette.white,
  },
  cancelText: {
    color: palette.textSecondary,
  },
  destructiveText: {
    color: palette.white,
  },
});
