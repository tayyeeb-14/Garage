import React from 'react';
import { View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';

interface AuthNavigatorProps {
  onAuthSuccess: () => void;
  resetKey?: number;
}

const AuthNavigator = ({ onAuthSuccess }: AuthNavigatorProps) => (
  <View style={{ flex: 1 }}>
    <LoginScreen onLoginSuccess={onAuthSuccess} />
  </View>
);

export default AuthNavigator;
