package com.resumebuilder;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class FlywaySchemaValidationTest {

    @Test
    void contextLoadsAndHibernateValidatesFlywaySchema() {
        // Passes if Flyway executes V1__init_schema.sql and Hibernate ddl-auto=validate succeeds
    }
}
