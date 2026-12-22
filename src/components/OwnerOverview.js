import React, { useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { systemType } from '../systemType';
import OwnerChart from './OwnerChart';

const count = n => n.toLocaleString();
const chartDom = { scrollEnabled: false, style: { height: 166 }, containerStyle: { height: 166 } };

export default function OwnerOverview({ data, onReports, busy }) {
  const { colors: c, styles: s, isDark } = useStyles();
  const [range, setRange] = useState(7);
  const days = useMemo(() => data.days.slice(-range), [data.days, range]);
  const palette = useMemo(() => ({
    active: isDark ? '#41D8C1' : '#008172', joins: isDark ? '#B69AFF' : '#7244D4',
    grid: c.borderStrong, muted: c.textMuted,
  }), [c, isDark]);
  const joins = n => data.days.slice(-n).reduce((sum, day) => sum + day.joins, 0);
  const peak = Math.max(0, ...days.map(d => d.active));
  const time = new Date(data.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const totals = [
    ['chatbubbles-outline', 'Messages', data.messages, palette.active],
    ['images-outline', 'Images', data.images, palette.joins],
    ['call-outline', 'Call attempts', data.calls, isDark ? '#75B4FF' : '#216AC2'],
    ['flag-outline', 'Open reports', data.reports, isDark ? '#FFAB65' : '#B5570A'],
  ];

  return <>
    <View style={s.card}>
      <View style={s.between}>
        <View style={s.row}>
          <Ionicons name="people" size={20} color={c.accent} />
          <Text style={s.label}>Total users</Text>
        </View>
        <View style={s.live}>
          <View style={[s.dot, { backgroundColor: c.success }]} />
          <Text style={s.online}>{count(data.online)} online</Text>
        </View>
      </View>
      <Text style={s.number}>{count(data.users)}</Text>
      <View style={s.growth}>
        {[[1, 'Today'], [7, '7 days'], [30, '30 days']].map(([n, label], index) => (
          <View key={n} style={[s.period, index > 0 && s.separator]}>
            <Text style={s.small}>{label}</Text>
            <Text style={s.delta}>+{count(joins(n))}</Text>
          </View>
        ))}
      </View>
    </View>
    <View style={s.card}>
      <View style={s.between}>
        <Text style={s.heading}>Activity</Text>
        <View style={s.switch}>
          {[7, 30].map(n => (
            <Pressable key={n} onPress={() => setRange(n)} hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="button" accessibilityLabel={n + ' days'} accessibilityState={{ selected: range === n }}
              style={[s.option, range === n && s.selected]}>
              <Text style={[s.periodText, range === n && { color: c.onAccent }]}>{n}D</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={s.legend}>
        {[[palette.active, 'Active senders'], [palette.joins, 'New users']].map(([color, name]) => (
          <View key={name} style={s.row}>
            <View style={[s.dot, { backgroundColor: color }]} />
            <Text style={s.small}>{name}</Text>
          </View>
        ))}
      </View>
      <View style={{ height: 166 }}>
        <OwnerChart days={days} palette={palette} embedded={Platform.OS !== 'web'} dom={chartDom} />
      </View>
      <View style={s.note}>
        <Text style={s.small}>Peak senders  {count(peak)}</Text>
        <Text style={s.small}>Daily, UTC</Text>
      </View>
    </View>
    <View style={s.card}>
      <Text style={s.heading}>Platform totals</Text>
      {totals.map(([icon, title, value, color], i) => {
        const report = title === 'Open reports';
        const Row = report ? Pressable : View;
        return (
          <Row key={title} style={[s.total, i > 0 && s.line]}
            {...(report ? { onPress: onReports, disabled: busy, accessibilityRole: 'button' } : {})}>
            <View style={[s.tile, { backgroundColor: color + '1C' }]}>
              <Ionicons name={icon} color={color} size={18} />
            </View>
            <Text style={[s.label, { flex: 1 }]}>{title}</Text>
            <Text style={s.value}>{count(value)}</Text>
            {report && <Ionicons name="chevron-forward" color={c.textMuted} size={16} />}
          </Row>
        );
      })}
    </View>
    <Text style={[s.small, { textAlign: 'center' }]}>Updated {time}  ·  Refreshes every minute</Text>
  </>;
}

const useStyles = createThemeStyles(({ colors: c, isDark }) => ({
  card: { padding: 17, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  live: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 20, backgroundColor: isDark ? '#14372F' : '#E2F7EF' },
  dot: { height: 8, width: 8, borderRadius: 4 },
  online: { color: c.success, fontSize: 12, ...systemType.semibold },
  label: { color: c.textSecondary, fontSize: 15, ...systemType.medium },
  number: { color: c.text, ...systemType.bold, fontSize: 39, letterSpacing: -1, marginTop: 3 },
  growth: { flexDirection: 'row', marginTop: 14, borderTopWidth: 1, borderColor: c.divider, paddingTop: 14 },
  period: { flex: 1, gap: 4 },
  separator: { paddingLeft: 14, borderLeftWidth: 1, borderColor: c.divider },
  small: { color: c.textSecondary, fontSize: 12 },
  delta: { color: c.text, ...systemType.bold, fontSize: 19 },
  heading: { color: c.text, ...systemType.bold, fontSize: 18, letterSpacing: -0.3 },
  switch: { backgroundColor: c.bg, borderRadius: 12, padding: 3, flexDirection: 'row' },
  option: { alignItems: 'center', justifyContent: 'center', borderRadius: 9, minWidth: 44, minHeight: 30 },
  periodText: { color: c.textSecondary, fontSize: 12, ...systemType.semibold },
  selected: { backgroundColor: c.accent },
  legend: { flexWrap: 'wrap', flexDirection: 'row', gap: 16, marginTop: 16, marginBottom: 10 },
  note: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 8 },
  total: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  line: { borderTopWidth: 1, borderColor: c.divider },
  tile: { width: 33, height: 33, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  value: { color: c.text, fontSize: 17, ...systemType.bold },
}));
