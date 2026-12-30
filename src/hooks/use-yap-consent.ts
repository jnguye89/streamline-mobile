import { File, Paths } from 'expo-file-system';
import { useCallback, useState } from 'react';

// Made on first use: constructing a File at import throws on web, which breaks the server export.
// Rename it to ask everyone again, say if Yap starts sending their voice to someone else.
const consentFlag = () => new File(Paths.document, 'yap-ai-consent-v1');

function hasConsented(): boolean {
  try {
    return consentFlag().exists;
  } catch {
    return false;
  }
}

/**
 * Whether this device has agreed to Yap sending what's said to ElevenLabs. Kept on the device,
 * not the account, because Yap works signed out. If it can't be saved, it holds until the
 * screen closes and is asked again next time.
 */
export function useYapConsent() {
  const [consented, setConsented] = useState(hasConsented);

  const giveConsent = useCallback(() => {
    try {
      consentFlag().writeSync('1');
    } catch (e) {
      console.warn('Saving Yap consent failed:', e);
    }
    setConsented(true);
  }, []);

  return { consented, giveConsent };
}
