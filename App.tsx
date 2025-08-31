// App.tsx (corrected)
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, ActivityIndicator, Alert, Linking } from 'react-native';
import auth from '@react-native-firebase/auth';

// Screens - Fixed import paths
import Login from './src/screens/Login';
import Register from './src/screens/Register';
import ForgotPassword from './src/screens/ForgotPassword';
import Home from './src/screens/Home';
import PostsScreen from './src/screens/PostsScreen';
import Profile from './src/screens/Profile';
import ProfileView from './src/screens/ProfileView';
import Settings from './src/screens/Settings';
import CommentsScreen from './src/screens/CommentsScreen';
import ChatScreen from './src/screens/ChatScreen';
import BottomTabNavigation from './src/screens/BottomTabNavigation';

// Types
export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Home: undefined;
  PostsScreen: undefined;
  Profile: undefined;
  ProfileView: { userId: string };
  Settings: undefined;
  CommentsScreen: { 
    postId: string;
    postAuthor?: string;
    postText?: string;
  };
  ChatScreen: {
    recipientId: string;
    recipientName: string;
  };
  BottomTabNavigation: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

// Main Tabs Screen Component - Improved version
const MainTabsScreen = () => {
  const [activeTab, setActiveTab] = useState<'Home' | 'PostsScreen' | 'Profile'>('Home');
  
  const renderScreen = () => {
    switch (activeTab) {
      case 'Home':
        return <Home />;
      case 'PostsScreen':
        return <PostsScreen />;
      case 'Profile':
        return <Profile />;
      default:
        return <Home />;
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {renderScreen()}
      <BottomTabNavigation
        activeTab={activeTab} 
        onTabChange={setActiveTab} 
      />
    </View>
  );
};

const App = () => {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [isNavigationReady, setIsNavigationReady] = useState(false);
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  // Safe navigation function
  const navigateSafely = useCallback(
    (routeName: keyof RootStackParamList, params?: any) => {
      if (isNavigationReady && navigationRef.current) {
        navigationRef.current.navigate(routeName, params);
      } else {
        console.warn('Navigation not ready, queuing navigation to:', routeName);
        setTimeout(() => navigateSafely(routeName, params), 100);
      }
    },
    [isNavigationReady]
  );

  // Handle user state changes
  const onAuthStateChanged = useCallback(
    async (user: any) => {
      setUser(user);
      if (initializing) setInitializing(false);

      try {
        if (user) {
          navigateSafely('BottomTabNavigation');
        } else {
          navigateSafely('Login');
        }
      } catch (error) {
        console.error('Auth state change error:', error);
      }
    },
    [initializing, navigateSafely]
  );

  // Set up auth state listener
  useEffect(() => {
    const subscriber = auth().onAuthStateChanged(onAuthStateChanged);
    return () => subscriber();
  }, [onAuthStateChanged]);

  if (initializing) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#667eea" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer
        ref={navigationRef}
        onReady={() => setIsNavigationReady(true)}
      >
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: '#667eea' },
            headerTintColor: '#fff',
            headerTitleStyle: { fontWeight: 'bold' },
          }}
        >
          {user ? (
            // Authenticated screens
            <>
              <Stack.Screen 
                name="BottomTabNavigation" 
                component={MainTabsScreen} 
                options={{ headerShown: false }} 
              />
              <Stack.Screen 
                name="ProfileView"
                component={ProfileView}
                options={({ route }) => ({ 
                  title: route.params.userId === user.uid ? 'Your Profile' : 'User Profile' 
                })}
              />
              <Stack.Screen name="Settings" component={Settings} options={{ title: 'Settings' }} />
              <Stack.Screen
                name="CommentsScreen"
                component={CommentsScreen}
                options={({ route }) => ({ 
                  title: route.params.postAuthor 
                    ? `${route.params.postAuthor}'s Post` 
                    : 'Comments' 
                })}
              />
              <Stack.Screen
                name="ChatScreen"
                component={ChatScreen}
                options={({ route }) => ({ 
                  title: route.params.recipientName 
                })}
              />
            </>
          ) : (
            // Unauthenticated screens
            <>
              <Stack.Screen name="Login" component={Login} options={{ headerShown: false }} />
              <Stack.Screen name="Register" component={Register} options={{ title: 'Create Account' }} />
              <Stack.Screen name="ForgotPassword" component={ForgotPassword} options={{ title: 'Reset Password' }} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
};

export default App;