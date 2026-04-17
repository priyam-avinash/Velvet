import { useEffect, useCallback, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getHistory, markViewed } from '../api/messages';
import type { Message } from '../types/database';
import { useChatStore } from '../store/useChatStore';

interface UseChatOptions {
  matchId: string;
  myProfileId: string;
}

interface UseChatReturn {
  messages: Message[];
  sendText: (content: string) => Promise<void>;
  sendMedia: (localUri: string, vanishAfterSeconds?: number) => Promise<void>;
  markMessageViewed: (messageId: string) => Promise<void>;
  loadMore: () => Promise<void>;
  isSubscribed: boolean;
}

export function useChat({ matchId, myProfileId }: UseChatOptions): UseChatReturn {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSubscribedRef = useRef(false);

  const { messages, addMessage, removeVanished, setMessages } = useChatStore(
    (s) => ({
      messages: s.messages[matchId] ?? [],
      addMessage: s.addMessage,
      removeVanished: s.removeVanished,
      setMessages: s.setMessages,
    }),
  );

  // ── Load initial history ───────────────────────────────────
  useEffect(() => {
    getHistory(matchId)
      .then((history) => setMessages(matchId, history))
      .catch(console.error);
  }, [matchId]);

  // ── Realtime subscription ──────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel(`chat:${matchId}`, { config: { broadcast: { ack: true } } })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          // Avoid duplicates from optimistic inserts
          addMessage(matchId, newMsg);
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          if (updated.vanished_at) {
            // Remove vanished media from the local list
            removeVanished(matchId, updated.id);
          }
        },
      )
      .subscribe((status) => {
        isSubscribedRef.current = status === 'SUBSCRIBED';
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      isSubscribedRef.current = false;
    };
  }, [matchId]);

  // ── Actions ────────────────────────────────────────────────
  const sendText = useCallback(
    async (content: string) => {
      const { error } = await supabase.from('messages').insert({
        match_id: matchId,
        sender_id: myProfileId,
        type: 'text',
        content,
      });
      if (error) throw new Error(error.message);
    },
    [matchId, myProfileId],
  );

  const sendMedia = useCallback(
    async (localUri: string, vanishAfterSeconds?: number) => {
      const { sendMessage } = await import('../api/messages');
      const ext = localUri.split('.').pop()?.toLowerCase() ?? 'bin';
      const type = ['mp4', 'mov', 'avi'].includes(ext) ? 'video' : 'image';
      await sendMessage({ matchId, type, mediaLocalUri: localUri, vanishAfterSeconds });
    },
    [matchId],
  );

  const markMessageViewed = useCallback(
    async (messageId: string) => {
      await markViewed(messageId);
    },
    [],
  );

  const loadMore = useCallback(async () => {
    const oldest = messages[0];
    if (!oldest) return;
    const older = await getHistory(matchId, 50, oldest.created_at);
    setMessages(matchId, [...older, ...messages]);
  }, [matchId, messages]);

  return {
    messages,
    sendText,
    sendMedia,
    markMessageViewed,
    loadMore,
    isSubscribed: isSubscribedRef.current,
  };
}
