import { DEMO_USER_ID, demoProfile, isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  needsOnboarding: boolean;
  isDemo: boolean;
  signInWithPhone: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, token: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: Partial<Profile>) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const demo = isDemoMode();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(demo ? demoProfile : null);
  const [isLoading, setIsLoading] = useState(!demo);
  const onboardingCompleteRef = useRef(false);

  useEffect(() => {
    if (demo) return;

    console.log('[AUTH] Init: fetching session...');
    supabase.auth.getSession().then(({ data: { session } }) => {
      console.log('[AUTH] getSession result:', !!session, session?.user?.id);
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        console.log('[AUTH] No session, setting isLoading=false');
        setIsLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        console.log('[AUTH] onAuthStateChange event:', _event, 'hasUser:', !!session?.user);
        setSession(session);
        if (session?.user) {
          // Do NOT await here — awaiting inside onAuthStateChange blocks the Supabase
          // SDK's internal lock and causes getSession() to deadlock.
          fetchProfile(session.user.id);
        } else {
          setProfile(null);
          onboardingCompleteRef.current = false;
          setIsLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [demo]);

  const fetchProfile = async (userId: string) => {
    console.log('[AUTH] fetchProfile called for:', userId, 'onboardingCompleteRef:', onboardingCompleteRef.current);

    // Ensure isLoading is true for the full duration of the fetch.
    // This prevents a window where isAuthenticated=true + profile=null (after
    // a SIGNED_OUT → SIGNED_IN transition) causes needsOnboarding=true and
    // the router incorrectly redirects a returning user to onboarding.
    setIsLoading(true);

    // Safety net: if the query hangs for any reason, don't leave the app stuck
    const timeout = setTimeout(() => {
      console.warn('[AUTH] fetchProfile timed out after 10s, forcing isLoading=false');
      setIsLoading(false);
    }, 10_000);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      console.log('[AUTH] fetchProfile result:', { data, error: error?.message, code: error?.code });

      if (error && error.code !== 'PGRST116') {
        console.error('[AUTH] Error fetching profile:', error);
      }
      if (data) {
        console.log('[AUTH] DB profile onboarding_completed:', data.onboarding_completed);
        if (onboardingCompleteRef.current) {
          console.log('[AUTH] Preserving local onboarding_completed=true');
          setProfile((prev) => prev ? { ...prev, ...data, onboarding_completed: true } : { ...data, onboarding_completed: true });
        } else {
          setProfile(data);
        }
        // For existing users who have completed onboarding, claim any pending invites.
        // Deferred with setTimeout so it doesn't block profile loading / app startup.
        if (data.onboarding_completed) {
          setTimeout(() => {
            supabase.rpc('claim_pending_invites').then(({ data: claimed, error: claimErr }) => {
              if (claimErr) {
                console.warn('[AUTH] Invite claim failed:', claimErr.message);
              } else if (claimed && typeof claimed === 'object' && claimed.claimed > 0) {
                console.log(`[AUTH] Claimed ${claimed.claimed} pending invite(s)`);

                // Notify inviters that their friend joined
                if (claimed.inviter_ids?.length > 0 && data.first_name) {
                  supabase.functions.invoke('notify-friend', {
                    body: {
                      user_ids: claimed.inviter_ids,
                      from_name: data.first_name,
                      type: 'new_friend',
                    },
                  }).catch((err: any) => console.warn('[AUTH] Notify failed:', err));
                }
              }
            });
          }, 2000);
        }
      } else {
        console.log('[AUTH] No profile row in DB — creating stub for onboarding');
        // Profile doesn't exist in DB yet (e.g. migration wiped it). Create a stub so
        // needsOnboarding triggers and the user goes through onboarding which will upsert.
        if (!onboardingCompleteRef.current) {
          setProfile((prev) => prev ?? {
            id: userId,
            first_name: '',
            last_name: '',
            phone_number: null,
            avatar_url: null,
            bio: null,
            interests: [],
            reputation_score: 0,
            is_access_gated: false,
            onboarding_completed: false,
            groups_intro_seen: false,
            created_at: new Date().toISOString(),
          } as Profile);
        }
      }
    } finally {
      clearTimeout(timeout);
      setIsLoading(false);
    }
  };

  const signInWithPhone = useCallback(async (phone: string) => {
    if (demo) return;
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) throw error;
  }, [demo]);

  const verifyOtp = useCallback(async (phone: string, token: string) => {
    if (demo) return;
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error) throw error;
  }, [demo]);

  const signOut = useCallback(async () => {
    if (demo) return;
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, [demo, queryClient]);

  const updateProfile = useCallback(
    async (data: Partial<Profile>) => {
      console.log('[AUTH] updateProfile called with:', JSON.stringify(data));
      if (demo) {
        setProfile((prev) => (prev ? { ...prev, ...data } : prev));
        return;
      }
      // Mark onboarding complete via ref so fetchProfile won't overwrite it
      if (data.onboarding_completed) {
        console.log('[AUTH] Setting onboardingCompleteRef = true');
        onboardingCompleteRef.current = true;
      }
      setProfile((prev) => {
        // If prev is null (no profile exists yet), create one from data
        const base = prev ?? { id: session?.user?.id ?? '', created_at: new Date().toISOString() } as Profile;
        const next = { ...base, ...data };
        console.log('[AUTH] Profile after local update - onboarding_completed:', next?.onboarding_completed);
        return next;
      });

      if (!session?.user) {
        console.log('[AUTH] No session user, skipping DB update');
        return;
      }
      // Use update for partial changes; fall back to upsert for onboarding
      // (which sends the full profile including first_name).
      const isFullProfile = 'first_name' in data && 'onboarding_completed' in data;
      const query = isFullProfile
        ? supabase.from('profiles').upsert({ id: session.user.id, ...data }, { onConflict: 'id' })
        : supabase.from('profiles').update(data).eq('id', session.user.id);
      const { error } = await query;
      console.log('[AUTH] DB update result:', error ? error.message : 'success');
      if (error) {
        console.warn('[AUTH] Profile DB upsert failed:', error.message);
      }
    },
    [session, demo]
  );

  const demoUser = demo ? { id: DEMO_USER_ID } as User : null;

  const isAuthenticated = demo ? true : !!session?.user;
  const needsOnboarding = demo ? false : (!!session?.user && !profile?.onboarding_completed);
  console.log('[AUTH] Render state:', { isLoading, isAuthenticated, needsOnboarding, hasProfile: !!profile, profileOnboarding: profile?.onboarding_completed, onboardingRef: onboardingCompleteRef.current });

  const value: AuthState = {
    session,
    user: demo ? demoUser : (session?.user ?? null),
    profile,
    isLoading,
    isAuthenticated,
    needsOnboarding,
    isDemo: demo,
    signInWithPhone,
    verifyOtp,
    signOut,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
