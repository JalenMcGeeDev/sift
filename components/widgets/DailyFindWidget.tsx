import type { ContentType, Find, InterestCategory } from '@/lib/types';
import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

const CONTENT_TYPE_ICONS: Record<ContentType, string> = {
  article: '◉',
  video: '▶',
  podcast: '🎙',
};

const CONTENT_TYPE_COLORS: Record<ContentType, string> = {
  article: '#D4714E',
  video: '#E25D5D',
  podcast: '#7C5CBF',
};

const CATEGORY_EMOJI: Record<InterestCategory, string> = {
  science: '🔬',
  technology: '💻',
  culture: '🎭',
  philosophy: '🤔',
  design: '🎨',
  politics: '🏛️',
  health: '🧬',
  history: '📜',
  art: '🖼️',
  business: '📊',
};

interface FindRowProps {
  find: Find;
  label: 'Yours' | 'Group';
  mode: 'personal' | 'group';
}

function FindRow({ find, label, mode }: FindRowProps) {
  const pillColor = label === 'Yours' ? '#D4714E' : '#5B7FD4';
  const pillBg = label === 'Yours' ? '#FDF0EB' : '#EBF0FD';
  const typeIcon = CONTENT_TYPE_ICONS[find.content_type] ?? '◉';
  const typeColor = CONTENT_TYPE_COLORS[find.content_type] ?? '#D4714E';
  const emoji = CATEGORY_EMOJI[find.category] ?? '';

  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        flexDirection: 'column',
        padding: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        marginTop: 8,
      }}
      clickAction="OPEN_FIND"
      clickActionData={JSON.stringify({ findId: find.id, mode })}
    >
      {/* Top row: label pill + content type */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
          marginBottom: 6,
        }}
      >
        {/* Label pill */}
        <FlexWidget
          style={{
            backgroundColor: pillBg,
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          <TextWidget
            text={label}
            style={{
              fontSize: 11,
              fontWeight: '600',
              color: pillColor,
            }}
          />
        </FlexWidget>

        {/* Content type badge */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginLeft: 8,
          }}
        >
          <TextWidget
            text={typeIcon}
            style={{ fontSize: 11, color: typeColor }}
          />
          <TextWidget
            text={find.content_type.charAt(0).toUpperCase() + find.content_type.slice(1)}
            style={{
              fontSize: 11,
              color: '#6B6B6B',
              marginLeft: 3,
            }}
          />
        </FlexWidget>

        {/* Category emoji */}
        {emoji ? (
          <TextWidget
            text={emoji}
            style={{ fontSize: 12, marginLeft: 'auto' }}
          />
        ) : null}
      </FlexWidget>

      {/* Title */}
      <TextWidget
        text={find.title}
        style={{
          fontSize: 14,
          fontWeight: '600',
          color: '#1A1A1A',
          marginBottom: 3,
        }}
        maxLines={2}
      />

      {/* Source */}
      <TextWidget
        text={find.source_name}
        style={{
          fontSize: 12,
          color: '#6B6B6B',
        }}
        maxLines={1}
      />
    </FlexWidget>
  );
}

export interface DailyFindWidgetProps {
  personalFind: Find | null;
  groupFind: Find | null;
}

export function DailyFindWidget({ personalFind, groupFind }: DailyFindWidgetProps) {
  const hasFinds = personalFind || groupFind;

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        backgroundColor: '#F7F5F2',
        borderRadius: 16,
        padding: 14,
      }}
      clickAction={hasFinds ? undefined : 'OPEN_APP'}
    >
      {/* Header */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text="Find"
          style={{
            fontSize: 16,
            fontWeight: '700',
            color: '#D4714E',
          }}
        />
        <TextWidget
          text="Today"
          style={{
            fontSize: 14,
            fontWeight: '500',
            color: '#6B6B6B',
            marginLeft: 6,
          }}
        />
      </FlexWidget>

      {hasFinds ? (
        <>
          {personalFind && (
            <FindRow
              find={personalFind}
              label="Yours"
              mode="personal"
            />
          )}
          {groupFind && (
            <FindRow
              find={groupFind}
              label="Group"
              mode="group"
            />
          )}
        </>
      ) : (
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <TextWidget
            text="No finds yet today"
            style={{
              fontSize: 14,
              color: '#9B9B9B',
            }}
          />
          <TextWidget
            text="Check back soon!"
            style={{
              fontSize: 12,
              color: '#9B9B9B',
              marginTop: 4,
            }}
          />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
