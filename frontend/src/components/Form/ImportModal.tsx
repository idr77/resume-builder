import { useState } from 'react';
import { FileUp } from 'lucide-react';
import type { Language } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import {
  Modal,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImport: (text: string) => void;
  language: Language;
}

export default function ImportModal({ isOpen, onClose, onImport, language }: Props) {
  const [text, setText] = useState('');
  const t = getTranslation(language).modal;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.title}
      icon={FileUp}
      size="2xl"
      language={language}
      footer={
        <>
          <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              onImport(text);
              onClose();
            }}
            className={MODAL_PRIMARY_BTN_CLASS}
          >
            {t.importData}
          </button>
        </>
      }
    >
      <p className="text-body text-ink-secondary dark:text-gray-300 mb-4">{t.description}</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${MODAL_TEXTAREA_CLASS} h-64 font-mono`}
        placeholder={t.placeholder}
      />
    </Modal>
  );
}
