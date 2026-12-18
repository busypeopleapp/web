import { useEffect, useState } from 'react';

import { draftChats, onDraftsChange } from '@busypeople/lib/chats/drafts';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useStorage from '@busypeople/ui/hooks/storage/use';

/**
 * The chats where the user left a draft (in the chat or one of its
 * threads), kept up to date as they type, here or in another tab.
 */
export default function useChatDrafts(): Set<string> {
    const storage = useStorage();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const [chats, setChats] = useState<Set<string>>(() => new Set());

    useEffect(() => {
        if (!userId) {
            setChats(new Set());
            return;
        }
        const read = () => setChats(draftChats(storage, userId));
        read();
        const stop = onDraftsChange(read);
        // Another tab wrote its drafts.
        window.addEventListener('storage', read);
        return () => {
            stop();
            window.removeEventListener('storage', read);
        };
    }, [storage, userId]);

    return chats;
}
