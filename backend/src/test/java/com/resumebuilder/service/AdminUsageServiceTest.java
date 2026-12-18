package com.resumebuilder.service;

import com.resumebuilder.dto.AdminUserUsageRow;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminUsageServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserTokensQuotaRepository quotaRepository;

    @Mock
    private TokenUsageLogRepository tokenUsageLogRepository;

    @Mock
    private PlanEntitlementsService entitlementsService;

    private AdminUsageService service;

    private static User user(String email) {
        User u = new User(email, "hash");
        u.setId(UUID.randomUUID());
        return u;
    }

    @BeforeEach
    void setUp() {
        service = new AdminUsageService(userRepository, quotaRepository, tokenUsageLogRepository, entitlementsService);
    }

    @Test
    void buildsSortedRowsWithZerosForUsersWithoutUsage() {
        User alice = user("alice@example.com");
        User bob = user("bob@example.com");
        User idle = user("idle@example.com");
        List<User> users = List.of(alice, bob, idle);

        when(userRepository.findAll()).thenReturn(users);
        when(quotaRepository.findByUserIdIn(anyCollection())).thenReturn(List.of());
        when(entitlementsService.getFreeTokenAllowance()).thenReturn(30000);
        when(tokenUsageLogRepository.aggregateUsageByUsersSince(anyCollection(), any())).thenReturn(List.of(
                new Object[]{bob.getId(), 400L, 2L, OffsetDateTime.now()},
                new Object[]{alice.getId(), 900L, 3L, OffsetDateTime.now()}
        ));
        when(tokenUsageLogRepository.sumTokensByUsersSince(anyCollection(), any())).thenReturn(List.of(
                new Object[]{alice.getId(), 150L}
        ));
        when(tokenUsageLogRepository.findLastActivityByUsers(anyCollection())).thenReturn(List.of(
                new Object[]{alice.getId(), OffsetDateTime.parse("2026-12-18T10:15:30Z")}
        ));

        List<AdminUserUsageRow> result = service.getUserUsageReport(null, 100);

        assertThat(result).hasSize(3);
        assertThat(result.get(0).email()).isEqualTo("alice@example.com");
        assertThat(result.get(0).tokensUsedMonth()).isEqualTo(900L);
        assertThat(result.get(0).tokensUsedToday()).isEqualTo(150L);
        assertThat(result.get(0).requestCount()).isEqualTo(3L);
        assertThat(result.get(0).lastActivity()).isEqualTo(OffsetDateTime.parse("2026-12-18T10:15:30Z"));
        assertThat(result.get(0).planTier()).isEqualTo("FREE");
        assertThat(result.get(0).monthlyTokenLimit()).isEqualTo(30000);
        assertThat(result.get(0).tokenBalance()).isEqualTo(30000);

        assertThat(result.get(1).email()).isEqualTo("bob@example.com");
        assertThat(result.get(1).requestCount()).isEqualTo(2L);

        AdminUserUsageRow idleRow = result.get(2);
        assertThat(idleRow.email()).isEqualTo("idle@example.com");
        assertThat(idleRow.tokensUsedToday()).isZero();
        assertThat(idleRow.tokensUsedMonth()).isZero();
        assertThat(idleRow.requestCount()).isZero();
        assertThat(idleRow.lastActivity()).isNull();
    }

    @Test
    void filtersByEmailWhenQueryProvided() {
        User alice = user("alice@example.com");
        when(userRepository.findByEmailContainingIgnoreCase("alice")).thenReturn(List.of(alice));
        when(quotaRepository.findByUserIdIn(anyCollection())).thenReturn(List.of());
        when(entitlementsService.getFreeTokenAllowance()).thenReturn(30000);
        when(tokenUsageLogRepository.aggregateUsageByUsersSince(anyCollection(), any())).thenReturn(List.of());
        when(tokenUsageLogRepository.sumTokensByUsersSince(anyCollection(), any())).thenReturn(List.of());
        when(tokenUsageLogRepository.findLastActivityByUsers(anyCollection())).thenReturn(List.of());

        List<AdminUserUsageRow> result = service.getUserUsageReport("  alice ", 100);

        assertThat(result).extracting(AdminUserUsageRow::email).containsExactly("alice@example.com");
        verify(userRepository).findByEmailContainingIgnoreCase("alice");
    }

    @Test
    @SuppressWarnings("unchecked")
    void groupsMonthlyAggregatesByDistinctQuotaPeriodStart() {
        User freeUser = user("free@example.com");
        User proUser = user("pro@example.com");
        OffsetDateTime now = OffsetDateTime.now();
        UserTokensQuota proQuota = new UserTokensQuota(proUser, 500000, "PRO");
        proQuota.setQuotaResetAt(now.plusDays(20));
        proQuota.setMonthlyTokenLimit(500000);

        when(userRepository.findAll()).thenReturn(List.of(freeUser, proUser));
        when(quotaRepository.findByUserIdIn(anyCollection())).thenReturn(List.of(proQuota));
        when(entitlementsService.getFreeTokenAllowance()).thenReturn(30000);
        when(tokenUsageLogRepository.aggregateUsageByUsersSince(anyCollection(), any())).thenReturn(List.of());
        when(tokenUsageLogRepository.sumTokensByUsersSince(anyCollection(), any())).thenReturn(List.of());
        when(tokenUsageLogRepository.findLastActivityByUsers(anyCollection())).thenReturn(List.of());

        service.getUserUsageReport(null, 100);

        ArgumentCaptor<List<UUID>> idsCaptor = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<OffsetDateTime> sinceCaptor = ArgumentCaptor.forClass(OffsetDateTime.class);
        verify(tokenUsageLogRepository, times(2))
                .aggregateUsageByUsersSince(idsCaptor.capture(), sinceCaptor.capture());

        OffsetDateTime startOfMonthUtc = now.withOffsetSameInstant(ZoneOffset.UTC)
                .toLocalDate().withDayOfMonth(1).atStartOfDay().atOffset(ZoneOffset.UTC);
        assertThat(sinceCaptor.getAllValues()).contains(startOfMonthUtc, proQuota.getQuotaResetAt().minusMonths(1));
        assertThat(idsCaptor.getAllValues()).contains(List.of(freeUser.getId()), List.of(proUser.getId()));
    }

    @Test
    void clampsLimitAndSortsByMonthlyUsageDescending() {
        User first = user("a@example.com");
        User second = user("b@example.com");
        when(userRepository.findAll()).thenReturn(List.of(first, second));
        when(quotaRepository.findByUserIdIn(anyCollection())).thenReturn(List.of());
        when(entitlementsService.getFreeTokenAllowance()).thenReturn(30000);
        when(tokenUsageLogRepository.aggregateUsageByUsersSince(anyCollection(), any())).thenReturn(List.of(
                new Object[]{first.getId(), 10L, 1L, OffsetDateTime.now()},
                new Object[]{second.getId(), 50L, 1L, OffsetDateTime.now()}
        ));
        when(tokenUsageLogRepository.sumTokensByUsersSince(anyCollection(), any())).thenReturn(List.of());
        when(tokenUsageLogRepository.findLastActivityByUsers(anyCollection())).thenReturn(List.of());

        List<AdminUserUsageRow> limited = service.getUserUsageReport(null, 1);
        assertThat(limited).hasSize(1);
        assertThat(limited.get(0).email()).isEqualTo("b@example.com");

        List<AdminUserUsageRow> clampedLow = service.getUserUsageReport(null, 0);
        assertThat(clampedLow).hasSize(1);
    }

    @Test
    void returnsEmptyListWithoutQueryingAggregatesWhenNoUsers() {
        when(userRepository.findByEmailContainingIgnoreCase("nobody")).thenReturn(List.of());

        List<AdminUserUsageRow> result = service.getUserUsageReport("nobody", 100);

        assertThat(result).isEmpty();
        verify(tokenUsageLogRepository, times(0)).aggregateUsageByUsersSince(anyCollection(), any());
        verify(tokenUsageLogRepository, times(0)).sumTokensByUsersSince(anyCollection(), eq(any()));
    }

    @Test
    void resolveQuotaPeriodStartUsesCycleWhenResetInFuture() {
        OffsetDateTime now = OffsetDateTime.parse("2026-12-18T12:00:00Z");
        OffsetDateTime monthStart = OffsetDateTime.parse("2026-12-01T00:00:00Z");
        UserTokensQuota quota = new UserTokensQuota();
        quota.setQuotaResetAt(OffsetDateTime.parse("2027-01-05T00:00:00Z"));

        assertThat(AdminUsageService.resolveQuotaPeriodStart(quota, now, monthStart))
                .isEqualTo(OffsetDateTime.parse("2026-12-05T00:00:00Z"));
        assertThat(AdminUsageService.resolveQuotaPeriodStart(null, now, monthStart)).isEqualTo(monthStart);
    }
}
