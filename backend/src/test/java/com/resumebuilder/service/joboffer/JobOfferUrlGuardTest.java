package com.resumebuilder.service.joboffer;

import com.resumebuilder.exception.JobOfferExtractionException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JobOfferUrlGuardTest {

    private static final Map<String, String> FAKE_DNS = Map.of(
            "jobs.example.com", "93.184.216.34",
            "internal.example.com", "10.0.0.12",
            "loopback.example.com", "127.0.0.1",
            "metadata.example.com", "169.254.169.254",
            "v6-local.example.com", "fc00::1"
    );

    private final JobOfferUrlGuard guard = new JobOfferUrlGuard(host -> {
        String ip = FAKE_DNS.get(host);
        if (ip == null) {
            throw new UnknownHostException(host);
        }
        return new InetAddress[] { InetAddress.getByName(ip) };
    });

    private void assertRejected(String url, HttpStatus expectedStatus) {
        JobOfferExtractionException ex = assertThrows(JobOfferExtractionException.class,
                () -> guard.validate(url));
        assertEquals(expectedStatus, ex.getStatus());
        assertTrue(ex.getMessage() != null && !ex.getMessage().isBlank());
    }

    @Test
    void acceptsValidHttpsUrlResolvingToPublicIp() {
        URI uri = guard.validate("https://jobs.example.com/offres/123?ref=abc");
        assertEquals("jobs.example.com", uri.getHost());
        assertEquals("https", uri.getScheme());
    }

    @Test
    void rejectsNonHttpSchemesAndMalformedUrls() {
        assertRejected(null, HttpStatus.BAD_REQUEST);
        assertRejected("   ", HttpStatus.BAD_REQUEST);
        assertRejected("pas une url", HttpStatus.BAD_REQUEST);
        assertRejected("ftp://jobs.example.com/offer", HttpStatus.BAD_REQUEST);
        assertRejected("file:///etc/passwd", HttpStatus.BAD_REQUEST);
        assertRejected("javascript:alert(1)", HttpStatus.BAD_REQUEST);
        assertRejected("data:text/html,<h1>x</h1>", HttpStatus.BAD_REQUEST);
        assertRejected("https://user:pass@jobs.example.com/offer", HttpStatus.BAD_REQUEST);
    }

    @Test
    void rejectsLocalhostAndBlockedHostnames() {
        assertRejected("http://localhost:8080/admin", HttpStatus.BAD_REQUEST);
        assertRejected("http://localhost./admin", HttpStatus.BAD_REQUEST);
        assertRejected("http://app.localhost/", HttpStatus.BAD_REQUEST);
        assertRejected("http://metadata.google.internal/computeMetadata/v1/", HttpStatus.BAD_REQUEST);
        assertRejected("http://foo.internal/", HttpStatus.BAD_REQUEST);
        assertRejected("http://host.docker.internal:8080/", HttpStatus.BAD_REQUEST);
    }

    @Test
    void rejectsPrivateAndSpecialIpLiterals() {
        assertRejected("http://127.0.0.1/", HttpStatus.BAD_REQUEST);
        assertRejected("http://127.1/", HttpStatus.BAD_REQUEST);
        assertRejected("http://10.1.2.3/", HttpStatus.BAD_REQUEST);
        assertRejected("http://172.16.0.5/", HttpStatus.BAD_REQUEST);
        assertRejected("http://172.31.255.254/", HttpStatus.BAD_REQUEST);
        assertRejected("http://192.168.1.10/", HttpStatus.BAD_REQUEST);
        assertRejected("http://169.254.169.254/latest/meta-data/", HttpStatus.BAD_REQUEST);
        assertRejected("http://0.0.0.0/", HttpStatus.BAD_REQUEST);
        assertRejected("http://100.64.0.1/", HttpStatus.BAD_REQUEST);
        assertRejected("http://[::1]/", HttpStatus.BAD_REQUEST);
        assertRejected("http://[fc00::1]/", HttpStatus.BAD_REQUEST);
        assertRejected("http://[fd12:3456::1]/", HttpStatus.BAD_REQUEST);
        assertRejected("http://[fe80::1]/", HttpStatus.BAD_REQUEST);
    }

    @Test
    void rejectsPublicLookingHostResolvingToPrivateAddress() {
        assertRejected("https://internal.example.com/offer", HttpStatus.BAD_REQUEST);
        assertRejected("https://loopback.example.com/offer", HttpStatus.BAD_REQUEST);
        assertRejected("https://metadata.example.com/offer", HttpStatus.BAD_REQUEST);
        assertRejected("https://v6-local.example.com/offer", HttpStatus.BAD_REQUEST);
    }

    @Test
    void failsWithBadGatewayWhenDnsResolutionFails() {
        JobOfferExtractionException ex = assertThrows(JobOfferExtractionException.class,
                () -> guard.validate("https://unknown.example.org/offer"));
        assertEquals(HttpStatus.BAD_GATEWAY, ex.getStatus());
    }

    @Test
    void validatesRedirectTargetsThroughSameGuard() {
        URI redirect = URI.create("http://127.0.0.1/secret");
        JobOfferExtractionException ex = assertThrows(JobOfferExtractionException.class,
                () -> guard.validate(redirect));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void detectsBlockedAddressesDirectly() throws Exception {
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("127.0.0.1")));
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("10.0.0.1")));
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("192.168.0.1")));
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("169.254.1.1")));
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("::1")));
        assertTrue(JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("fc00::10")));
        assertTrue(!JobOfferUrlGuard.isBlockedAddress(InetAddress.getByName("93.184.216.34")));
    }
}
