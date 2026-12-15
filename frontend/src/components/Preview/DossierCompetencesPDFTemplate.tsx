import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { ResumeData } from '../../types/resume';

const THEME_COLORS: Record<string, string> = {
  slate: '#334155',
  navy: '#1e3a8a',
  emerald: '#065f46',
  indigo: '#4338ca',
  burgundy: '#881337',
};

const THEME_TAG_PALETTES: Record<string, { bg: string; text: string }> = {
  slate: { bg: '#f1f5f9', text: '#334155' },
  navy: { bg: '#eff6ff', text: '#1e40af' },
  emerald: { bg: '#ecfdf5', text: '#065f46' },
  indigo: { bg: '#eef2ff', text: '#3730a3' },
  burgundy: { bg: '#fff1f2', text: '#9f1239' },
};

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#1f2937',
    lineHeight: 1.4,
  },
  header: {
    borderBottomWidth: 2,
    paddingBottom: 10,
    marginBottom: 14,
  },
  docLabel: {
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    color: '#6b7280',
    marginBottom: 4,
  },
  name: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  jobTitle: {
    fontSize: 12,
    color: '#374151',
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    fontSize: 9,
    color: '#4b5563',
  },
  section: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    paddingBottom: 3,
    marginBottom: 6,
  },
  itemBlock: {
    marginBottom: 9,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  itemTitle: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#111827',
  },
  itemDate: {
    fontSize: 9,
    color: '#6b7280',
  },
  itemSub: {
    fontSize: 9.5,
    color: '#4b5563',
    marginBottom: 3,
  },
  paragraph: {
    fontSize: 9.5,
    color: '#1f2937',
    marginBottom: 3,
  },
  envBox: {
    backgroundColor: '#f9fafb',
    borderLeftWidth: 2,
    paddingLeft: 6,
    paddingVertical: 3,
    marginTop: 3,
    fontSize: 8.8,
    color: '#374151',
  },
  envLabel: {
    fontWeight: 'bold',
    color: '#111827',
  },
  tagList: {
    fontSize: 9.5,
    color: '#1f2937',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  tagBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    fontSize: 9,
    borderRadius: 4,
    fontWeight: 'bold',
  },
});

interface Props {
  data: ResumeData;
}

