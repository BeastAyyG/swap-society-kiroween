'use client';

import {
    collection,
    doc,
    addDoc,
    getDoc,
    getDocs,
    updateDoc,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    Timestamp,
    onSnapshot,
    type Unsubscribe,
    increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Message, Conversation } from '@/types';

// ── Helpers ────────────────────────────────────────────

function tsToString(val: unknown): string {
    if (val instanceof Timestamp) return val.toDate().toISOString();
    if (typeof val === 'string') return val;
    return new Date().toISOString();
}

function docToConversation(id: string, data: Record<string, unknown>): Conversation {
    return {
        id,
        participants: (data.participants as string[]) ?? [],
        participantNames: (data.participantNames as Record<string, string>) ?? {},
        participantAvatars: (data.participantAvatars as Record<string, string>) ?? {},
        lastMessage: (data.lastMessage as string) ?? '',
        lastMessageAt: tsToString(data.lastMessageAt),
        unreadCount: (data.unreadCount as Record<string, number>) ?? {},
    };
}

function docToMessage(id: string, data: Record<string, unknown>): Message {
    return {
        id,
        senderId: (data.senderId as string) ?? '',
        senderName: (data.senderName as string) ?? '',
        senderAvatar: (data.senderAvatar as string) ?? '',
        text: (data.text as string) ?? '',
        listingId: data.listingId as string | undefined,
        listingTitle: data.listingTitle as string | undefined,
        read: (data.read as boolean) ?? false,
        createdAt: tsToString(data.createdAt),
    };
}

const LOCAL_CONVERSATIONS_KEY = 'swapsociety_conversations';
const LOCAL_MESSAGES_KEY = 'swapsociety_messages';

function getLocalConvs(): Conversation[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(LOCAL_CONVERSATIONS_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
}

function saveLocalConvs(convs: Conversation[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(LOCAL_CONVERSATIONS_KEY, JSON.stringify(convs));
        window.dispatchEvent(new CustomEvent('swapsociety_msg_update'));
    } catch (e) {
        console.error('Error saving local conversations:', e);
    }
}

function getLocalMsgs(convId: string): Message[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(`${LOCAL_MESSAGES_KEY}_${convId}`);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
}

function saveLocalMsgs(convId: string, msgs: Message[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(`${LOCAL_MESSAGES_KEY}_${convId}`, JSON.stringify(msgs));
        window.dispatchEvent(new CustomEvent('swapsociety_msg_update'));
    } catch (e) {
        console.error('Error saving local messages:', e);
    }
}

// ── Find or create a conversation ──────────────────────

export async function findOrCreateConversation(
    currentUserId: string,
    currentUserName: string,
    currentUserAvatar: string,
    otherUserId: string,
    otherUserName: string,
    otherUserAvatar: string,
    listingId?: string,
    listingTitle?: string,
    // D2: required when the SELLER starts the chat. Rules only let a seller open
    // a conversation with someone who actually bid on that listing, so the bid
    // is the anchor that proves the relationship.
    bidId?: string,
): Promise<string> {
    const local = getLocalConvs();
    const existing = local.find(
        (c) =>
            c.participants.includes(currentUserId) &&
            c.participants.includes(otherUserId)
    );

    if (existing) {
        return existing.id;
    }

    const newConvId = `conv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const newConv: Conversation = {
        id: newConvId,
        participants: [currentUserId, otherUserId],
        participantNames: {
            [currentUserId]: currentUserName,
            [otherUserId]: otherUserName,
        },
        participantAvatars: {
            [currentUserId]: currentUserAvatar,
            [otherUserId]: otherUserAvatar,
        },
        lastMessage: listingTitle ? `Interested in "${listingTitle}"` : 'New conversation started',
        lastMessageAt: now,
        unreadCount: {
            [currentUserId]: 0,
            [otherUserId]: 1,
        },
    };

    saveLocalConvs([newConv, ...local]);

    // Initial message
    const initialMsg: Message = {
        id: `msg_${Date.now()}`,
        senderId: currentUserId,
        senderName: currentUserName,
        senderAvatar: currentUserAvatar,
        text: listingTitle ? `Hi! I'm interested in "${listingTitle}". Is it still available?` : 'Hi!',
        listingId,
        listingTitle,
        read: false,
        createdAt: now,
    };
    saveLocalMsgs(newConvId, [initialMsg]);

    // Also persist to Firebase if configured
    if (db) {
        try {
            const convData = {
                participants: [currentUserId, otherUserId],
                participantIds: [currentUserId, otherUserId],
                participantNames: {
                    [currentUserId]: currentUserName,
                    [otherUserId]: otherUserName,
                },
                participantAvatars: {
                    [currentUserId]: currentUserAvatar,
                    [otherUserId]: otherUserAvatar,
                },
                lastMessage: newConv.lastMessage,
                lastMessageAt: serverTimestamp(),
                unreadCount: newConv.unreadCount,
                listingId: listingId || null,
                listingTitle: listingTitle || null,
                // Only written when present: the rule treats an absent bidId as
                // "no bid anchor", which is the buyer-initiated shape.
                ...(bidId ? { bidId } : {}),
            };
            const docRef = await addDoc(collection(db, 'conversations'), convData);
            await addDoc(collection(db, 'conversations', docRef.id, 'messages'), {
                ...initialMsg,
                createdAt: serverTimestamp(),
            });
            return docRef.id;
        } catch (err) {
            console.warn('Firebase findOrCreateConversation error, saved locally:', err);
        }
    }

    return newConvId;
}

