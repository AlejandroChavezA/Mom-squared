import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerRootComponent } from 'expo';
import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { ConvexReactClient, useConvexAuth } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { anyApi } from 'convex/server';
import App from './App';
import { convexRemote } from './sync/convex-remote';
import { palette } from './theme';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;
const convex = publishableKey && convexUrl ? new ConvexReactClient(convexUrl, { unsavedChangesWarning: false }) : null;
const familyKey = (userId) => 'mom2-convex-family-v1:' + userId;

function Loading() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: palette.ivory }}>
      <ActivityIndicator accessibilityLabel="Abriendo Mom²" color={palette.lavender} />
    </View>
  );
}

// Con sesión abre la familia de la cuenta en Convex. Sin sesión, la app sigue en modo
// dispositivo y muestra la barra para iniciar sesión.
function LinkedApp() {
  const { isLoaded, isSignedIn, userId, sessionId, signOut } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [familyId, setFamilyId] = useState(null);
  const [lookedUp, setLookedUp] = useState(false);

  // La familia ya conocida se recuerda en el dispositivo para poder abrirla sin red.
  useEffect(() => {
    setFamilyId(null);
    setLookedUp(false);
    if (!userId) return;
    let live = true;
    AsyncStorage.getItem(familyKey(userId))
      .then((saved) => live && saved && setFamilyId(saved))
      .catch(() => {})
      .finally(() => live && setLookedUp(true));
    return () => {
      live = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let live = true;
    convex
      .mutation(anyApi.families.connect, {})
      .then((id) => {
        if (!live) return;
        setFamilyId(id);
        AsyncStorage.setItem(familyKey(userId), id).catch(() => {});
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isAuthenticated, userId]);

  const connection = useMemo(
    () =>
      familyId && {
        familyId,
        sessionKey: sessionId,
        remote: convexRemote(convex, familyId),
        signOut: () => signOut(),
      },
    // signOut de Clerk no es estable entre renders; la sesión cambia con sessionId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [familyId, sessionId]
  );

  if (!isLoaded) return <Loading />;
  if (!isSignedIn) return <App authEnabled />;
  // Si Convex rechaza la sesión (por ejemplo, falta la plantilla JWT), la app sigue en el dispositivo.
  if (!connection) return lookedUp && !isLoading && !isAuthenticated ? <App authEnabled /> : <Loading />;
  return <App familyConnection={connection} />;
}

// Sin clave de Clerk la app abre igual, solo sin inicio de sesión.
// Sin EXPO_PUBLIC_CONVEX_URL hay inicio de sesión, pero la familia sigue en el dispositivo.
function Root() {
  if (!publishableKey) return <App />;
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      {convex ? (
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <LinkedApp />
        </ConvexProviderWithClerk>
      ) : (
        <App authEnabled />
      )}
    </ClerkProvider>
  );
}

registerRootComponent(Root);
