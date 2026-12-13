package com.resumebuilder.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class EncryptionServiceTest {

    private EncryptionService encryptionService;

    @BeforeEach
    void setUp() {
        encryptionService = new EncryptionService();
        // 32-byte test key (base64 encoded)
        ReflectionTestUtils.setField(
                encryptionService,
                "masterKeyBase64",
                "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
        );
        encryptionService.initializeMasterKey();
    }

    @Test
    void encryptAndDecryptShouldRoundTripPlainText() throws Exception {
        String secret = "test-api-key-123456789";

        EncryptionService.EncryptionResult encrypted = encryptionService.encrypt(secret);
        assertThat(encrypted.encryptedData()).isNotBlank().isNotEqualTo(secret);
        assertThat(encrypted.iv()).isNotBlank();

        String decrypted = encryptionService.decrypt(encrypted.encryptedData(), encrypted.iv());
        assertThat(decrypted).isEqualTo(secret);
    }

    @Test
    void encryptShouldUseUniqueIvForEachCall() throws Exception {
        String secret = "same-secret-value";

        EncryptionService.EncryptionResult first = encryptionService.encrypt(secret);
        EncryptionService.EncryptionResult second = encryptionService.encrypt(secret);

        assertThat(first.iv()).isNotEqualTo(second.iv());
        assertThat(first.encryptedData()).isNotEqualTo(second.encryptedData());
    }

    @Test
    void decryptShouldFailWithWrongIv() throws Exception {
        EncryptionService.EncryptionResult first = encryptionService.encrypt("secret-a");
        EncryptionService.EncryptionResult second = encryptionService.encrypt("secret-b");

        assertThatThrownBy(() -> encryptionService.decrypt(first.encryptedData(), second.iv()))
                .isInstanceOf(Exception.class);
    }

    @Test
    void initializeMasterKeyShouldRejectInvalidBase64() {
        ReflectionTestUtils.setField(encryptionService, "masterKeyBase64", "invalid-base64!");

        assertThatThrownBy(encryptionService::initializeMasterKey)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("valid Base64");
    }

    @Test
    void initializeMasterKeyShouldRejectIncorrectKeyLength() {
        ReflectionTestUtils.setField(
                encryptionService,
                "masterKeyBase64",
                java.util.Base64.getEncoder().encodeToString("short".getBytes(java.nio.charset.StandardCharsets.UTF_8))
        );

        assertThatThrownBy(encryptionService::initializeMasterKey)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("exactly 32 bytes");
    }
}
