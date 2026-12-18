import { useCallback, useEffect, useState } from 'react';
import type { JobApplication } from '../../types/tracker';
import type { Language } from '../../types/resume';
import {
  emitDueReminderNotifications,
  getNotificationPermission,
  isNotificationSupported,
  isReminderPreferenceEnabled,
  setReminderPreferenceEnabled,
  type NotificationPermissionState,
} from '../../utils/followUpReminders';

/** Intervalle de vérification des relances dues pendant que le Tracker est ouvert. */
export const REMINDER_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export type ReminderNotice = '' | 'denied' | 'unsupported';

const resolveInitialNotice = (permission: NotificationPermissionState): ReminderNotice => {
  if (permission === 'unsupported') return 'unsupported';
  if (permission === 'denied') return 'denied';
  return '';
};

/**
 * Gère les rappels navigateur de relances : préférence persistée, permission
 * `Notification` et émission dédupliquée (une notification par candidature et par date)
 * à l'ouverture du Tracker puis à intervalle régulier.
 */
export function useFollowUpReminders(applications: JobApplication[], language: Language) {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [enabled, setEnabled] = useState<boolean>(() => {
    const current = getNotificationPermission();
    return current === 'granted' && isReminderPreferenceEnabled();
  });
  const [notice, setNotice] = useState<ReminderNotice>(() =>
    resolveInitialNotice(getNotificationPermission())
  );

  useEffect(() => {
    if (!enabled) return;
    emitDueReminderNotifications(applications, language);
    const timer = window.setInterval(() => {
      emitDueReminderNotifications(applications, language);
    }, REMINDER_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [applications, enabled, language]);

  const toggleReminders = useCallback(async () => {
    if (!isNotificationSupported()) {
      setPermission('unsupported');
      setEnabled(false);
      setNotice('unsupported');
      return;
    }

    const current = getNotificationPermission();
    setPermission(current);

    if (current === 'denied') {
      setReminderPreferenceEnabled(false);
      setEnabled(false);
      setNotice('denied');
      return;
    }

    if (enabled) {
      setReminderPreferenceEnabled(false);
      setEnabled(false);
      setNotice('');
      return;
    }

    if (current === 'granted') {
      setReminderPreferenceEnabled(true);
      setEnabled(true);
      setNotice('');
      emitDueReminderNotifications(applications, language);
      return;
    }

    try {
      await window.Notification.requestPermission();
    } catch {
      setNotice('unsupported');
      return;
    }

    const next = getNotificationPermission();
    setPermission(next);
    if (next === 'granted') {
      setReminderPreferenceEnabled(true);
      setEnabled(true);
      setNotice('');
      emitDueReminderNotifications(applications, language);
    } else if (next === 'denied') {
      setReminderPreferenceEnabled(false);
      setEnabled(false);
      setNotice('denied');
    } else {
      setEnabled(false);
      setNotice('');
    }
  }, [applications, enabled, language]);

  return { permission, enabled, notice, toggleReminders };
}
