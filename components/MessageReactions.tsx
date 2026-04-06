/**
 * iMessage-style reaction picker, reaction badges, reply preview bar,
 * and reply quote components.
 */

import { palette } from '@/constants/Colors';
import type { GroupMessage, PersonalMessage, ReactionEmoji, ReactionSummary } from '@/lib/types';
import { REACTION_EMOJI } from '@/lib/types';
import React from 'react';
import {
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

// ─── Reaction Picker ────────────────────────────────────────
// Floating bar that appears on long-press above a message.

interface ReactionPickerProps {
  visible: boolean;
  onSelect: (emoji: ReactionEmoji) => void;
  onEdit?: () => void; // only for own messages
  onReply?: () => void;
  onReport?: () => void; // only for other users' messages
  onClose: () => void;
  colors: Record<string, string>;
}

export function ReactionPicker({
  visible,
  onSelect,
  onEdit,
  onReply,
  onReport,
  onClose,
  colors,
}: ReactionPickerProps) {
  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <Pressable style={styles.pickerBackdrop} onPress={onClose}>
        <View style={[styles.pickerContainer, { backgroundColor: colors.bgCard ?? '#FFFFFF' }]}>
          <View style={styles.pickerRow}>
            {REACTION_EMOJI.map((emoji) => (
              <Pressable
                key={emoji}
                style={styles.pickerEmoji}
                onPress={() => { onSelect(emoji); onClose(); }}
              >
                <Text style={styles.pickerEmojiText}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
          {(onReply || onEdit || onReport) && (
            <View style={[styles.pickerActions, { borderTopColor: colors.border ?? '#E8E5E0' }]}>
              {onReply && (
                <Pressable
                  style={styles.pickerActionBtn}
                  onPress={() => { onReply(); onClose(); }}
                >
                  <Text style={[styles.pickerActionText, { color: colors.textPrimary ?? '#1A1A1A' }]}>Reply</Text>
                </Pressable>
              )}
              {onEdit && (
                <Pressable
                  style={styles.pickerActionBtn}
                  onPress={() => { onEdit(); onClose(); }}
                >
                  <Text style={[styles.pickerActionText, { color: colors.textPrimary ?? '#1A1A1A' }]}>Edit</Text>
                </Pressable>
              )}
              {onReport && (
                <Pressable
                  style={styles.pickerActionBtn}
                  onPress={() => { onReport(); onClose(); }}
                >
                  <Text style={[styles.pickerActionText, { color: '#E53935' }]}>Report</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </Pressable>
    </Modal>
  );
}

// ─── Reaction Badges ────────────────────────────────────────
// Row of small emoji+count badges below a message bubble.

interface ReactionBadgesProps {
  reactions: ReactionSummary[];
  onToggle: (emoji: ReactionEmoji) => void;
  colors: Record<string, string>;
}

export function ReactionBadges({ reactions, onToggle, colors }: ReactionBadgesProps) {
  if (!reactions?.length) return null;

  return (
    <View style={styles.badgeRow}>
      {reactions.map((r) => (
        <Pressable
          key={r.emoji}
          style={[
            styles.badge,
            { backgroundColor: r.includesUser ? (colors.accentSubtle ?? '#FDF0EB') : (colors.bgSecondary ?? '#F7F5F2') },
            r.includesUser && { borderColor: palette.accent, borderWidth: 1 },
          ]}
          onPress={() => onToggle(r.emoji)}
        >
          <Text style={styles.badgeEmoji}>{r.emoji}</Text>
          {r.count > 1 && (
            <Text style={[styles.badgeCount, { color: colors.textTertiary ?? '#9B9B9B' }]}>{r.count}</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

// ─── Reply Preview Bar ──────────────────────────────────────
// Shown above the text input when the user is replying to a message.

interface ReplyPreviewBarProps {
  replyTo: GroupMessage | PersonalMessage;
  senderName: string;
  onDismiss: () => void;
  colors: Record<string, string>;
}

export function ReplyPreviewBar({ replyTo, senderName, onDismiss, colors }: ReplyPreviewBarProps) {
  const truncated = replyTo.content.length > 80
    ? replyTo.content.slice(0, 80) + '…'
    : replyTo.content;

  return (
    <View style={[styles.replyBar, { backgroundColor: colors.bgSecondary ?? '#F7F5F2', borderLeftColor: palette.accent }]}>
      <View style={styles.replyBarContent}>
        <Text style={[styles.replyBarLabel, { color: palette.accent }]}>
          Replying to {senderName}
        </Text>
        <Text style={[styles.replyBarText, { color: colors.textTertiary ?? '#9B9B9B' }]} numberOfLines={1}>
          {truncated}
        </Text>
      </View>
      <Pressable onPress={onDismiss} hitSlop={12} style={styles.replyBarDismiss}>
        <Text style={[styles.replyBarDismissText, { color: colors.textTertiary ?? '#9B9B9B' }]}>✕</Text>
      </Pressable>
    </View>
  );
}

// ─── Reply Quote ────────────────────────────────────────────
// Small accent-bar quote above a reply bubble, showing the parent content.

interface ReplyQuoteProps {
  parentContent: string;
  parentSenderName: string;
  colors: Record<string, string>;
}

export function ReplyQuote({ parentContent, parentSenderName, colors }: ReplyQuoteProps) {
  const truncated = parentContent.length > 60
    ? parentContent.slice(0, 60) + '…'
    : parentContent;

  return (
    <View style={[styles.replyQuote, { borderLeftColor: palette.accent, backgroundColor: colors.bgSecondary ?? '#F7F5F2' }]}>
      <Text style={[styles.replyQuoteName, { color: palette.accent }]}>{parentSenderName}</Text>
      <Text style={[styles.replyQuoteText, { color: colors.textTertiary ?? '#9B9B9B' }]} numberOfLines={1}>
        {truncated}
      </Text>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Reaction picker
  pickerBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  pickerContainer: {
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    minWidth: 280,
  },
  pickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  pickerEmoji: {
    padding: 8,
    borderRadius: 10,
  },
  pickerEmojiText: {
    fontSize: 28,
  },
  pickerActions: {
    borderTopWidth: 0.5,
    marginTop: 4,
    paddingTop: 6,
    paddingHorizontal: 12,
    gap: 2,
  },
  pickerActionBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  pickerActionText: {
    fontSize: 16,
    fontWeight: '500',
  },

  // Reaction badges
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
    marginLeft: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 2,
  },
  badgeEmoji: {
    fontSize: 14,
  },
  badgeCount: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Reply preview bar
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  replyBarContent: {
    flex: 1,
    gap: 2,
  },
  replyBarLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  replyBarText: {
    fontSize: 13,
  },
  replyBarDismiss: {
    padding: 4,
    marginLeft: 8,
  },
  replyBarDismissText: {
    fontSize: 16,
    fontWeight: '600',
  },

  // Reply quote
  replyQuote: {
    borderLeftWidth: 2,
    borderRadius: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  replyQuoteName: {
    fontSize: 11,
    fontWeight: '600',
  },
  replyQuoteText: {
    fontSize: 12,
  },
});
