import messaging from '@react-native-firebase/messaging';
import firestore from '@react-native-firebase/firestore';
import { Alert, Platform, PermissionsAndroid } from 'react-native';
import auth from '@react-native-firebase/auth';

// Initialize notifications and request permissions
export const initializeNotifications = async (showAlert = false) => {
  try {
    await messaging().registerDeviceForRemoteMessages();
    
    // Request permissions
    let enabled = false;
    if (Platform.OS === 'ios') {
      const authStatus = await messaging().requestPermission();
      enabled = authStatus === messaging.AuthorizationStatus.AUTHORIZED || 
               authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    } else if (Platform.OS === 'android' && Platform.Version >= 33) {
      const status = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      enabled = status === PermissionsAndroid.RESULTS.GRANTED;
    } else {
      enabled = true; // Android <13 doesn't require runtime permission
    }

    if (!enabled) {
      console.log('Notification permissions not granted');
      return null;
    }

    const token = await messaging().getToken();
    await saveTokenToDatabase(token);

    if (showAlert) {
      Alert.alert('FCM Token', token);
    }

    console.log('FCM Token generated:', token);
    return token;
  } catch (error) {
    console.error('Notification initialization error:', error);
    throw error;
  }
};

// Save FCM token to user document
const saveTokenToDatabase = async (token: string) => {
  const userId = auth().currentUser?.uid;
  if (!userId) {
    console.log('No user logged in, skipping token save');
    return;
  }

  try {
    await firestore()
      .collection('users')
      .doc(userId)
      .update({
        fcmTokens: firestore.FieldValue.arrayUnion(token),
      });
    console.log('FCM token saved for user:', userId);
  } catch (error) {
    console.error('Error saving FCM token:', error);
    throw error;
  }
};

// Setup notification handlers
export const setupNotificationHandlers = (navigation: any) => {
  // Foreground messages
  const unsubscribeOnMessage = messaging().onMessage(async remoteMessage => {
    console.log('Foreground message received:', remoteMessage);
    Alert.alert(
      remoteMessage.notification?.title || 'New notification',
      remoteMessage.notification?.body
    );
  });

  // Background/Quit state messages
  messaging().setBackgroundMessageHandler(async remoteMessage => {
    console.log('Background message received:', remoteMessage);
  });

  // Notification opened
  const unsubscribeOnNotificationOpened = messaging().onNotificationOpenedApp(
    remoteMessage => {
      console.log('App opened from notification:', remoteMessage);
      handleNotificationNavigation(remoteMessage, navigation);
    }
  );

  // Check if app was opened from a notification
  messaging()
    .getInitialNotification()
    .then(remoteMessage => {
      if (remoteMessage) {
        console.log('Initial notification:', remoteMessage);
        handleNotificationNavigation(remoteMessage, navigation);
      }
    });

  // Token refresh handler
  const unsubscribeTokenRefresh = messaging().onTokenRefresh(token => {
    console.log('FCM token refreshed:', token);
    saveTokenToDatabase(token);
  });

  return () => {
    unsubscribeOnMessage();
    unsubscribeOnNotificationOpened();
    unsubscribeTokenRefresh();
  };
};

// Cleanup notifications when user logs out
export const cleanupNotifications = async () => {
  try {
    const token = await messaging().getToken();
    const userId = auth().currentUser?.uid;
    
    if (userId) {
      await firestore()
        .collection('users')
        .doc(userId)
        .update({
          fcmTokens: firestore.FieldValue.arrayRemove(token),
        });
      console.log('FCM token removed for user:', userId);
    }
    
    await messaging().deleteToken();
    console.log('FCM token deleted from device');
  } catch (error) {
    console.error('Error cleaning up notifications:', error);
    throw error;
  }
};

// Handle notification navigation
const handleNotificationNavigation = (remoteMessage: any, navigation: any) => {
  if (!navigation || !remoteMessage.data) return;

  const { type, postId, senderId } = remoteMessage.data;

  switch (type) {
    case 'like':
    case 'comment':
      if (postId) {
        navigation.navigate('CommentsScreen', { postId });
      }
      break;
    case 'follow':
      if (senderId) {
        navigation.navigate('ProfileView', { userId: senderId });
      }
      break;
    default:
      console.log('Unknown notification type:', type);
  }
};

// Send push notification to a user
export const sendPushNotification = async (
  recipientId: string,
  title: string,
  body: string,
  data: any
) => {
  try {
    const userDoc = await firestore().collection('users').doc(recipientId).get();
    const userData = userDoc.data();
    const tokens = userData?.fcmTokens || [];

    if (tokens.length === 0) {
      console.log('No FCM tokens found for user:', recipientId);
      return;
    }

    console.log('Sending notification to:', recipientId);
    console.log('Notification details:', { title, body, data });

    // In a real app, you would call your backend API here
    // This is just for demonstration
    Alert.alert(
      'Notification Sent1',
      `To: ${userData?.displayName || recipientId}\nTitle: ${title}\nBody: ${body}`
    );

    return { success: true, tokens };
  } catch (error) {
    console.error('Error sending push notification:', error);
    throw error;
  }
};