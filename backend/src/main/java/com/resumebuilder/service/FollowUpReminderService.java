package com.resumebuilder.service;

import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.entity.User;
import com.resumebuilder.repository.JobApplicationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;

/**
 * Rappels e-mail planifiés des relances de candidature.
 *
 * <p>Parcourt les candidatures actives (statuts non terminaux) dont la date de relance
 * est due (aujourd'hui ou en retard) et qui n'ont pas encore été notifiées pour cette date,
 * puis envoie un e-mail à l'utilisateur propriétaire. L'envoi SMTP est effectué hors
 * transaction : chaque candidature est traitée indépendamment, et l'échec de l'une
 * n'empêche pas les autres. Un rappel n'est marqué comme envoyé
 * ({@code follow_up_reminder_sent_for = nextFollowUpDate}) qu'après un envoi réussi ;
 * si la date de relance change, le rappel redevient donc automatiquement dû.</p>
 */
@Service
public class FollowUpReminderService {

    private static final Logger log = LoggerFactory.getLogger(FollowUpReminderService.class);

    /** Statuts non terminaux pour lesquels une relance est due. */
    public static final List<String> ACTIVE_STATUSES = List.of("applied", "interviewing", "offer");

    private final JobApplicationRepository applicationRepository;
    private final JavaMailSender mailSender;
    private final Clock clock;
    private final boolean enabled;
    private final String mailFrom;
    private final String mailHost;

    @Autowired
    public FollowUpReminderService(
            JobApplicationRepository applicationRepository,
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.follow-up-reminders.enabled:true}") boolean enabled,
            @Value("${app.auth.mail-from:noreply@resumebuilder.local}") String mailFrom,
            @Value("${spring.mail.host:}") String mailHost
    ) {
        this(
                applicationRepository,
                mailSenderProvider.getIfAvailable(),
                Clock.systemUTC(),
                enabled,
                mailFrom,
                mailHost
        );
    }

    FollowUpReminderService(
            JobApplicationRepository applicationRepository,
            JavaMailSender mailSender,
            Clock clock,
            boolean enabled,
            String mailFrom,
            String mailHost
    ) {
        this.applicationRepository = applicationRepository;
        this.mailSender = mailSender;
        this.clock = clock;
        this.enabled = enabled;
        this.mailFrom = mailFrom;
        this.mailHost = mailHost;
    }

    /** Point d'entrée planifié (cron configurable via {@code app.follow-up-reminders.cron}). */
    @Scheduled(cron = "${app.follow-up-reminders.cron:0 0 8 * * *}")
    public void scheduledReminders() {
        int sent = processDueReminders();
        if (sent > 0) {
            log.info("Follow-up reminders: {} email(s) sent", sent);
        }
    }

    /**
     * Traite les relances dues et retourne le nombre d'e-mails envoyés.
     * No-op si les rappels sont désactivés ou si le serveur mail n'est pas configuré.
     */
    public int processDueReminders() {
        if (!enabled) {
            log.debug("Follow-up reminders disabled (app.follow-up-reminders.enabled=false)");
            return 0;
        }
        if (mailSender == null || mailHost == null || mailHost.isBlank()) {
            log.debug("Follow-up reminders skipped: no mail server configured (MAIL_HOST absent)");
            return 0;
        }

        LocalDate today = LocalDate.now(clock);
        // Chargement hors transaction : les entités reviennent détachées (user chargé via EntityGraph)
        // et aucun verrou/transaction n'est maintenu pendant l'envoi SMTP.
        List<JobApplication> candidates =
                applicationRepository.findWithFollowUpDateByStatusIn(ACTIVE_STATUSES);

        int sent = 0;
        for (JobApplication application : candidates) {
            String followUpDate = application.getNextFollowUpDate() == null
                    ? null
                    : application.getNextFollowUpDate().trim();
            LocalDate dueDate = parseDate(followUpDate);
            if (dueDate == null || dueDate.isAfter(today)) {
                continue;
            }
            if (followUpDate.equals(application.getFollowUpReminderSentFor())) {
                continue;
            }
            User user = application.getUser();
            if (user == null || user.getEmail() == null || user.getEmail().isBlank()) {
                continue;
            }

            long daysOverdue = java.time.temporal.ChronoUnit.DAYS.between(dueDate, today);
            try {
                mailSender.send(buildReminderEmail(user, application, followUpDate, daysOverdue));
                application.setFollowUpReminderSentFor(followUpDate);
                applicationRepository.save(application);
                sent++;
            } catch (RuntimeException e) {
                log.warn(
                        "Failed to send follow-up reminder for application {}: {}",
                        application.getId(),
                        e.getMessage()
                );
            }
        }
        return sent;
    }

    private SimpleMailMessage buildReminderEmail(
            User user,
            JobApplication application,
            String followUpDate,
            long daysOverdue
    ) {
        String company = safe(application.getCompanyName());
        String role = safe(application.getRoleTitle());
        String latenessFr = daysOverdue == 0
                ? "à faire aujourd'hui"
                : "en retard de " + daysOverdue + " jour" + (daysOverdue > 1 ? "s" : "");
        String latenessEn = daysOverdue == 0
                ? "due today"
                : daysOverdue + " day" + (daysOverdue > 1 ? "s" : "") + " overdue";

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(user.getEmail());
        message.setSubject("Relance à faire : " + company + " — " + role);
        message.setText(
                "Bonjour,\n\n"
                        + "Votre relance pour la candidature « " + role + " » chez " + company
                        + " est " + latenessFr + " (prévue le " + followUpDate + ").\n"
                        + "Pensez à relancer votre contact ou à mettre à jour la candidature dans ResumeBuilder.\n\n"
                        + "---\n\n"
                        + "Hello,\n\n"
                        + "Your follow-up for the \"" + role + "\" application at " + company
                        + " is " + latenessEn + " (scheduled for " + followUpDate + ").\n"
                        + "Consider reaching out or updating the application in ResumeBuilder.\n"
        );
        return message;
    }

    private static String safe(String value) {
        return value == null || value.isBlank() ? "—" : value;
    }

    private static LocalDate parseDate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
