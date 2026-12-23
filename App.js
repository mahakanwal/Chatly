import { ArcadeProvider, PlayButton } from './src/components/Arcade';
import { MomentsProvider } from './src/context/MomentsContext';
import { systemType } from './src/systemType';
import React, { useEffect } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { handleMessageAction } from './src/utils/notificationActions';
import { messageTray } from './src/utils/notifications';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { ThemeProvider, createThemeStyles, useAppTheme } from './src/context/ThemeContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { SocketProvider } from './src/context/SocketContext';
import { CallProvider, useCall } from './src/context/CallContext';
import CallScreen from './src/screens/CallScreen';
import PrimaryButton from './src/components/PrimaryButton';
import TabBar from './src/components/TabBar';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import VerifyEmailScreen from './src/screens/VerifyEmailScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import ProfileSetupScreen from './src/screens/ProfileSetupScreen';
import ChatsScreen from './src/screens/ChatsScreen';
import CallsScreen from './src/screens/CallsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ChatScreen from './src/screens/ChatScreen';
import NewChatScreen from './src/screens/NewChatScreen';
import ContactInfoScreen from './src/screens/ContactInfoScreen';
import MediaViewerScreen from './src/screens/MediaViewerScreen';
import ForwardScreen from './src/screens/ForwardScreen';
import SendToScreen from './src/screens/SendToScreen';
import BlockedContactsScreen from './src/screens/BlockedContactsScreen';
import StarredMessagesScreen from './src/screens/StarredMessagesScreen';
import WallpaperScreen from './src/screens/WallpaperScreen';
import MomentsScreen from './src/screens/MomentsScreen';
import MomentComposerScreen from './src/screens/MomentComposerScreen';
import MomentViewerScreen from './src/screens/MomentViewerScreen';
import NewGroupScreen from './src/screens/NewGroupScreen';
import GroupInfoScreen from './src/screens/GroupInfoScreen';
import HubScreen from './src/screens/HubScreen';
import ChannelDetailScreen from './src/screens/ChannelDetailScreen';
import CommunityDetailScreen from './src/screens/CommunityDetailScreen';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
import MessageInfoScreen from './src/screens/MessageInfoScreen';
import PostViewersScreen from './src/screens/PostViewersScreen';
import InviteScreen from './src/screens/InviteScreen';
import { chatlyInvite, webInviteCode } from './src/utils/links';
import { API_URL } from './src/config';
const navigationRef = createNavigationContainerRef();

// Web TextInputs render as inputs or textareas, including in modal portals.
const webFocusStyles = (colors, isDark) => `
  :root { color-scheme: ${isDark ? 'dark' : 'light'}; background-color: ${colors.bg}; }
  @media (forced-colors: none) {
    :focus-visible {
      outline-color: ${colors.accent};
    }
    :focus:not(:focus-visible) {
      outline: none;
    }
    input:not([type="checkbox"], [type="radio"]):focus,
    textarea:focus {
      outline: none;
      caret-color: ${colors.accent};
    }
    input:focus::placeholder, textarea:focus::placeholder {
      color: ${colors.textSecondary};
    }
  }
`;

const navigationTheme = (colors, base) => ({
  ...base,
  ...(Platform.OS === 'android' && { fonts: { regular: {}, medium: {}, bold: {}, heavy: {} } }),
  colors: {
    ...base.colors,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.divider,
    primary: colors.accent,
  },
});

function MainTabs() {
  return (
    <Tabs.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="Chats" component={ChatsScreen} />
      <Tabs.Screen name="Moments" component={MomentsScreen} />
      <Tabs.Screen name="Calls" component={CallsScreen} />
      <Tabs.Screen name="Settings" component={SettingsScreen} />
    </Tabs.Navigator>
  );
}

function OfflineScreen() {
  const { styles } = useStyles();
  const { retry } = useAuth();
  return (
    <View style={styles.center}>
      <Text style={styles.offlineTitle}>Can't reach the server</Text>
      <Text style={styles.offlineText}>Check your internet connection and try again.</Text>
      <PrimaryButton title="Try again" onPress={retry} style={{ marginTop: 24, minWidth: 180 }} />
      <PlayButton />
    </View>
  );
}

/** Opens the right chat when a push notification is tapped. */
function useNotificationNavigation(enabled) {
  useEffect(() => {
    if (Platform.OS !== 'web') return messageTray.watch();
  }, []);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    let disposed = false;
    const open = (response, attempt = 0) => {
      if (disposed || !response) return;
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
        Notifications.clearLastNotificationResponse();
        handleMessageAction(response);
        return;
      }
      const data = response.notification?.request?.content?.data;
      if (!data?.conversationId && !data?.moment && !data?.feedId) return;
      if (!navigationRef.isReady()) {
        if (attempt < 10) setTimeout(() => open(response, attempt + 1), 300);
        return;
      }
      if (data.feedId) navigationRef.navigate('ChannelDetail',{channelId:data.feedId,scope:data.scope});
      else if (data.moment) navigationRef.navigate('Main', { screen: 'Moments' });
      else navigationRef.navigate('Chat', { conversationId: data.conversationId });
      Notifications.clearLastNotificationResponse();
    };
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => { disposed = true; sub.remove(); };
  }, [enabled]);
}

