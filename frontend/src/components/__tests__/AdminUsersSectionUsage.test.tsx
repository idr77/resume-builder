// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminUsersSection } from '../Billing/AdminUsersSection';
import { apiService } from '../../utils/apiService';
import type { AdminUserUsageRow } from '../../types/billing';

vi.mock('../../utils/apiService', () => ({
  apiService: {
    getAdminUsers: vi.fn(),
    getAdminUsageSummary: vi.fn(),
    fetchAdminUserUsage: vi.fn(),
    updateAdminUserPlan: vi.fn(),
  },
}));

const mockedApi = apiService as unknown as {
  getAdminUsers: ReturnType<typeof vi.fn>;
  getAdminUsageSummary: ReturnType<typeof vi.fn>;
  fetchAdminUserUsage: ReturnType<typeof vi.fn>;
  updateAdminUserPlan: ReturnType<typeof vi.fn>;
};

const USAGE_ROW: AdminUserUsageRow = {
  userId: 'u-1',
  email: 'alice@example.com',
  role: 'ROLE_USER',
  planTier: 'PRO',
  tokensUsedToday: 1500,
  tokensUsedMonth: 12500,
  requestCount: 7,
  lastActivity: '2026-12-18T09:30:00Z',
  monthlyTokenLimit: 500000,
  tokenBalance: 487500,
  quotaResetAt: '2027-01-01T00:00:00Z',
};

function stubBaseMocks() {
  mockedApi.getAdminUsers.mockResolvedValue([]);
  mockedApi.getAdminUsageSummary.mockResolvedValue({
    tokensConsumedToday: 100,
    globalDailyTokenCap: 1000,
    freemiumEnabled: true,
    freeGlobalAiEnabled: true,
    stripeConfigured: false,
    totalUsers: 1,
  });
}

describe('AdminUsersSection — AI usage per user', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubBaseMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the per-user AI usage table with formatted values', async () => {
    mockedApi.fetchAdminUserUsage.mockResolvedValue([USAGE_ROW]);

    render(<AdminUsersSection language="fr" />);

    expect(await screen.findByText('Consommation IA par utilisateur')).toBeInTheDocument();
    expect((await screen.findAllByText('alice@example.com')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('PRO').length).toBeGreaterThan(0);
    expect(screen.getAllByText('12,5\u00a0k').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1,5\u00a0k').length).toBeGreaterThan(0);
    expect(mockedApi.fetchAdminUserUsage).toHaveBeenCalledWith('');
  });

  it('renders English labels when language is en', async () => {
    mockedApi.fetchAdminUserUsage.mockResolvedValue([USAGE_ROW]);

    render(<AdminUsersSection language="en" />);

    expect(await screen.findByText('AI usage per user')).toBeInTheDocument();
    expect((await screen.findAllByText('12.5k')).length).toBeGreaterThan(0);
  });

  it('shows the empty state when no usage is recorded', async () => {
    mockedApi.fetchAdminUserUsage.mockResolvedValue([]);

    render(<AdminUsersSection language="fr" />);

    expect(await screen.findByText('Aucune consommation IA enregistrée pour le moment.')).toBeInTheDocument();
  });

  it('shows a friendly error state when the usage fetch fails', async () => {
    mockedApi.fetchAdminUserUsage.mockRejectedValue(new Error('boom'));

    render(<AdminUsersSection language="fr" />);

    expect(
      await screen.findByText('Impossible de charger la consommation IA par utilisateur.')
    ).toBeInTheDocument();
    expect(screen.queryByText('boom')).not.toBeInTheDocument();
  });

  it('reloads per-user usage with the search query when filtering', async () => {
    mockedApi.fetchAdminUserUsage.mockResolvedValue([USAGE_ROW]);

    render(<AdminUsersSection language="fr" />);
    await screen.findAllByText('alice@example.com');

    fireEvent.change(screen.getByPlaceholderText('Rechercher par email...'), {
      target: { value: 'alice' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrer' }));

    expect(mockedApi.fetchAdminUserUsage).toHaveBeenCalledWith('alice');
  });
});
