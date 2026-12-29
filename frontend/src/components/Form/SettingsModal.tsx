import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { getTranslation } from '../../i18n/translations';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import {
  LLM_PROVIDER_IDS,
  getLlmProviderInfo,
  getSelectedLlmProvider,
  setLlmApiKey,
  setLlmBaseUrl,
  setLlmModel,
  setSelectedLlmProvider,
  type LlmProviderId,
} from '../../utils/llmApiService';
import {
  getUiMode,
  setUiMode as persistUiMode,
  type UiMode,
} from '../../utils/uiMode';
import { useEntitlements } from '../Billing/EntitlementsContext';
import {
  Modal,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { AiProviderSettingsSection } from './settings/AiProviderSettingsSection';
import {
  DeleteAccountModal,
  GdprAccountSection,
  LocalBackupSection,
} from './settings/BackupAndGdprSection';
import { CloudSyncSettingsSection } from './settings/CloudSyncSettingsSection';
import {
  AdminSettingsSection,
  PreferencesAndDemoSection,
} from './settings/PreferencesAndDemoSection';
import { PublicShareSettingsSection } from './settings/PublicShareSettingsSection';
import {
  buildAllProviderDrafts,
  type LlmProviderDraft,
} from './settings/settingsStyles';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  isDemoMode?: boolean;
  onEnterDemoMode?: () => void;
  onExitDemoMode?: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  language,
  isDemoMode = false,
  onEnterDemoMode,
  onExitDemoMode,
}: Props) {
  const [llmProvider, setLlmProvider] = useState<LlmProviderId>(() => getSelectedLlmProvider());
  const [providerDrafts, setProviderDrafts] = useState<Record<LlmProviderId, LlmProviderDraft>>(
    () => buildAllProviderDrafts()
  );
  const [storageSize, setStorageSize] = useState(0); // KB
  const [historySize, setHistorySize] = useState(0); // KB
  const [trackerSize, setTrackerSize] = useState(0); // KB

  // Backend / Cloud connection state
  const [isServerOnline, setIsServerOnline] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [uiMode, setUiMode] = useState<UiMode>(() => getUiMode());
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);

  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const { isAdmin, refreshEntitlements } = useEntitlements();

  const calculateStorageSizes = () => {
    let total = 0;
    let history = 0;
    let tracker = 0;
    for (const key in localStorage) {
      if (Object.prototype.hasOwnProperty.call(localStorage, key)) {
        const size = (localStorage[key].length + key.length) * 2; // in bytes (UTF-16 characters are 2 bytes)
        total += size;
        if (key === 'ats_resumes_history') {
          history += size;
        } else if (key === 'ats_applications_tracker') {
          tracker += size;
        }
      }
    }
    setStorageSize(total / 1024); // KB
    setHistorySize(history / 1024); // KB
    setTrackerSize(tracker / 1024); // KB
  };

  const checkBackendHealthAndAuth = async () => {
    const online = await apiService.checkHealth();
    setIsServerOnline(online);
    setIsLoggedIn(apiService.isLoggedIn());
    setAuthEmail(apiService.getEmail());
  };

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setLlmProvider(getSelectedLlmProvider());
      setProviderDrafts(buildAllProviderDrafts());
      setUiMode(getUiMode());
      calculateStorageSizes();
      void checkBackendHealthAndAuth();
      setIsDeleteAccountOpen(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const t = getTranslation(language).modal;
  const tSettings = getTranslation(language).form.settings;

  const handleSave = async () => {
    LLM_PROVIDER_IDS.forEach((provider) => {
      const draft = providerDrafts[provider];
      const info = getLlmProviderInfo(provider);
      setLlmApiKey(provider, draft.apiKey);
      const finalModel = draft.isCustomModel
        ? draft.customModelInput.trim() || info.defaultModel
        : draft.selectedModel;
      setLlmModel(provider, finalModel);
      if (info.configurableBaseUrl) {
        setLlmBaseUrl(provider, draft.baseUrl);
      }
    });
    setSelectedLlmProvider(llmProvider);
    persistUiMode(uiMode);

    if (isServerOnline && isLoggedIn) {
      for (const provider of LLM_PROVIDER_IDS) {
        const trimmedKey = providerDrafts[provider].apiKey.trim();
        if (!trimmedKey) continue;
        try {
          await apiService.saveApiKey(trimmedKey, provider);
        } catch (e) {
          console.warn(`Could not sync ${provider} API key to cloud:`, e);
        }
      }
    }
    pushToast({
      variant: 'success',
      message: tSettings.settingsSaved,
    });
    onClose();
  };

  const handleChangeUiMode = (mode: UiMode) => {
    setUiMode(mode);
    persistUiMode(mode);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={tSettings.title}
        icon={Settings}
        size="md"
        language={language}
        bodyClassName="space-y-5"
        footer={
          <>
            <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
              {t.cancel}
            </button>
            <button type="button" onClick={handleSave} className={MODAL_PRIMARY_BTN_CLASS}>
              {tSettings.save}
            </button>
          </>
        }
      >
        <PreferencesAndDemoSection
          language={language}
          uiMode={uiMode}
          onChangeUiMode={handleChangeUiMode}
          isDemoMode={isDemoMode}
          onEnterDemoMode={onEnterDemoMode}
          onExitDemoMode={onExitDemoMode}
          onCloseModal={onClose}
        />

        <CloudSyncSettingsSection
          isOpen={isOpen}
          language={language}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
          authEmail={authEmail}
          providerDrafts={providerDrafts}
          onAuthSuccess={(email) => {
            setIsLoggedIn(true);
            setAuthEmail(email);
          }}
          onLoggedOut={() => {
            setIsLoggedIn(false);
            setAuthEmail('');
          }}
          onStorageSizesChanged={calculateStorageSizes}
          onCloseModal={onClose}
          pushToast={pushToast}
        />

        <PublicShareSettingsSection
          isOpen={isOpen}
          language={language}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
          pushToast={pushToast}
        />

        <GdprAccountSection
          isOpen={isOpen}
          language={language}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
          onOpenDeleteAccount={() => setIsDeleteAccountOpen(true)}
          pushToast={pushToast}
        />

        <AdminSettingsSection
          language={language}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
          isAdmin={isAdmin}
          onPlanUpdated={() => {
            refreshEntitlements();
          }}
        />

        <AiProviderSettingsSection
          language={language}
          llmProvider={llmProvider}
          onChangeProvider={setLlmProvider}
          providerDrafts={providerDrafts}
          setProviderDrafts={setProviderDrafts}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
        />

        <LocalBackupSection
          isOpen={isOpen}
          language={language}
          isServerOnline={isServerOnline}
          isLoggedIn={isLoggedIn}
          storageSize={storageSize}
          historySize={historySize}
          trackerSize={trackerSize}
          pushToast={pushToast}
        />
      </Modal>

      <DeleteAccountModal
        isOpen={isDeleteAccountOpen}
        language={language}
        onClose={() => setIsDeleteAccountOpen(false)}
        onDeleted={() => {
          setIsDeleteAccountOpen(false);
          setIsLoggedIn(false);
          setAuthEmail('');
        }}
        pushToast={pushToast}
      />

      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </>
  );
}
