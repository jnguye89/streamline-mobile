/**
 * Stack options for profile pages, which draw their own header (see ProfileHeader). Reached by
 * swiping up on a video, they slide up from the bottom. Their videos scroll up and down, so they
 * close with Watch or a swipe from the left edge rather than by swiping down.
 */
export const ProfileScreenOptions = {
  animation: 'slide_from_bottom',
} as const;
