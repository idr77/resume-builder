package com.resumebuilder.service.llm;

/**
 * Lightweight descriptor of a model returned dynamically by an LLM provider API.
 */
public record LlmModelInfo(String id, String name, String description) {
}
