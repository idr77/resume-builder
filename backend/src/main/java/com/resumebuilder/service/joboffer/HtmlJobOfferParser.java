package com.resumebuilder.service.joboffer;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extraction de texte lisible et de métadonnées depuis une page HTML d'offre d'emploi.
 * Sans dépendance externe : nettoyage des blocs de bruit, préférence main/article,
 * décodage des entités, normalisation des espaces, détection du titre (JSON-LD JobPosting,
 * og:title, h1, title) et heuristiques entreprise/localisation.
 */
@Component
public class HtmlJobOfferParser {

    public record ParsedJobOffer(String title, String company, String location, String description) {}

    private static final int MAX_DESCRIPTION_LENGTH = 20000;
    private static final int MIN_MAIN_TEXT_LENGTH = 80;
    private static final int MIN_JSON_LD_DESCRIPTION_LENGTH = 120;

    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.DOTALL;

    private static final Pattern JSON_LD_PATTERN = Pattern.compile(
            "<script[^>]*type\\s*=\\s*[\"']application/ld\\+json[\"'][^>]*>(.*?)</script>", FLAGS);
    private static final Pattern JSON_TITLE = Pattern.compile("\"title\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern JSON_ORGANIZATION_OBJECT = Pattern.compile(
            "\"hiringOrganization\"\\s*:\\s*\\{.*?\"name\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"", FLAGS);
    private static final Pattern JSON_ORGANIZATION_STRING = Pattern.compile(
            "\"hiringOrganization\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern JSON_LOCALITY = Pattern.compile("\"addressLocality\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern JSON_REGION = Pattern.compile("\"addressRegion\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern JSON_COUNTRY_OBJECT = Pattern.compile(
            "\"addressCountry\"\\s*:\\s*\\{[^}]*?\"name\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"", FLAGS);
    private static final Pattern JSON_COUNTRY_STRING = Pattern.compile(
            "\"addressCountry\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern JSON_DESCRIPTION = Pattern.compile(
            "\"description\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");

    private static final Pattern OG_TITLE_PROPERTY_FIRST = Pattern.compile(
            "<meta[^>]+property\\s*=\\s*[\"']og:title[\"'][^>]*content\\s*=\\s*[\"']([^\"']+)[\"']", FLAGS);
    private static final Pattern OG_TITLE_CONTENT_FIRST = Pattern.compile(
            "<meta[^>]+content\\s*=\\s*[\"']([^\"']+)[\"'][^>]*property\\s*=\\s*[\"']og:title[\"']", FLAGS);
    private static final Pattern OG_SITE_PROPERTY_FIRST = Pattern.compile(
            "<meta[^>]+property\\s*=\\s*[\"']og:site_name[\"'][^>]*content\\s*=\\s*[\"']([^\"']+)[\"']", FLAGS);
    private static final Pattern OG_SITE_CONTENT_FIRST = Pattern.compile(
            "<meta[^>]+content\\s*=\\s*[\"']([^\"']+)[\"'][^>]*property\\s*=\\s*[\"']og:site_name[\"']", FLAGS);

    private static final Pattern H1_PATTERN = Pattern.compile("<h1[^>]*>(.*?)</h1>", FLAGS);
    private static final Pattern TITLE_PATTERN = Pattern.compile("<title[^>]*>(.*?)</title>", FLAGS);
    private static final Pattern MAIN_PATTERN = Pattern.compile("<main[^>]*>(.*?)</main>", FLAGS);
    private static final Pattern ARTICLE_PATTERN = Pattern.compile("<article[^>]*>(.*?)</article>", FLAGS);
    private static final Pattern BODY_PATTERN = Pattern.compile("<body[^>]*>(.*?)</body>", FLAGS);
    private static final Pattern COMMENT_PATTERN = Pattern.compile("<!--.*?-->", FLAGS);
    private static final Pattern NOISE_BLOCKS = Pattern.compile(
            "<(script|style|noscript|svg|nav|footer|header|aside|form|template|iframe|button|select)\\b[^>]*>.*?</\\1\\s*>",
            FLAGS);
    private static final Pattern TITLE_SEPARATOR = Pattern.compile("\\s*[|–—]\\s*|\\s+-\\s+");

    private static final Pattern NUMERIC_HEX_ENTITY = Pattern.compile("&#x([0-9a-fA-F]+);");
    private static final Pattern NUMERIC_DEC_ENTITY = Pattern.compile("&#(\\d+);");

    private static final Map<String, String> NAMED_ENTITIES = Map.ofEntries(
            Map.entry("&nbsp;", " "),
            Map.entry("&lt;", "<"),
            Map.entry("&gt;", ">"),
            Map.entry("&quot;", "\""),
            Map.entry("&apos;", "'"),
            Map.entry("&rsquo;", "’"),
            Map.entry("&lsquo;", "‘"),
            Map.entry("&rdquo;", "”"),
            Map.entry("&ldquo;", "“"),
            Map.entry("&ndash;", "–"),
            Map.entry("&mdash;", "—"),
            Map.entry("&hellip;", "…"),
            Map.entry("&eacute;", "é"),
            Map.entry("&egrave;", "è"),
            Map.entry("&ecirc;", "ê"),
            Map.entry("&agrave;", "à"),
            Map.entry("&ccedil;", "ç"),
            Map.entry("&ugrave;", "ù"),
            Map.entry("&ocirc;", "ô"),
            Map.entry("&icirc;", "î"),
            Map.entry("&acirc;", "â"),
            Map.entry("&oelig;", "œ"),
            Map.entry("&euro;", "€"),
            Map.entry("&laquo;", "«"),
            Map.entry("&raquo;", "»")
    );

    /**
     * Parse une page HTML (ou texte brut) et retourne titre, entreprise, localisation et description.
     */
    public ParsedJobOffer parse(String html, String sourceUrl) {
        String safeHtml = html == null ? "" : html;
        JsonLdFields ld = extractJsonLd(safeHtml);

        String title = firstNonBlank(
                cleanTitle(ld.title),
                cleanTitle(extractMeta(safeHtml, OG_TITLE_PROPERTY_FIRST, OG_TITLE_CONTENT_FIRST)),
                cleanTitle(extractElementText(safeHtml, H1_PATTERN)),
                cleanTitle(extractElementText(safeHtml, TITLE_PATTERN))
        );
        String company = firstNonBlank(
                cleanInline(ld.company),
                cleanInline(extractMeta(safeHtml, OG_SITE_PROPERTY_FIRST, OG_SITE_CONTENT_FIRST))
        );
        String location = cleanInline(ld.location);

        String description = null;
        if (ld.description != null && ld.description.length() >= MIN_JSON_LD_DESCRIPTION_LENGTH) {
            description = normalizeText(htmlToText(ld.description));
        }
        if (description == null || description.isBlank()) {
            description = extractMainText(safeHtml);
        }
        if ((description == null || description.isBlank()) && ld.description != null) {
            description = normalizeText(htmlToText(ld.description));
        }
        if (description != null && description.length() > MAX_DESCRIPTION_LENGTH) {
            description = description.substring(0, MAX_DESCRIPTION_LENGTH).trim();
        }
        return new ParsedJobOffer(title, company, location, description == null ? "" : description);
    }

    // ---------------------------------------------------------------------
    // JSON-LD JobPosting
    // ---------------------------------------------------------------------

    private record JsonLdFields(String title, String company, String location, String description) {}

    private JsonLdFields extractJsonLd(String html) {
        Matcher matcher = JSON_LD_PATTERN.matcher(html);
        while (matcher.find()) {
            String block = matcher.group(1);
            if (block == null || !block.contains("JobPosting")) {
                continue;
            }
            String title = unescapeJson(firstGroup(JSON_TITLE, block));
            String company = unescapeJson(firstGroup(JSON_ORGANIZATION_OBJECT, block));
            if (company == null) {
                company = unescapeJson(firstGroup(JSON_ORGANIZATION_STRING, block));
            }
            String locality = unescapeJson(firstGroup(JSON_LOCALITY, block));
            String region = unescapeJson(firstGroup(JSON_REGION, block));
            String country = unescapeJson(firstGroup(JSON_COUNTRY_OBJECT, block));
            if (country == null) {
                country = unescapeJson(firstGroup(JSON_COUNTRY_STRING, block));
            }
            String location = buildLocation(locality, region, country);
            String description = unescapeJson(firstGroup(JSON_DESCRIPTION, block));
            if (title != null || company != null || description != null) {
                return new JsonLdFields(title, company, location, description);
            }
        }
        return new JsonLdFields(null, null, null, null);
    }

    private static String buildLocation(String locality, String region, String country) {
        List<String> parts = new ArrayList<>();
        if (locality != null && !locality.isBlank()) {
            parts.add(locality.trim());
        }
        if (region != null && !region.isBlank() && !region.equalsIgnoreCase(locality == null ? "" : locality.trim())) {
            parts.add(region.trim());
        }
        if (parts.isEmpty() && country != null && !country.isBlank()) {
            parts.add(country.trim());
        }
        return parts.isEmpty() ? null : String.join(", ", parts);
    }

    private static String firstGroup(Pattern pattern, String input) {
        Matcher m = pattern.matcher(input);
        if (m.find()) {
            String value = m.group(1);
            return value == null || value.isBlank() ? null : value;
        }
        return null;
    }

    private static String unescapeJson(String raw) {
        if (raw == null) {
            return null;
        }
        StringBuilder sb = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c != '\\' || i + 1 >= raw.length()) {
                sb.append(c);
                continue;
            }
            char next = raw.charAt(++i);
            switch (next) {
                case 'n' -> sb.append('\n');
                case 'r' -> sb.append('\n');
                case 't' -> sb.append(' ');
                case '"' -> sb.append('"');
                case '\'' -> sb.append('\'');
                case '\\' -> sb.append('\\');
                case '/' -> sb.append('/');
                case 'b', 'f' -> sb.append(' ');
                case 'u' -> {
                    if (i + 4 < raw.length()) {
                        String hex = raw.substring(i + 1, i + 5);
                        try {
                            int codePoint = Integer.parseInt(hex, 16);
                            sb.appendCodePoint(codePoint);
                            i += 4;
                        } catch (NumberFormatException e) {
                            sb.append("\\u");
                        }
                    } else {
                        sb.append("\\u");
                    }
                }
                default -> sb.append(next);
            }
        }
        return sb.toString().trim();
    }

