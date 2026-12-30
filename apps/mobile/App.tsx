import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoadingView } from './src/components/ui';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { PegawaiNavigator } from './src/navigation/PegawaiNavigator';
import { SatpamNavigator } from './src/navigation/SatpamNavigator';
import { LoginScreen } from './src/screens/LoginScreen';
import { colors } from './src/theme/colors';

function RootRouter() {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <>
        <StatusBar style="dark" backgroundColor={colors.surface} />
        <LoadingView message="Memeriksa sesi login..." />
      </>
    );
  }

  if (!user || !role) {
    return (
      <>
        <StatusBar style="dark" backgroundColor={colors.surface} />
        <LoginScreen />
      </>
    );
  }

  if (role === 'pegawai') {
    return (
      <>
        <StatusBar style="light" backgroundColor={colors.greenDark} />
        <PegawaiNavigator />
      </>
    );
  }

  return (
    <>
      <StatusBar style="light" backgroundColor={colors.greenDark} />
      <SatpamNavigator />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
