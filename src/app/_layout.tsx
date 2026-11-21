import { SpaceGrotesk_600SemiBold, useFonts } from '@expo-google-fonts/space-grotesk';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Auth0Provider } from 'react-native-auth0';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BirthdayGate } from '@/components/age/birthday-gate';
import { ApiAuthBridge } from '@/components/api-auth-bridge';
import { ProfileScreenOptions } from '@/components/profile/screen-options';
import { RotateIntro } from '@/components/rotate-intro';
import { SkriinSplash } from '@/components/skriin-splash';
import { Auth0ClientId, Auth0Domain } from '@/constants/auth';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // The side bars' words. Not waited for: until it's in, they draw in the system font.
  useFonts({ SpaceGrotesk_600SemiBold });
  const [splashReady, setSplashReady] = useState(false);
  const onIntroReady = useCallback(() => setSplashReady(true), []);
  const [splashDone, setSplashDone] = useState(false);
  const onSplashDone = useCallback(() => setSplashDone(true), []);
  return (
    <Auth0Provider domain={Auth0Domain} clientId={Auth0ClientId}>
      <ApiAuthBridge />
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <SkriinSplash ready={splashReady} onDone={onSplashDone}>
            <RotateIntro onReady={onIntroReady} play={splashDone}>
              <Stack screenOptions={{ headerShown: false }}>
                {/* Declared here, not inside the screens, so the opening animation already uses them. */}
                {/* Watch and Yap swap in place rather than sliding, like switching modes. */}
                <Stack.Screen name="yap" options={{ animation: 'fade' }} />
                <Stack.Screen name="profile/index" options={ProfileScreenOptions} />
                <Stack.Screen name="profile/[id]" options={ProfileScreenOptions} />
                <Stack.Screen
                  name="blocked-users"
                  options={{
                    headerShown: true,
                    title: 'Blocked users',
                    headerBackTitle: 'Profile',
                  }}
                />
              </Stack>
              <BirthdayGate />
            </RotateIntro>
          </SkriinSplash>
          <StatusBar style="auto" />
        </ThemeProvider>
      </GestureHandlerRootView>
    </Auth0Provider>
  );
}
