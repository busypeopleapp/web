import React from 'react';

import AuthContext from '@busypeople/ui/hooks/auth/context';

const useAuth = () => React.useContext(AuthContext);
export default useAuth;
