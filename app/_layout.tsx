import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { registerForPushNotifications } from '@/lib/notifications';
import { Platform } from 'react-native';
import { widgetTaskHandler } from '../widget-task-handler';

if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler);
}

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
      gcTime: 1000 * 60 * 60 * 24, // 24 hours — keep cache on disk for a day
      retry: 2,
    },
  },
});

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'sift-query-cache',
  throttleTime: 1000, // batch writes, at most once per second
});

function navigateToFind(findId: string) {
  router.push(`/find/${findId}` as any);
}

function handleNotificationTap(data: Record<string, unknown> | undefined) {
  const type = data?.type as string | undefined;
  console.log('[PUSH] Notification tapped:', type, data);

  if ((type === 'daily_find' || type === 'find_shared') && typeof data?.find_id === 'string') {
    navigateToFind(data.find_id);
  } else if (type === 'find_shared') {
    // No find_id (e.g. multiple shared) — go to You tab with Shared toggle active
    router.push('/(tabs)/?tab=shared' as any);
  } else if (type === 'friend_chat_reply' || type === 'group_chat_reply') {
    if (typeof data?.find_id === 'string') {
      navigateToFind(data.find_id);
    } else {
      router.push('/(tabs)/' as any);
    }
  } else if (type === 'friend_request' || type === 'friend_accepted' || type === 'new_friend') {
    router.push('/(tabs)/profile' as any);
  }
}

function usePushNotifications() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const queryClient = useQueryClient();
  const coldStartHandled = useRef(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      registerForPushNotifications(user.id);
    }
  }, [isLoading, isAuthenticated, user]);

  // Handle cold-start: app was killed and user tapped a notification to open it
  useEffect(() => {
    if (!isAuthenticated || isLoading || coldStartHandled.current) return;
    coldStartHandled.current = true;

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      handleNotificationTap(data);
    });
  }, [isAuthenticated, isLoading]);

  // Listen for incoming notifications and refresh relevant data
  useEffect(() => {
    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      const type = data?.type as string | undefined;
      console.log('[PUSH] Notification received:', type);

      if (type === 'find_shared') {
        queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
        queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] });
      } else if (type === 'friend_request') {
        queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });
      } else if (type === 'friend_accepted' || type === 'new_friend') {
        queryClient.invalidateQueries({ queryKey: ['friends'] });
      } else if (type === 'friend_chat_reply' || type === 'group_chat_reply') {
        queryClient.invalidateQueries({ queryKey: ['personal-messages'] });
        queryClient.invalidateQueries({ queryKey: ['group-messages'] });
      }
    });

    // Handle taps when app is foregrounded or backgrounded
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      handleNotificationTap(data);
    });

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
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
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: asyncStoragePersister, maxAge: 1000 * 60 * 60 * 24, buster: 'v1' }}
      >
        <AuthProvider>
          <RootLayoutNav />
        </AuthProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