/** Full-screen call UI rendered above everything while a call is active. */
function CallOverlay() {
  const { call } = useCall();
  return call ? <CallScreen /> : null;
}

function RootNavigator() {
  const { styles, colors } = useStyles();
  const { status } = useAuth();
  useNotificationNavigation(status === 'signedIn');
  const [incoming, setIncoming] = React.useState(null);
  useEffect(() => {
    let active = true;
    function open(url) {
      if (!active) return;
      const code = chatlyInvite(url, API_URL);
      if (code) setIncoming(code);
    }
    if (Platform.OS === 'web') {
      const readInvite = () => {
        const code = webInviteCode(window.location.hash);
        if (code) setIncoming(code);
      };
      readInvite();
      window.addEventListener('hashchange', readInvite);
      return () => window.removeEventListener('hashchange', readInvite);
    }
    Linking.getInitialURL().then(open).catch(()=>{});
    const sub = Linking.addEventListener('url', e=>open(e.url));
    return ()=>{active=false;sub.remove();};
  },[]);
  useEffect(()=>{
    if (status !== 'signedIn' || !incoming) return;
    const timer=setInterval(()=>{
      if (!navigationRef.isReady()) return;
      clearInterval(timer);
      navigationRef.navigate('Invite',{code:incoming});
      if (Platform.OS === 'web' && webInviteCode(window.location.hash) === incoming) {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      }
      setIncoming(null);
    },200);
    return ()=>clearInterval(timer);
  },[status,incoming]);

  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
        <PlayButton />
      </View>
    );
  }
  if (status === 'offline') return <OfflineScreen />;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      {status === 'signedOut' ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Signup" component={SignupScreen} />
          <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      ) : status === 'needsProfile' ? (
        <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="Chat" component={ChatScreen} getId={({ params }) => (params?.ai ? 'ai' : params?.conversationId)} />
          <Stack.Screen name="NewChat" component={NewChatScreen} />
          <Stack.Screen name="ContactInfo" component={ContactInfoScreen} />
          <Stack.Screen name="Forward" component={ForwardScreen} />
          <Stack.Screen name="SendTo" component={SendToScreen} />
          <Stack.Screen name="BlockedContacts" component={BlockedContactsScreen} />
          <Stack.Screen name="StarredMessages" component={StarredMessagesScreen} />
          <Stack.Screen name="Wallpaper" component={WallpaperScreen} />
          <Stack.Screen name="NewGroup" component={NewGroupScreen} />
          <Stack.Screen name="GroupInfo" component={GroupInfoScreen} />
          <Stack.Screen name="Hub" component={HubScreen} />
          <Stack.Screen name="MessageInfo" component={MessageInfoScreen} />
          <Stack.Screen name="PostViewers" component={PostViewersScreen} />
          <Stack.Screen name="Invite" component={InviteScreen} getId={({params})=>params?.code || params?.id} />
          <Stack.Screen name="ChannelDetail" component={ChannelDetailScreen} />
          <Stack.Screen name="CommunityDetail" component={CommunityDetailScreen} />
          <Stack.Screen name="MomentComposer" component={MomentComposerScreen} options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="MomentViewer" component={MomentViewerScreen} options={{ animation: 'fade', presentation: 'fullScreenModal' }} />
          <Stack.Screen name="MediaViewer" component={MediaViewerScreen} options={{ animation: 'fade', presentation: 'fullScreenModal' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return <ThemeProvider><ThemedApp /></ThemeProvider>;
}

function ThemedApp() {
  const { colors, isDark } = useAppTheme();
  const navTheme = React.useMemo(() => navigationTheme(colors, isDark ? DarkTheme : DefaultTheme), [colors, isDark]);
  return (
    <SafeAreaProvider>
      {Platform.OS === 'web' && <style>{webFocusStyles(colors, isDark)}</style>}
      <AuthProvider>
        <SocketProvider>
          <MomentsProvider>
            <CallProvider>
              <NavigationContainer ref={navigationRef} theme={navTheme}>
                <StatusBar style={isDark ? 'light' : 'dark'} />
                <ArcadeProvider><RootNavigator /></ArcadeProvider>
              </NavigationContainer>
              <CallOverlay />
            </CallProvider>
          </MomentsProvider>
        </SocketProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  offlineTitle: { color: colors.text, fontSize: 20, ...systemType.bold },
  offlineText: { color: colors.textMuted, fontSize: 15, marginTop: 8, textAlign: 'center' },
}));
