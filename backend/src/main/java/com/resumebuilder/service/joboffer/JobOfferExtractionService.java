package com.resumebuilder.service.joboffer;

import com.resumebuilder.dto.ExtractedJobOffer;
import com.resumebuilder.exception.JobOfferExtractionException;
import org.springframework.stereotype.Service;

/**
 * Orchestre l'import d'une offre d'emploi par URL : récupération contrôlée de la page
 * puis extraction du texte lisible et des métadonnées (titre, entreprise, localisation).
 */
@Service
public class JobOfferExtractionService {

    private final JobPageFetcher pageFetcher;
    private final HtmlJobOfferParser parser;

    public JobOfferExtractionService(JobPageFetcher pageFetcher, HtmlJobOfferParser parser) {
        this.pageFetcher = pageFetcher;
        this.parser = parser;
    }

    public ExtractedJobOffer extract(String rawUrl) {
        JobPageFetcher.FetchedPage page = pageFetcher.fetch(rawUrl);
        HtmlJobOfferParser.ParsedJobOffer parsed = parser.parse(page.contentText(), page.finalUrl());
        if (parsed.description() == null || parsed.description().isBlank()) {
            throw JobOfferExtractionException.unsupportedContent(
                    "Aucun texte exploitable n'a pu être extrait de cette page. Collez la description manuellement.");
        }
        return new ExtractedJobOffer(
                parsed.title(),
                parsed.company(),
                parsed.location(),
                parsed.description(),
                page.finalUrl()
        );
    }
}
