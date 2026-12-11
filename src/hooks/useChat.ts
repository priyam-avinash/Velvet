import { useEffect, useCallback, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useShallow } from 'zustand/react/shallow';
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
  sendMedia: (
    localUri: string,
    type: 'image' | 'video' | 'voice',
    vanishAfterSeconds?: number,
  ) => Promise<void>;
  markMessageViewed: (messageId: string) => Promise<void>;
  loadMore: () => Promise<void>;
  isSubscribed: boolean;
}

// Module-level stable empty array — same reference every render, prevents infinite loop
const EMPTY_MSGS: Message[] = [];

// Only connect to backend for real UUID match IDs
const isValidUUID = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function useChat({ matchId, myProfileId }: UseChatOptions): UseChatReturn {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSubscribedRef = useRef(false);
  const validUUID = isValidUUID(matchId);

  // ── useShallow is REQUIRED here — selector returns an object, so without it
  //    Zustand creates a new object reference every render → infinite loop
  const { messages, addMessage, removeVanished, setMessages } = useChatStore(
    useShallow((s) => ({
      messages: s.messages[matchId] ?? EMPTY_MSGS,
      addMessage: s.addMessage,
      removeVanished: s.removeVanished,
      setMessages: s.setMessages,
    })),
  );

  // ── Load initial history ───────────────────────────────────
  useEffect(() => {
    if (!validUUID) return;
    getHistory(matchId)
      .then((history) => setMessages(matchId, history))
      .catch(console.error);
  }, [matchId, validUUID, setMessages]);

  // ── Realtime subscription ──────────────────────────────────
  useEffect(() => {
    if (!validUUID) return;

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
          addMessage(matchId, payload.new as Message);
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
  }, [matchId, validUUID, addMessage, removeVanished]);

  // ── Actions ────────────────────────────────────────────────
  const sendText = useCallback(
    async (content: string) => {
      if (!validUUID || !myProfileId) throw new Error('Not ready');
      const { error } = await supabase.from('messages').insert({
        match_id: matchId,
        sender_id: myProfileId,
        type: 'text',
        content,
      });
      if (error) throw new Error(error.message);
    },
    [matchId, myProfileId, validUUID],
  );

  const sendMedia = useCallback(
    async (
      localUri: string,
      type: 'image' | 'video' | 'voice',
      vanishAfterSeconds?: number,
    ) => {
      if (!validUUID) throw new Error('Not ready');
      const { sendMessage } = await import('../api/messages');
      await sendMessage({ matchId, type, mediaLocalUri: localUri, vanishAfterSeconds });
    },
    [matchId, validUUID],
  );

  const markMessageViewed = useCallback(async (messageId: string) => {
    await markViewed(messageId);
  }, []);

  const loadMore = useCallback(async () => {
    const oldest = messages[0];
    if (!oldest) return;
    const older = await getHistory(matchId, 50, oldest.created_at);
    setMessages(matchId, [...older, ...messages]);
  }, [matchId, messages, setMessages]);

  return {
    messages,
    sendText,
    sendMedia,
    markMessageViewed,
    loadMore,
    isSubscribed: isSubscribedRef.current,
  };
}
