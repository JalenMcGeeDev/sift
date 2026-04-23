import { AppAlert, useAppAlert } from '@/components/AppAlert';
import { AvatarDisplay } from '@/components/AvatarPicker';
import { ReactionBadges, ReactionPicker, ReplyPreviewBar, ReplyQuote } from '@/components/MessageReactions';
import SiftLoader from '@/components/SiftLoader';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import {
    DEMO_USER_ID,
    demoGroupMessages,
    demoPersonalMessages,
    demoTodayFind,
    demoTodayGroup,
    demoTodayPersonalFind,
    demoTodayPersonalGroup,
    isDemoMode,
} from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useTypingIndicator } from '@/lib/hooks/useTypingIndicator';
import { useFindById, useGroupById, useGroupMessages, useRequestBonusFind, useTodayFind, useTodayGroup, useToggleGroupReaction } from '@/lib/queries/finds';
import { usePendingFriendRequests, usePersonalGroups, usePersonalMessages, useRespondToFriendRequest, useTodayPersonalFind, useTogglePersonalReaction } from '@/lib/queries/friends';
import { supabase } from '@/lib/supabase';
import type { Find, FindGroup, GroupMessage, PersonalGroup, PersonalMessage, ReactionEmoji } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useHeaderHeight } from '@react-navigation/elements';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    KeyboardAvoidingView,
    Linking,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

const BONUS_OFFERED_PREFIX = '@find/bonus_offered_';

// -- Audio helpers (safe for Expo Go) -------------------------

let ExpoAudio: any = null;
let audioChecked = false;
function getExpoAudio() {
  if (!audioChecked) {
    audioChecked = true;
    try {
      ExpoAudio = require('expo-audio');
    } catch {
      ExpoAudio = null;
    }
  }
  return ExpoAudio;
}
try { getExpoAudio(); } catch { /* swallow */ }

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

type ViewMode = 'read' | 'discuss';

