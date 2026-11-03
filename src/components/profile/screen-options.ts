/**
 * Stack options for profile pages. Profiles are reached by swiping up on a video, so they
 * slide up from the bottom and swipe back down to close — following the gesture, rather than
 * the default sideways push.
 */
export const ProfileScreenOptions = {
  // The rest of the app is full-screen video; profiles get a header so there's a way back.
  headerShown: true,
  headerBackTitle: 'Watch',
  animation: 'slide_from_bottom',
  // iOS: swipe down anywhere to go back to the video, the reverse of the swipe up that opened
  // it, with the page following the finger. The videos scroll sideways, so a downward swipe
  // is never a scroll.
  gestureDirection: 'vertical',
  fullScreenGestureEnabled: true,
  animationMatchesGesture: true,
} as const;
