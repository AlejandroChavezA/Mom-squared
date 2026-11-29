import React from 'react';
import { registerRootComponent } from 'expo';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import App from './App';
import { CloudProvider } from './CloudSync';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

// Sin clave de Clerk la app abre igual, solo sin inicio de sesión.
function Root() {
  if (!publishableKey) return <App />;
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <CloudProvider>
        <App authEnabled />
      </CloudProvider>
    </ClerkProvider>
  );
}

registerRootComponent(Root);
