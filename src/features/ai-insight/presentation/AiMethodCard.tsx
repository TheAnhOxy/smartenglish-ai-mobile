import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronDown, ChevronUp, CircleCheck, CircleMinus } from 'lucide-react-native';
import { ds, dsFont, dsRadius, dsSize } from '@/src/theme/ds';
import { STATUS_LABEL, type AiMethodView } from '../data/aiMethod';

interface AiMethodCardProps {
  view: AiMethodView | null;
  title?: string;
  style?: StyleProp<ViewStyle>;
}

/** Thẻ gập "Vì sao AI chấm như vậy?": các bước xử lý, số đo làm bằng chứng, công thức tính điểm. */
export const AiMethodCard: React.FC<AiMethodCardProps> = ({ view, title = 'Vì sao AI chấm như vậy?', style }) => {
  const [open, setOpen] = useState(false);
  if (!view || (!view.steps.length && !view.facts.length)) return null;
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <View style={[s.card, style]}>
      <Pressable onPress={() => setOpen((v) => !v)} style={s.head} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={s.title}>{title}</Text>
        <Chevron size={18} color={ds.muted} />
      </Pressable>

      {open ? (
        <View style={s.body}>
          {view.facts.length ? (
            <View style={s.facts}>
              {view.facts.map((f) => (
                <View key={f.label} style={s.fact}>
                  <Text style={s.factValue}>{f.value}</Text>
                  <Text style={s.factLabel}>{f.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {view.notes.length ? (
            <View style={s.section}>
              <Text style={s.sectionTitle}>Điểm bị giới hạn vì</Text>
              {view.notes.map((n) => (
                <Text key={n} style={s.text}>
                  - {n}
                </Text>
              ))}
            </View>
          ) : null}

          {view.steps.length ? (
            <View style={s.section}>
              <Text style={s.sectionTitle}>Các bước xử lý</Text>
              {view.steps.map((step, i) => {
                const ok = step.status === 'ok';
                const Icon = ok ? CircleCheck : CircleMinus;
                return (
                  <View key={step.key || String(i)} style={s.step}>
                    <Icon size={16} color={ok ? ds.green : ds.faint} />
                    <View style={s.stepText}>
                      <Text style={s.text}>
                        {i + 1}. {step.label}
                      </Text>
                      <Text style={s.meta}>
                        {STATUS_LABEL[step.status]}
                        {step.detail ? ` · ${step.detail}` : ''}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {view.formula ? (
            <View style={s.formula}>
              <Text style={s.sectionTitle}>Cách tính điểm</Text>
              <Text style={s.text}>{view.formula}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const s = StyleSheet.create({
  card: { backgroundColor: ds.card, borderRadius: dsRadius.md, borderWidth: 1, borderColor: ds.line, paddingHorizontal: 14, paddingVertical: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 },
  title: { fontSize: dsSize.base, fontFamily: dsFont.bold, color: ds.ink },
  body: { marginTop: 10, gap: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  fact: { width: '50%', paddingRight: 8 },
  factValue: { fontSize: dsSize.base, fontFamily: dsFont.bold, color: ds.ink },
  factLabel: { fontSize: dsSize.xs, fontFamily: dsFont.body, color: ds.muted },
  section: { gap: 6 },
  sectionTitle: { fontSize: dsSize.sm, fontFamily: dsFont.semibold, color: ds.ink },
  step: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  stepText: { flex: 1 },
  text: { fontSize: dsSize.sm, fontFamily: dsFont.body, color: ds.ink, lineHeight: 19 },
  meta: { fontSize: dsSize.xs, fontFamily: dsFont.body, color: ds.faint },
  formula: { gap: 4, backgroundColor: ds.bg, borderRadius: dsRadius.sm, padding: 10 },
});