    // ---------------------------------------------------------------------
    // Titre / métadonnées
    // ---------------------------------------------------------------------

    private static String extractMeta(String html, Pattern propertyFirst, Pattern contentFirst) {
        String value = firstGroup(propertyFirst, html);
        if (value == null) {
            value = firstGroup(contentFirst, html);
        }
        return value == null ? null : decodeEntities(value).trim();
    }

    private static String extractElementText(String html, Pattern pattern) {
        Matcher m = pattern.matcher(html);
        if (m.find()) {
            return htmlToText(m.group(1));
        }
        return null;
    }

    private static String cleanTitle(String raw) {
        if (raw == null) {
            return null;
        }
        String text = htmlToText(raw);
        if (text.isBlank()) {
            return null;
        }
        String singleLine = text.replace('\n', ' ').replaceAll("\\s+", " ").trim();
        String[] parts = TITLE_SEPARATOR.split(singleLine);
        String candidate = singleLine;
        if (parts.length > 1 && parts[0].trim().length() >= 3) {
            candidate = parts[0].trim();
        }
        if (candidate.length() > 160) {
            candidate = candidate.substring(0, 160).trim();
        }
        return candidate.isBlank() ? null : candidate;
    }

    private static String cleanInline(String raw) {
        if (raw == null) {
            return null;
        }
        String text = htmlToText(raw).replace('\n', ' ').replaceAll("\\s+", " ").trim();
        if (text.isBlank()) {
            return null;
        }
        return text.length() > 120 ? text.substring(0, 120).trim() : text;
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value.trim();
            }
        }
        return null;
    }

    // ---------------------------------------------------------------------
    // Extraction du texte principal
    // ---------------------------------------------------------------------

    private String extractMainText(String html) {
        String cleaned = COMMENT_PATTERN.matcher(html).replaceAll(" ");
        cleaned = NOISE_BLOCKS.matcher(cleaned).replaceAll(" ");

        String best = longestCandidate(cleaned, MAIN_PATTERN);
        String fromArticle = longestCandidate(cleaned, ARTICLE_PATTERN);
        if (fromArticle != null && (best == null || fromArticle.length() > best.length())) {
            best = fromArticle;
        }
        if (best == null) {
            String fromBody = longestCandidate(cleaned, BODY_PATTERN);
            if (fromBody != null && (best == null || fromBody.length() > best.length())) {
                best = fromBody;
            }
        }
        if (best == null || best.length() < MIN_MAIN_TEXT_LENGTH) {
            String full = htmlToText(cleaned);
            if (full.length() > (best == null ? 0 : best.length())) {
                best = full;
            }
        }
        return best == null ? "" : normalizeText(best);
    }

    private static String longestCandidate(String html, Pattern containerPattern) {
        Matcher m = containerPattern.matcher(html);
        String best = null;
        while (m.find()) {
            String text = htmlToText(m.group(1));
            if (best == null || text.length() > best.length()) {
                best = text;
            }
        }
        return best;
    }

    /**
     * Convertit un fragment HTML en texte lisible (puces, sauts de ligne, entités décodées).
     */
    static String htmlToText(String html) {
        if (html == null) {
            return "";
        }
        String s = html.replaceAll("(?i)<br\\s*/?>", "\n");
        s = s.replaceAll("(?i)</(p|div|li|h[1-6]|tr|section|article|ul|ol|blockquote)\\s*>", "\n");
        s = s.replaceAll("(?i)<li[^>]*>", "- ");
        s = s.replaceAll("(?i)</t[dh]\\s*>", " ");
        s = s.replaceAll("(?is)<[^>]+>", " ");
        s = decodeEntities(s);
        return normalizeText(s);
    }

    /**
     * Décode les entités HTML numériques et nommées les plus courantes.
     */
    static String decodeEntities(String text) {
        if (text == null) {
            return "";
        }
        if (text.indexOf('&') < 0) {
            return text;
        }
        String decoded = replaceNumericEntities(NUMERIC_HEX_ENTITY, text, 16);
        decoded = replaceNumericEntities(NUMERIC_DEC_ENTITY, decoded, 10);
        for (Map.Entry<String, String> entry : NAMED_ENTITIES.entrySet()) {
            if (decoded.contains(entry.getKey())) {
                decoded = decoded.replace(entry.getKey(), entry.getValue());
            }
        }
        // &amp; en dernier pour éviter un double décodage (&amp;lt; -> &lt; et non <)
        if (decoded.contains("&amp;")) {
            decoded = decoded.replace("&amp;", "&");
        }
        return decoded;
    }

    private static String replaceNumericEntities(Pattern pattern, String text, int radix) {
        Matcher m = pattern.matcher(text);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String replacement = " ";
            try {
                int codePoint = Integer.parseInt(m.group(1), radix);
                if (Character.isValidCodePoint(codePoint) && codePoint > 0) {
                    replacement = new String(Character.toChars(codePoint));
                }
            } catch (NumberFormatException ignored) {
                // Entité invalide : remplacée par un espace
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(replacement));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /**
     * Normalise les espaces par ligne et les lignes vides consécutives.
     */
    static String normalizeText(String text) {
        if (text == null) {
            return "";
        }
        String[] lines = text.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
        StringBuilder sb = new StringBuilder();
        boolean previousBlank = true;
        for (String line : lines) {
            String cleaned = line.replace('\u00A0', ' ').replaceAll("[\\t ]+", " ").trim();
            if (cleaned.isEmpty()) {
                if (!previousBlank) {
                    sb.append('\n');
                    previousBlank = true;
                }
                continue;
            }
            if (sb.length() > 0 && !previousBlank) {
                sb.append('\n');
            }
            sb.append(cleaned);
            previousBlank = false;
        }
        return sb.toString().trim();
    }
}
