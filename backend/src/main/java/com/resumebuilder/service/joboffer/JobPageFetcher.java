package com.resumebuilder.service.joboffer;

import com.resumebuilder.exception.JobOfferExtractionException;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Récupération HTTP côté serveur d'une page d'offre d'emploi avec garde-fous :
 * validation SSRF à chaque saut de redirection (max 3), timeout court (10 s),
 * taille maximale 2 Mo et Content-Type text/html ou text/plain uniquement.
 */
@Component
public class JobPageFetcher {

    public record FetchedPage(String finalUrl, String contentText) {}

    static final int MAX_REDIRECTS = 3;
    static final int MAX_BYTES = 2 * 1024 * 1024;
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(10);
    private static final Pattern CHARSET_PATTERN = Pattern.compile("charset\\s*=\\s*\"?([A-Za-z0-9._-]+)\"?",
            Pattern.CASE_INSENSITIVE);

    private final JobOfferUrlGuard urlGuard;
    private final HttpClient httpClient;

    public JobPageFetcher(JobOfferUrlGuard urlGuard) {
        this.urlGuard = urlGuard;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(CONNECT_TIMEOUT)
                .followRedirects(HttpClient.Redirect.NEVER)
                .version(HttpClient.Version.HTTP_1_1)
                .build();
    }

    public FetchedPage fetch(String rawUrl) {
        URI current = urlGuard.validate(rawUrl);
        for (int redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
            HttpResponse<InputStream> response = send(current);
            int status = response.statusCode();

            if (isRedirect(status)) {
                String location = response.headers().firstValue("Location").orElse("").trim();
                closeQuietly(response.body());
                if (location.isEmpty()) {
                    throw JobOfferExtractionException.fetchFailed("Redirection invalide sans destination.");
                }
                URI next;
                try {
                    next = current.resolve(location);
                } catch (IllegalArgumentException e) {
                    throw JobOfferExtractionException.invalidUrl("URL de redirection invalide.");
                }
                // Chaque cible de redirection repasse par le garde-fou SSRF
                current = urlGuard.validate(next);
                continue;
            }

            if (status < 200 || status >= 300) {
                closeQuietly(response.body());
                throw JobOfferExtractionException.fetchFailed(
                        "Le site distant a répondu avec le code HTTP " + status + ".");
            }

            String contentType = response.headers().firstValue("Content-Type").orElse("")
                    .toLowerCase(Locale.ROOT);
            String mediaType = contentType.split(";")[0].trim();
            if (!"text/html".equals(mediaType) && !"text/plain".equals(mediaType)) {
                closeQuietly(response.body());
                throw JobOfferExtractionException.unsupportedContent(
                        "Type de contenu non pris en charge"
                                + (mediaType.isEmpty() ? "" : " (" + mediaType + ")")
                                + ". Seuls text/html et text/plain sont acceptés.");
            }

            Charset charset = resolveCharset(contentType);
            byte[] body = readLimited(response.body());
            return new FetchedPage(current.toString(), new String(body, charset));
        }
        throw JobOfferExtractionException.fetchFailed("Trop de redirections successives.");
    }

    private HttpResponse<InputStream> send(URI uri) {
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(REQUEST_TIMEOUT)
                .header("User-Agent", "ResumeBuilderJobImport/1.0")
                .header("Accept", "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5")
                .GET()
                .build();
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
        } catch (HttpTimeoutException e) {
            throw JobOfferExtractionException.fetchFailed(
                    "Le site distant n'a pas répondu dans le délai imparti (10 s).");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw JobOfferExtractionException.fetchFailed("Récupération de l'offre interrompue.");
        } catch (IOException | IllegalArgumentException e) {
            throw JobOfferExtractionException.fetchFailed("Impossible de récupérer la page distante.");
        }
    }

    private static boolean isRedirect(int status) {
        return status == 301 || status == 302 || status == 303 || status == 307 || status == 308;
    }

    private static byte[] readLimited(InputStream stream) {
        try (InputStream in = stream) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > MAX_BYTES) {
                    throw JobOfferExtractionException.fetchFailed(
                            "La page dépasse la taille maximale autorisée (2 Mo).");
                }
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        } catch (IOException e) {
            throw JobOfferExtractionException.fetchFailed("Erreur de lecture de la page distante.");
        }
    }

    private static Charset resolveCharset(String contentType) {
        Matcher m = CHARSET_PATTERN.matcher(contentType);
        if (m.find()) {
            try {
                return Charset.forName(m.group(1));
            } catch (IllegalArgumentException ignored) {
                // Charset inconnu : repli UTF-8
            }
        }
        return StandardCharsets.UTF_8;
    }

    private static void closeQuietly(InputStream stream) {
        if (stream != null) {
            try {
                stream.close();
            } catch (IOException ignored) {
                // Fermeture silencieuse
            }
        }
    }
}
