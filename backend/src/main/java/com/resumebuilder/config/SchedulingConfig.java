package com.resumebuilder.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Active la planification Spring : utilisée par les rappels de relance e-mail
 * ({@code FollowUpReminderService}) et disponible pour tout futur job planifié.
 */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
