import { useQueryClient } from '@tanstack/react-query';
import { Tabs, router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import React, { useCallback } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { InAppToast, useInAppToast } from '@/components/InAppToast';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useFindSharedRealtime } from '@/lib/hooks/useFindSharedRealtime';
import { useFriendshipRealtime } from '@/lib/queries/friends';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const toast = useInAppToast();
  const queryClient = useQueryClient();

  const onFriendRequest = useCallback((friendName: string) => {
    toast.show({
      title: 'Friend Request 👋',
      message: `${friendName} wants to be friends!`,
      icon: '👋',
      onPress: () => router.push('/(tabs)/profile'),
    });
  }, [toast.show]);

  const onNewFriend = useCallback((friendName: string) => {
    toast.show({
      title: 'New Friend 🎉',
      message: `${friendName} is now your friend on Finds!`,
      icon: '🎉',
    });
  }, [toast.show]);

  const onFindShared = useCallback((sharerName: string, findTitle: string, findId: string) => {
    toast.show({
      title: `${sharerName} shared a find`,
      message: findTitle,
      icon: '📖',
      onPress: () => router.push(`/find/${findId}`),
    });
  }, [toast.show]);

  useFriendshipRealtime({ onNewFriend, onFriendRequest });
  useFindSharedRealtime(onFindShared);

  return (
    <>
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          backgroundColor: colors.bgPrimary,
          borderTopColor: colors.border,
          borderTopWidth: 0.5,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
        headerStyle: {
          backgroundColor: colors.bgPrimary,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 0.5,
          borderBottomColor: colors.border,
        },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontWeight: '600',
          fontSize: 17,
        },
        headerTitle: '',
        headerLeft: () => (
          <Pressable
            onPress={() => {
              router.navigate('/(tabs)');
              queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] });
              queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
              queryClient.invalidateQueries({ queryKey: ['past-personal-sessions'] });
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View style={logoStyles.container}>
              <Image source={require('@/assets/images/logo.png')} style={logoStyles.icon} />
              <Text style={[logoStyles.text, { color: colors.textPrimary }]}>Finds</Text>
            </View>
          </Pressable>
        ),
        headerShown: useClientOnlyValue(false, true),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'You',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'person.2',
                android: 'group',
                web: 'group',
              }}
              tintColor={color}
              size={22}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Groups',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'globe',
                android: 'public',
                web: 'public',
              }}
              tintColor={color}
              size={22}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'person.circle',
                android: 'account_circle',
                web: 'account_circle',
              }}
              tintColor={color}
              size={22}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          href: null,
        }}
      />
    </Tabs>
    <InAppToast config={toast.current} onDismiss={toast.dismiss} />
    </>
  );
}

const logoStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    gap: 10,
  },
  icon: {
    width: 26,
    height: 26,
    borderRadius: 6,
  },
  text: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
});
