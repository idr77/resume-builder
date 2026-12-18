import type { Dispatch, SetStateAction } from 'react';
import type { ResumeData } from '../../types/resume';
import type { FeatureKey } from '../../types/billing';
import type { WorkflowNavTab } from '../Common/AppIcon';
import ImportModal from '../Form/ImportModal';
import SettingsModal from '../Form/SettingsModal';
import VersionManager from '../Form/VersionManager';
import { UpgradeModal } from '../Billing/UpgradeModal';
import { AdminDashboardModal } from '../Billing/AdminDashboardModal';

interface AppModalsProps {
  language: ResumeData['language'];
  resumeData: ResumeData;
  showImportOpen: boolean;
  onCloseImport: () => void;
  onApplyImportedResume: (
    nextResume: ResumeData,
    _stats?: unknown,
    isJsonImport?: boolean
  ) => void;
  showSettings: boolean;
  onCloseSettings: () => void;
  showVersionModal: boolean;
  onCloseVersionModal: () => void;
  onLoadVersion: (data: ResumeData) => void;
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  setActiveVersion: Dispatch<
    SetStateAction<{ id: string; name: string; isLocked?: boolean } | null>
  >;
  onNavigateWorkflow: (nextTab: WorkflowNavTab) => void;
  upgradeModalOpen: boolean;
  closeUpgradeModal: () => void;
  upgradeModalFeature: FeatureKey | null;
  upgradeModalMessage: string | null;
  isAdmin: boolean;
  showAdminModal: boolean;
  onCloseAdminModal: () => void;
  isDemoMode?: boolean;
  onEnterDemoMode?: () => void;
  onExitDemoMode?: () => void;
}

export function AppModals({
  language,
  resumeData,
  showImportOpen,
  onCloseImport,
  onApplyImportedResume,
  showSettings,
  onCloseSettings,
  showVersionModal,
  onCloseVersionModal,
  onLoadVersion,
  activeVersion,
  setActiveVersion,
  onNavigateWorkflow,
  upgradeModalOpen,
  closeUpgradeModal,
  upgradeModalFeature,
  upgradeModalMessage,
  isAdmin,
  showAdminModal,
  onCloseAdminModal,
  isDemoMode = false,
  onEnterDemoMode,
  onExitDemoMode,
}: AppModalsProps) {
  return (
    <>
      <ImportModal
        isOpen={showImportOpen}
        onClose={onCloseImport}
        currentResume={resumeData}
        onApplyResume={onApplyImportedResume}
        language={language}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={onCloseSettings}
        language={language}
        isDemoMode={isDemoMode}
        onEnterDemoMode={onEnterDemoMode}
        onExitDemoMode={onExitDemoMode}
      />

      <VersionManager
        data={resumeData}
        onLoad={onLoadVersion}
        language={language}
        activeVersion={activeVersion}
        setActiveVersion={setActiveVersion}
        isOpenModal={showVersionModal}
        onCloseModal={onCloseVersionModal}
        onNavigateWorkflow={onNavigateWorkflow}
      />

      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={closeUpgradeModal}
        language={language}
        triggeredFeature={upgradeModalFeature}
        customMessage={upgradeModalMessage}
      />

      {isAdmin && (
        <AdminDashboardModal
          isOpen={showAdminModal}
          onClose={onCloseAdminModal}
          language={language}
        />
      )}
    </>
  );
}
