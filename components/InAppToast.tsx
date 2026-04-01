import { palette } from '@/constants/Colors';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInUp, SlideOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface ToastConfig {
  title: string;
  message?: string;
  icon?: string;
  onPress?: () => void;
  duration?: number;
}

interface InAppToastProps {
  config: ToastConfig | null;
  onDismiss: () => void;
}

export function InAppToast({ config, onDismiss }: InAppToastProps) {
  const insets = useSafeAreaInsets();

  if (!config) return null;

  return (
    <Animated.View
      entering={SlideInUp.duration(300)}
      exiting={SlideOutUp.duration(200)}
      style={[styles.container, { top: insets.top + 8 }]}
      pointerEvents="box-none"
    >
      <Pressable
        style={styles.toast}
        onPress={() => {
          config.onPress?.();
          onDismiss();
        }}
      >
        {config.icon ? <Text style={styles.icon}>{config.icon}</Text> : null}
        <View style={styles.textContainer}>
          <Text style={styles.title} numberOfLines={1}>{config.title}</Text>
          {config.message ? (
            <Text style={styles.message} numberOfLines={2}>{config.message}</Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function useInAppToast() {
  const [current, setCurrent] = useState<ToastConfig | null>(null);
  const queueRef = useRef<ToastConfig[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNext = useCallback(() => {
    if (queueRef.current.length === 0) {
      setCurrent(null);
      return;
    }
    const next = queueRef.current.shift()!;
    setCurrent(next);
    timerRef.current = setTimeout(() => {
      setCurrent(null);
      setTimeout(showNext, 300);
    }, next.duration ?? 4000);
  }, []);

  const show = useCallback((config: ToastConfig) => {
    if (current) {
      queueRef.current.push(config);
    } else {
      setCurrent(config);
      timerRef.current = setTimeout(() => {
        setCurrent(null);
        setTimeout(showNext, 300);
      }, config.duration ?? 4000);
    }
  }, [current, showNext]);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCurrent(null);
    setTimeout(showNext, 300);
  }, [showNext]);

  return { current, show, dismiss };
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.bgPrimary,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 0.5,
    borderColor: palette.border,
    width: '100%',
  },
  icon: {
    fontSize: 24,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.textPrimary,
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
});