export default function DossierCompetencesPDFTemplate({ data }: Props) {
  const isFrench = data.language === 'fr';
  const accent = THEME_COLORS[data.styleSettings?.themeColor || 'slate'] || THEME_COLORS.slate;
  const tagPalette = THEME_TAG_PALETTES[data.styleSettings?.themeColor || 'slate'] || THEME_TAG_PALETTES.slate;
  const fontFamily = data.styleSettings?.fontFamily || 'Helvetica';

  return (
    <Document>
      <Page size="A4" style={[styles.page, { fontFamily }]}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: accent }]}>
          <Text style={styles.docLabel}>
            {isFrench ? 'Dossier de compétences' : 'Skills Dossier'}
          </Text>
          <Text style={[styles.name, { color: accent }]}>{data.personalInfo.fullName}</Text>
          <Text style={styles.jobTitle}>
            {data.personalInfo.jobTitle}
            {data.personalInfo.yearsOfExperience
              ? ` — ${data.personalInfo.yearsOfExperience}`
              : ''}
          </Text>
          <View style={styles.metaRow}>
            {data.personalInfo.email ? <Text>{data.personalInfo.email}</Text> : null}
            {data.personalInfo.phone ? <Text>{data.personalInfo.phone}</Text> : null}
            {data.personalInfo.location ? <Text>{data.personalInfo.location}</Text> : null}
          </View>
        </View>

        {/* Summary */}
        {data.summary ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Profil' : 'Profile'}
            </Text>
            <Text style={styles.paragraph}>{data.summary}</Text>
          </View>
        ) : null}

        {/* Technical Skills */}
        {data.skills.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Compétences techniques' : 'Technical Skills'}
            </Text>
            <View style={styles.tagsContainer}>
              {data.skills.map((s) => (
                <Text
                  key={s.id}
                  style={[styles.tagBadge, { backgroundColor: tagPalette.bg, color: tagPalette.text }]}
                >
                  {s.name}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* Functional Skills */}
        {data.functionalSkills && data.functionalSkills.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Compétences fonctionnelles' : 'Functional Skills'}
            </Text>
            <View style={styles.tagsContainer}>
              {data.functionalSkills.map((fs, idx) => (
                <Text
                  key={`${fs}-${idx}`}
                  style={[styles.tagBadge, { backgroundColor: tagPalette.bg, color: tagPalette.text }]}
                >
                  {fs}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* Experiences */}
        {data.experience.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Expériences professionnelles' : 'Professional Experience'}
            </Text>
            {data.experience.map((exp) => (
              <View key={exp.id} style={styles.itemBlock}>
                <View style={styles.itemHeader}>
                  <Text style={styles.itemTitle}>
                    {exp.company} — {exp.role}
                  </Text>
                  <Text style={styles.itemDate}>
                    {exp.startDate} – {exp.current ? (isFrench ? 'Présent' : 'Present') : exp.endDate}
                  </Text>
                </View>
                {exp.location ? <Text style={styles.itemSub}>{exp.location}</Text> : null}
                {(exp.detailedDescription || exp.description) ? (
                  <Text style={styles.paragraph}>{exp.detailedDescription || exp.description}</Text>
                ) : null}
                {exp.technicalEnvironment ? (
                  <View style={[styles.envBox, { borderLeftColor: accent }]}>
                    <Text>
                      <Text style={styles.envLabel}>
                        {isFrench ? 'Environnement technique : ' : 'Technical environment: '}
                      </Text>
                      {exp.technicalEnvironment}
                    </Text>
                  </View>
                ) : null}
                {exp.functionalEnvironment ? (
                  <View style={[styles.envBox, { borderLeftColor: accent }]}>
                    <Text>
                      <Text style={styles.envLabel}>
                        {isFrench ? 'Environnement fonctionnel : ' : 'Functional environment: '}
                      </Text>
                      {exp.functionalEnvironment}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Projects */}
        {data.projects && data.projects.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Projets' : 'Projects'}
            </Text>
            {data.projects.map((proj) => (
              <View key={proj.id} style={styles.itemBlock}>
                <View style={styles.itemHeader}>
                  <Text style={styles.itemTitle}>{proj.name}</Text>
                  {proj.period ? <Text style={styles.itemDate}>{proj.period}</Text> : null}
                </View>
                {proj.description ? <Text style={styles.paragraph}>{proj.description}</Text> : null}
                {proj.technicalEnvironment ? (
                  <View style={[styles.envBox, { borderLeftColor: accent }]}>
                    <Text>
                      <Text style={styles.envLabel}>
                        {isFrench ? 'Environnement technique : ' : 'Technical environment: '}
                      </Text>
                      {proj.technicalEnvironment}
                    </Text>
                  </View>
                ) : null}
                {proj.functionalEnvironment ? (
                  <View style={[styles.envBox, { borderLeftColor: accent }]}>
                    <Text>
                      <Text style={styles.envLabel}>
                        {isFrench ? 'Environnement fonctionnel : ' : 'Functional environment: '}
                      </Text>
                      {proj.functionalEnvironment}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Education */}
        {data.education.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Formations' : 'Education'}
            </Text>
            {data.education.map((edu) => (
              <View key={edu.id} style={styles.itemBlock}>
                <View style={styles.itemHeader}>
                  <Text style={styles.itemTitle}>
                    {edu.degree} — {edu.school}
                  </Text>
                  <Text style={styles.itemDate}>
                    {edu.startDate} – {edu.endDate}
                  </Text>
                </View>
                {edu.description ? <Text style={styles.paragraph}>{edu.description}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Languages */}
        {data.resumeLanguages.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: accent }]}>
              {isFrench ? 'Langues' : 'Languages'}
            </Text>
            <Text style={styles.tagList}>
              {data.resumeLanguages
                .map((l) => `${l.name} (${l.level === 3 ? (isFrench ? 'Courant' : 'Fluent') : l.level === 2 ? (isFrench ? 'Intermédiaire' : 'Intermediate') : (isFrench ? 'Notions' : 'Basic')})`)
                .join(' • ')}
            </Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
