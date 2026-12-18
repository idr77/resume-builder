package com.resumebuilder.service;

import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.entity.User;
import com.resumebuilder.repository.JobApplicationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FollowUpReminderServiceTest {

    @Mock
    private JobApplicationRepository applicationRepository;

    @Mock
    private JavaMailSender mailSender;

    private Clock fixedClock;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(Instant.parse("2026-12-17T08:00:00Z"), ZoneOffset.UTC);
    }

    private FollowUpReminderService service(boolean enabled, String mailHost) {
        return new FollowUpReminderService(
                applicationRepository,
                mailSender,
                fixedClock,
                enabled,
                "noreply@resumebuilder.local",
                mailHost
        );
    }

    private static User user(String email) {
        User u = new User(email, "hash");
        u.setId(UUID.randomUUID());
        return u;
    }

    private static JobApplication application(
            User user, String company, String role, String status, String nextFollowUpDate, String sentFor
    ) {
        JobApplication app = new JobApplication();
        app.setId(UUID.randomUUID());
        app.setUser(user);
        app.setCompanyName(company);
        app.setRoleTitle(role);
        app.setStatus(status);
        app.setAppliedDate("2026-12-01");
        app.setNextFollowUpDate(nextFollowUpDate);
        app.setFollowUpReminderSentFor(sentFor);
        return app;
    }

    @Test
    void sendsReminderForDueApplicationAndMarksItSent() {
        User alice = user("alice@example.com");
        JobApplication due = application(alice, "Acme", "Engineer", "applied", "2026-12-15", null);
        when(applicationRepository.findWithFollowUpDateByStatusIn(anyCollection()))
                .thenReturn(List.of(due));

        int sent = service(true, "smtp.example.com").processDueReminders();

        assertThat(sent).isEqualTo(1);
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, times(1)).send(captor.capture());
        SimpleMailMessage message = captor.getValue();
        assertThat(message.getTo()).containsExactly("alice@example.com");
        assertThat(message.getFrom()).isEqualTo("noreply@resumebuilder.local");
        assertThat(message.getSubject()).contains("Acme").contains("Engineer");
        assertThat(message.getText()).contains("Acme").contains("Engineer").contains("2 jour");
        assertThat(due.getFollowUpReminderSentFor()).isEqualTo("2026-12-15");
        verify(applicationRepository).save(due);
    }

    @Test
    void skipsFutureAlreadyNotifiedAndInvalidDates() {
        User alice = user("alice@example.com");
        JobApplication future = application(alice, "Future", "Dev", "applied", "2026-12-20", null);
        JobApplication alreadySent = application(alice, "Sent", "Dev", "interviewing", "2026-12-15", "2026-12-15");
        JobApplication invalid = application(alice, "Bad", "Dev", "applied", "not-a-date", null);
        when(applicationRepository.findWithFollowUpDateByStatusIn(anyCollection()))
                .thenReturn(List.of(future, alreadySent, invalid));

        int sent = service(true, "smtp.example.com").processDueReminders();

        assertThat(sent).isZero();
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
        verify(applicationRepository, never()).save(any());
    }

    @Test
    void resendsWhenFollowUpDateChangedSinceLastReminder() {
        User alice = user("alice@example.com");
        JobApplication moved = application(alice, "Acme", "Engineer", "applied", "2026-12-16", "2026-12-10");
        when(applicationRepository.findWithFollowUpDateByStatusIn(anyCollection()))
                .thenReturn(List.of(moved));

        int sent = service(true, "smtp.example.com").processDueReminders();

        assertThat(sent).isEqualTo(1);
        assertThat(moved.getFollowUpReminderSentFor()).isEqualTo("2026-12-16");
    }

    @Test
    void reminderDueTodayIsSentWithTodayWording() {
        User alice = user("alice@example.com");
        JobApplication today = application(alice, "Acme", "Engineer", "offer", "2026-12-17", null);
        when(applicationRepository.findWithFollowUpDateByStatusIn(anyCollection()))
                .thenReturn(List.of(today));

        int sent = service(true, "smtp.example.com").processDueReminders();

        assertThat(sent).isEqualTo(1);
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        assertThat(captor.getValue().getText()).contains("aujourd'hui");
    }

    @Test
    void failureOnOneApplicationDoesNotBlockOthersAndDoesNotMarkItSent() {
        User alice = user("alice@example.com");
        JobApplication failing = application(alice, "FailCo", "Dev", "applied", "2026-12-15", null);
        JobApplication ok = application(alice, "OkCo", "Dev", "applied", "2026-12-15", null);
        when(applicationRepository.findWithFollowUpDateByStatusIn(anyCollection()))
                .thenReturn(List.of(failing, ok));
        doThrow(new MailSendException("SMTP down"))
                .doNothing()
                .when(mailSender).send(any(SimpleMailMessage.class));

        int sent = service(true, "smtp.example.com").processDueReminders();

        // Le premier échec n'empêche pas le traitement du suivant.
        assertThat(sent).isEqualTo(1);
        verify(mailSender, times(2)).send(any(SimpleMailMessage.class));
        assertThat(failing.getFollowUpReminderSentFor()).isNull();
        assertThat(ok.getFollowUpReminderSentFor()).isEqualTo("2026-12-15");
        verify(applicationRepository).save(ok);
        verify(applicationRepository, never()).save(failing);
    }

    @Test
    void noOpWhenDisabledOrMailHostMissing() {
        assertThat(service(false, "smtp.example.com").processDueReminders()).isZero();
        assertThat(service(true, "").processDueReminders()).isZero();
        assertThat(service(true, null).processDueReminders()).isZero();

        verify(applicationRepository, never()).findWithFollowUpDateByStatusIn(anyCollection());
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }
}
