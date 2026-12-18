import React from 'react';

import PrivateChatsContext from '@busypeople/ui/hooks/private-chats/context';

/** End-to-end encrypted chats: see {@link PrivateChatsContext}. */
const usePrivateChats = () => React.useContext(PrivateChatsContext);
export default usePrivateChats;
