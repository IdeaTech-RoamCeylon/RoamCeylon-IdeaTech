import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  StatusBar,
  Platform,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { nhost } from '@/config/nhostClient';
import { showToast } from '@/utils/toast';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { notificationsStore } from '@/utils/notificationsStore';
import { getVerification, type VerificationStatus } from '@/utils/verification';

const Settings = () => {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // Push Notifications
  const { registerForPushNotifications, unregisterPushNotifications } = usePushNotifications();
  const [pushNotifications, setPushNotifications] = useState(false);

  const [loading, setLoading] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('none');
  const [userProfile, setUserProfile] = useState<{
    name?: string;
    email?: string;
    phone?: string;
    avatarUrl?: string;
    preferences?: any;
  }>({});

  useFocusEffect(
    React.useCallback(() => {
      const fetchUser = async () => {
        try {
          let dbEmail = '';
          let dbPhone = '';
          let dbAvatarUrl = '';
          let dbName = '';
          let dbPrefs: any = {};

          // 1. Read from locally cached profile (set during login) — instant, no network
          try {
            const cachedProfile = await SecureStore.getItemAsync('userProfile');
            if (cachedProfile) {
              const parsed = JSON.parse(cachedProfile);
              dbName = parsed.name || '';
              dbEmail = parsed.email || '';
              dbPhone = parsed.phoneNumber || '';
              dbAvatarUrl = parsed.profile_picture || '';
              dbPrefs = parsed.preferences || {};
              

              setPushNotifications(dbPrefs.pushNotifications !== false); // default to true

            }
          } catch (cacheErr) {
            console.warn('[Settings] Cache read failed:', cacheErr);
          }

          // 2. Enrich from backend DB
          try {
            const token = await SecureStore.getItemAsync('authToken');
            const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.8.198:3001';
            if (token) {
              const res = await fetch(`${apiUrl}/admin-users/me`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (res.ok) {
                const resJson = await res.json();
                const profileData = resJson.data || {};
                if (profileData.name) dbName = profileData.name;
                if (profileData.email) dbEmail = profileData.email;
                if (profileData.phoneNumber) dbPhone = profileData.phoneNumber;
                dbAvatarUrl = profileData.profile_picture || '';
                dbPrefs = profileData.preferences || {};
                

                setPushNotifications(dbPrefs.pushNotifications !== false);

              }
            }
          } catch (dbErr) {
            console.warn('[Settings] Failed to fetch profile from DB:', dbErr);
          }

          setUserProfile({
            name: dbName,
            email: dbEmail,
            phone: dbPhone,
            avatarUrl: dbAvatarUrl,
            preferences: dbPrefs,
          });

        } catch (error) {
          console.error('Failed to load user profile:', error);
        }
      };
      fetchUser();
      getVerification().then((rec) => {
        if (rec?.status) setVerificationStatus(rec.status);
      });
    }, [])
  );

  const updatePreference = async (key: string, value: boolean) => {
    if (key === 'pushNotifications') setPushNotifications(value);

    try {
      const token = await SecureStore.getItemAsync('authToken');
      const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.8.198:3001';

      if (!token) return;

      const currentPrefs = userProfile.preferences || {};
      const newPrefs = {
        ...currentPrefs,
        [key]: value,
      };

      const res = await fetch(`${apiUrl}/admin-users/me`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          preferences: newPrefs,
        }),
      });

      if (res.ok) {
        setUserProfile((prev) => ({
          ...prev,
          preferences: newPrefs,
        }));

        const cachedProfile = await SecureStore.getItemAsync('userProfile');
        if (cachedProfile) {
          const parsed = JSON.parse(cachedProfile);
          parsed.preferences = newPrefs;
          await SecureStore.setItemAsync('userProfile', JSON.stringify(parsed));
        }
      } else {
        console.warn('[Settings] Failed to update preference on backend');
      }
    } catch (err) {
      console.error('[Settings] Error updating preference:', err);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      try {
        const refreshToken = await SecureStore.getItemAsync('nhostRefreshToken');
        if (refreshToken) {
          await nhost.auth.signOut({ refreshToken });
        }
      } catch (signOutErr) {
        console.warn('[Settings] Nhost client signOut warning:', signOutErr);
      }
      await SecureStore.deleteItemAsync('authToken');
      await SecureStore.deleteItemAsync('nhostRefreshToken');
      await SecureStore.deleteItemAsync('userProfile');
      notificationsStore.reset();
      showToast.success('Logged out successfully', 'Logged Out');
      router.replace('/login');
    } catch (err) {
      console.error('[Settings] Logout error:', err);
      showToast.error('Failed to log out. Please try again.', 'Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Premium Header Gradient */}
        <LinearGradient
          colors={['#0F3D26', '#145334', '#0E5E2F']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.topHeader, { paddingTop: insets.top + 16, paddingBottom: 24 }]}
        >
          <TouchableOpacity
            style={styles.menuButton}
            activeOpacity={0.7}
            onPress={() => router.replace('/shopping/home' as any)}
          >
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          
          <Text style={styles.headerTitle}>Settings</Text>

          {/* Placeholder to balance the back button */}
          <View style={styles.headerRightPlaceholder} />
        </LinearGradient>

        <View style={styles.contentContainer}>

        <LinearGradient
          colors={['#0F3D26', '#145334']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileSection}
        >

          <View style={styles.avatarContainer}>
            {userProfile.avatarUrl ? (
              <Image
                source={{ uri: userProfile.avatarUrl }}
                style={styles.avatarImage}
                contentFit="cover"
              />
            ) : (
              <View style={styles.avatarInitial}>
                <Text style={styles.avatarInitialText}>
                  {userProfile.name ? userProfile.name.charAt(0).toUpperCase() : '?'}
                </Text>
              </View>
            )}
            {verificationStatus === 'approved' && (
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-sharp" size={12} color="#0F3D26" />
              </View>
            )}
          </View>
          

          <View style={styles.adminBadge}>
            <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.adminBadgeText}>SHOP PARTNER</Text>
          </View>

          {userProfile.name ? (
            <Text style={styles.profileName}>{userProfile.name}</Text>
          ) : null}

          <View style={styles.contactContainer}>
            <View style={styles.contactRow}>
              <Ionicons name="mail-outline" size={16} color="rgba(255,255,255,0.8)" style={{ marginRight: 8 }} />
              <Text style={styles.contactText}>{userProfile.email || 'No email provided'}</Text>
            </View>
            <View style={styles.contactRow}>
              <Ionicons name="call-outline" size={16} color="rgba(255,255,255,0.8)" style={{ marginRight: 8 }} />
              <Text style={styles.contactText}>{userProfile.phone || 'No phone provided'}</Text>
            </View>
          </View>



          <View style={styles.profileActionsRow}>
            <TouchableOpacity
              style={[styles.primaryButton, { flex: 1, marginRight: 8 }]}
              activeOpacity={0.8}
              onPress={() => router.push('/shopping/editProfile' as any)}
            >
              <Text style={styles.primaryButtonText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryButton, styles.secondaryButton, { flex: 1, marginLeft: 8 }]}
              activeOpacity={0.8}
              onPress={() => router.push('/shopping/businessVerification' as any)}
            >
              <Text style={styles.secondaryButtonText}>Verify Business</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>


        <Text style={styles.sectionHeader}>System Preferences</Text>
        <View style={styles.card}>




          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <View style={[styles.iconContainer, { backgroundColor: '#EF4444' }]}>
                <Ionicons name="notifications" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>Push Notifications</Text>
                <Text style={styles.settingSubtitle}>Get alerts for orders</Text>
              </View>
            </View>
            <Switch
              value={pushNotifications}
              onValueChange={async (val) => {
                setPushNotifications(val);
                updatePreference('pushNotifications', val);
                if (val) {
                  const success = await registerForPushNotifications();
                  if (!success) {
                    setPushNotifications(false);
                    updatePreference('pushNotifications', false);
                  }
                } else {
                  await unregisterPushNotifications();
                }
              }}
              trackColor={{ false: '#E5E7EB', true: '#0E5E2F' }}
              thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
            />
          </View>

        </View>


        <Text style={styles.sectionHeader}>Security & Privacy</Text>
        <View style={styles.card}>

          <TouchableOpacity
            style={styles.settingRow}
            activeOpacity={0.7}
            onPress={() => router.push('/shopping/changePassword' as any)}
          >
            <View style={styles.settingLeft}>
              <View style={[styles.iconContainer, { backgroundColor: '#F59E0B' }]}>
                <Ionicons name="lock-closed" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>Change Password</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#60646C" />
          </TouchableOpacity>

          <View style={styles.cardDivider} />


          <TouchableOpacity style={styles.settingRow} activeOpacity={0.7}>
            <View style={styles.settingLeft}>
              <View style={[styles.iconContainer, { backgroundColor: '#10B981' }]}>
                <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>Two-Factor Auth</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#60646C" />
          </TouchableOpacity>
        </View>


        <Text style={styles.sectionHeader}>Linked Shops</Text>
        <View style={styles.card}>

          <TouchableOpacity style={styles.settingRow} activeOpacity={0.7}>
            <View style={styles.settingLeft}>
              <View style={[styles.iconContainer, { backgroundColor: '#8B5CF6' }]}>
                <Ionicons name="business" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>Manage Shops</Text>
                <Text style={styles.settingSubtitle}>0 Active Shops</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#60646C" />
          </TouchableOpacity>
        </View>


        <View style={styles.dangerZoneCard}>
          <View style={styles.dangerHeader}>
            <Ionicons name="warning-outline" size={20} color="#DC3545" style={{ marginRight: 8 }} />
            <Text style={styles.dangerTitle}>DANGER ZONE</Text>
          </View>
          <Text style={styles.dangerSubtitle}>
            These actions affect administrative access across the entire Roam Ceylon network.
          </Text>

          <TouchableOpacity
            style={[styles.dangerButtonOutline, loading && { opacity: 0.6 }]}
            activeOpacity={0.7}
            onPress={handleLogout}
            disabled={loading}
          >
            <Ionicons name="log-out-outline" size={18} color="#DC3545" style={{ marginRight: 8 }} />
            <Text style={styles.dangerButtonOutlineText}>
              {loading ? 'Logging out...' : 'Logout from all devices'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deactivateButton}
            activeOpacity={0.7}
            onPress={() => {
              Alert.alert(
                'Deactivate Account',
                'Are you sure you want to deactivate your admin account? This action cannot be undone and your active listings will be removed.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Deactivate',
                    style: 'destructive',
                    onPress: async () => {
                      setLoading(true);
                      try {
                        const token = await SecureStore.getItemAsync('authToken');
                        const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.8.198:3001';
                        if (token) {
                          const res = await fetch(`${apiUrl}/admin-users/me`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${token}` },
                          });
                          if (!res.ok) throw new Error('Failed to deactivate account');
                        }
                        try {
                          const refreshToken = await SecureStore.getItemAsync('nhostRefreshToken');
                          if (refreshToken) {
                            await nhost.auth.signOut({ refreshToken });
                          }
                        } catch (_e) { }
                        await SecureStore.deleteItemAsync('authToken');
                        await SecureStore.deleteItemAsync('nhostRefreshToken');
                        await SecureStore.deleteItemAsync('userProfile');
                        notificationsStore.reset();
                        showToast.success('Account deactivated successfully', 'Goodbye');
                        router.replace('/login');
                      } catch (_err) {
                        showToast.error('Failed to deactivate account', 'Error');
                        setLoading(false);
                      }
                    },
                  },
                ],
              );
            }}
          >
            <Text style={styles.deactivateText}>Deactivate Admin Account</Text>
          </TouchableOpacity>
        </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  headerRightPlaceholder: {
    width: 44,
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  profileSection: {
    alignItems: 'center',
    borderRadius: 32,
    padding: 24,
    marginBottom: 32,
    shadowColor: '#0E5E2F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  avatarImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#EAEAEA',
    borderWidth: 3,
    borderColor: '#EAD26B',
  },
  avatarInitial: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#0F3D26',
    borderWidth: 3,
    borderColor: '#EAD26B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitialText: {
    fontSize: 40,
    fontWeight: 'bold',
    color: '#EAD26B',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 4,
    backgroundColor: '#EAD26B',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0F3D26',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  userSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  adminBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 10,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  contactContainer: {
    marginTop: 20,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  contactText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '600',
  },
  profileActionsRow: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: '#EAD26B',
    borderRadius: 16,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  primaryButtonText: {
    color: '#493D1B',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    shadowOpacity: 0,
    elevation: 0,
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#7D8A82',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 4,
    letterSpacing: 0.8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: '#EAF2EC',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 2,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  settingTextContainer: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  settingSubtitle: {
    fontSize: 12,
    color: '#60646C',
    marginTop: 2,
    fontWeight: '500',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  dangerZoneCard: {
    backgroundColor: '#FFF5F5',
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: '#FEE2E2',
    padding: 20,
    marginBottom: 20,
    shadowColor: '#DC3545',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.01,
    shadowRadius: 8,
    elevation: 1,
  },
  dangerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  dangerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#DC3545',
    letterSpacing: 0.5,
  },
  dangerSubtitle: {
    fontSize: 13,
    color: '#854D4D',
    lineHeight: 18,
    fontWeight: '500',
    marginBottom: 16,
  },
  dangerButtonOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#DC3545',
    borderRadius: 14,
    height: 48,
    marginBottom: 16,
  },
  dangerButtonOutlineText: {
    color: '#DC3545',
    fontSize: 14,
    fontWeight: '700',
  },
  deactivateButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  deactivateText: {
    color: '#DC3545',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default Settings;
