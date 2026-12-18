package com.resumebuilder;

import com.resumebuilder.dto.AdminUserUsageRow;
import com.resumebuilder.entity.TokenUsageLog;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.resumebuilder.service.AdminUsageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Vérifie sur H2 (mode PostgreSQL) que les requêtes JPQL GROUP BY du journal d'usage IA
 * s'exécutent correctement et renvoient les agrégats attendus par utilisateur.
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AdminUsageServiceIntegrationTest {

    @Autowired private AdminUsageService adminUsageService;
    @Autowired private UserRepository userRepository;
    @Autowired private UserTokensQuotaRepository quotaRepository;
    @Autowired private TokenUsageLogRepository tokenUsageLogRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @Test
    void aggregatesUsagePerUserWithGroupByQueries() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User alice = userRepository.save(new User("alice-" + suffix + "@example.com", passwordEncoder.encode("Secret123!")));
        User bob = userRepository.save(new User("bob-" + suffix + "@example.com", passwordEncoder.encode("Secret123!")));
        User idle = userRepository.save(new User("idle-" + suffix + "@example.com", passwordEncoder.encode("Secret123!")));

        tokenUsageLogRepository.save(new TokenUsageLog(alice, "GLOBAL_OPTIMIZE", "SYSTEM_GEMINI", 1200));
        tokenUsageLogRepository.save(new TokenUsageLog(alice, "COVER_LETTER", "SYSTEM_GEMINI", 800));
        tokenUsageLogRepository.save(new TokenUsageLog(bob, "GLOBAL_OPTIMIZE", "SYSTEM_GEMINI", 300));
        tokenUsageLogRepository.flush();

        List<AdminUserUsageRow> rows = adminUsageService.getUserUsageReport(suffix, 100);

        assertThat(rows).hasSize(3);
        AdminUserUsageRow aliceRow = rows.stream().filter(r -> r.userId().equals(alice.getId().toString())).findFirst().orElseThrow();
        AdminUserUsageRow bobRow = rows.stream().filter(r -> r.userId().equals(bob.getId().toString())).findFirst().orElseThrow();
        AdminUserUsageRow idleRow = rows.stream().filter(r -> r.userId().equals(idle.getId().toString())).findFirst().orElseThrow();

        assertThat(aliceRow.tokensUsedMonth()).isEqualTo(2000L);
        assertThat(aliceRow.tokensUsedToday()).isEqualTo(2000L);
        assertThat(aliceRow.requestCount()).isEqualTo(2L);
        assertThat(aliceRow.lastActivity()).isNotNull();
        assertThat(bobRow.tokensUsedMonth()).isEqualTo(300L);
        assertThat(bobRow.requestCount()).isEqualTo(1L);
        assertThat(idleRow.tokensUsedMonth()).isZero();
        assertThat(idleRow.requestCount()).isZero();
        assertThat(idleRow.lastActivity()).isNull();
        assertThat(rows.get(0).userId()).isEqualTo(alice.getId().toString());
    }

    @Test
    void boundsMonthlyUsageToQuotaPeriodForProUser() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User pro = userRepository.save(new User("pro-" + suffix + "@example.com", passwordEncoder.encode("Secret123!")));
        UserTokensQuota quota = new UserTokensQuota(pro, 500000, "PRO");
        quota.setQuotaResetAt(OffsetDateTime.now().plusDays(10));
        quota.setMonthlyTokenLimit(500000);
        quotaRepository.save(quota);

        TokenUsageLog old = new TokenUsageLog(pro, "GLOBAL_OPTIMIZE", "SYSTEM_GEMINI", 5000);
        old.setCreatedAt(OffsetDateTime.now().minusDays(45));
        tokenUsageLogRepository.saveAndFlush(old);
        tokenUsageLogRepository.saveAndFlush(new TokenUsageLog(pro, "GLOBAL_OPTIMIZE", "SYSTEM_GEMINI", 700));

        List<AdminUserUsageRow> rows = adminUsageService.getUserUsageReport("pro-" + suffix, 100);

        assertThat(rows).hasSize(1);
        AdminUserUsageRow row = rows.get(0);
        assertThat(row.planTier()).isEqualTo("PRO");
        assertThat(row.monthlyTokenLimit()).isEqualTo(500000);
        assertThat(row.tokensUsedMonth()).isEqualTo(700L);
        assertThat(row.requestCount()).isEqualTo(1L);
        assertThat(row.lastActivity()).isNotNull();
    }
}
