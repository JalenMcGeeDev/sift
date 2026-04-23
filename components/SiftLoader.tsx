import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Branded loading animation — three dots that cascade
 * down like content being "sifted", with a subtle fade and scale.
 */
export default function SiftLoader({ message }: { message?: string }) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];

  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animate = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 500,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 500,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(600 - delay),
        ]),
      );

    const a1 = animate(dot1, 0);
    const a2 = animate(dot2, 200);
    const a3 = animate(dot3, 400);
    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  const makeDotStyle = (anim: Animated.Value) => ({
    opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
    transform: [
      { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [6, -6] }) },
      { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.15] }) },
    ],
  });

  return (
    <View style={[styles.wrapper, { backgroundColor: colors.bgPrimary }]}>  
      <View style={styles.dotsRow}>
        <Animated.View style={[styles.dot, { backgroundColor: palette.accent }, makeDotStyle(dot1)]} />
        <Animated.View style={[styles.dot, { backgroundColor: palette.accentLight }, makeDotStyle(dot2)]} />
        <Animated.View style={[styles.dot, { backgroundColor: palette.accentDim }, makeDotStyle(dot3)]} />
      </View>
      {message ? (
        <Animated.Text style={[styles.message, { color: colors.textTertiary }]}>
          {message}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  message: {
    marginTop: 20,
    fontSize: 14,
    letterSpacing: 0.3,
  },
});
