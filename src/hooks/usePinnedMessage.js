import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api/client';
import { useSocketEvent } from '../context/SocketContext';

export default function usePinnedMessage(conversationId) {
  const [pin, setPin] = useState(null);
  useEffect(()=>{
    if(!pin?.expiresAt)return;
    const timer=setInterval(()=>{if(Date.parse(pin.expiresAt)<=Date.now())setPin(null);},1000);
    return ()=>clearInterval(timer);
  },[pin]);
  const [expanded, setExpanded] = useState(false);
  const version = useRef(0);
  const focused = useRef(false);
  const endpoint = '/conversations/' + conversationId + '/pin';

  const refresh = useCallback(async () => {
    if (!conversationId || !focused.current) return;
    const request = ++version.current;
    try {
      const data = await api(endpoint);
      if (request === version.current) setPin(data.pin);
    } catch (err) {
      if (request === version.current && [403,404].includes(err.status)) setPin(null);
    }
  }, [conversationId, endpoint]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    refresh();
    return () => {
      focused.current = false;
      version.current++;
      setExpanded(false);
      setPin(null);
    };
  }, [refresh]));

  useSocketEvent('connect', refresh);
  useSocketEvent('message:starred', event => {
    if (String(event.conversationId) === String(conversationId)) {
      setPin(current => current?._id === event.messageId ? { ...current, starred:event.starred } : current);
    }
  });
  useSocketEvent('conversation:pin', event => {
    if (String(event.conversationId) === String(conversationId)) {
      setExpanded(false);
      refresh();
    }
  });

  const changePin = useCallback(async (messageId, pinned) => {
    const request = ++version.current;
    try {
      const data = await api(endpoint, { method:'PATCH', body:{ messageId, pinned } });
      if (version.current === request) setPin(data.pin);
      setExpanded(false);
    } catch (err) {
      refresh();
      Alert.alert('Could not update pin', err.message);
    }
  }, [endpoint, refresh]);

  const forgetPin = useCallback(messageId => {
    version.current++;
    setPin(current => current?._id === messageId ? null : current);
    refresh();
  }, [refresh]);

  return { pin, expanded, setExpanded, changePin, forgetPin };
}
