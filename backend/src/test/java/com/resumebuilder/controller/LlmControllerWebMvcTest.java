package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.service.AiGatewayService;
import com.resumebuilder.service.llm.LlmAttachment;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = LlmController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class LlmControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AiGatewayService aiGatewayService;

    @MockitoBean
    private JwtUtils jwtUtils;

    @Test
    void proxyShouldForwardValidImageAttachmentsAndIgnoreNonImageOnes() throws Exception {
        UUID userId = UUID.randomUUID();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "user@example.com",
                userId.toString(),
                Collections.emptyList()
        );

        when(aiGatewayService.requestAiService(
                eq(userId),
                eq("Sys"),
                eq("Analyse"),
                eq("GEMINI"),
                eq("gemini-4-hydrogen"),
                argThat((List<LlmAttachment> list) ->
                        list != null
                                && list.size() == 1
                                && "image/jpeg".equals(list.get(0).mimeType())
                                && "ZmFrZS1kYXRh".equals(list.get(0).data())
                ),
                isNull()
        )).thenReturn("OK multimodal");

        String payload = """
                {
                  "systemPrompt": "Sys",
                  "userPrompt": "Analyse",
                  "provider": "GEMINI",
                  "model": "gemini-4-hydrogen",
                  "attachments": [
                    { "mimeType": "image/jpeg", "data": "ZmFrZS1kYXRh", "name": "offre.jpg" },
                    { "mimeType": "application/pdf", "data": "ignored", "name": "bad.pdf" }
                  ]
                }
                """;

        mockMvc.perform(post("/api/llm/proxy")
                        .with(authentication(auth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.response").value("OK multimodal"));
    }

    @Test
    void listModelsShouldReturnDynamicallyFetchedModelsForProvider() throws Exception {
        UUID userId = UUID.randomUUID();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "user@example.com",
                userId.toString(),
                Collections.emptyList()
        );

        when(aiGatewayService.listAvailableModels(eq(userId), eq("GEMINI"))).thenReturn(List.of(
                new com.resumebuilder.service.llm.LlmModelInfo("gemini-5-flash", "Gemini 5 Flash", "Next-gen")
        ));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/llm/models")
                        .param("provider", "GEMINI")
                        .with(authentication(auth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("GEMINI"))
                .andExpect(jsonPath("$.models[0].id").value("gemini-5-flash"))
                .andExpect(jsonPath("$.models[0].name").value("Gemini 5 Flash"));
    }
}
