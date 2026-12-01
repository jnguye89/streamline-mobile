import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { ProfileButton, ProfileGrid, ProfileVideosWaiting } from '@/components/profile/profile-grid';
import { VideoCard } from '@/components/profile/video-card';
import { VisibilityPanel, VisibilitySummary } from '@/components/profile/visibility-panel';
import type { VideoVisibility, VideoVisibilityState } from '@/data/video-visibility';
import { setVideoVisibility, uploadVideo, type Vod } from '@/data/videos';
import { useProfileVideos } from '@/hooks/use-profile-videos';

type MyVideosProps = {
  userId: string;
  left: number;
  right: number;
  onPlay: (video: Vod) => void;
};

/**
 * Your videos with who can watch them: the grid, and beside it (under it in an upright window)
 * a panel with how many are each type, the video you tapped, or the several you picked.
 */
export function MyVideos({ userId, left, right, onPlay }: MyVideosProps) {
  const list = useProfileVideos(userId);
  const { videos, setVideos } = list;
  const [filter, setFilter] = useState<VideoVisibility | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [busy, setBusy] = useState(false);
  // How much of an upload has gone, 0–1; null when there isn't one.
  const [progress, setProgress] = useState<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (!videos) return <ProfileVideosWaiting list={list} own />;

  const patch = (id: number, state: VideoVisibilityState) =>
    setVideos((all) => all?.map((v) => (v.id === id ? { ...v, ...state } : v)) ?? null);

  const targets = videos.filter((v) => picked.includes(v.id));

  /** Shows each change at once, then saves it; any that don't save go back to how they were. */
  const change = async (next: (video: Vod) => VideoVisibilityState | null) => {
    const changes = targets.flatMap((video) => {
      const state = next(video);
      return state ? [{ video, state }] : [];
    });
    if (!changes.length) return;
    setBusy(true);
    changes.forEach(({ video, state }) => patch(video.id, state));
    const results = await Promise.allSettled(
      changes.map(({ video, state }) => setVideoVisibility(video.id, state))
    );
    let lost = 0;
    results.forEach((result, i) => {
      const { video } = changes[i];
      if (result.status === 'fulfilled') {
        patch(video.id, result.value);
      } else {
        lost++;
        console.warn(`Couldn’t change video ${video.id}:`, result.reason);
        patch(video.id, video);
      }
    });
    setBusy(false);
    if (lost && mounted.current) {
      Alert.alert(
        lost === changes.length ? 'Couldn’t save' : `${lost} ${lost === 1 ? 'video' : 'videos'} didn’t save`,
        'Please check your connection and try again.'
      );
    }
  };

  const press = (id: number) =>
    setPicked((ids) => {
      if (selecting) return ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
      return ids.includes(id) ? [] : [id];
    });

  const toggleSelecting = () => {
    setSelecting(!selecting);
    setPicked([]);
  };

  const upload = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setProgress(0);
    let id: number | null;
    try {
      id = await uploadVideo(
        {
          uri: asset.uri,
          name: asset.fileName ?? asset.uri.split('/').pop() ?? 'video.mp4',
          mimeType: asset.mimeType ?? 'video/mp4',
        },
        setProgress
      );
    } catch (e) {
      console.warn('Video upload failed:', e);
      if (mounted.current) {
        Alert.alert('Couldn’t upload your video', 'Please check your connection and try again.');
      }
      return;
    } finally {
      setProgress(null);
    }
    try {
      await list.reload();
      setFilter(null);
      // Open it, so who can watch is the next thing to choose.
      setSelecting(false);
      setPicked(id === null ? [] : [id]);
    } catch (e) {
      console.warn('Failed to refresh videos:', e);
      if (mounted.current) Alert.alert('Uploaded', 'Pull down to see your new video.');
    }
  };

  const shown = filter ? videos.filter((v) => v.visibility === filter) : videos;

  return (
    <ProfileGrid
      left={left}
      right={right}
      videos={shown}
      list={list}
      empty={filter ? 'No videos like this.' : 'You haven’t uploaded any videos yet.'}
      actions={
        <>
          {videos.length > 0 && (
            <ProfileButton label={selecting ? 'Done' : 'Select'} on={selecting} onPress={toggleSelecting} />
          )}
          <ProfileButton
            label={progress === null ? 'Upload' : `${Math.round(progress * 100)}%`}
            icon="upload"
            busy={progress !== null}
            onPress={upload}
          />
        </>
      }
      renderCard={(video, width) => (
        <VideoCard
          video={video}
          width={width}
          selected={picked.includes(video.id)}
          selecting={selecting}
          onPress={() => press(video.id)}
        />
      )}
      panelHeight={330}
      panel={
        targets.length ? (
          <VisibilityPanel
            videos={targets}
            bulk={selecting}
            busy={busy}
            onChange={change}
            onPlay={onPlay}
            onClose={() => {
              setSelecting(false);
              setPicked([]);
            }}
          />
        ) : (
          <VisibilitySummary videos={videos} filter={filter} selecting={selecting} onFilter={setFilter} />
        )
      }
    />
  );
}
