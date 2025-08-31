// src/screens/Home.tsx
import React, { useState, useLayoutEffect, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  FlatList,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcon from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

type HomeScreenNavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  'Home'
>;

type Post = {
  id: string;
  userId: string;
  text: string;
  imageBase64?: string;
  createdAt: any;
  userDisplayName: string;
  userPhotoUrl?: string;
  likes?: string[];
  likesCount?: number;
  dislikes?: string[];
  dislikesCount?: number;
  commentsCount?: number;
};

type User = {
  id: string;
  displayName: string;
  photoBase64?: string;
  bio?: string;
};

type SearchResult = {
  type: 'user' | 'post';
  data: User | Post;
};

const Home = () => {
  const navigation = useNavigation<HomeScreenNavigationProp>();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const user = auth().currentUser;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => navigation.navigate('Settings')}
          style={styles.headerButton}
        >
          <MaterialIcon name="settings" size={24} color="white" />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  useEffect(() => {
    if (!user?.uid) return;

    const authSubscriber = auth().onUserChanged((user) => {
      setUserData(user);
    });

    const postsQuery = firestore()
      .collection('posts')
      .orderBy('createdAt', 'desc')
      .limit(20);

    const unsubscribePosts = postsQuery.onSnapshot(async (snapshot) => {
      const allPosts = await Promise.all(
        snapshot.docs.map(async (doc) => {
          const postData = doc.data();
          const authorDoc = await firestore().collection('users').doc(postData.userId).get();
          const authorData = authorDoc.data() || {
            displayName: 'User',
            photoBase64: null
          };

          return {
            id: doc.id,
            ...postData,
            userDisplayName: authorData.displayName,
            userPhotoUrl: authorData.photoBase64,
            likes: postData.likes || [],
            likesCount: postData.likesCount || 0,
            dislikes: postData.dislikes || [],
            dislikesCount: postData.dislikesCount || 0,
            commentsCount: postData.commentsCount || 0,
          } as Post;
        })
      );

      setPosts(allPosts);
    }, (error) => {
      console.error('Posts error:', error);
    });

    return () => {
      authSubscriber();
      unsubscribePosts();
    };
  }, [user?.uid]);

  // Search functionality
  const handleSearch = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    setIsSearching(true);
    setShowSearchResults(true);

    try {
      // Search for users
      const usersSnapshot = await firestore()
        .collection('users')
        .where('displayName', '>=', query)
        .where('displayName', '<=', query + '\uf8ff')
        .limit(10)
        .get();

      const userResults: SearchResult[] = usersSnapshot.docs.map(doc => ({
        type: 'user',
        data: {
          id: doc.id,
          ...doc.data()
        } as User
      }));

      // Search for posts
      const postsSnapshot = await firestore()
        .collection('posts')
        .where('text', '>=', query)
        .where('text', '<=', query + '\uf8ff')
        .limit(10)
        .get();

      const postResults = await Promise.all(
        postsSnapshot.docs.map(async (doc) => {
          const postData = doc.data();
          const authorDoc = await firestore().collection('users').doc(postData.userId).get();
          const authorData = authorDoc.data() || {
            displayName: 'User',
            photoBase64: null
          };

          return {
            type: 'post',
            data: {
              id: doc.id,
              ...postData,
              userDisplayName: authorData.displayName,
              userPhotoUrl: authorData.photoBase64,
              likes: postData.likes || [],
              likesCount: postData.likesCount || 0,
              dislikes: postData.dislikes || [],
              dislikesCount: postData.dislikesCount || 0,
              commentsCount: postData.commentsCount || 0,
            } as Post
          } as SearchResult;
        })
      );

      // Combine and set results
      setSearchResults([...userResults, ...postResults]);
    } catch (error) {
      console.error('Search error:', error);
      Alert.alert('Error', 'Failed to perform search');
    } finally {
      setIsSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setShowSearchResults(false);
  };

  const handleLikePost = async (postId: string) => {
    if (!user?.uid) return;

    try {
      const postRef = firestore().collection('posts').doc(postId);
      const postDoc = await postRef.get();

      if (!postDoc.exists) return;

      const currentLikes = postDoc.data()?.likes || [];
      const isLiked = currentLikes.includes(user.uid);

      if (isLiked) {
        await postRef.update({
          likes: firestore.FieldValue.arrayRemove(user.uid),
          likesCount: firestore.FieldValue.increment(-1),
        });
      } else {
        await postRef.update({
          likes: firestore.FieldValue.arrayUnion(user.uid),
          likesCount: firestore.FieldValue.increment(1),
        });
        
        // Remove dislike if exists
        const currentDislikes = postDoc.data()?.dislikes || [];
        if (currentDislikes.includes(user.uid)) {
          await postRef.update({
            dislikes: firestore.FieldValue.arrayRemove(user.uid),
            dislikesCount: firestore.FieldValue.increment(-1),
          });
        }
      }
    } catch (error) {
      console.error('Error liking post:', error);
      Alert.alert('Error', 'Failed to update like status');
    }
  };

  const handleDislikePost = async (postId: string) => {
    if (!user?.uid) return;

    try {
      const postRef = firestore().collection('posts').doc(postId);
      const postDoc = await postRef.get();

      if (!postDoc.exists) return;

      const currentDislikes = postDoc.data()?.dislikes || [];
      const isDisliked = currentDislikes.includes(user.uid);

      if (isDisliked) {
        await postRef.update({
          dislikes: firestore.FieldValue.arrayRemove(user.uid),
          dislikesCount: firestore.FieldValue.increment(-1),
        });
      } else {
        await postRef.update({
          dislikes: firestore.FieldValue.arrayUnion(user.uid),
          dislikesCount: firestore.FieldValue.increment(1),
        });
        
        // Remove like if user was liking the post
        const currentLikes = postDoc.data()?.likes || [];
        if (currentLikes.includes(user.uid)) {
          await postRef.update({
            likes: firestore.FieldValue.arrayRemove(user.uid),
            likesCount: firestore.FieldValue.increment(-1),
          });
        }
      }
    } catch (error) {
      console.error('Error disliking post:', error);
      Alert.alert('Error', 'Failed to update dislike status');
    }
  };

  const renderSearchResult = ({ item }: { item: SearchResult }) => {
    if (item.type === 'user') {
      const user = item.data as User;
      return (
        <TouchableOpacity
          style={styles.searchResultItem}
          onPress={() => {
            navigation.navigate('ProfileView', { userId: user.id });
            clearSearch();
          }}
        >
          <View style={styles.searchResultContent}>
            {user.photoBase64 ? (
              <Image source={{ uri: user.photoBase64 }} style={styles.searchResultAvatar} />
            ) : (
              <View style={styles.searchResultAvatarPlaceholder}>
                <MaterialIcon name="person" size={24} color="#667eea" />
              </View>
            )}
            <View style={styles.searchResultText}>
              <Text style={styles.searchResultName}>{user.displayName}</Text>
              <Text style={styles.searchResultType}>User</Text>
            </View>
          </View>
          <MaterialIcon name="person" size={20} color="#667eea" />
        </TouchableOpacity>
      );
    } else {
      const post = item.data as Post;
      return (
        <TouchableOpacity
          style={styles.searchResultItem}
          onPress={() => {
            // Navigate to post or show post details
            clearSearch();
          }}
        >
          <View style={styles.searchResultContent}>
            <View style={styles.searchResultText}>
              <Text style={styles.searchResultName} numberOfLines={1}>
                Post by {post.userDisplayName}
              </Text>
              <Text style={styles.searchResultPreview} numberOfLines={2}>
                {post.text}
              </Text>
              <Text style={styles.searchResultType}>Post</Text>
            </View>
          </View>
          <MaterialIcon name="post" size={20} color="#667eea" />
        </TouchableOpacity>
      );
    }
  };

  const renderPost = ({ item }: { item: Post }) => (
    <View style={styles.postContainer}>
      <View style={styles.postHeader}>
        {item.userPhotoUrl && (
          <Image source={{ uri: item.userPhotoUrl }} style={styles.userAvatar} />
        )}
        <View style={styles.postHeaderText}>
          <TouchableOpacity 
            onPress={() => navigation.navigate('ProfileView', { userId: item.userId })}
          >
            <Text style={[styles.postAuthor, { color: '#667eea' }]}>
              {item.userDisplayName}
            </Text>
          </TouchableOpacity>
          <Text style={styles.postTime}>
            {item.createdAt?.toDate()?.toLocaleDateString()} at {' '}
            {item.createdAt?.toDate()?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
      <Text style={styles.postText}>{item.text}</Text>
      {item.imageBase64 && (
        <Image source={{ uri: item.imageBase64 }} style={styles.postImage} />
      )}
      <View style={styles.postFooter}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleLikePost(item.id)}
        >
          <MaterialIcon
            name={item.likes?.includes(user?.uid || '') ? "favorite" : "favorite-border"}
            size={24}
            color={item.likes?.includes(user?.uid || '') ? "#ff4444" : "#666"}
          />
          <Text style={styles.actionText}>{item.likesCount || 0}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleDislikePost(item.id)}
        >
          <MaterialIcon
            name={item.dislikes?.includes(user?.uid || '') ? "thumb-down" : "thumb-down-off-alt"}
            size={24}
            color={item.dislikes?.includes(user?.uid || '') ? "#667eea" : "#666"}
          />
          <Text style={styles.actionText}>{item.dislikesCount || 0}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => navigation.navigate('CommentsScreen', {
            postId: item.id,
            postAuthor: item.userDisplayName,
            postText: item.text
          })}
        >
          <MaterialIcon name="comment" size={24} color="#666" />
          <Text style={styles.actionText}>{item.commentsCount || 0}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <LinearGradient
      colors={['#667eea', '#764ba2']}
      style={styles.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.container}>
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchInputContainer}>
              <MaterialIcon name="search" size={20} color="#666" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search users or posts..."
                placeholderTextColor="#999"
                value={searchQuery}
                onChangeText={(text) => {
                  setSearchQuery(text);
                  handleSearch(text);
                }}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={clearSearch} style={styles.clearButton}>
                  <MaterialIcon name="close" size={20} color="#666" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {showSearchResults ? (
            <View style={styles.searchResultsContainer}>
              {isSearching ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#667eea" />
                  <Text style={styles.loadingText}>Searching...</Text>
                </View>
              ) : searchResults.length > 0 ? (
                <>
                  <Text style={styles.searchResultsTitle}>
                    Search Results ({searchResults.length})
                  </Text>
                  <FlatList
                    data={searchResults}
                    renderItem={renderSearchResult}
                    keyExtractor={(item) => `${item.type}-${item.data.id}`}
                    style={styles.searchResultsList}
                  />
                </>
              ) : searchQuery.length > 0 ? (
                <View style={styles.noResultsContainer}>
                  <MaterialIcon name="search-off" size={40} color="#667eea" />
                  <Text style={styles.noResultsText}>No results found</Text>
                  <Text style={styles.noResultsSubtext}>
                    Try different keywords or search terms
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <>
              <Text style={styles.header}>Welcome {userData?.displayName || user?.email}</Text>

              <FlatList
                data={posts}
                renderItem={renderPost}
                keyExtractor={item => item.id}
                contentContainerStyle={styles.postsList}
                
                ListEmptyComponent={
                  <Text style={styles.emptyText}>No posts yet. Be the first to post!</Text>
                }
              />
            </>
          )}
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    padding: 20,
    // Removed paddingBottom: 70 since the tab bar is now handled by BottomTabNavigator
  },
  // Search styles
  searchContainer: {
    marginBottom: 15,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    borderRadius: 25,
    paddingHorizontal: 15,
    height: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  clearButton: {
    padding: 5,
  },
  searchResultsContainer: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 15,
    marginTop: 10,
  },
  searchResultsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  searchResultsList: {
    flex: 1,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  searchResultContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  searchResultAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  searchResultAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  searchResultText: {
    flex: 1,
  },
  searchResultName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  searchResultPreview: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  searchResultType: {
    fontSize: 12,
    color: '#667eea',
    fontWeight: '500',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: '#667eea',
  },
  noResultsContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noResultsText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
  },
  noResultsSubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
    textAlign: 'center',
  },
  // Existing styles
  header: {
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 10,
    textAlign: 'center',
  },
  subHeader: {
    fontSize: 18,
    color: 'white',
    marginBottom: 20,
    textAlign: 'center',
  },
  postsList: {
    paddingBottom: 20,
  },
  postContainer: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
  },
  postHeaderText: {
    flex: 1,
  },
  postAuthor: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  postTime: {
    color: '#666',
    fontSize: 12,
  },
  postText: {
    color: '#333',
    marginBottom: 8,
    fontSize: 15,
    lineHeight: 20,
  },
  postImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginTop: 8,
  },
  postFooter: {
    flexDirection: 'row',
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 8,
    justifyContent: 'space-between',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  actionText: {
    marginLeft: 6,
    color: '#666',
    fontSize: 14,
  },
  emptyText: {
    color: 'white',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
  },
  headerButton: {
    marginRight: 15,
  },
  // Removed bottom navigation styles
});

export default Home;