// ── Get conversations for a user ───────────────────────

export async function getConversations(userId: string): Promise<Conversation[]> {
    const local = getLocalConvs().filter((c) => c.participants.includes(userId));

    if (!db) return local;

    try {
        const q = query(
            collection(db, 'conversations'),
            where('participantIds', 'array-contains', userId),
            orderBy('lastMessageAt', 'desc'),
            limit(50),
        );
        const snapshot = await getDocs(q);
        const remote = snapshot.docs.map((d) =>
            docToConversation(d.id, d.data() as Record<string, unknown>)
        );
        const map = new Map<string, Conversation>();
        local.forEach((c) => map.set(c.id, c));
        remote.forEach((c) => map.set(c.id, c));
        return Array.from(map.values());
    } catch (err) {
        console.error('getConversations error:', err);
        return local;
    }
}

// ── Subscribe to conversations (real-time) ─────────────

export function subscribeToConversations(
    userId: string,
    callback: (convs: Conversation[]) => void,
): Unsubscribe {
    // Deliver local immediately
    getConversations(userId).then(callback);

    const handleLocalUpdate = () => {
        getConversations(userId).then(callback);
    };

    if (typeof window !== 'undefined') {
        window.addEventListener('swapsociety_msg_update', handleLocalUpdate);
    }

    if (!db) {
        return () => {
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    }

    try {
        const q = query(
            collection(db, 'conversations'),
            where('participantIds', 'array-contains', userId),
            orderBy('lastMessageAt', 'desc'),
            limit(50),
        );

        const unsub = onSnapshot(q, (snapshot) => {
            const convs = snapshot.docs.map((d) =>
                docToConversation(d.id, d.data() as Record<string, unknown>)
            );
            callback(convs);
        }, (err) => {
            console.error('subscribeToConversations error:', err);
        });

        return () => {
            unsub();
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    } catch {
        return () => {
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    }
}

// ── Get messages in a conversation ─────────────────────

export async function getMessages(conversationId: string): Promise<Message[]> {
    const local = getLocalMsgs(conversationId);

    if (!db) return local;

    try {
        const q = query(
            collection(db, 'conversations', conversationId, 'messages'),
            orderBy('createdAt', 'asc'),
            limit(100),
        );
        const snapshot = await getDocs(q);
        const remote = snapshot.docs.map((d) =>
            docToMessage(d.id, d.data() as Record<string, unknown>)
        );
        const map = new Map<string, Message>();
        local.forEach((m) => map.set(m.id, m));
        remote.forEach((m) => map.set(m.id, m));
        return Array.from(map.values()).sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
    } catch (err) {
        console.error('getMessages error:', err);
        return local;
    }
}

// ── Subscribe to messages (real-time) ──────────────────

export function subscribeToMessages(
    conversationId: string,
    callback: (msgs: Message[]) => void,
): Unsubscribe {
    // Deliver local immediately
    getMessages(conversationId).then(callback);

    const handleLocalUpdate = () => {
        getMessages(conversationId).then(callback);
    };

    if (typeof window !== 'undefined') {
        window.addEventListener('swapsociety_msg_update', handleLocalUpdate);
    }

    if (!db) {
        return () => {
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    }

    try {
        const q = query(
            collection(db, 'conversations', conversationId, 'messages'),
            orderBy('createdAt', 'asc'),
            limit(200),
        );

        const unsub = onSnapshot(q, (snapshot) => {
            const msgs = snapshot.docs.map((d) =>
                docToMessage(d.id, d.data() as Record<string, unknown>)
            );
            callback(msgs);
        }, (err) => {
            console.error('subscribeToMessages error:', err);
        });

        return () => {
            unsub();
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    } catch {
        return () => {
            if (typeof window !== 'undefined') {
                window.removeEventListener('swapsociety_msg_update', handleLocalUpdate);
            }
        };
    }
}

// ── Send a message ─────────────────────────────────────

export async function sendMessage(
    conversationId: string,
    senderId: string,
    senderName: string,
    senderAvatar: string,
    text: string,
    listingId?: string,
    listingTitle?: string,
): Promise<void> {
    const now = new Date().toISOString();
    const newMsg: Message = {
        id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        senderId,
        senderName,
        senderAvatar,
        text,
        listingId,
        listingTitle,
        read: false,
        createdAt: now,
    };

    // 1. Update local messages
    const currentMsgs = getLocalMsgs(conversationId);
    saveLocalMsgs(conversationId, [...currentMsgs, newMsg]);

    // 2. Update local conversation lastMessage
    const convs = getLocalConvs();
    const updatedConvs = convs.map((c) =>
        c.id === conversationId ? { ...c, lastMessage: text, lastMessageAt: now } : c
    );
    saveLocalConvs(updatedConvs);

    // 3. Persist to Firestore if configured
    if (db) {
        try {
            await addDoc(collection(db, 'conversations', conversationId, 'messages'), {
                senderId,
                senderName,
                senderAvatar,
                text,
                listingId: listingId || null,
                listingTitle: listingTitle || null,
                read: false,
                createdAt: serverTimestamp(),
            });

            const convRef = doc(db, 'conversations', conversationId);
            const convSnap = await getDoc(convRef);
            if (convSnap.exists()) {
                const convData = convSnap.data();
                const participants = (convData.participantIds as string[]) || [];
                const otherUserId = participants.find((p) => p !== senderId) || '';

                await updateDoc(convRef, {
                    lastMessage: text,
                    lastMessageAt: serverTimestamp(),
                    [`unreadCount.${otherUserId}`]: increment(1),
                });
            }
        } catch (err) {
            console.warn('Firebase sendMessage error, saved locally:', err);
        }
    }
}

// ── Mark conversation as read ──────────────────────────

export async function markAsRead(conversationId: string, userId: string): Promise<void> {
    const convs = getLocalConvs();
    const updated = convs.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: { ...c.unreadCount, [userId]: 0 } } : c
    );
    saveLocalConvs(updated);

    if (!db) return;

    try {
        const convRef = doc(db, 'conversations', conversationId);
        await updateDoc(convRef, {
            [`unreadCount.${userId}`]: 0,
        });
    } catch (err) {
        console.error('markAsRead error:', err);
    }
}
