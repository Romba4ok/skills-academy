/**
 * PDF-сертификат A4 (альбомная ориентация). Двуязычный: казахский и русский
 * на одном листе, поэтому не зависит от выбранного языка интерфейса.
 * Модуль загружается только при скачивании.
 */
import { Document, Font, Image, Page, Path, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer';
import regular from '@expo-google-fonts/onest/400Regular/Onest_400Regular.ttf?url';
import bold from '@expo-google-fonts/onest/700Bold/Onest_700Bold.ttf?url';
import heavy from '@expo-google-fonts/onest/800ExtraBold/Onest_800ExtraBold.ttf?url';
import QRCode from 'qrcode';
import { RULES_EDITION, percentOf, seasonYear } from '../../shared/config';
import type { Certificate } from '../../shared/types';
import { formatDate } from '../i18n';
import { kk } from '../i18n/kk';
import { ru } from '../i18n/ru';

Font.register({
  family: 'Onest',
  fonts: [
    { src: regular, fontWeight: 400 },
    { src: bold, fontWeight: 700 },
    { src: heavy, fontWeight: 800 },
  ],
});
// не переносить имена и слова по слогам
Font.registerHyphenationCallback((word) => [word]);

/** «казахский / русский», без повтора одинаковых слов. */
const both = (a: string, b: string) => (a === b ? a : `${a} / ${b}`);

const s = StyleSheet.create({
  page: { fontFamily: 'Onest', color: '#152943', backgroundColor: '#ffffff' },
  content: { position: 'absolute', top: 46, left: 60, right: 60, alignItems: 'center' },
  brand: { fontSize: 13, fontWeight: 800, color: '#2458e8' },
  title: { fontSize: 31, fontWeight: 800, marginTop: 14, letterSpacing: 1.5 },
  sub: { fontSize: 11.5, color: '#52647f', marginTop: 5 },
  name: { fontWeight: 800, marginTop: 24, textAlign: 'center' },
  rule: { width: 460, height: 1, backgroundColor: '#152943', marginTop: 8, marginBottom: 14 },
  championship: { fontSize: 17, fontWeight: 700 },
  edition: { fontSize: 10, color: '#52647f', marginTop: 4 },
  chips: { flexDirection: 'row', gap: 14, marginTop: 18 },
  chip: { borderRadius: 12, paddingVertical: 9, paddingHorizontal: 20, alignItems: 'center' },
  chipLabel: { fontSize: 8.5, color: '#52647f' },
  chipValue: { fontSize: 13, fontWeight: 700, marginTop: 3 },
  meta: { flexDirection: 'row', gap: 40, marginTop: 20, alignItems: 'center' },
  metaItem: { alignItems: 'center' },
  disclaimer: { position: 'absolute', bottom: 25, left: 150, right: 150, textAlign: 'center', fontSize: 8.5, color: '#152943' },
  qr: { position: 'absolute', right: 44, bottom: 70, alignItems: 'center' },
});

function Background() {
  return (
    <Svg width={842} height={595} viewBox="0 0 842 595" style={{ position: 'absolute', top: 0, left: 0 }}>
      <Path d="M0 420 90 355l60 45 95-90 140 135 90-60 70 45 100-95 75 70 122-100v290H0Z" fill="#eef2ff" />
      <Path d="M0 478 80 420l70 62 62-38 120 107H0Z" fill="#4d86ff" opacity={0.85} />
      <Path d="M0 520 118 448l120 103H0Z" fill="#2ccfc3" opacity={0.85} />
      <Path d="M842 462 760 410l-66 70-60-30-125 101h333Z" fill="#a9c3ff" opacity={0.85} />
      <Path d="M842 505 735 450l-120 101h227Z" fill="#4d86ff" opacity={0.85} />
      <Path d="M0 545h842v50H0Z" fill="#ffffff" />
      <Path d="M46 22h750c0 14 10 24 24 24v503c-14 0-24 10-24 24H46c0-14-10-24-24-24V46c14 0 24-10 24-24Z" fill="none" stroke="#1d3f8f" strokeWidth={1.4} />
      {/* знак: вершины и раскрытая книга */}
      <Path d="M76 58 98 36l9 10 7-11 20 27c-8-2-15-1-20 2-8-5-18-6-38-6Z" fill="#356cff" />
      <Path d="M76 66c13-3 22-1 30 4 8-5 17-7 30-4" fill="none" stroke="#00b9ad" strokeWidth={3} />
    </Svg>
  );
}

export interface CertificateInput {
  certificate: Certificate;
  /** Полный адрес страницы проверки. */
  verifyUrl: string;
}

function CertificateDocument({ certificate: c, qr }: { certificate: Certificate; qr: string }) {
  const length = c.fullName.length;
  const nameSize = length > 60 ? 17 : length > 40 ? 22 : 28;
  const chips = [
    { label: both(kk.cert.course, ru.cert.course), value: both(kk.roles[c.role], ru.roles[c.role]), color: '#dfe9ff' },
    { label: `${kk.cert.result} / ${ru.cert.result}`, value: `${percentOf(c.correct, c.total)}%`, color: '#d5f5f1' },
  ];
  return (
    <Document title={`Skills Academy — ${c.number}`} author="Skills Academy">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Background />
        <View style={s.content}>
          <Text style={s.brand}>Skills Academy</Text>
          <Text style={s.title}>СЕРТИФИКАТ / СЕРТИФИКАТ</Text>
          <Text style={s.sub}>{kk.cert.heading} / {ru.cert.heading}</Text>
          <Text style={[s.name, { fontSize: nameSize }]}>{c.fullName}</Text>
          <View style={s.rule} />
          <Text style={s.championship}>WorldSkills Kazakhstan {seasonYear(c.issuedAt)}</Text>
          <Text style={s.edition}>{RULES_EDITION} жылғы редакциядағы ережелер / правила в редакции {RULES_EDITION} года</Text>
          <View style={s.chips}>
            {chips.map((chip) => (
              <View key={chip.label} style={[s.chip, { backgroundColor: chip.color }]}>
                <Text style={s.chipLabel}>{chip.label}</Text>
                <Text style={s.chipValue}>{chip.value}</Text>
              </View>
            ))}
          </View>
          <View style={s.meta}>
            <View style={s.metaItem}>
              <Text style={s.chipLabel}>{kk.cert.issued} / {ru.cert.issued}</Text>
              <Text style={s.chipValue}>{formatDate(c.issuedAt, 'kk')}</Text>
              <Text style={{ fontSize: 10, marginTop: 2 }}>{formatDate(c.issuedAt, 'ru')}</Text>
            </View>
            <View style={s.metaItem}>
              <Text style={s.chipLabel}>{kk.cert.number} / {ru.cert.number}</Text>
              <Text style={s.chipValue}>{c.number}</Text>
            </View>
          </View>
        </View>
        <View style={s.qr}>
          <Image src={qr} style={{ width: 72, height: 72 }} />
          <Text style={{ fontSize: 7.5, marginTop: 3 }}>Тексеру / Проверка</Text>
        </View>
        <Text style={s.disclaimer}>
          {kk.cert.disclaimer}{'\n'}{ru.cert.disclaimer}
        </Text>
      </Page>
    </Document>
  );
}

export async function renderCertificate({ certificate, verifyUrl }: CertificateInput): Promise<Blob> {
  const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 300, color: { dark: '#152943', light: '#ffffff' } });
  return pdf(<CertificateDocument certificate={certificate} qr={qr} />).toBlob();
}
