import { useEffect, useState } from 'react';
import type { ResumeData } from '../../../types/resume';
import { apiService } from '../../../utils/apiService';

export function useCvVersions() {
  // Associated CV versions list
  const [cvVersions, setCvVersions] = useState<
    { id: string; name: string; updatedAt: string; data: ResumeData }[]
  >([]);

  const loadCvVersions = async () => {
    try {
      const online = await apiService.checkHealth();
      if (online && apiService.isLoggedIn()) {
        const cloudVersions = await apiService.fetchVersions();
        setCvVersions(
          cloudVersions.map((v) => ({
            id: v.id,
            name: v.name,
            updatedAt: v.updatedAt,
            data: v.data,
          }))
        );
        return;
      }
    } catch {
      console.warn('Offline or unauthenticated, falling back to local resumes for association.');
    }

    try {
      const stored = localStorage.getItem('ats_resumes_history');
      if (stored) {
        setCvVersions(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load resume history in ApplicationDetail', e);
    }
  };

  useEffect(() => {
    // Chargement différé d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      loadCvVersions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return cvVersions;
}
