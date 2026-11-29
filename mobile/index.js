import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { registerRootComponent } from 'expo';
import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { resourceCache } from '@clerk/expo/resource-cache';
import { ConvexReactClient, useConvexAuth, useConvexConnectionState } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import App from './App';
import AuthBar from './AuthBar';
import ClerkFamilyGate, { ConvexFamily, LoadingAccount } from './sync/ClerkFamilyGate';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;

function LinkedApp({ auth, client }) {
  const convexAuth = useConvexAuth();
  const { isWebSocketConnected } = useConvexConnectionState();
  return <ConvexFamily auth={auth} client={client} convexAuth={convexAuth}
    online={isWebSocketConnected} accountControls={<AuthBar />} />;
}

function AccountClient({ auth }) {
  const [client, setClient] = useState(null);
  useEffect(() => {
    const next = new ConvexReactClient(convexUrl, { unsavedChangesWarning: false });
    setClient(next);
    // Let the provider clear its auth hooks before disposing of this session's socket.
    return () => { Promise.resolve().then(() => next.close()).catch(() => {}); };
  }, []);
  if (!client) return <LoadingAccount />;
  return <ConvexProviderWithClerk client={client} useAuth={useAuth}>
    <LinkedApp auth={auth} client={client} />
  </ConvexProviderWithClerk>;
}

function ClerkApp() {
  const auth = useAuth();
  return <ClerkFamilyGate auth={auth} accountControls={<AuthBar />}>
    {convexUrl && <AccountClient auth={auth} />}
  </ClerkFamilyGate>;
}

function Root() {
  if (!publishableKey) return <App />;
  return <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}
    __experimental_resourceCache={Platform.OS === 'web' ? undefined : resourceCache}>
    <ClerkApp />
  </ClerkProvider>;
}

registerRootComponent(Root);
