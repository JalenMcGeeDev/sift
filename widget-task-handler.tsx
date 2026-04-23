import { DailyFindWidget } from '@/components/widgets/DailyFindWidget';
import { supabase } from '@/lib/supabase';
import type { Find } from '@/lib/types';
import * as Linking from 'expo-linking';
import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

function startOfTodayISO(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

async function fetchPersonalFind(userId: string): Promise<Find | null> {
  const { data, error } = await supabase
    .from('personal_find_deliveries')
    .select(`
      delivered_at,
      find:finds (
        id, title, url, content_type, thumbnail_url,
        source_name, category, prompts
      )
    `)
    .eq('user_id', userId)
    .gte('delivered_at', startOfTodayISO())
    .order('delivered_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data?.find) return null;

  const find = data.find as any;
  return {
    id: find.id,
    title: find.title,
    url: find.url,
    content_type: find.content_type,
    thumbnail_url: find.thumbnail_url,
    source_name: find.source_name,
    category: find.category,
    prompts: find.prompts,
    delivered_at: data.delivered_at,
    chat_closes_at: '',
  } as Find;
}

async function fetchGroupFind(userId: string): Promise<Find | null> {
  const { data, error } = await supabase
    .from('group_find_deliveries')
    .select(`
      delivered_at,
      chat_closes_at,
      find:finds (
        id, title, url, content_type, thumbnail_url,
        source_name, category, prompts
      )
    `)
    .eq('user_id', userId)
    .gte('delivered_at', new Date(Date.now() - 86400000).toISOString())
    .order('delivered_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data?.find) return null;

  const find = data.find as any;
  return {
    id: find.id,
    title: find.title,
    url: find.url,
    content_type: find.content_type,
    thumbnail_url: find.thumbnail_url,
    source_name: find.source_name,
    category: find.category,
    prompts: find.prompts,
    delivered_at: data.delivered_at,
    chat_closes_at: data.chat_closes_at,
  } as Find;
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const widgetName = props.widgetInfo.widgetName;

  if (widgetName !== 'DailyFindWidget') return;

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      let personalFind: Find | null = null;
      let groupFind: Find | null = null;

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const userId = session.user.id;
          [personalFind, groupFind] = await Promise.all([
            fetchPersonalFind(userId),
            fetchGroupFind(userId),
          ]);
        }
      } catch (e) {
        console.warn('[Widget] Failed to fetch finds:', e);
      }

      props.renderWidget(
        <DailyFindWidget personalFind={personalFind} groupFind={groupFind} />
      );
      break;
    }

    case 'WIDGET_CLICK': {
      const action = props.clickAction;

      if (action === 'OPEN_FIND' && props.clickActionData) {
        try {
          const { findId, mode } = JSON.parse(props.clickActionData);
          if (findId) {
            const url = Linking.createURL(`find/${findId}`, {
              queryParams: { mode: mode ?? 'personal' },
            });
            await Linking.openURL(url);
          }
        } catch (e) {
          // Fallback: just open the app
          await Linking.openURL(Linking.createURL(''));
        }
      } else if (action === 'OPEN_APP') {
        await Linking.openURL(Linking.createURL(''));
      }
      break;
    }

    default:
      break;
  }
}
