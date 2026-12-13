package com.resumebuilder.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import jakarta.annotation.PostConstruct;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

@Service
public class EncryptionService {

    private static final String ALGORITHM = "AES/GCM/NoPadding";
    private static final int TAG_LENGTH_BIT = 128;
    private static final int IV_LENGTH_BYTE = 12;

    @Value("${app.security.encryption-key}")
    private String masterKeyBase64;
    private byte[] masterKey;

    public record EncryptionResult(String encryptedData, String iv) {}

    @PostConstruct
    void initializeMasterKey() {
        try {
            masterKey = Base64.getDecoder().decode(masterKeyBase64);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("AES_MASTER_KEY must be valid Base64 for a 32-byte key.", ex);
        }
        if (masterKey.length != 32) {
            throw new IllegalStateException("AES_MASTER_KEY must decode to exactly 32 bytes.");
        }
    }

    public EncryptionResult encrypt(String plainText) throws Exception {
        byte[] iv = new byte[IV_LENGTH_BYTE];
        new SecureRandom().nextBytes(iv);

        SecretKeySpec keySpec = new SecretKeySpec(masterKey, "AES");
        Cipher cipher = Cipher.getInstance(ALGORITHM);
        GCMParameterSpec parameterSpec = new GCMParameterSpec(TAG_LENGTH_BIT, iv);
        
        cipher.init(Cipher.ENCRYPT_MODE, keySpec, parameterSpec);
        byte[] cipherText = cipher.doFinal(plainText.getBytes(StandardCharsets.UTF_8));

        return new EncryptionResult(
            Base64.getEncoder().encodeToString(cipherText),
            Base64.getEncoder().encodeToString(iv)
        );
    }

    public String decrypt(String encryptedTextBase64, String ivBase64) throws Exception {
        byte[] cipherText = Base64.getDecoder().decode(encryptedTextBase64);
        byte[] iv = Base64.getDecoder().decode(ivBase64);

        SecretKeySpec keySpec = new SecretKeySpec(masterKey, "AES");
        Cipher cipher = Cipher.getInstance(ALGORITHM);
        GCMParameterSpec parameterSpec = new GCMParameterSpec(TAG_LENGTH_BIT, iv);

        cipher.init(Cipher.DECRYPT_MODE, keySpec, parameterSpec);
        byte[] decryptedText = cipher.doFinal(cipherText);

        return new String(decryptedText, StandardCharsets.UTF_8);
    }
}