export default function FindDetailScreen() {
  const { id, mode, groupId, view } = useLocalSearchParams<{ id: string; mode?: string; groupId?: string; view?: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const userId = user?.id ?? DEMO_USER_ID;
  const userName = profile ? formatDisplayName(profile.first_name, profile.last_name) : 'Someone';
  const demo = isDemoMode();
  const queryClient = useQueryClient();
  // Default to friends mode when no mode specified,
  // but fall back to strangers if there's no friend data for this find
  const prefersPersonal = mode !== 'groups';

  // Fetch find data based on mode
  const { data: groupFind, isLoading: groupFindLoading } = useTodayFind();
  const { data: personalFind, isLoading: personalFindLoading } = useTodayPersonalFind();
  const { data: findById, isLoading: findByIdLoading } = useFindById(id);
  const { data: findGroup } = useTodayGroup();
  const { data: archivedGroup } = useGroupById(groupId);
  const { data: personalGroups } = usePersonalGroups(id);

  // Determine effective mode — prefer friends, but fall back if no friend data
  const isPersonalMode = prefersPersonal && !!(demo ? true : personalFind || personalGroups?.length || id === demoTodayPersonalFind.id);

  const headerHeight = useHeaderHeight();
  const webViewRef = useRef<WebView>(null);
  const [webViewLoading, setWebViewLoading] = useState(true);
  const [webViewError, setWebViewError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(view === 'discuss' ? 'discuss' : 'read');
  const [discussPromptIndex, setDiscussPromptIndex] = useState(0);
  const [showRating, setShowRating] = useState(false);
  const [inputText, setInputText] = useState('');
  const [localMessages, setLocalMessages] = useState<(GroupMessage | PersonalMessage)[]>([]);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const recordingRef = useRef<any>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Voice preview state (after recording, before sending)
  const [voicePreviewUri, setVoicePreviewUri] = useState<string | null>(null);
  const [voicePreviewDuration, setVoicePreviewDuration] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewSoundRef = useRef<any>(null);

  // Voice playback state (playing submitted voice notes)
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const playbackSoundRef = useRef<any>(null);

  // Map message IDs to their audio URIs for local voice notes
  const voiceUriMap = useRef<Record<string, string>>({});

  // Editing state
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editHistoryMsgId, setEditHistoryMsgId] = useState<string | null>(null);
  const [editHistory, setEditHistory] = useState<{ old_content: string; edited_at: string }[]>([]);

  // Reaction picker state
  const [pickerMsg, setPickerMsg] = useState<GroupMessage | PersonalMessage | null>(null);
  const toggleGroupReaction = useToggleGroupReaction();
  const togglePersonalReaction = useTogglePersonalReaction();

  // Reply state
  const [replyToMsg, setReplyToMsg] = useState<GroupMessage | PersonalMessage | null>(null);

  // Double-tap tracking
  const lastTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

  // Rating state
  const [userRating, setUserRating] = useState<number>(0);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const bonusAlert = useAppAlert();
  const requestBonusFind = useRequestBonusFind();

  const submitRating = useCallback(async (stars: number) => {
    setUserRating(stars);
    if (demo || !user || !id) return;
    try {
      await supabase
        .from('find_ratings')
        .upsert({ user_id: user.id, find_id: id, rating: stars }, { onConflict: 'user_id,find_id' });
      setRatingSubmitted(true);
    } catch {}

    // Offer a bonus find when rating is 1 or 2 stars (once per day)
    if (stars <= 2) {
      const todayKey = BONUS_OFFERED_PREFIX + new Date().toISOString().slice(0, 10);
      const alreadyOffered = await AsyncStorage.getItem(todayKey);
      if (!alreadyOffered) {
        await AsyncStorage.setItem(todayKey, 'true');
        bonusAlert.show({
          title: 'Sorry this find wasn\u2019t for you',
          message: 'Would you like a bonus find for today?',
          buttons: [
            {
              text: 'No thanks',
              style: 'cancel',
            },
            {
              text: 'Yes, please',
              style: 'default',
              onPress: async () => {
                const ok = await requestBonusFind();
                if (ok) {
                  bonusAlert.show({ title: 'Bonus find delivered!', message: 'Check your feed for a new find.' });
                } else {
                  bonusAlert.show({ title: 'No bonus available', message: 'We couldn\u2019t find an extra one right now. Try again tomorrow!' });
                }
              },
            },
          ],
        });
      }
    }
  }, [demo, user, id, requestBonusFind, bonusAlert]);

  // Resolve the correct find and group
  const find: Find | null = (() => {
    if (demo) return isPersonalMode ? demoTodayPersonalFind : demoTodayFind;
    // Use the find fetched by route ID — this is the authoritative source
    if (findById && findById.id === id) return findById;
    // Only fall back to today's find when the route ID matches it
    if (isPersonalMode) {
      if (personalFind && personalFind.id === id) return personalFind;
      return null;
    }
    if (groupFind && groupFind.id === id) return groupFind;
    return null;
  })();

  const group: FindGroup | PersonalGroup | null = (() => {
    if (demo) return isPersonalMode ? demoTodayPersonalGroup : demoTodayGroup;
    if (groupId) {
      if (isPersonalMode) return personalGroups?.find((g) => g.id === groupId) ?? null;
      // Prefer today's group if it matches, otherwise fall back to archived group (past session)
      return findGroup?.id === groupId ? findGroup : archivedGroup ?? null;
    }
    return isPersonalMode ? personalGroups?.[0] ?? null : findGroup ?? null;
  })();

  // Chat data
  const resolvedGroupId = group?.id ?? '';
  const { data: groupMessages } = useGroupMessages(isPersonalMode ? '' : resolvedGroupId);
  const { data: personalMessages } = usePersonalMessages(isPersonalMode ? resolvedGroupId : '');

  // Typing indicator (broadcast channel)
  const { typingUsers, sendTyping } = useTypingIndicator(resolvedGroupId, userId, userName);

  const messages = useMemo(() => {
    let base: (GroupMessage | PersonalMessage)[];
    if (demo) {
      base = isPersonalMode ? demoPersonalMessages : demoGroupMessages;
    } else {
      base = isPersonalMode ? (personalMessages ?? []) : (groupMessages ?? []);
    }
    if (resolvedGroupId) {
      base = base.filter((m) => m.group_id === resolvedGroupId);
    }
    // Merge: local edits override server messages, local-only messages are appended
    const localById = new Map(localMessages.map((m) => [m.id, m]));
    const merged = base.map((m) => localById.has(m.id) ? { ...m, ...localById.get(m.id)! } : m);
    const serverIds = new Set(base.map((m) => m.id));
    const localOnly = localMessages.filter((m) => !serverIds.has(m.id));
    return [...merged, ...localOnly].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [groupMessages, personalMessages, localMessages, demo, isPersonalMode, resolvedGroupId]);

  const memberNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (group && 'members' in group) {
      for (const m of group.members) {
        map[m.id] = formatDisplayName(m.first_name, m.last_name);
      }
    }
    return map;
  }, [group]);

  const memberAvatarMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    if (group && 'members' in group) {
      for (const m of group.members) {
        map[m.id] = m.avatar_url;
      }
    }
    return map;
  }, [group]);

  // Messages for current discuss prompt
  const promptMessages = useMemo(() => {
    return messages.filter((m) => m.prompt_index === discussPromptIndex);
  }, [messages, discussPromptIndex]);

  const totalPrompts = find?.prompts?.length ?? 0;
  const totalSections = totalPrompts + 1;
  const isFreeWrite = discussPromptIndex === totalPrompts;
  const currentPromptText = isFreeWrite ? '' : (find?.prompts?.[discussPromptIndex] ?? '');

  // -- Send text response ------------------------------------

  const handleSend = useCallback(async () => {
    if (!inputText.trim()) return;

    const content = inputText.trim();
    let resolvedGroup = group?.id ?? null;
    const replyId = replyToMsg?.id ?? null;
    setInputText('');
    setReplyToMsg(null);

    // Optimistic local message
    const localId = `local-${Date.now()}`;
    const newMsg: GroupMessage = {
      id: localId,
      group_id: resolvedGroup ?? `local-group-${id}`,
      user_id: userId,
      content,
      prompt_index: discussPromptIndex,
      reply_to_id: replyId,
      created_at: new Date().toISOString(),
      upvotes: 0,
      downvotes: 0,
      user_vote: null,
      reactions: [],
      reply_to: replyToMsg ? { content: replyToMsg.content, user_id: replyToMsg.user_id } : null,
    };
    setLocalMessages((prev) => [...prev, newMsg]);

    if (demo) return;

    // In friends mode, create a friend group on-demand if none exists
    if (isPersonalMode && !resolvedGroup && id) {
      try {
        const { data: newGroup, error: grpErr } = await supabase
          .from('personal_groups')
          .insert({ find_id: id, creator_id: userId })
          .select('id')
          .single();
        if (grpErr) throw grpErr;
        resolvedGroup = newGroup.id;

        // Add creator as member
        await supabase.from('personal_group_members').insert({
          group_id: resolvedGroup,
          user_id: userId,
          invited_by: userId,
          invite_status: 'joined',
        });

        // Refresh friend-groups cache
        queryClient.invalidateQueries({ queryKey: ['personal-groups', id] });
      } catch (err) {
        console.warn('[SEND] Failed to create friend group:', err);
      }
    }

    // Persist message to Supabase
    if (resolvedGroup) {
      const table = isPersonalMode ? 'personal_messages' : 'group_messages';
      const insertPayload: any = {
        group_id: resolvedGroup,
        user_id: userId,
        content,
        prompt_index: discussPromptIndex,
      };
      if (replyId) insertPayload.reply_to_id = replyId;

      const { data, error } = await supabase
        .from(table)
        .insert(insertPayload)
        .select()
        .single();

      if (!error && data) {
        // Replace optimistic message with server version
        setLocalMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, id: data.id } : m))
        );
      }
      // Refresh message count on the main page
      queryClient.invalidateQueries({ queryKey: ['personal-message-counts'] });
    }
  }, [inputText, group, userId, discussPromptIndex, id, demo, isPersonalMode, queryClient, replyToMsg]);

  // -- Reactions & replies -----------------------------------

  const handleToggleReaction = useCallback((messageId: string, emoji: ReactionEmoji) => {
    const gid = resolvedGroupId;
    if (isPersonalMode) {
      togglePersonalReaction(messageId, emoji, gid);
    } else {
      toggleGroupReaction(messageId, emoji, gid);
    }
  }, [resolvedGroupId, isPersonalMode, toggleGroupReaction, togglePersonalReaction]);

  const handleDoubleTap = useCallback((msg: GroupMessage | PersonalMessage) => {
    const now = Date.now();
    const prev = lastTapRef.current;
    if (prev.id === msg.id && now - prev.time < 350) {
      // Double-tap detected — quick 👍 toggle
      handleToggleReaction(msg.id, '👍');
      lastTapRef.current = { id: '', time: 0 };
    } else {
      lastTapRef.current = { id: msg.id, time: now };
    }
  }, [handleToggleReaction]);

  const handleLongPress = useCallback((msg: GroupMessage | PersonalMessage) => {
    setPickerMsg(msg);
  }, []);

  // -- Edit message ------------------------------------------

  const startEdit = useCallback((msg: GroupMessage | PersonalMessage) => {
    if (msg.user_id !== userId) return;
    if (msg.content.startsWith('🎤')) return; // can't edit voice notes
    setEditingMsgId(msg.id);
    setEditText(msg.content);
  }, [userId]);

  const cancelEdit = useCallback(() => {
    setEditingMsgId(null);
    setEditText('');
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editingMsgId || !editText.trim()) return;
    const newContent = editText.trim();

    // Find the original message to get old content
    const original = messages.find((m) => m.id === editingMsgId);
    if (!original || original.content === newContent) {
      cancelEdit();
      return;
    }

    // Optimistic update
    setLocalMessages((prev) => {
      const existing = prev.find((m) => m.id === editingMsgId);
      if (existing) {
        return prev.map((m) =>
          m.id === editingMsgId ? { ...m, content: newContent, updated_at: new Date().toISOString() } : m
        );
      }
      // Message came from server data — add an override to localMessages
      return [...prev, { ...original, content: newContent, updated_at: new Date().toISOString() }];
    });

    setEditingMsgId(null);
    setEditText('');

    // Persist to Supabase
    if (!demo && !editingMsgId.startsWith('local-')) {
      const table = isPersonalMode ? 'personal_messages' : 'group_messages';
      const editsTable = isPersonalMode ? 'personal_message_edits' : 'group_message_edits';

      // Save old content to edit history
      await supabase.from(editsTable).insert({
        message_id: editingMsgId,
        old_content: original.content,
      });

      // Update the message
      await supabase
        .from(table)
        .update({ content: newContent, updated_at: new Date().toISOString() })
        .eq('id', editingMsgId);
    }
  }, [editingMsgId, editText, messages, cancelEdit, demo, isPersonalMode]);

  const fetchEditHistory = useCallback(async (msgId: string) => {
    if (editHistoryMsgId === msgId) {
      setEditHistoryMsgId(null);
      setEditHistory([]);
      return;
    }

    if (demo || msgId.startsWith('local-')) {
      setEditHistoryMsgId(msgId);
      setEditHistory([]);
      return;
    }

    const editsTable = isPersonalMode ? 'personal_message_edits' : 'group_message_edits';
    const { data } = await supabase
      .from(editsTable)
      .select('old_content, edited_at')
      .eq('message_id', msgId)
      .order('edited_at', { ascending: false });

    setEditHistoryMsgId(msgId);
    setEditHistory(data ?? []);
  }, [editHistoryMsgId, demo, isPersonalMode]);

  // -- Voice recording ---------------------------------------

  const toggleRecording = useCallback(async () => {
    const mod = getExpoAudio();

    if (isRecording) {
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }

      const duration = recordingDuration;

      if (duration < 1) {
        if (mod && recordingRef.current) {
          await recordingRef.current.stop();
          recordingRef.current = null;
        }
        setRecordingDuration(0);
        return;
      }

      // Get URI and enter preview mode
      let uri: string | null = null;
      if (mod && recordingRef.current) {
        await recordingRef.current.stop();
        uri = recordingRef.current.uri;
        recordingRef.current = null;
      }

      setVoicePreviewUri(uri);
      setVoicePreviewDuration(duration);
      setRecordingDuration(0);
      return;
    }

    // Start recording
    setRecordingDuration(0);
    setIsRecording(true);

    recordingTimerRef.current = setInterval(() => {
      setRecordingDuration((d) => d + 1);
    }, 1000);

    if (mod) {
      try {
        const { granted } = await mod.requestRecordingPermissionsAsync();
        if (!granted) {
          setIsRecording(false);
          if (recordingTimerRef.current) {
            clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
          }
          setRecordingDuration(0);
          return;
        }
        await mod.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        const recorder = new mod.AudioModule.AudioRecorder({});
        await recorder.prepareToRecordAsync(mod.RecordingPresets.HIGH_QUALITY);
        recorder.record();
        recordingRef.current = recorder;
      } catch {
        // Fall back to simulated
      }
    }
  }, [isRecording, recordingDuration]);

  // -- Voice preview controls --------------------------------

  const playPreview = useCallback(async () => {
    const mod = getExpoAudio();
    if (!mod || !voicePreviewUri) return;

    if (isPreviewPlaying && previewSoundRef.current) {
      previewSoundRef.current.pause();
      previewSoundRef.current.remove();
      previewSoundRef.current = null;
      setIsPreviewPlaying(false);
      return;
    }

    try {
      await mod.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const player = mod.createAudioPlayer({ uri: voicePreviewUri });
      previewSoundRef.current = player;
      setIsPreviewPlaying(true);
      player.play();
      player.addListener('playbackStatusUpdate', (status: any) => {
        if (status.didJustFinish) {
          setIsPreviewPlaying(false);
          player.remove();
          previewSoundRef.current = null;
        }
      });
    } catch {
      setIsPreviewPlaying(false);
    }
  }, [voicePreviewUri, isPreviewPlaying]);

  const discardPreview = useCallback(async () => {
    if (previewSoundRef.current) {
      previewSoundRef.current.pause?.();
      previewSoundRef.current.remove?.();
      previewSoundRef.current = null;
    }
    setVoicePreviewUri(null);
    setVoicePreviewDuration(0);
    setIsPreviewPlaying(false);
  }, []);

  const sendVoiceNote = useCallback(async () => {
    const localId = `local-voice-${Date.now()}`;
    const content = `🎤 Voice note (${formatDuration(voicePreviewDuration)})`;
    let resolvedGroup = group?.id ?? null;

    if (voicePreviewUri) {
      voiceUriMap.current[localId] = voicePreviewUri;
    }

    const newMsg: GroupMessage = {
      id: localId,
      group_id: resolvedGroup ?? `local-group-${id}`,
      user_id: userId,
      content,
      prompt_index: discussPromptIndex,
      reply_to_id: null,
      created_at: new Date().toISOString(),
      upvotes: 0,
      downvotes: 0,
      user_vote: null,
    };
    setLocalMessages((prev) => [...prev, newMsg]);

    if (previewSoundRef.current) {
      previewSoundRef.current.pause?.();
      previewSoundRef.current.remove?.();
      previewSoundRef.current = null;
    }
    const savedUri = voicePreviewUri;
    setVoicePreviewUri(null);
    setVoicePreviewDuration(0);
    setIsPreviewPlaying(false);

    if (demo) return;

    // Create friend group on-demand if needed
    if (isPersonalMode && !resolvedGroup && id) {
      try {
        const { data: newGroup, error: grpErr } = await supabase
          .from('personal_groups')
          .insert({ find_id: id, creator_id: userId })
          .select('id')
          .single();
        if (grpErr) throw grpErr;
        resolvedGroup = newGroup.id;

        await supabase.from('personal_group_members').insert({
          group_id: resolvedGroup,
          user_id: userId,
          invited_by: userId,
          invite_status: 'joined',
        });

        queryClient.invalidateQueries({ queryKey: ['personal-groups', id] });
      } catch (err) {
        console.warn('[SEND] Failed to create friend group:', err);
      }
    }

    // Persist to Supabase
    if (resolvedGroup) {
      const table = isPersonalMode ? 'personal_messages' : 'group_messages';
      const { data, error } = await supabase
        .from(table)
        .insert({
          group_id: resolvedGroup,
          user_id: userId,
          content,
          prompt_index: discussPromptIndex,
        })
        .select()
        .single();

      if (!error && data) {
        // Update voice URI map and local message with server ID
        if (savedUri) {
          voiceUriMap.current[data.id] = savedUri;
          delete voiceUriMap.current[localId];
        }
        setLocalMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, id: data.id } : m))
        );
      }
      queryClient.invalidateQueries({ queryKey: ['personal-message-counts'] });
    }
  }, [voicePreviewUri, voicePreviewDuration, group, userId, discussPromptIndex, id, demo, isPersonalMode, queryClient]);

  // -- Voice playback (submitted notes) ----------------------

  const togglePlayback = useCallback(async (msgId: string) => {
    const mod = getExpoAudio();
    const uri = voiceUriMap.current[msgId];
    if (!mod || !uri) return;

    // If currently playing this message, stop it
    if (playingMsgId === msgId && playbackSoundRef.current) {
      playbackSoundRef.current.pause();
      playbackSoundRef.current.remove();
      playbackSoundRef.current = null;
      setPlayingMsgId(null);
      setPlaybackProgress(0);
      return;
    }

    // Stop any other playback
    if (playbackSoundRef.current) {
      playbackSoundRef.current.pause();
      playbackSoundRef.current.remove();
      playbackSoundRef.current = null;
    }

    try {
      await mod.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const player = mod.createAudioPlayer({ uri });
      playbackSoundRef.current = player;
      setPlayingMsgId(msgId);
      setPlaybackProgress(0);
      player.play();
      player.addListener('playbackStatusUpdate', (status: any) => {
        if (status.isLoaded && status.duration > 0) {
          setPlaybackProgress(status.currentTime / status.duration);
        }
        if (status.didJustFinish) {
          setPlayingMsgId(null);
          setPlaybackProgress(0);
          player.remove();
          playbackSoundRef.current = null;
        }
      });
    } catch {
      setPlayingMsgId(null);
    }
  }, [playingMsgId]);

  // Cleanup recording/playback on unmount
  useEffect(() => {
    return () => {
      recordingRef.current?.stop?.();
      previewSoundRef.current?.remove?.();
      playbackSoundRef.current?.remove?.();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, []);

  // -- Navigation --------------------------------------------

  const goNextPrompt = () => {
    if (showRating) return;
    if (discussPromptIndex >= totalSections - 1) {
      setShowRating(true);
    } else {
      setDiscussPromptIndex((i) => i + 1);
      setInputText('');
    }
  };

  const goPrevPrompt = () => {
    if (showRating) {
      setShowRating(false);
      return;
    }
    if (discussPromptIndex > 0) {
      setDiscussPromptIndex((i) => i - 1);
      setInputText('');
    }
  };

  const isClosed = !isPersonalMode && group && 'is_closed' in group &&
    (group.is_closed || new Date(group.closes_at) < new Date());

  // -- Pending friend request detection -----------------------
  const { data: pendingRequests } = usePendingFriendRequests();
  const respondMutation = useRespondToFriendRequest();

  // Check if this find was shared by someone with a pending friend request
  const pendingRequest = useMemo(() => {
    if (!isPersonalMode || !pendingRequests?.length || !group) return null;
    const creatorId = (group as PersonalGroup).creator_id;
    if (!creatorId) return null;
    return pendingRequests.find((r) => r.user_id === creatorId) ?? null;
  }, [isPersonalMode, pendingRequests, group]);

  const pendingSharerName = pendingRequest
    ? formatDisplayName(pendingRequest.friend?.first_name ?? 'Someone', pendingRequest.friend?.last_name)
    : null;

  const handleAcceptRequest = useCallback(async () => {
    if (!pendingRequest) return;
    try {
      await respondMutation.mutateAsync({ friendshipId: pendingRequest.id, accept: true });
      queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
      queryClient.invalidateQueries({ queryKey: ['personal-groups', id] });
    } catch {}
  }, [pendingRequest, respondMutation, queryClient, id]);

  const handleDeclineRequest = useCallback(async () => {
    if (!pendingRequest) return;
    try {
      await respondMutation.mutateAsync({ friendshipId: pendingRequest.id, accept: false });
      queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
      queryClient.invalidateQueries({ queryKey: ['personal-groups', id] });
      router.replace('/(tabs)/' as any);
    } catch {}
  }, [pendingRequest, respondMutation, queryClient, id]);

  const findLoading = groupFindLoading || personalFindLoading || findByIdLoading;

  if (!find && findLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen options={{ title: '' }} />
        <SiftLoader message="Loading your find..." />
      </View>
    );
  }

  if (!find) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={[styles.centerText, { color: colors.textTertiary }]}>Couldn't load this find</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <Stack.Screen
        options={{
          title: '',
          headerStyle: { backgroundColor: colors.bgPrimary },
          headerTintColor: colors.textPrimary,
          headerRight: viewMode === 'discuss' ? () => (
            <Pressable onPress={() => router.back()}>
              <Text style={[styles.headerAction, { color: palette.accent }]}>Done</Text>
            </Pressable>
          ) : undefined,
        }}
      />

      {/* Read Mode */}
      {viewMode === 'read' && (
        <>
          <View style={styles.webviewContainer}>
            {webViewLoading && !webViewError && (
              <View style={[styles.loadingOverlay, { backgroundColor: colors.bgPrimary }]}>
                <SiftLoader />
              </View>
            )}
            {webViewError ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorEmoji}>🔗</Text>
                <Text style={[styles.errorTitle, { color: colors.textPrimary }]}>This link is no longer available</Text>
                <Text style={[styles.errorBody, { color: colors.textTertiary }]}>
                  The source may have moved or removed this content.
                </Text>
                <Pressable
                  style={[styles.errorButton, { backgroundColor: palette.accent }]}
                  onPress={() => Linking.openURL(find.url)}
                >
                  <Text style={styles.errorButtonText}>Try in Browser</Text>
                </Pressable>
              </View>
            ) : (
              <WebView
                ref={webViewRef}
                source={{ uri: find.url }}
                style={styles.webview}
                onLoadEnd={() => setWebViewLoading(false)}
                onHttpError={(e) => {
                  const status = e.nativeEvent.statusCode;
                  if (status >= 400) setWebViewError(`HTTP ${status}`);
                }}
                onError={() => setWebViewError('Failed to load')}
                javaScriptEnabled
                domStorageEnabled
                startInLoadingState={false}
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
              />
            )}
          </View>

          {/* Pending friend request banner */}
          {pendingRequest && (
            <View style={[styles.pendingBanner, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border }]}>
              <Text style={[styles.pendingBannerText, { color: colors.textPrimary }]}>
                {pendingSharerName} shared this find with you
              </Text>
              <View style={styles.pendingBannerActions}>
                <Pressable
                  style={[styles.pendingBannerBtn, { backgroundColor: colors.textTertiary }]}
                  onPress={handleDeclineRequest}
                  disabled={respondMutation.isPending}
                >
                  <Text style={styles.pendingBannerBtnText}>Decline</Text>
                </Pressable>
                <Pressable
                  style={[styles.pendingBannerBtn, { backgroundColor: palette.accent }]}
                  onPress={handleAcceptRequest}
                  disabled={respondMutation.isPending}
                >
                  <Text style={styles.pendingBannerBtnText}>
                    {respondMutation.isPending ? 'Accepting...' : 'Accept'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Discuss button at bottom */}
          <View style={[styles.discussBar, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border }]}>
            <Pressable
              style={[styles.discussButton, { backgroundColor: pendingRequest ? colors.border : palette.accent }]}
              onPress={() => setViewMode('discuss')}
              disabled={!!pendingRequest}
            >
              <Text style={styles.discussButtonText}>
                {pendingRequest ? 'Accept to discuss' : 'Discuss'}
              </Text>
            </Pressable>
            {!pendingRequest && totalPrompts > 0 && (
              <Text style={[styles.discussHint, { color: colors.textTertiary }]}>
                {totalPrompts} prompt{totalPrompts > 1 ? 's' : ''} + free write
              </Text>
            )}
          </View>
        </>
      )}

      {/* Discuss Mode (stepped prompts) */}
      {viewMode === 'discuss' && (
        <View style={styles.discussContainer}>
          {/* Prompt counter + navigation arrows */}
          <View style={[styles.promptNavBar, { borderBottomColor: colors.border }]}>
            <Pressable
              onPress={goPrevPrompt}
              disabled={discussPromptIndex === 0 && !showRating}
              style={styles.navArrow}
            >
              <Text style={[
                styles.navArrowText,
                { color: discussPromptIndex === 0 && !showRating ? colors.border : colors.textPrimary },
              ]}>←</Text>
            </Pressable>

            <Text style={[styles.promptCounter, { color: colors.textTertiary }]}>
              {showRating ? 'Rate' : isFreeWrite ? 'Free Write' : `${discussPromptIndex + 1} / ${totalPrompts}`}
            </Text>

            <Pressable
              onPress={goNextPrompt}
              disabled={showRating}
              style={styles.navArrow}
            >
              <Text style={[
                styles.navArrowText,
                { color: showRating ? colors.border : colors.textPrimary },
              ]}>→</Text>
            </Pressable>
          </View>

          {/* Rating screen */}
          {showRating && (
            <View style={[styles.discussScroll, { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }]}>
              <Text style={{ fontSize: 28, marginBottom: 8 }}>✨</Text>
              <Text style={[styles.ratingTitle, { color: colors.textPrimary, textAlign: 'center', marginBottom: 4 }]}>
                {ratingSubmitted ? 'Thanks for rating!' : 'Rate this Find'}
              </Text>
              <Text style={{ color: colors.textTertiary, textAlign: 'center', fontSize: 14, marginBottom: 20 }}>
                {ratingSubmitted ? 'Your feedback helps us pick better finds.' : 'How was this one?'}
              </Text>
              <View style={styles.starRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} onPress={() => submitRating(star)} style={styles.starBtn}>
                    <Text style={[styles.starText, { color: star <= userRating ? palette.accent : colors.border }]}>
                      ★
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={[styles.discussButton, { backgroundColor: palette.accent, marginTop: 24 }]}
                onPress={() => router.back()}
              >
                <Text style={styles.discussButtonText}>
                  Done
                </Text>
              </Pressable>
            </View>
          )}

          {/* Prompt text + responses */}
          {!showRating && <ScrollView
            style={styles.discussScroll}
            contentContainerStyle={styles.discussScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={false}
          >
            {!isFreeWrite && (
              <View style={[styles.promptTextCard, { backgroundColor: colors.promptBg }]}>
                <View style={[styles.promptDot, { backgroundColor: palette.accent }]} />
                <Text style={[styles.promptText, { color: colors.textPrimary }]}>
                  {currentPromptText}
                </Text>
              </View>
            )}

            {/* Existing responses */}
            {promptMessages.length > 0 && (
              <View style={styles.responsesList}>
                <Text style={[styles.responsesLabel, { color: colors.textTertiary }]}>
                  Responses
                </Text>
                {promptMessages.map((msg) => {
                  const isOwn = msg.user_id === userId;
                  const name = memberNameMap[msg.user_id ?? ''] ?? (isOwn ? 'You' : 'Unknown');
                  const isVoice = msg.content.startsWith('🎤');
                  const hasAudio = !!voiceUriMap.current[msg.id];
                  const isThisPlaying = playingMsgId === msg.id;
                  const isEditing = editingMsgId === msg.id;
                  const isEdited = !!msg.updated_at;
                  const showingHistory = editHistoryMsgId === msg.id;
                  const replyParent = msg.reply_to ?? (msg.reply_to_id ? messages.find((m) => m.id === msg.reply_to_id) : null);
                  return (
                    <View key={msg.id} style={styles.responseItem}>
                      <View style={styles.responseRow}>
                        <AvatarDisplay
                          avatarUrl={memberAvatarMap[msg.user_id ?? ''] ?? null}
                          name={name}
                          size={28}
                        />
                        <View style={styles.responseContent}>
                          <Text style={[styles.responseName, { color: isOwn ? palette.accent : colors.textTertiary }]}>
                            {name}
                          </Text>
                      {isEditing ? (
                        /* Inline edit mode */
                        <View style={[styles.editContainer, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
                          <TextInput
                            style={[styles.editInput, { color: colors.textPrimary }]}
                            value={editText}
                            onChangeText={setEditText}
                            multiline
                            autoFocus
                            maxLength={2000}
                          />
                          <View style={styles.editActions}>
                            <Pressable onPress={cancelEdit}>
                              <Text style={[styles.editActionText, { color: colors.textTertiary }]}>Cancel</Text>
                            </Pressable>
                            <Pressable onPress={saveEdit} disabled={!editText.trim()}>
                              <Text style={[styles.editActionText, { color: editText.trim() ? palette.accent : colors.border }]}>Save</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => handleDoubleTap(msg)}
                          onLongPress={() => handleLongPress(msg)}
                          delayLongPress={400}
                        >
                          {/* Reply quote */}
                          {replyParent && (
                            <ReplyQuote
                              parentContent={'content' in replyParent ? replyParent.content : ''}
                              parentSenderName={memberNameMap['user_id' in replyParent ? (replyParent.user_id ?? '') : ''] ?? 'Unknown'}
                              colors={colors}
                            />
                          )}
                          <View style={[
                            styles.responseBubble,
                            { backgroundColor: isOwn ? colors.chatBubbleOwn : colors.chatBubbleOther },
                            !isOwn && { borderWidth: 1, borderColor: colors.border },
                          ]}>
                            {isVoice && hasAudio ? (
                              <Pressable onPress={() => togglePlayback(msg.id)} style={styles.voicePlayRow}>
                                <Text style={styles.voicePlayIcon}>{isThisPlaying ? '⏸' : '▶️'}</Text>
                                <View style={styles.voicePlayInfo}>
                                  <View style={[styles.voiceProgressTrack, { backgroundColor: colors.border }]}>
                                    <View style={[
                                      styles.voiceProgressFill,
                                      { backgroundColor: palette.accent, width: `${(isThisPlaying ? playbackProgress : 0) * 100}%` },
                                    ]} />
                                  </View>
                                  <Text style={[styles.voiceDurationText, { color: colors.textTertiary }]}>
                                    {msg.content.replace('🎤 ', '')}
                                  </Text>
                                </View>
                              </Pressable>
                            ) : (
                              <Text style={[styles.responseText, { color: colors.textPrimary }]}>
                                {msg.content}
                              </Text>
                            )}
                          </View>
                          {/* Reaction badges */}
                          <ReactionBadges
                            reactions={msg.reactions ?? []}
                            onToggle={(emoji) => handleToggleReaction(msg.id, emoji)}
                            colors={colors}
                          />
                          {isEdited && (
                            <Pressable onPress={() => fetchEditHistory(msg.id)}>
                              <Text style={[styles.editedLabel, { color: colors.textTertiary }]}>edited</Text>
                            </Pressable>
                          )}
                        </Pressable>
                      )}
                        </View>{/* end responseContent */}
                      </View>{/* end responseRow */}
                      {/* Edit history */}
                      {showingHistory && editHistory.length > 0 && (
                        <View style={[styles.editHistoryContainer, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
                          <Text style={[styles.editHistoryTitle, { color: colors.textTertiary }]}>Previous versions</Text>
                          {editHistory.map((edit, i) => (
                            <View key={i} style={[styles.editHistoryItem, i > 0 && { borderTopColor: colors.border, borderTopWidth: 0.5 }]}>
                              <Text style={[styles.editHistoryContent, { color: colors.textPrimary }]}>
                                {edit.old_content}
                              </Text>
                              <Text style={[styles.editHistoryTime, { color: colors.textTertiary }]}>
                                {new Date(edit.edited_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>}

          {/* Archived banner for closed groups */}
          {isClosed && (
            <View style={[styles.archivedBanner, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border, paddingBottom: 12 + insets.bottom }]}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.textTertiary} />
              <Text style={[styles.archivedText, { color: colors.textTertiary }]}>This conversation has ended</Text>
            </View>
          )}

          {/* Input area -- text + voice */}
          {!isClosed && !showRating && (
            <View style={[styles.discussInputBar, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border, paddingBottom: 12 + insets.bottom }]}>
              {/* Reply preview bar */}
              {replyToMsg && (
                <ReplyPreviewBar
                  replyTo={replyToMsg}
                  senderName={memberNameMap[replyToMsg.user_id ?? ''] ?? 'Unknown'}
                  onDismiss={() => setReplyToMsg(null)}
                  colors={colors}
                />
              )}
              {voicePreviewUri ? (
                /* Voice preview — listen before sending */
                <View style={styles.voicePreviewContainer}>
                  <View style={styles.voicePreviewRow}>
                    <Pressable onPress={playPreview} style={[styles.previewPlayBtn, { backgroundColor: palette.accent }]}>
                      <Text style={styles.previewPlayIcon}>{isPreviewPlaying ? '⏸' : '▶️'}</Text>
                    </Pressable>
                    <View style={styles.previewInfo}>
                      <Text style={[styles.previewLabel, { color: colors.textPrimary }]}>
                        Voice note
                      </Text>
                      <Text style={[styles.previewDuration, { color: colors.textTertiary }]}>
                        {formatDuration(voicePreviewDuration)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.previewActions}>
                    <Pressable onPress={discardPreview} style={[styles.previewActionBtn, { borderColor: colors.border }]}>
                      <Text style={[styles.previewActionText, { color: '#E53935' }]}>Discard</Text>
                    </Pressable>
                    <Pressable onPress={toggleRecording} style={[styles.previewActionBtn, { borderColor: colors.border }]}>
                      <Text style={[styles.previewActionText, { color: colors.textPrimary }]}>Re-record</Text>
                    </Pressable>
                    <Pressable onPress={sendVoiceNote} style={[styles.previewSendBtn, { backgroundColor: palette.accent }]}>
                      <Text style={styles.previewSendText}>Send</Text>
                    </Pressable>
                  </View>
                </View>
              ) : isRecording ? (
                <View style={styles.recordingRow}>
                  <View style={styles.recordingIndicator}>
                    <PulsingDot />
                    <Text style={[styles.recordingTime, { color: colors.textPrimary }]}>
                      {formatDuration(recordingDuration)}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.stopRecordButton, { backgroundColor: '#E53935' }]}
                    onPress={toggleRecording}
                  >
                    <Text style={styles.stopRecordText}>◼ Stop</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  {typingUsers.length > 0 && (
                    <Text style={[styles.typingIndicator, { color: colors.textTertiary }]}>
                      {typingUsers.length === 1
                        ? `${typingUsers[0]} is typing...`
                        : `${typingUsers.join(' and ')} are typing...`}
                    </Text>
                  )}
                  <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.textInput, { color: colors.textPrimary, backgroundColor: colors.bgPrimary, borderColor: colors.border }]}
                    value={inputText}
                    onChangeText={(text) => { setInputText(text); sendTyping(); }}
                    placeholder="Share your thoughts..."
                    placeholderTextColor={colors.textTertiary}
                    multiline
                    maxLength={2000}
                  />
                  <View style={styles.inputActions}>
                    {/* Mic button */}
                    <Pressable
                      style={[styles.micButton, { backgroundColor: colors.bgPrimary, borderColor: colors.border }]}
                      onPress={toggleRecording}
                    >
                      <Text style={styles.micIcon}>🎤</Text>
                    </Pressable>
                    {/* Send button */}
                    <Pressable
                      style={[styles.sendButton, { backgroundColor: inputText.trim() ? palette.accent : colors.border }]}
                      onPress={handleSend}
                      disabled={!inputText.trim()}
                    >
                      <Text style={styles.sendButtonText}>↑</Text>
                    </Pressable>
                  </View>
                </View>
                </>
              )}

              {/* Next prompt hint */}
              {discussPromptIndex < totalPrompts - 1 && (
                <Pressable style={styles.nextPromptHint} onPress={goNextPrompt}>
                  <Text style={[styles.nextPromptHintText, { color: palette.accent }]}>
                    Next prompt →
                  </Text>
                </Pressable>
              )}
              {discussPromptIndex === totalPrompts - 1 && (
                <Pressable style={styles.nextPromptHint} onPress={goNextPrompt}>
                  <Text style={[styles.nextPromptHintText, { color: palette.accent }]}>
                    Free write →
                  </Text>
                </Pressable>
              )}
              {isFreeWrite && (
                <Pressable style={styles.nextPromptHint} onPress={goNextPrompt}>
                  <Text style={[styles.nextPromptHintText, { color: palette.accent }]}>
                    Rate this find →
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}
      <AppAlert {...bonusAlert.props} />
      <ReactionPicker
        visible={!!pickerMsg}
        onSelect={(emoji) => { if (pickerMsg) handleToggleReaction(pickerMsg.id, emoji); }}
        onEdit={pickerMsg && pickerMsg.user_id === userId && !pickerMsg.content.startsWith('🎤') ? () => { startEdit(pickerMsg); setPickerMsg(null); } : undefined}
        onReply={() => { if (pickerMsg) { setReplyToMsg(pickerMsg); setPickerMsg(null); } }}
        onClose={() => setPickerMsg(null)}
        colors={colors}
      />
    </KeyboardAvoidingView>
  );
}

// -- Pulsing recording dot ------------------------------------

function PulsingDot() {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View style={[styles.pulsingDot, { opacity }]} />
  );
}

// -- Styles ---------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerText: {
    textAlign: 'center',
    marginTop: 60,
    fontSize: 15,
  },
  headerAction: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 4,
  },

  // Read mode
  webviewContainer: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  webview: {
    flex: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorBody: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  errorButton: {
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 10,
  },
  errorButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  pendingBanner: {
    borderTopWidth: 0.5,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
  },
  pendingBannerText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  pendingBannerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pendingBannerBtn: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  pendingBannerBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  discussBar: {
    borderTopWidth: 0.5,
    paddingVertical: 14,
    paddingHorizontal: 20,
    paddingBottom: 30,
    alignItems: 'center',
    gap: 6,
  },
  discussButton: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  discussButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  discussHint: {
    fontSize: 13,
    marginTop: 2,
  },

  // Discuss mode
  discussContainer: {
    flex: 1,
  },
  promptNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  navArrow: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  navArrowText: {
    fontSize: 22,
    fontWeight: '600',
  },
  promptCounter: {
    fontSize: 14,
    fontWeight: '600',
  },
  discussScroll: {
    flex: 1,
  },
  discussScrollContent: {
    padding: 20,
    gap: 20,
  },
  promptTextCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 14,
    padding: 18,
  },
  promptDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  promptText: {
    flex: 1,
    fontSize: 17,
    lineHeight: 26,
    fontWeight: '500',
  },

  // Responses
  responsesList: {
    gap: 12,
  },
  responsesLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  responseItem: {
    gap: 3,
  },
  responseRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  responseContent: {
    flex: 1,
  },
  responseName: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  responseBubble: {
    borderRadius: 14,
    padding: 12,
    paddingHorizontal: 14,
  },
  responseText: {
    fontSize: 15,
    lineHeight: 22,
  },

  // Input bar
  discussInputBar: {
    padding: 12,
    borderTopWidth: 0.5,
    gap: 8,
  },
  archivedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderTopWidth: 0.5,
  },
  archivedText: {
    fontSize: 14,
    fontWeight: '500',
  },
  typingIndicator: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingHorizontal: 4,
    paddingBottom: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  inputActions: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-end',
  },
  micButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micIcon: {
    fontSize: 18,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },

  // Recording
  recordingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pulsingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E53935',
  },
  recordingTime: {
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stopRecordButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  stopRecordText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  // Next prompt hint
  nextPromptHint: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  nextPromptHintText: {
    fontSize: 14,
    fontWeight: '600',
  },

  // Star rating
  ratingSection: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  ratingTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  starRow: {
    flexDirection: 'row',
    gap: 8,
  },
  starBtn: {
    padding: 4,
  },
  starText: {
    fontSize: 32,
  },

  // Voice playback in response bubbles
  voicePlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voicePlayIcon: {
    fontSize: 20,
  },
  voicePlayInfo: {
    flex: 1,
    gap: 4,
  },
  voiceProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  voiceProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  voiceDurationText: {
    fontSize: 12,
  },

  // Voice preview (after recording, before sending)
  voicePreviewContainer: {
    gap: 12,
  },
  voicePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewPlayIcon: {
    fontSize: 20,
  },
  previewInfo: {
    flex: 1,
    gap: 2,
  },
  previewLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  previewDuration: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  previewActions: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
  },
  previewActionBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  previewActionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  previewSendBtn: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 8,
  },
  previewSendText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },

  // Editing
  editContainer: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  editInput: {
    fontSize: 15,
    lineHeight: 22,
    minHeight: 40,
    maxHeight: 120,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 16,
    marginTop: 8,
  },
  editActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  editedLabel: {
    fontSize: 11,
    marginTop: 3,
    marginLeft: 4,
  },
  editHistoryContainer: {
    borderWidth: 0.5,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  editHistoryTitle: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  editHistoryItem: {
    paddingVertical: 6,
  },
  editHistoryContent: {
    fontSize: 14,
    lineHeight: 20,
  },
  editHistoryTime: {
    fontSize: 11,
    marginTop: 2,
  },
});
