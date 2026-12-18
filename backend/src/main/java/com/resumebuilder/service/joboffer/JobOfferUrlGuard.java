package com.resumebuilder.service.joboffer;

import com.resumebuilder.exception.JobOfferExtractionException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.UnknownHostException;
import java.util.Locale;

/**
 * Garde-fous SSRF pour l'import d'offres par URL.
 * N'autorise que http/https, refuse les hôtes locaux/privés (littéraux ou résolus via DNS)
 * et les plages spéciales (loopback, RFC1918, link-local, CGNAT, fc00::/7, multicast, metadata cloud).
 */
@Component
public class JobOfferUrlGuard {

    /** Abstraction de résolution DNS pour permettre des tests unitaires hermétiques. */
    @FunctionalInterface
    public interface HostResolver {
        InetAddress[] resolve(String host) throws UnknownHostException;
    }

    private static final String[] BLOCKED_HOSTNAMES = {
            "localhost",
            "localhost.localdomain",
            "ip6-localhost",
            "ip6-loopback",
            "metadata",
            "metadata.google.internal",
            "metadata.goog",
            "instance-data",
            "host.docker.internal",
            "gateway.docker.internal",
            "kubernetes.default",
            "kubernetes.default.svc",
            "kubernetes.default.svc.cluster.local"
    };

    private final HostResolver resolver;

    @Autowired
    public JobOfferUrlGuard() {
        this(InetAddress::getAllByName);
    }

    public JobOfferUrlGuard(HostResolver resolver) {
        this.resolver = resolver;
    }

    /**
     * Valide une URL brute (schéma, hôte, résolution DNS) et retourne l'URI normalisée.
     */
    public URI validate(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw JobOfferExtractionException.invalidUrl("L'URL de l'offre est requise.");
        }
        String trimmed = rawUrl.trim();
        if (trimmed.length() > 2048) {
            throw JobOfferExtractionException.invalidUrl("L'URL de l'offre est trop longue.");
        }
        URI uri;
        try {
            uri = new URI(trimmed);
        } catch (URISyntaxException e) {
            throw JobOfferExtractionException.invalidUrl("L'URL de l'offre est invalide.");
        }
        validateStructure(uri);
        return uri;
    }

    /**
     * Valide une URI déjà résolue (ex. cible de redirection) et contrôle sa résolution DNS.
     */
    public URI validate(URI uri) {
        validateStructure(uri);
        return uri;
    }

    private void validateStructure(URI uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw JobOfferExtractionException.invalidUrl("Seuls les URL http et https sont autorisées.");
        }
        if (uri.getUserInfo() != null) {
            throw JobOfferExtractionException.invalidUrl("Les URL contenant des identifiants intégrés ne sont pas autorisées.");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw JobOfferExtractionException.invalidUrl("L'URL de l'offre est invalide.");
        }
        String normalizedHost = host.toLowerCase(Locale.ROOT);
        while (normalizedHost.endsWith(".")) {
            normalizedHost = normalizedHost.substring(0, normalizedHost.length() - 1);
        }
        if (normalizedHost.isBlank() || isBlockedHostname(normalizedHost)) {
            throw JobOfferExtractionException.forbiddenTarget("Cette adresse cible un hôte local ou privé, non autorisé.");
        }
        boolean numericHost = normalizedHost.matches("[0-9.]+")
                || normalizedHost.contains(":")
                || normalizedHost.startsWith("[");
        InetAddress[] addresses;
        if (numericHost) {
            InetAddress literal = tryParseLiteral(normalizedHost);
            if (literal == null) {
                throw JobOfferExtractionException.forbiddenTarget("Cette adresse cible un hôte local ou privé, non autorisé.");
            }
            addresses = new InetAddress[] { literal };
        } else {
            try {
                addresses = resolver.resolve(normalizedHost);
            } catch (UnknownHostException e) {
                throw JobOfferExtractionException.fetchFailed("Impossible de résoudre le nom de domaine de cette URL.");
            }
            if (addresses == null || addresses.length == 0) {
                throw JobOfferExtractionException.fetchFailed("Impossible de résoudre le nom de domaine de cette URL.");
            }
        }
        for (InetAddress address : addresses) {
            if (isBlockedAddress(address)) {
                throw JobOfferExtractionException.forbiddenTarget("Cette adresse cible un hôte local ou privé, non autorisé.");
            }
        }
    }

    private static InetAddress tryParseLiteral(String host) {
        String candidate = host;
        if (candidate.startsWith("[") && candidate.endsWith("]")) {
            candidate = candidate.substring(1, candidate.length() - 1);
        }
        try {
            return InetAddress.getByName(candidate);
        } catch (UnknownHostException e) {
            return null;
        }
    }

    static boolean isBlockedHostname(String host) {
        if (host.equals("localhost")) {
            return true;
        }
        if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
            return true;
        }
        for (String blocked : BLOCKED_HOSTNAMES) {
            if (host.equals(blocked) || host.endsWith("." + blocked)) {
                return true;
            }
        }
        return false;
    }

    static boolean isBlockedAddress(InetAddress address) {
        if (address == null) {
            return true;
        }
        if (address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return true;
        }
        byte[] bytes = address.getAddress();
        if (bytes.length == 4) {
            return isBlockedIpv4(bytes, 0);
        }
        if (bytes.length == 16) {
            int first = bytes[0] & 0xff;
            // fc00::/7 (unique local)
            if ((first & 0xfe) == 0xfc) {
                return true;
            }
            // fe80::/10 (link-local)
            if (first == 0xfe && (bytes[1] & 0xc0) == 0x80) {
                return true;
            }
            // ff00::/8 (multicast)
            if (first == 0xff) {
                return true;
            }
            // ::ffff:a.b.c.d (IPv4-mapped)
            boolean ipv4Mapped = true;
            for (int i = 0; i < 10; i++) {
                if (bytes[i] != 0) {
                    ipv4Mapped = false;
                    break;
                }
            }
            if (ipv4Mapped && (bytes[10] & 0xff) == 0xff && (bytes[11] & 0xff) == 0xff) {
                return isBlockedIpv4(bytes, 12);
            }
            return false;
        }
        return false;
    }

    private static boolean isBlockedIpv4(byte[] bytes, int offset) {
        int b0 = bytes[offset] & 0xff;
        int b1 = bytes[offset + 1] & 0xff;
        if (b0 == 0 || b0 == 10 || b0 == 127) {
            return true;
        }
        if (b0 == 169 && b1 == 254) {
            return true;
        }
        if (b0 == 172 && b1 >= 16 && b1 <= 31) {
            return true;
        }
        if (b0 == 192 && b1 == 168) {
            return true;
        }
        // CGNAT 100.64.0.0/10
        if (b0 == 100 && b1 >= 64 && b1 <= 127) {
            return true;
        }
        // Multicast / réservé / broadcast
        return b0 >= 224;
    }
}
