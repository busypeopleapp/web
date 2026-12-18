import React from 'react';

import ChatsContext from '@busypeople/ui/hooks/chats/context';

/** The user's chats and unread counts, from the nearest `ChatsProvider`. */
const useChats = () => React.useContext(ChatsContext);
export default useChats;
