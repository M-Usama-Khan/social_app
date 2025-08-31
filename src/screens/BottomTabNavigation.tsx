// src/screens/BottomTabNavigator.tsx
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcon from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcon from 'react-native-vector-icons/MaterialCommunityIcons';

type TabType = 'Home' | 'PostsScreen' | 'Profile';

type BottomTabNavigatorProps = {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
};

const BottomTabNavigator: React.FC<BottomTabNavigatorProps> = ({ activeTab, onTabChange }) => {
  const tabs = [
    {
      name: 'Home',
      icon: 'home',
      key: 'Home' as TabType,
    },
    {
      name: 'Create',
      icon: 'add',
      key: 'PostsScreen' as TabType,
    },
    {
      name: 'Profile',
      icon: 'account-circle',
      key: 'Profile' as TabType,
    },
  ];

  const handlePress = (tabKey: TabType) => {
    onTabChange(tabKey);
  };

  return (
    <View style={styles.container}>
      {tabs.map((tab, index) => (
        <TouchableOpacity
          key={index}
          style={styles.tab}
          onPress={() => handlePress(tab.key)}
        >
          {tab.name === 'Create' ? (
            <View style={styles.createButton}>
              <MaterialIcon name={tab.icon} size={28} color="white" />
            </View>
          ) : (
            <MaterialCommunityIcon 
              name={tab.icon as any} 
              size={26} 
              color={activeTab === tab.key ? 'white' : 'rgba(255,255,255,0.7)'} 
            />
          )}
          <Text style={[
            styles.tabText,
            { color: activeTab === tab.key ? 'white' : 'rgba(255,255,255,0.7)' }
          ]}>
            {tab.name}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: 'rgba(102, 126, 234, 0.95)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 8,
    paddingBottom: 10,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  tabText: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  createButton: {
    width: 40,
    height: 40,
    borderRadius: 28,
    backgroundColor: '#667eea',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'white',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
});

export default BottomTabNavigator;