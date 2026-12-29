import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { useRouter } from 'expo-router';
import type { Hotel } from '@/types/booking.types';

type AppRouter = ReturnType<typeof useRouter>;

const apiUrl = () =>
  process.env.EXPO_PUBLIC_API_URL || 'http://192.168.8.198:3001';

/**
 * Checks whether the current hotel manager has saved hotel details (`hotel.name`).
 * If not, displays a message prompting them to fill in hotel details first and
 * directs them to `/booking/hotelDetails`.
 *
 * @param router   expo-router instance
 * @param replace  use `router.replace` (e.g. when already inside `/booking/addRoom`)
 */
export async function ensureHotelDetails(
  router: AppRouter,
  replace = false,
): Promise<boolean> {
  try {
    const token = await SecureStore.getItemAsync('authToken');
    if (!token) return false;

    const res = await fetch(`${apiUrl()}/hotels/my`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      Alert.alert(
        'Error',
        'Could not check your hotel details right now. Please try again.',
      );
      return false;
    }

    const text = await res.text();
    const hotel: Hotel | null = text ? JSON.parse(text) : null;

    if (hotel?.name?.trim()) {
      return true;
    }

    const navigate = () => {
      if (replace) {
        router.replace('/booking/hotelDetails' as any);
      } else {
        router.push('/booking/hotelDetails' as any);
      }
    };

    Alert.alert(
      'Hotel Details Required',
      'Please fill in your hotel details first before adding rooms.',
      replace
        ? [{ text: 'Add Hotel Details', onPress: navigate }]
        : [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Add Hotel Details', onPress: navigate },
          ],
      { cancelable: !replace },
    );
    return false;
  } catch {
    Alert.alert(
      'Error',
      'Could not verify your hotel details. Please check your connection and try again.',
    );
    return false;
  }
}
