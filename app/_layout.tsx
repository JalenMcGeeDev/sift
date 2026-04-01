import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { registerForPushNotifications } from '@/lib/notifications';

export {
    ErrorBoundary
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 2,
    },
  },
});

function usePushNotifications() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      registerForPushNotifications(user.id);
    }
  }, [isLoading, isAuthenticated, user]);

  // Listen for incoming notifications and refresh relevant data
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      const type = data?.type as string | undefined;
      console.log('[PUSH] Notification received:', type);

      if (type === 'find_shared') {
        // Refresh shared finds — the timestamp-based unseen check will show the dot
        queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
        queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
      } else if (type === 'friend_request') {
        queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });
      } else if (type === 'friend_accepted' || type === 'new_friend') {
        queryClient.invalidateQueries({ queryKey: ['friends'] });
      }
    });

    return () => subscription.remove();
  }, [queryClient]);
}

function useProtectedRoute() {
  const { isAuthenticated, isLoading, needsOnboarding } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    console.log('[ROUTE] useProtectedRoute:', { isLoading, isAuthenticated, needsOnboarding, segments: segments.join('/') });
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      console.log('[ROUTE] -> Redirecting to LOGIN');
      router.replace('/(auth)/login');
    } else if (isAuthenticated && needsOnboarding) {
      console.log('[ROUTE] -> Redirecting to ONBOARDING');
      router.replace('/(auth)/onboarding');
    } else if (isAuthenticated && !needsOnboarding && inAuthGroup) {
      console.log('[ROUTE] -> Redirecting to TABS');
      router.replace('/(tabs)');
    } else {
      console.log('[ROUTE] -> No redirect needed');
    }
  }, [isAuthenticated, isLoading, needsOnboarding, segments]);
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  useProtectedRoute();
  usePushNotifications();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="find/[id]" options={{ presentation: 'card', headerShown: true }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RootLayoutNav />
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
