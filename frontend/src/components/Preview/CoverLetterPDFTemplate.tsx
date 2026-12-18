import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';
import type { ResumeData } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';

// Disable hyphenation to prevent unwanted word breaks in PDF rendering
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 10,
    backgroundColor: '#ffffff',
    paddingHorizontal: 55,
    paddingTop: 55,
    paddingBottom: 55,
  },
  
  // Classical Letter Layout
  metaContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  senderBlock: {
    flexDirection: 'column',
    gap: 3,
    maxWidth: 220,
  },
  senderName: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    color: '#1a202c',
  },
  senderTitle: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Oblique',
    color: '#4a5568',
    marginBottom: 2,
  },
  senderText: {
    fontSize: 9,
    color: '#4a5568',
  },
  
  recipientBlock: {
    flexDirection: 'column',
    gap: 3,
    marginTop: 20,
    alignItems: 'flex-end',
    textAlign: 'right',
    maxWidth: 220,
  },
  recipientTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: '#1a202c',
  },
  recipientText: {
    fontSize: 9,
    color: '#4a5568',
  },

  dateContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 25,
  },
  dateText: {
    fontSize: 9.5,
    color: '#4a5568',
  },

  subjectContainer: {
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 4,
    marginBottom: 25,
  },
  subjectLabel: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    color: '#1a202c',
  },
  
  // Letter Body
  bodyContainer: {
    flexDirection: 'column',
    gap: 14,
  },
  bodyParagraph: {
    fontSize: 10,
    lineHeight: 1.5,
    color: '#1a202c',
    textAlign: 'justify',
  },
  
  // Signature
  signatureContainer: {
    marginTop: 35,
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 4,
  },
  signatureGreeting: {
    fontSize: 10,
    color: '#4a5568',
  },
  signatureName: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10.5,
    color: '#1a202c',
  }
});

interface Props {
  data: ResumeData;
}

export default function CoverLetterPDFTemplate({ data }: Props) {
  const isFrench = data.language === 'fr';
  const t = getTranslation(isFrench ? 'fr' : 'en').preview.coverLetter;
  const currentDate = new Date().toLocaleDateString(isFrench ? 'fr-FR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const subjectText = t.subject.replace(
    '{title}',
    data.personalInfo.jobTitle || t.defaultJobTitle
  );

  // Parse paragraphs from cover letter text
  const paragraphs = data.coverLetter
    ? data.coverLetter.split('\n').map(p => p.trim()).filter(Boolean)
    : [t.emptyBody];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Classical Sender & Recipient Header */}
        <View style={styles.metaContainer}>
          {/* Sender details on top left */}
          <View style={styles.senderBlock}>
            <Text style={styles.senderName}>{data.personalInfo.fullName}</Text>
            {data.personalInfo.jobTitle && (
              <Text style={styles.senderTitle}>{data.personalInfo.jobTitle}</Text>
            )}
            {data.personalInfo.location && (
              <Text style={styles.senderText}>{data.personalInfo.location}</Text>
            )}
            {data.personalInfo.phone && (
              <Text style={styles.senderText}>{data.personalInfo.phone}</Text>
            )}
            {data.personalInfo.email && (
              <Text style={styles.senderText}>{data.personalInfo.email}</Text>
            )}
            {data.personalInfo.linkedin && (
              <Text style={styles.senderText}>LinkedIn: {data.personalInfo.linkedin}</Text>
            )}
            {data.personalInfo.portfolio && (
              <Text style={styles.senderText}>Web: {data.personalInfo.portfolio}</Text>
            )}
          </View>
          
          {/* Recipient on top right */}
          <View style={styles.recipientBlock}>
            <Text style={styles.recipientTitle}>
              {t.recipient}
            </Text>
            <Text style={styles.recipientText}>
              {t.department}
            </Text>
          </View>
        </View>

        {/* Date block on the right */}
        <View style={styles.dateContainer}>
          <Text style={styles.dateText}>
            {t.date.replace('{date}', currentDate)}
          </Text>
        </View>

        {/* Subject */}
        <View style={styles.subjectContainer}>
          <Text style={styles.subjectLabel}>{subjectText}</Text>
        </View>

        {/* Body Paragraphs */}
        <View style={styles.bodyContainer}>
          {paragraphs.map((p, idx) => (
            <Text key={idx} style={styles.bodyParagraph}>{p}</Text>
          ))}
        </View>

        {/* Signature at bottom right */}
        <View style={styles.signatureContainer}>
          <Text style={styles.signatureGreeting}>
            {t.greeting}
          </Text>
          <Text style={styles.signatureName}>{data.personalInfo.fullName}</Text>
        </View>
      </Page>
    </Document>
  );
}
