import { DEMO_USER_ID, demoProfile, isDemoMode } from '@/lib/demo-data';
import { signInWithGoogle as googleSignIn } from '@/lib/google-auth';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { Session, User } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  needsOnboarding: boolean;
  isDemo: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithGithub: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: Partial<Pick<Profile, 'username' | 'avatar_url'>>) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const demo = isDemoMode();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(demo ? demoProfile : null);
  const [isLoading, setIsLoading] = useState(!demo);

  useEffect(() => {
    if (demo) return; // Skip Supabase auth in demo mode

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setIsLoading(false);
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session);
        if (session?.user) {
          await fetchProfile(session.user.id);
        } else {
          setProfile(null);
          setIsLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [demo]);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
      }
      setProfile(data);
    } finally {
      setIsLoading(false);
    }
  };

  const signInWithOAuth = useCallback(async (provider: 'google' | 'apple' | 'github') => {
    if (demo) return; // No-op in demo
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: 'sift://auth/callback',
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
  }, [demo]);

  const signInWithGoogle = useCallback(async () => {
    if (demo) return;
    await googleSignIn();
  }, [demo]);
  const signInWithApple = useCallback(() => signInWithOAuth('apple'), [signInWithOAuth]);
  const signInWithGithub = useCallback(() => signInWithOAuth('github'), [signInWithOAuth]);

  const signOut = useCallback(async () => {
    if (demo) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, [demo]);

  const updateProfile = useCallback(
    async (data: Partial<Pick<Profile, 'username' | 'avatar_url'>>) => {
      if (demo) {
        setProfile((prev) => (prev ? { ...prev, ...data } : prev));
        return;
      }
      if (!session?.user) return;
      const { error } = await supabase
        .from('profiles')
        .update(data)
        .eq('id', session.user.id);
      if (error) throw error;
      setProfile((prev) => (prev ? { ...prev, ...data } : prev));
    },
    [session, demo]
  );

  // In demo mode, fake a minimal User object for compatibility
  const demoUser = demo ? { id: DEMO_USER_ID } as User : null;

  const value: AuthState = {
    session,
    user: demo ? demoUser : (session?.user ?? null),
    profile,
    isLoading,
    isAuthenticated: demo ? true : !!session?.user,
    needsOnboarding: demo ? false : (!!session?.user && !profile?.onboarding_completed),
    isDemo: demo,
    signInWithGoogle,
    signInWithApple,
    signInWithGithub,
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
