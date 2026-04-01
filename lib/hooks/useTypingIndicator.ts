import { isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import { useCallback, useEffect, useRef, useState } from 'react';

interface TypingEntry {
  userName: string;
  expiresAt: number;
}

const TYPING_EXPIRE_MS = 3000; // clear indicator after 3 s of silence
const THROTTLE_MS = 2000; // send at most one event per 2 s

/**
 * Lightweight typing-indicator hook built on Supabase Broadcast.
 *
 * Returns:
 * - `typingUsers` – display names of other users who are currently typing
 * - `sendTyping`  – call this from TextInput's onChangeText
 */
export function useTypingIndicator(
  groupId: string,
  userId: string,
  userName: string,
) {
  const [typingMap, setTypingMap] = useState<Map<string, TypingEntry>>(new Map());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastSentRef = useRef(0);
  const cleanupTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isDemoMode() || !groupId || !userId) return;

    const channel = supabase
      .channel(`typing:${groupId}`)
      .on('broadcast', { event: 'typing' }, (payload) => {
        const msg = payload.payload as { user_id: string; user_name: string };
        if (msg.user_id === userId) return; // ignore own events
        setTypingMap((prev) => {
          const next = new Map(prev);
          next.set(msg.user_id, {
            userName: msg.user_name,
            expiresAt: Date.now() + TYPING_EXPIRE_MS,
          });
          return next;
        });
      })
      .subscribe();

    channelRef.current = channel;

    // Periodically prune expired entries
    cleanupTimerRef.current = setInterval(() => {
      setTypingMap((prev) => {
        const now = Date.now();
        let changed = false;
        const next = new Map<string, TypingEntry>();
        prev.forEach((entry, uid) => {
          if (entry.expiresAt > now) {
            next.set(uid, entry);
          } else {
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
      if (cleanupTimerRef.current) clearInterval(cleanupTimerRef.current);
    };
  }, [groupId, userId]);

  const sendTyping = useCallback(() => {
    if (!channelRef.current) return;
    const now = Date.now();
    if (now - lastSentRef.current < THROTTLE_MS) return;
    lastSentRef.current = now;
    channelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: { user_id: userId, user_name: userName },
    });
  }, [userId, userName]);

  // Derive a simple string array for display
  const typingUsers = Array.from(typingMap.values()).map((e) => e.userName);

  return { typingUsers, sendTyping };
}
