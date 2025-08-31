import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcon from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import { sendPushNotification } from '../screens/NotificationService';

type ProfileViewNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'ProfileView'
>;

type RouteParams = {
  userId: string;
};

type Post = {
  id: string;
  userId: string;
  text: string;
  imageBase64?: string;
  createdAt: Date;
  likes: string[];
  commentsCount: number;
};

type UserData = {
  displayName?: string;
  photoBase64?: string;
  bio?: string;
};

const ProfileView = () => {
  const navigation = useNavigation<ProfileViewNavigationProp>();
  const route = useRoute();
  const { userId } = route.params as RouteParams;
  const currentUserId = auth().currentUser?.uid;
  
  const [userData, setUserData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  useEffect(() => {
    let unsubscribeFollowers: () => void;
    let unsubscribeFollowing: () => void;

    const fetchUserData = async () => {
      try {
        setIsLoading(true);
        
        // Get user profile data
        const userDoc = await firestore().collection('users').doc(userId).get();

        // Alternative existence check that TypeScript always accepts
        if (userDoc.id) {  // All documents have an id if they exist
          const data = userDoc.data() as UserData;
          setUserData(data);
        }
        
        // Get user posts with proper typing
        const postsQuery = await firestore()
          .collection('posts')
          .where('userId', '==', userId)
          .orderBy('createdAt', 'desc')
          .limit(10)
          .get();
        
        const postsData = postsQuery.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            userId: data.userId || userId,
            text: data.text || '',
            imageBase64: data.imageBase64 || undefined,
            createdAt: data.createdAt ? data.createdAt.toDate() : new Date(),
            likes: Array.isArray(data.likes) ? data.likes : [],
            commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
          } as Post;
        });

        setPosts(postsData);

        // Check if current user is following this user
        if (currentUserId && currentUserId !== userId) {
          const followDoc = await firestore()
            .collection('followers')
            .doc(`${currentUserId}_${userId}`)
            .get();
          
          setIsFollowing(followDoc.exists);
        }

        // Set up real-time listeners for followers/following counts
        unsubscribeFollowers = firestore()
          .collection('followers')
          .where('followingId', '==', userId)
          .onSnapshot(snapshot => {
            setFollowersCount(snapshot.size);
          });
        
        unsubscribeFollowing = firestore()
          .collection('followers')
          .where('followerId', '==', userId)
          .onSnapshot(snapshot => {
            setFollowingCount(snapshot.size);
          });

      } catch (error) {
        console.error('Error fetching user data:', error);
        Alert.alert('Error', 'Failed to load profile data');
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();

    // Cleanup function
    return () => {
      if (unsubscribeFollowers) unsubscribeFollowers();
      if (unsubscribeFollowing) unsubscribeFollowing();
    };
  }, [userId, currentUserId]);

  const handleChat = () => {
    if (!currentUserId) {
      Alert.alert('Error', 'You need to be logged in to start a chat');
      return;
    }
    
    navigation.navigate('ChatScreen', { 
      recipientId: userId,
      recipientName: userData?.displayName || 'User',
    });
  };

  const handleFollow = async () => {
    if (!currentUserId || currentUserId === userId) return;
    
    try {
      const followRef = firestore()
        .collection('followers')
        .doc(`${currentUserId}_${userId}`);
      
      if (isFollowing) {
        await followRef.delete();
      } else {
        await followRef.set({
          followerId: currentUserId,
          followingId: userId,
          createdAt: firestore.FieldValue.serverTimestamp(),
        });
  
        // Send follow notification
        if (userData?.displayName) {
          await sendPushNotification(
            userId,
            'New follower',
            `${userData.displayName} started following you`,
            {
              type: 'follow',
              senderId: currentUserId,
              senderName: userData.displayName
            }
          );
        }
      }
      
      setIsFollowing(!isFollowing);
    } catch (error) {
      console.error('Error updating follow status:', error);
      Alert.alert('Error', 'Failed to update follow status');
    }
  };

  const handleLike = async (postId: string) => {
    if (!currentUserId) return;
    
    try {
      const postRef = firestore().collection('posts').doc(postId);
      const post = posts.find(p => p.id === postId);
      
      if (!post) return;
      
      const isLiked = post.likes.includes(currentUserId);
      
      if (isLiked) {
        await postRef.update({
          likes: firestore.FieldValue.arrayRemove(currentUserId)
        });
      } else {
        await postRef.update({
          likes: firestore.FieldValue.arrayUnion(currentUserId)
        });
        
        // Send like notification if it's not the post owner
        if (post.userId !== currentUserId && userData?.displayName) {
          await sendPushNotification(
            post.userId,
            'New like on your post',
            `${userData.displayName} liked your post`,
            {
              type: 'like',
              postId,
              senderId: currentUserId,
              senderName: userData.displayName
            }
          );
        }
      }
      
      // Update local state
      setPosts(posts.map(p => {
        if (p.id === postId) {
          return {
            ...p,
            likes: isLiked 
              ? p.likes.filter(id => id !== currentUserId)
              : [...p.likes, currentUserId]
          };
        }
        return p;
      }));
    } catch (error) {
      console.error('Error updating like:', error);
      Alert.alert('Error', 'Failed to update like status');
    }
  };

  const navigateToComments = (postId: string) => {
    navigation.navigate('CommentsScreen', { 
      postId, 
      postAuthor: userData?.displayName || 'User', 
      postText: posts.find(p => p.id === postId)?.text || '' 
    });
  };

  if (isLoading) {
    return (
      <LinearGradient
        colors={['#667eea', '#764ba2']}
        style={styles.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      </LinearGradient>
    );
  }

  if (!userData) {
    return (
      <LinearGradient
        colors={['#667eea', '#764ba2']}
        style={styles.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>User not found</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={['#667eea', '#764ba2']}
      style={styles.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            {userData.photoBase64 ? (
              <Image 
                source={{ uri: userData.photoBase64 }} 
                style={styles.avatar}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <MaterialIcon name="person" size={50} color="#667eea" />
              </View>
            )}
          </View>
          
          <Text style={styles.displayName}>{userData.displayName || 'User'}</Text>
          {userData.bio && <Text style={styles.bio}>{userData.bio}</Text>}
          
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{posts.length}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{followersCount}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{followingCount}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
          </View>
          
          {currentUserId && currentUserId !== userId && (
            <View style={styles.actionButtonsContainer}>
              <TouchableOpacity
                style={[
                  styles.followButton,
                  isFollowing ? styles.followingButton : styles.notFollowingButton
                ]}
                onPress={handleFollow}
              >
                <Text style={styles.followButtonText}>
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.chatButton}
                onPress={handleChat}
              >
                <MaterialIcon name="chat" size={20} color="white" />
                <Text style={styles.chatButtonText}>Message</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
        
        <View style={styles.postsSection}>
          <Text style={styles.sectionTitle}>Recent Posts</Text>
          
          {posts.length === 0 ? (
            <View style={styles.noPostsContainer}>
              <MaterialIcon name="post-add" size={40} color="#667eea" />
              <Text style={styles.noPostsText}>No posts yet</Text>
            </View>
          ) : (
            posts.map(post => (
              <View key={post.id} style={styles.postCard}>
                <Text style={styles.postText}>{post.text}</Text>
                {post.imageBase64 && (
                  <Image 
                    source={{ uri: post.imageBase64 }} 
                    style={styles.postImage}
                    resizeMode="cover"
                  />
                )}
                <View style={styles.postActions}>
                  <TouchableOpacity 
                    style={styles.postActionButton}
                    onPress={() => handleLike(post.id)}
                  >
                    <MaterialCommunityIcons 
                      name={post.likes.includes(currentUserId || '') ? "heart" : "heart-outline"} 
                      size={24} 
                      color={post.likes.includes(currentUserId || '') ? "#ff0000" : "#333"} 
                    />
                    <Text style={styles.postActionText}>
                      {post.likes.length}
                    </Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity 
                    style={styles.postActionButton}
                    onPress={() => navigateToComments(post.id)}
                  >
                    <MaterialCommunityIcons 
                      name="comment-outline" 
                      size={24} 
                      color="#333" 
                    />
                    <Text style={styles.postActionText}>
                      {post.commentsCount}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.postDate}>
                  {post.createdAt.toLocaleDateString()} at {' '}
                  {post.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    padding: 20,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: 'white',
    fontSize: 18,
  },
  profileHeader: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  avatarContainer: {
    marginBottom: 15,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: '#667eea',
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#667eea',
  },
  displayName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  bio: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#667eea',
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
  },
  followButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    flex: 1,
    marginRight: 10,
    alignItems: 'center',
  },
  notFollowingButton: {
    backgroundColor: '#667eea',
  },
  followingButton: {
    backgroundColor: '#ccc',
  },
  followButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: '#667eea',
    flex: 1,
  },
  chatButtonText: {
    color: 'white',
    fontWeight: 'bold',
    marginLeft: 5,
  },
  postsSection: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  noPostsContainer: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  noPostsText: {
    marginTop: 10,
    color: '#666',
    fontSize: 16,
  },
  postCard: {
    backgroundColor: '#f9f9f9',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
  },
  postText: {
    fontSize: 16,
    color: '#333',
    marginBottom: 10,
  },
  postImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginBottom: 10,
  },
  postActions: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 10,
  },
  postActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 20,
  },
  postActionText: {
    marginLeft: 5,
    color: '#333',
  },
  postDate: {
    fontSize: 12,
    color: '#999',
    textAlign: 'right',
  },
});

export default ProfileView;