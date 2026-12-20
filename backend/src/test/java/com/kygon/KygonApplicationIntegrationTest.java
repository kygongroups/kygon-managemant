package com.kygon;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class KygonApplicationIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private record Tokens(String accessToken, String refreshToken) {}

    private Tokens login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        return new Tokens(
                root.path("data").path("accessToken").asText(),
                root.path("data").path("refreshToken").asText()
        );
    }

    @Test
    void allFourRolesCanLoginAndRefreshTokenRotates() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        login("manager@kygon.com", "Kygon@2026");
        login("employee@kygon.com", "Kygon@2026");
        login("client@acme.com", "Kygon@2026");

        // Refresh rotation
        MvcResult refreshRes = mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + admin.refreshToken() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();
        JsonNode refreshed = objectMapper.readTree(refreshRes.getResponse().getContentAsString());
        assertThat(refreshed.path("data").path("refreshToken").asText()).isNotEqualTo(admin.refreshToken());

        // Reusing old refresh token must fail
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + admin.refreshToken() + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void endToEndWorkflowAndRoleAuthorization() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens manager = login("manager@kygon.com", "Kygon@2026");
        Tokens employee = login("employee@kygon.com", "Kygon@2026");
        Tokens client = login("client@acme.com", "Kygon@2026");

        // 1. Dashboards load with live DB data for all 4 roles
        mockMvc.perform(get("/api/v1/analytics/dashboard").header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("SUPER_ADMIN"));
        mockMvc.perform(get("/api/v1/analytics/dashboard").header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("MANAGER"));
        mockMvc.perform(get("/api/v1/analytics/dashboard").header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("EMPLOYEE"));
        mockMvc.perform(get("/api/v1/analytics/dashboard").header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("CLIENT"));

        // 2. Admin creates an employee in Engineering department
        String empPayload = """
                {
                  "firstName": "Nadia",
                  "lastName": "Khan",
                  "email": "nadia.khan@kygon.com",
                  "phone": "+1-555-0155",
                  "departmentId": "55555555-5555-5555-5555-555555555502",
                  "designationId": "44444444-4444-4444-4444-444444444403",
                  "joiningDate": "2026-12-01",
                  "salary": 95000,
                  "createUserAccount": true,
                  "role": "EMPLOYEE"
                }
                """;
        MvcResult empRes = mockMvc.perform(post("/api/v1/employees")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(empPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("nadia.khan@kygon.com"))
                .andReturn();
        String newEmpId = objectMapper.readTree(empRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // 3. Admin creates project & task assigned to seeded employee (KYG-003)
        String projPayload = """
                {
                  "name": "Kygon AI Analytics Engine",
                  "description": "Enterprise telemetry project",
                  "clientId": "88888888-8888-8888-8888-888888888801",
                  "departmentId": "55555555-5555-5555-5555-555555555502",
                  "projectManagerId": "77777777-7777-7777-7777-777777777702",
                  "status": "IN_PROGRESS",
                  "budget": 60000,
                  "memberIds": ["77777777-7777-7777-7777-777777777703", "%s"]
                }
                """.formatted(newEmpId);
        MvcResult projRes = mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(projPayload))
                .andExpect(status().isOk())
                .andReturn();
        String projectId = objectMapper.readTree(projRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        String taskPayload = """
                {
                  "projectId": "%s",
                  "title": "Build Revenue Widget",
                  "priority": "HIGH",
                  "status": "TODO",
                  "assigneeIds": ["77777777-7777-7777-7777-777777777703"]
                }
                """.formatted(projectId);
        MvcResult taskRes = mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(taskPayload))
                .andExpect(status().isOk())
                .andReturn();
        String taskId = objectMapper.readTree(taskRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // 4. Assigned employee updates task status
        mockMvc.perform(patch("/api/v1/tasks/" + taskId + "/status?status=COMPLETED")
                        .header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        // 5. Client accesses own project
        mockMvc.perform(get("/api/v1/projects/" + projectId)
                        .header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.project.name").value("Kygon AI Analytics Engine"));

        // 6. Admin creates invoice & records partial payment
        String invPayload = """
                {
                  "clientId": "88888888-8888-8888-8888-888888888801",
                  "projectId": "%s",
                  "invoiceDate": "2026-12-20",
                  "dueDate": "2027-01-20",
                  "taxAmount": 500,
                  "discountAmount": 0,
                  "items": [
                    { "description": "Milestone 1 Setup", "quantity": 1, "unitPrice": 5000 }
                  ]
                }
                """.formatted(projectId);
        MvcResult invRes = mockMvc.perform(post("/api/v1/finance/invoices")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.invoice.totalAmount").value(5500.0))
                .andReturn();
        String invoiceId = objectMapper.readTree(invRes.getResponse().getContentAsString())
                .path("data").path("invoice").path("id").asText();

        mockMvc.perform(post("/api/v1/finance/invoices/" + invoiceId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 2500, \"paymentMethod\": \"BANK_TRANSFER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(2500.0));

        // 7. Employee applies leave & manager approves
        MvcResult leaveRes = mockMvc.perform(post("/api/v1/hr/leaves")
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"leaveType\":\"ANNUAL\",\"startDate\":\"2027-01-10\",\"endDate\":\"2027-01-11\",\"reason\":\"Family event\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String leaveId = objectMapper.readTree(leaveRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(patch("/api/v1/hr/leaves/" + leaveId + "/approve")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"Approved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // 8. Document upload and client download isolation check
        MockMultipartFile file = new MockMultipartFile("file", "proposal.pdf", "application/pdf", "Kygon PDF".getBytes());
        MvcResult docRes = mockMvc.perform(multipart("/api/v1/documents")
                        .file(file)
                        .param("title", "Client Shared Spec")
                        .param("category", "PROJECT")
                        .param("entityType", "PROJECT")
                        .param("entityId", projectId)
                        .param("accessScope", "CLIENT_SHARED")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        String docId = objectMapper.readTree(docRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(get("/api/v1/documents/" + docId + "/download")
                        .header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isOk());

        // 9. Unauthorized & cross-client isolation checks
        // Employee cannot view audit logs or create invoices
        mockMvc.perform(get("/api/v1/audit-logs").header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/finance/invoices")
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invPayload))
                .andExpect(status().isForbidden());

        // Client cannot access internal employees, CRM leads, or tasks
        mockMvc.perform(get("/api/v1/employees").header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/crm/leads").header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/tasks").header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isForbidden());

        // Create second client + project and verify Acme client gets 403 on it (cross-client isolation)
        String secondClientPayload = """
                {
                  "companyName": "Beta Logistics",
                  "email": "beta@logistics.example",
                  "createPortalUser": false
                }
                """;
        MvcResult client2Res = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondClientPayload))
                .andExpect(status().isOk())
                .andReturn();
        String client2Id = objectMapper.readTree(client2Res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        MvcResult proj2Res = mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Beta Private Project\",\"clientId\":\"" + client2Id + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String proj2Id = objectMapper.readTree(proj2Res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(get("/api/v1/projects/" + proj2Id)
                        .header("Authorization", "Bearer " + client.accessToken()))
                .andExpect(status().isForbidden());
    }
}

