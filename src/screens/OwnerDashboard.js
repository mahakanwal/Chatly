import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';

const tabs = ['Overview', 'Users', 'Reports', 'Alerts', 'Audit'];
const stamp = d => d ? new Date(d).toLocaleString() : 'Unknown';
const status = u => u.banned ? 'Banned' : Date.parse(u.suspendedUntil) > Date.now() ?
  'Suspended until ' + stamp(u.suspendedUntil) : u.online ? 'Online' : 'Offline';

export default function OwnerDashboard({ colors }) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)}
      style={{ backgroundColor: colors.accent, borderRadius: 16, padding: 16, marginHorizontal: 16, marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Ionicons name="shield-checkmark-outline" color="white" size={26} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: 'white', fontSize: 17, fontWeight: '700' }}>Admin dashboard</Text>
        <Text style={{ color: 'white' }}>Owner only</Text>
      </View>
      <Ionicons name="chevron-forward" color="white" size={20} />
    </Pressable>
    {open && <Panel c={colors} close={() => setOpen(false)} />}
  </>;
}

function Panel({ c, close }) {
  const { token, user } = useAuth();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [page, setPage] = useState('Overview');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [action, setAction] = useState('');
  const [closed, setClosed] = useState(false);
  const [cursor, setCursor] = useState('');
  const sequence = useRef(0);
  const card = { backgroundColor: c.surface, borderRadius: 16, padding: 15, gap: 8 };
  const heading = { fontSize: 19, color: c.text, fontWeight: '700' };
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 };
  const label = value => <Text style={{ color: c.textSecondary, fontSize: 14 }}>{value}</Text>;
  const field = (hint, value, change, props) => <TextInput value={value} onChangeText={change}
    placeholder={hint} accessibilityLabel={hint} placeholderTextColor={c.textMuted} autoCapitalize="none" autoCorrect={false}
    style={{ color: c.text, backgroundColor: c.raisedHigh, borderRadius: 12, padding: 14, fontSize: 16 }} {...props} />;
  const button = (title, onPress, primary = false) => <Pressable accessibilityRole="button" key={title}
    disabled={busy} onPress={onPress} style={{ padding: 11, borderRadius: 12, backgroundColor: primary ? c.accent : c.raisedHigh }}>
    <Text style={{ color: primary ? 'white' : c.text, textAlign: 'center', fontWeight: '600' }}>{title}</Text>
  </Pressable>;

  async function request(path, body) {
    if (!API_URL.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(API_URL))
      throw Error('Use a secure server to sign in.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(API_URL + '/api/owner/' + path, {
        method: body ? 'POST' : 'GET', credentials: 'omit', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
          'X-Chatly': 'admin', 'X-Owner-Session': session?.token || '' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401 || res.status === 403) {
        setSession(null);
        setData(null);
        throw Error('Check your owner access, password and fresh authenticator code.');
      }
      if (!res.ok) throw Error(res.status === 429 ? 'Try again in 15 minutes.' : 'Request failed. Refresh to check the result.');
      return await res.json();
    } finally { clearTimeout(timer); }
  }
  function exit() {
    sequence.current++;
    if (session) request('logout', {}).catch(() => {});
    close();
  }
  async function run(fn) {
    const n = ++sequence.current;
    setBusy(true);
    setError('');
    try {
      const apply = await fn();
      if (n === sequence.current) apply();
    } catch (e) {
      if (n === sequence.current) setError(e.message);
    } finally { if (n === sequence.current) setBusy(false); }
  }
  function login() {
    run(async () => {
      const next = await request('login', { password, code });
      return () => { setPassword(''); setCode(''); setPage('Overview'); setSession(next); };
    });
  }
  function load(next, id = '', before = '', reviewed = closed, mutation) {
    const path = next === 'Overview' ? 'stats' : next === 'Users' ? 'users?q=' + encodeURIComponent(query) + '&before=' + before :
      next === 'Account' ? 'users/' + id : next === 'Reports' ? 'reports?closed=' + (reviewed ? '1' : '') + '&before=' + before :
      'events?kind=' + (next === 'Alerts' ? 'alert' : 'audit');
    run(async () => {
      if (mutation) await request(...mutation);
      const result = await request(path);
      return () => {
        setData(result); setPage(next); setCursor(before); setClosed(reviewed); setReason(''); setAction('');
      };
    });
  }
  useEffect(() => {
    if (!session) return;
    load('Overview');
    const expiry = setTimeout(close, Math.max(0, session.expires - Date.now()));
    return () => clearTimeout(expiry);
  }, [session]);
  useEffect(() => {
    if (!session || page !== 'Overview' || busy) return;
    const timer = setTimeout(() => load('Overview'), 60000);
    return () => clearTimeout(timer);
  }, [session, page, busy]);

  function overview() {
    const days = data.days;
    const joins = n => days.slice(-n).reduce((sum, d) => sum + d.joins, 0);
    const peak = Math.max(1, ...days.map(d => d.active));
    return <>
      <View style={row}>
        {Object.entries({ 'Total users': data.users, 'Online now': data.online, 'New today': joins(1),
          'Open reports': data.reports, 'New in 7 days': joins(7), 'New in 30 days': joins(30),
          Messages: data.messages, Images: data.images, 'Call attempts': data.calls }).map(([name, count]) =>
          <View key={name} style={[card, { flexBasis: '47%', flexGrow: 1 }]}>
            {label(name)}<Text style={[heading, { fontSize: 25 }]}>{count.toLocaleString()}</Text>
          </View>)}
      </View>
      <View style={card}>
        <Text style={heading}>Active senders</Text>
        {label('30 days · UTC · Peak ' + peak)}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 120 }}>
          {days.map(d => <View key={d.date} accessible accessibilityLabel={d.date + ', ' + d.active}
            style={{ flex: 1, height: Math.max(2, 120 * d.active / peak), borderRadius: 4, backgroundColor: d.active ? c.accent : c.raisedHigh }} />)}
        </View>
        {label(days[0].date + '  —  ' + days[29].date)}
      </View>
      {label('Updated ' + stamp(data.at) + ' · Every minute')}
    </>;
  }
  function profile() {
    const u = data.user;
    const activity = [
      ...data.messages.map(m => [m.createdAt, 'Sent ' + m.type]),
      ...data.calls.map(m => [m.createdAt, m.callType + ' call']),
      ...data.events.map(m => [m.at, m.action]),
    ].sort((a,b) => Date.parse(b[0]) - Date.parse(a[0]));
    return <>
      <View style={card}>
        <Text style={heading}>{u.name || u.username || u._id}</Text>
        {label([u.username, u.email, u.phone].filter(Boolean).join(' · '))}
        {label(status(u))}
        {label('Joined ' + stamp(u.createdAt) + '\nLast seen ' + stamp(u.lastSeen))}
        {String(user._id) !== u._id && (action ? <>
          <Text style={heading}>{action === 'ban' ? 'Ban indefinitely?' : action === 'suspend' ? 'Suspend for 24 hours?' : 'Restore access?'}</Text>
          {field('Reason for audit log', reason, setReason, { maxLength: 300 })}
          {reason.trim() ? button('Confirm', () => load('Account', u._id, '', closed, ['users/' + u._id, { action, reason }]), true) : null}
          {button('Cancel', () => setAction(''))}
        </> : <View style={row}>
          {!u.banned && button('Suspend 24h', () => setAction('suspend'))}
          {!u.banned && button('Ban', () => setAction('ban'))}
          {(u.banned || Date.parse(u.suspendedUntil) > Date.now()) && button('Restore', () => setAction('restore'))}
        </View>)}
      </View>
      <Text style={heading}>Recent activity</Text>
      {activity.map(([at, text], i) => <View style={card} key={i}>{label(stamp(at))}<Text style={{ color: c.text }}>{text}</Text></View>)}
    </>;
  }
  function list() {
    return <>
      {page === 'Users' && <>
        {field('Name, username, ID, email or phone', query, setQuery, { onSubmitEditing: () => load(page) })}
        {button('Search', () => load(page), true)}
      </>}
      {page === 'Reports' && button(closed ? 'View open reports' : 'View reviewed reports', () => load(page, '', '', !closed))}
      {page === 'Alerts' && label('Review these signals before taking action. They do not prove fraud.')}
      {!data.length && label('No entries found.')}
      {data.map(item => {
        const id = page === 'Users' ? item._id : item.reported || item.target;
        return <View key={item._id} style={card}>
          <Text style={heading}>{item.action || item.reason || item.name || item.username || 'Account report'}</Text>
          {label(stamp(item.at || item.createdAt))}
          {page === 'Users' && label(status(item))}
          {item.note && label(item.note)}
          {item.evidence && <Text selectable style={{ color: c.text }}>{item.evidence.text || 'Attachment withheld'}</Text>}
          {id && label(id)}
          {id && button('View account', () => load('Account', id))}
          {page === 'Reports' && button(closed ? 'Reopen' : 'Mark reviewed', () =>
            load(page, '', '', closed, ['reports/' + item._id, { closed: !closed }]))}
        </View>;
      })}
      {cursor ? button('First page', () => load(page)) : null}
      {data.length === 30 && ['Users','Reports'].includes(page) && button('Next page', () => load(page, '', data[29]._id))}
    </>;
  }
  return <Modal visible animationType="slide" onRequestClose={exit}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={heading}>Admin dashboard</Text>{button('Close', exit)}
        </View>
        {session && <View style={{ paddingHorizontal: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {tabs.map(t => button(t, () => load(t), page === t))}
          </ScrollView>
        </View>}
        <ScrollView key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
          {error ? <Text style={{ color: c.accent }}>{error}</Text> : null}
          {busy && label('Please wait…')}
          {!session ? <View style={card}>
            <Text style={heading}>Owner sign in</Text>
            {field('Admin password', password, setPassword, { secureTextEntry: true })}
            {field('Authenticator code', code, setCode, { keyboardType: 'number-pad', maxLength: 6 })}
            {button('Sign in', login, true)}
          </View> : data && (page === 'Overview' ? overview() : page === 'Account' ? profile() : list())}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
