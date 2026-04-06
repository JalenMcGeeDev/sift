import { AvatarDisplay } from '@/components/AvatarPicker';
import { ReactionBadges, ReactionPicker, ReplyPreviewBar, ReplyQuote } from '@/components/MessageReactions';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { DEMO_USER_ID, demoGroupMessages, isDemoMode } from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useGroupMessages, useTodayFind, useTodayGroup, useToggleGroupReaction } from '@/lib/queries/finds';
import { supabase } from '@/lib/supabase';
import type { GroupMessage, ReactionEmoji } from '@/lib/types';
import { CONTENT_TYPES } from '@/lib/types';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

// ── Audio helpers (safe for Expo Go) ─────────────────────────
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

function MessageBubble({
  message,
  isOwn,
  memberName,
  memberAvatarUrl,
  colors,
  onDoubleTap,
  onLongPress,
  onToggleReaction,
  allMessages,
  memberNameMap,
}: {
  message: GroupMessage;
  isOwn: boolean;
  memberName: string;
  memberAvatarUrl: string | null;
  colors: Record<string, string>;
  onDoubleTap: (msg: GroupMessage) => void;
  onLongPress: (msg: GroupMessage) => void;
  onToggleReaction: (messageId: string, emoji: ReactionEmoji) => void;
  allMessages: GroupMessage[];
  memberNameMap: Record<string, string>;
}) {
  const replyParent = message.reply_to ?? (message.reply_to_id ? allMessages.find((m) => m.id === message.reply_to_id) : null);

  if (isOwn) {
    return (
      <View style={[styles.messageBubble, styles.messageBubbleOwn]}>
        <Pressable
          onPress={() => onDoubleTap(message)}
          onLongPress={() => onLongPress(message)}
          delayLongPress={400}
        >
          {replyParent && (
            <ReplyQuote
              parentContent={'content' in replyParent ? replyParent.content : ''}
              parentSenderName={memberNameMap['user_id' in replyParent ? replyParent.user_id : ''] ?? 'Unknown'}
              colors={colors}
            />
          )}
          <View style={[
            styles.bubbleContent,
            { backgroundColor: colors.chatBubbleOwn },
          ]}>
            <Text style={[styles.messageText, { color: colors.textPrimary }]}>{message.content}</Text>
          </View>
          <ReactionBadges
            reactions={message.reactions ?? []}
            onToggle={(emoji) => onToggleReaction(message.id, emoji)}
            colors={colors}
          />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.messageBubble, styles.messageBubbleOther]}>
      <View style={styles.messageRow}>
        <AvatarDisplay avatarUrl={memberAvatarUrl} name={memberName} size={32} />
        <View style={styles.messageBubbleInner}>
          <Text style={[styles.messageSender, { color: palette.accent }]}>{memberName}</Text>
          <Pressable
            onPress={() => onDoubleTap(message)}
            onLongPress={() => onLongPress(message)}
            delayLongPress={400}
          >
            {replyParent && (
              <ReplyQuote
                parentContent={'content' in replyParent ? replyParent.content : ''}
                parentSenderName={memberNameMap['user_id' in replyParent ? replyParent.user_id : ''] ?? 'Unknown'}
                colors={colors}
              />
            )}
            <View style={[
              styles.bubbleContent,
              { backgroundColor: colors.chatBubbleOther, borderWidth: 1, borderColor: colors.border },
            ]}>
              <Text style={[styles.messageText, { color: colors.textPrimary }]}>{message.content}</Text>
            </View>
            <ReactionBadges
              reactions={message.reactions ?? []}
              onToggle={(emoji) => onToggleReaction(message.id, emoji)}
              colors={colors}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { user } = useAuth();
  const userId = user?.id ?? DEMO_USER_ID;

  const { data: find } = useTodayFind();
  const { data: group } = useTodayGroup();
  const { data: fetchedMessages } = useGroupMessages(group?.id ?? '');

  const [localMessages, setLocalMessages] = useState<GroupMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [currentPromptIndex, setCurrentPromptIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const recordingRef = useRef<any>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceUriMap = useRef<Record<string, string>>({});

  // Reaction picker state
  const [pickerMsg, setPickerMsg] = useState<GroupMessage | null>(null);
  const toggleGroupReaction = useToggleGroupReaction();

  // Reply state
  const [replyToMsg, setReplyToMsg] = useState<GroupMessage | null>(null);

  // Double-tap tracking
  const lastTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

  const messages = useMemo(() => {
    const base = isDemoMode() ? demoGroupMessages : (fetchedMessages ?? []);
    return [...base, ...localMessages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [fetchedMessages, localMessages]);

  const memberNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (group) {
      for (const m of group.members) {
        map[m.id] = formatDisplayName(m.first_name, m.last_name);
      }
    }
    return map;
  }, [group]);

  const memberAvatarMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    if (group) {
      for (const m of group.members) {
        map[m.id] = m.avatar_url;
      }
    }
    return map;
  }, [group]);

  const currentPrompt = find?.prompts?.[currentPromptIndex] ?? null;
  const isFreeWrite = find ? currentPromptIndex === find.prompts.length : false;
  const typeInfo = find ? CONTENT_TYPES[find.content_type] : null;

  const handleSend = useCallback(async () => {
    if (!inputText.trim() || !group) return;

    const content = inputText.trim();
    const localId = `local-${Date.now()}`;
    const replyId = replyToMsg?.id ?? null;

    const newMsg: GroupMessage = {
      id: localId,
      group_id: group.id,
      user_id: userId,
      content,
      prompt_index: currentPromptIndex,
      reply_to_id: replyId,
      created_at: new Date().toISOString(),
      upvotes: 0,
      downvotes: 0,
      user_vote: null,
      reactions: [],
      reply_to: replyToMsg ? { content: replyToMsg.content, user_id: replyToMsg.user_id } : null,
    };

    setLocalMessages((prev) => [...prev, newMsg]);
    setInputText('');
    setReplyToMsg(null);

    // Unlock next prompt after responding
    if (find && currentPromptIndex < find.prompts.length) {
      setCurrentPromptIndex((i) => i + 1);
    }

    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);

    // Persist to Supabase
    if (!isDemoMode()) {
      const insertPayload: any = {
        group_id: group.id,
        user_id: userId,
        content,
        prompt_index: currentPromptIndex,
      };
      if (replyId) insertPayload.reply_to_id = replyId;

      const { data, error } = await supabase
        .from('group_messages')
        .insert(insertPayload)
        .select()
        .single();

      if (!error && data) {
        setLocalMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, id: data.id } : m))
        );
      }
    }
  }, [inputText, group, userId, currentPromptIndex, find, replyToMsg]);

  const handleToggleReaction = useCallback((messageId: string, emoji: ReactionEmoji) => {
    toggleGroupReaction(messageId, emoji, group?.id ?? '');
  }, [group, toggleGroupReaction]);

  const handleDoubleTap = useCallback((msg: GroupMessage) => {
    const now = Date.now();
    const prev = lastTapRef.current;
    if (prev.id === msg.id && now - prev.time < 350) {
      handleToggleReaction(msg.id, '👍');
      lastTapRef.current = { id: '', time: 0 };
    } else {
      lastTapRef.current = { id: msg.id, time: now };
    }
  }, [handleToggleReaction]);

  const handleLongPress = useCallback((msg: GroupMessage) => {
    setPickerMsg(msg);
  }, []);

  const formatDuration = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  const toggleRecording = useCallback(async () => {
    const mod = getExpoAudio();

    if (isRecording) {
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }

      const duration = recordingDuration;
      let uri: string | null = null;

      if (mod && recordingRef.current) {
        await recordingRef.current.stop();
        uri = recordingRef.current.uri;
        recordingRef.current = null;
        await mod.setAudioModeAsync({ allowsRecording: false });
      }

      setRecordingDuration(0);
      if (duration < 1) return;

      // Send voice note immediately
      if (group) {
        const localId = `local-voice-${Date.now()}`;
        const content = `🎤 Voice note (${formatDuration(duration)})`;
        if (uri) voiceUriMap.current[localId] = uri;

        const newMsg: GroupMessage = {
          id: localId,
          group_id: group.id,
          user_id: userId,
          content,
          prompt_index: currentPromptIndex,
          reply_to_id: null,
          created_at: new Date().toISOString(),
          upvotes: 0,
          downvotes: 0,
          user_vote: null,
        };
        setLocalMessages((prev) => [...prev, newMsg]);

        if (find && currentPromptIndex < find.prompts.length) {
          setCurrentPromptIndex((i) => i + 1);
        }

        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);

        // Persist
        if (!isDemoMode()) {
          const { data, error } = await supabase
            .from('group_messages')
            .insert({
              group_id: group.id,
              user_id: userId,
              content,
              prompt_index: currentPromptIndex,
            })
            .select()
            .single();

          if (!error && data) {
            if (uri) {
              voiceUriMap.current[data.id] = uri;
              delete voiceUriMap.current[localId];
            }
            setLocalMessages((prev) =>
              prev.map((m) => (m.id === localId ? { ...m, id: data.id } : m))
            );
          }
        }
      }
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
  }, [isRecording, recordingDuration, group, userId, currentPromptIndex, find]);

  if (!find || !group) {
    return (
      <View style={[styles.container, styles.emptyContainer, { backgroundColor: colors.bgPrimary }]}>
        <Text style={[styles.emptyIcon]}>💬</Text>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No group today</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          You're not matched with a group right now. Head to Today to reflect on your find — group discussions happen periodically.
        </Text>
      </View>
    );
  }

  const isClosed = group.is_closed || new Date(group.closes_at) < new Date();

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {/* Pinned find header */}
      <Pressable
        style={[styles.findHeader, { backgroundColor: colors.bgSecondary, borderBottomColor: colors.border }]}
        onPress={() => router.push(`/find/${find.id}`)}
      >
        <View style={styles.findHeaderContent}>
          {typeInfo && (
            <Text style={[styles.findHeaderType, { color: palette[typeInfo.color] }]}>
              {typeInfo.icon} {typeInfo.label}
            </Text>
          )}
          <Text style={[styles.findHeaderTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {find.title}
          </Text>
        </View>
        <Text style={[styles.findHeaderArrow, { color: colors.textTertiary }]}>›</Text>
      </Pressable>

      {/* Current prompt */}
      {(currentPrompt || isFreeWrite) && (
        <View style={[styles.promptBar, { backgroundColor: colors.promptBg, borderBottomColor: colors.border }]}>
          <Text style={[styles.promptNumber, { color: palette.accent }]}>
            {isFreeWrite ? 'Free Write' : `Prompt ${currentPromptIndex + 1} of ${find.prompts.length}`}
          </Text>
          <Text style={[styles.promptContent, { color: isFreeWrite ? colors.textTertiary : colors.textPrimary }]}>
            {isFreeWrite ? 'Discuss anything \u2014 no prompt needed.' : currentPrompt}
          </Text>
        </View>
      )}

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messageList}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            isOwn={item.user_id === userId}
            memberName={memberNameMap[item.user_id] ?? 'Unknown'}
            memberAvatarUrl={memberAvatarMap[item.user_id] ?? null}
            colors={colors}
            onDoubleTap={handleDoubleTap}
            onLongPress={handleLongPress}
            onToggleReaction={handleToggleReaction}
            allMessages={messages}
            memberNameMap={memberNameMap}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyMessagesContainer}>
            <Text style={[styles.emptyMessagesText, { color: colors.textTertiary }]}>
              No messages yet. Be the first to respond to the prompt.
            </Text>
          </View>
        }
      />

      {/* Input */}
      {!isClosed ? (
        <View style={[styles.inputBar, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border }]}>
          {/* Reply preview bar */}
          {replyToMsg && (
            <ReplyPreviewBar
              replyTo={replyToMsg}
              senderName={memberNameMap[replyToMsg.user_id] ?? 'Unknown'}
              onDismiss={() => setReplyToMsg(null)}
              colors={colors}
            />
          )}
          {isRecording ? (
            <>
              <View style={styles.recordingRow}>
                <View style={styles.recordingDot} />
                <Text style={[styles.recordingTime, { color: colors.textPrimary }]}>
                  {formatDuration(recordingDuration)}
                </Text>
                <Text style={[styles.recordingLabel, { color: colors.textTertiary }]}>Recording...</Text>
              </View>
              <Pressable
                style={[styles.sendButton, { backgroundColor: '#E53935' }]}
                onPress={toggleRecording}
              >
                <Text style={styles.sendButtonText}>◼</Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                style={[styles.textInput, { color: colors.textPrimary, backgroundColor: colors.bgPrimary, borderColor: colors.border }]}
                value={inputText}
                onChangeText={setInputText}
                placeholder="Share your thoughts..."
                placeholderTextColor={colors.textTertiary}
                multiline
                maxLength={2000}
              />
              <Pressable
                style={[styles.micButton, { backgroundColor: colors.bgPrimary, borderColor: colors.border }]}
                onPress={toggleRecording}
              >
                <Text style={styles.micIcon}>🎤</Text>
              </Pressable>
              <Pressable
                style={[styles.sendButton, { backgroundColor: inputText.trim() ? palette.accent : colors.border }]}
                onPress={handleSend}
                disabled={!inputText.trim()}
              >
                <Text style={styles.sendButtonText}>↑</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={[styles.closedBar, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border }]}>
          <Text style={[styles.closedText, { color: colors.textTertiary }]}>
            This group chat has closed.
          </Text>
        </View>
      )}
      <ReactionPicker
        visible={!!pickerMsg}
        onSelect={(emoji) => { if (pickerMsg) handleToggleReaction(pickerMsg.id, emoji); }}
        onReply={() => { if (pickerMsg) { setReplyToMsg(pickerMsg); setPickerMsg(null); } }}
        onClose={() => setPickerMsg(null)}
        colors={colors}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  findHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 0.5,
  },
  findHeaderContent: {
    flex: 1,
  },
  findHeaderType: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  findHeaderTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  findHeaderArrow: {
    fontSize: 22,
    fontWeight: '300',
    marginLeft: 8,
  },
  promptBar: {
    padding: 16,
    borderBottomWidth: 0.5,
  },
  promptNumber: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  promptContent: {
    fontSize: 15,
    lineHeight: 22,
  },
  messageList: {
    padding: 16,
    paddingBottom: 8,
  },
  messageBubble: {
    marginBottom: 16,
    maxWidth: '85%',
  },
  messageRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  messageBubbleInner: {
    flex: 1,
  },
  messageBubbleOwn: {
    alignSelf: 'flex-end',
  },
  messageBubbleOther: {
    alignSelf: 'flex-start',
  },
  messageSender: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
    marginLeft: 4,
  },
  bubbleContent: {
    borderRadius: 14,
    padding: 12,
    paddingHorizontal: 14,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 21,
  },
  emptyMessagesContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyMessagesText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    borderTopWidth: 0.5,
    gap: 8,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  micButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micIcon: {
    fontSize: 16,
  },
  recordingRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E53935',
  },
  recordingTime: {
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  recordingLabel: {
    fontSize: 14,
  },
  closedBar: {
    padding: 16,
    borderTopWidth: 0.5,
    alignItems: 'center',
  },
  closedText: {
    fontSize: 14,
  },
});
