package com.resumebuilder.service.joboffer;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HtmlJobOfferParserTest {

    private final HtmlJobOfferParser parser = new HtmlJobOfferParser();

    @Test
    void extractsMainContentAndStripsNoiseBlocks() {
        String html = """
                <html>
                  <head>
                    <title>Développeur Full-Stack - Acme | LinkedIn</title>
                    <style>.hidden { display: none; }</style>
                  </head>
                  <body>
                    <header><nav>Accueil | Offres | Connexion</nav></header>
                    <aside>Publicité</aside>
                    <main>
                      <h1>Développeur Full-Stack</h1>
                      <p>Nous recherchons un <strong>développeur React</strong> &amp; TypeScript.</p>
                      <ul><li>React 19 &amp; Vite</li><li>PostgreSQL</li></ul>
                    </main>
                    <footer>Mentions légales</footer>
                    <script>console.log('tracking');</script>
                  </body>
                </html>
                """;

        HtmlJobOfferParser.ParsedJobOffer result = parser.parse(html, "https://jobs.example.com/offer");

        assertEquals("Développeur Full-Stack", result.title());
        assertTrue(result.description().contains("Nous recherchons un développeur React & TypeScript."));
        assertTrue(result.description().contains("- React 19 & Vite"));
        assertTrue(result.description().contains("PostgreSQL"));
        assertFalse(result.description().contains("Accueil"));
        assertFalse(result.description().contains("tracking"));
        assertFalse(result.description().contains("Mentions légales"));
        assertFalse(result.description().contains("Publicité"));
    }

    @Test
    void prefersOgTitleOverH1AndTitleAndCleansSeparators() {
        String html = """
                <html>
                  <head>
                    <title>Fallback title</title>
                    <meta property="og:title" content="Ingénieur DevOps &amp; Cloud">
                    <meta property="og:site_name" content="RecruitCorp">
                  </head>
                  <body><h1>Autre titre</h1><p>Description de l'offre.</p></body>
                </html>
                """;

        HtmlJobOfferParser.ParsedJobOffer result = parser.parse(html, "https://jobs.example.com/offer");

        assertEquals("Ingénieur DevOps & Cloud", result.title());
        assertEquals("RecruitCorp", result.company());
    }

    @Test
    void fallsBackToTitleTagWhenNoOgTitleOrH1() {
        String html = """
                <html>
                  <head><title>Data Engineer — Société Générale</title></head>
                  <body><p>Poste basé à Paris.</p></body>
                </html>
                """;

        HtmlJobOfferParser.ParsedJobOffer result = parser.parse(html, "https://jobs.example.com/offer");

        assertEquals("Data Engineer", result.title());
    }

    @Test
    void parsesJsonLdJobPostingWithEscapedHtmlDescription() {
        String html = """
                <html>
                  <head>
                    <script type="application/ld+json">
                    {
                      "@context": "https://schema.org/",
                      "@type": "JobPosting",
                      "title": "Lead Frontend Engineer",
                      "hiringOrganization": { "@type": "Organization", "name": "TechNova" },
                      "jobLocation": {
                        "@type": "Place",
                        "address": {
                          "@type": "PostalAddress",
                          "addressLocality": "Lyon",
                          "addressRegion": "Auvergne-Rhône-Alpes",
                          "addressCountry": "FR"
                        }
                      },
                      "description": "<p>Nous cherchons un <b>Lead Frontend</b> expérimenté.</p><ul><li>React &amp; TypeScript</li><li>Tests automatisés avec Vitest</li><li>Architecture front-end modulaire et accessible</li></ul>"
                    }
                    </script>
                  </head>
                  <body>
                    <nav>Menu</nav>
                    <main><p>Texte de secours court.</p></main>
                  </body>
                </html>
                """;

        HtmlJobOfferParser.ParsedJobOffer result = parser.parse(html, "https://jobs.example.com/offer");

        assertEquals("Lead Frontend Engineer", result.title());
        assertEquals("TechNova", result.company());
        assertEquals("Lyon, Auvergne-Rhône-Alpes", result.location());
        assertTrue(result.description().contains("Nous cherchons un Lead Frontend expérimenté."));
        assertTrue(result.description().contains("- React & TypeScript"));
        assertTrue(result.description().contains("- Tests automatisés avec Vitest"));
        assertFalse(result.description().contains("<p>"));
        assertFalse(result.description().contains("<b>"));
    }

    @Test
    void decodesNumericAndNamedEntitiesAndNormalizesWhitespace() {
        String text = HtmlJobOfferParser.htmlToText(
                "<p>Poste&nbsp;:   D&eacute;veloppeur   &#39;Senior&#39; &#x2014; &laquo;Texte&raquo;</p><p>Ligne&nbsp;2</p>");

        assertEquals("Poste : Développeur 'Senior' — «Texte»\nLigne 2", text);
    }

    @Test
    void returnsNullTitleAndCompanyWhenAbsentAndPlainTextWorks() {
        HtmlJobOfferParser.ParsedJobOffer result = parser.parse(
                "Poste : Développeur Java\n\n\n Missions : conception et développement d'API Spring Boot.\n\n\n",
                "https://jobs.example.com/offer");

        assertNull(result.title());
        assertNull(result.company());
        assertNull(result.location());
        assertFalse(result.description().isBlank());
        assertTrue(result.description().contains("Développeur Java"));
        assertFalse(result.description().contains("\n\n\n"));
    }
}
