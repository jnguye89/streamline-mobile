import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useAuth0 } from 'react-native-auth0';

import { forgetUserProfile, uploadProfilePicture } from '@/data/users';

/** Picks and uploads a new profile photo for the signed-in user. */
export function useChangePhoto(userId: string | null) {
  const { getCredentials } = useAuth0();
  const [uploading, setUploading] = useState(false);
  // Shown straight away after an upload, before the refreshed session carries it.
  const [uploaded, setUploaded] = useState<string | null>(null);

  const changePhoto = async () => {
    if (!userId) return;
    // Opening the library needs no permission prompt; iOS crops to a square.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
      const url = await uploadProfilePicture(result.assets[0].uri);
      setUploaded(url);
      // The owner icon on your own videos looks you up too; make it fetch the new photo.
      forgetUserProfile(userId);
      // A fresh ID token carries the new picture, so the avatar on the watch screen updates
      // too. If that fails, it still shows up after the next login.
      await getCredentials(undefined, undefined, undefined, true).catch((e) =>
        console.warn('Couldn’t refresh the session after a photo upload:', e)
      );
    } catch (e) {
      console.warn('Profile picture upload failed:', e);
      Alert.alert('Couldn’t update your photo', 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return { changePhoto, uploading, uploaded };
}
