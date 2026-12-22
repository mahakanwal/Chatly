import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from './AuthContext';
import { useSocketEvent } from './SocketContext';
import { api } from '../api/client';
import { activeFeed, findMoment } from '../utils/momentFeed';

const Moments = createContext(null);
export const useMoments = () => useContext(Moments);

export function MomentsProvider({ children }) {
  const { user, status } = useAuth();
  const account = status === 'signedIn' ? user._id : null;
  const [posts, setPosts] = useState({ feed: [], mine: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);

  const load = useCallback(async () => {
    if (!account) return;
    const seq = ++request.current;
    try {
      const data = activeFeed(await api('/moments', { timeout: 15000 }));
      if (seq === request.current) {
        setPosts(data);
        setError('');
      }
      return data;
    } catch (err) {
      if (seq === request.current) setError(err.message);
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, [account]);

  useEffect(() => {
    setPosts({ mine: [], feed: [] });
    setLoading(true);
    if (!account) return;
    load();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') load();
    });
    return () => { request.current++; sub.remove(); };
  }, [load, account]);

  useSocketEvent('connect', load);
  useSocketEvent('moment:new', load);
  useSocketEvent('moment:deleted', load);
  useSocketEvent('moment:viewed', ({ momentId, viewCount }) => {
    setPosts(p => ({ ...p, mine: p.mine.map(m => m._id === momentId ? { ...m, viewCount } : m) }));
  });
  useSocketEvent('moment:liked', ({ momentId, likeCount }) => {
    setPosts(p => ({ ...p, mine: p.mine.map(m => m._id === momentId ? { ...m, likeCount } : m) }));
  });

  const markViewed = useCallback(id => {
    setPosts(p => activeFeed({ ...p, feed: p.feed.map(g => ({
      ...g, moments: g.moments.map(m => m._id === id ? { ...m, seen: true } : m),
    })) }));
  }, []);

  useEffect(() => {
    const expires = [...posts.mine, ...posts.feed.flatMap(g => g.moments)].map(m => Date.parse(m.expiresAt)).filter(Number.isFinite);
    if (!expires.length) return;
    const timer = setTimeout(() => setPosts(p => activeFeed(p)), Math.max(0, Math.min(...expires) - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [posts]);

  const byUser = useMemo(() => new Map(posts.feed.map(g => [g.user._id, g])), [posts.feed]);
  const value = useMemo(() => ({ ...posts, byUser, loading, error, load, markViewed }),
    [posts, byUser, loading, error, load, markViewed]);
  return <Moments.Provider value={value}>{children}</Moments.Provider>;
}

export function useOpenMoment() {
  const { load } = useMoments();
  const { user } = useAuth();
  const navigation = useNavigation();
  const opening = useRef(false);
  return async ({ momentId, contactId }) => {
    if (opening.current) return;
    opening.current = true;
    try {
      const posts = await load();
      if (!navigation.isFocused()) return;
      if (!posts) return Alert.alert('Could not load moment', 'Check your connection and try again.');
      const group = momentId ? findMoment(posts, user, momentId) : posts.feed.find(g => g.user._id === contactId);
      if (!group) return Alert.alert('Moment unavailable', 'This moment expired, was deleted or is no longer shared with you.');
      navigation.navigate('MomentViewer', { groups: [group], index: 0 });
    } finally { opening.current = false; }
  };
}
