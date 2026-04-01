import { palette } from '@/constants/Colors';
import {
    DEFAULT_AVATARS,
    type DefaultAvatar,
    makeDefaultAvatarUrl,
    pickImageFromCamera,
    pickImageFromLibrary,
    resolveAvatar,
    uploadAvatar,
} from '@/lib/avatar';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

interface AvatarPickerProps {
  visible: boolean;
  currentAvatarUrl: string | null;
  userId: string;
  onSelect: (avatarUrl: string) => void;
  onClose: () => void;
  /** Colors from the current theme */
  colors: Record<string, string>;
}

export function AvatarPicker({ visible, currentAvatarUrl, userId, onSelect, onClose, colors }: AvatarPickerProps) {
  const [isUploading, setIsUploading] = useState(false);

  const handleDefaultSelect = useCallback((avatar: DefaultAvatar) => {
    onSelect(makeDefaultAvatarUrl(avatar.id));
    onClose();
  }, [onSelect, onClose]);

  const handleUpload = useCallback(async (source: 'library' | 'camera') => {
    const uri = source === 'camera'
      ? await pickImageFromCamera()
      : await pickImageFromLibrary();

    if (!uri) return;

    setIsUploading(true);
    try {
      const publicUrl = await uploadAvatar(userId, uri);
      onSelect(publicUrl);
      onClose();
    } catch (err) {
      console.error('[AvatarPicker] Upload failed:', err);
    } finally {
      setIsUploading(false);
    }
  }, [userId, onSelect, onClose]);

  const resolved = resolveAvatar(currentAvatarUrl);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={pickerStyles.overlay}>
        <View style={[pickerStyles.modal, { backgroundColor: colors.bgSecondary }]}>
          <Text style={[pickerStyles.title, { color: colors.textPrimary }]}>Choose your avatar</Text>
          <Text style={[pickerStyles.subtitle, { color: colors.textSecondary }]}>
            Pick a default avatar or upload your own photo.
          </Text>

          {/* Current avatar preview */}
          <View style={pickerStyles.previewRow}>
            <View style={[pickerStyles.previewCircle, { backgroundColor: palette.accentSubtle }]}>
              {resolved.type === 'default' ? (
                <Text style={pickerStyles.previewEmoji}>{resolved.avatar.emoji}</Text>
              ) : resolved.type === 'remote' ? (
                <Image source={{ uri: resolved.uri }} style={pickerStyles.previewImage} />
              ) : (
                <Ionicons name="person" size={32} color={palette.accent} />
              )}
            </View>
          </View>

          {/* Upload buttons */}
          <View style={pickerStyles.uploadRow}>
            <Pressable
              style={[pickerStyles.uploadBtn, { backgroundColor: palette.accent }]}
              onPress={() => handleUpload('library')}
              disabled={isUploading}
            >
              <Ionicons name="images-outline" size={18} color="#fff" />
              <Text style={pickerStyles.uploadBtnText}>Photo Library</Text>
            </Pressable>
            <Pressable
              style={[pickerStyles.uploadBtn, { backgroundColor: palette.accent }]}
              onPress={() => handleUpload('camera')}
              disabled={isUploading}
            >
              <Ionicons name="camera-outline" size={18} color="#fff" />
              <Text style={pickerStyles.uploadBtnText}>Camera</Text>
            </Pressable>
          </View>

          {isUploading && (
            <View style={pickerStyles.uploadingRow}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={[pickerStyles.uploadingText, { color: colors.textTertiary }]}>Uploading...</Text>
            </View>
          )}

          {/* Divider */}
          <View style={[pickerStyles.divider, { backgroundColor: colors.border }]} />

          {/* Default avatars grid */}
          <Text style={[pickerStyles.sectionLabel, { color: colors.textTertiary }]}>Or pick a default</Text>
          <ScrollView
            style={pickerStyles.gridScroll}
            contentContainerStyle={pickerStyles.grid}
            showsVerticalScrollIndicator={false}
          >
            {DEFAULT_AVATARS.map((avatar) => {
              const isSelected = currentAvatarUrl === makeDefaultAvatarUrl(avatar.id);
              return (
                <Pressable
                  key={avatar.id}
                  style={[
                    pickerStyles.avatarOption,
                    { backgroundColor: avatar.bg },
                    isSelected && pickerStyles.avatarOptionSelected,
                  ]}
                  onPress={() => handleDefaultSelect(avatar)}
                >
                  <Text style={pickerStyles.avatarEmoji}>{avatar.emoji}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Cancel */}
          <Pressable style={pickerStyles.cancelBtn} onPress={onClose}>
            <Text style={[pickerStyles.cancelBtnText, { color: colors.textTertiary }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ── Reusable Avatar Display Component ───────────────────────

interface AvatarDisplayProps {
  avatarUrl: string | null | undefined;
  name: string;
  size: number;
  /** Fallback background color for initials */
  fallbackBg?: string;
  /** Fallback text color for initials */
  fallbackColor?: string;
}

export function AvatarDisplay({
  avatarUrl,
  name,
  size,
  fallbackBg = palette.accent,
  fallbackColor = '#FFFFFF',
}: AvatarDisplayProps) {
  const resolved = resolveAvatar(avatarUrl);
  const fontSize = size * 0.42;
  const emojiSize = size * 0.5;

  if (resolved.type === 'remote') {
    return (
      <Image
        source={{ uri: resolved.uri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
        }}
        contentFit="cover"
      />
    );
  }

  if (resolved.type === 'default') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: resolved.avatar.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Text style={{ fontSize: emojiSize }}>{resolved.avatar.emoji}</Text>
      </View>
    );
  }

  // Fallback: initials
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fallbackBg,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text
        style={{
          fontSize,
          fontWeight: '600',
          color: fallbackColor,
        }}
      >
        {name?.[0]?.toUpperCase() ?? '?'}
      </Text>
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────

const pickerStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modal: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    padding: 24,
    maxHeight: '85%',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  previewRow: {
    alignItems: 'center',
    marginBottom: 16,
  },
  previewCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  previewEmoji: {
    fontSize: 36,
  },
  previewImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  uploadRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  uploadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 10,
  },
  uploadBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  uploadingText: {
    fontSize: 13,
  },
  divider: {
    height: 1,
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  gridScroll: {
    maxHeight: 200,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 8,
  },
  avatarOption: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarOptionSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  avatarEmoji: {
    fontSize: 26,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '500',
  },
});
