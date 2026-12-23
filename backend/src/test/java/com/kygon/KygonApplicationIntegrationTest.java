package com.kygon;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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

        // Grant Manager visibility on Acme Global Corp before Manager assigns task on Acme's project
        mockMvc.perform(patch("/api/v1/clients/88888888-8888-8888-8888-888888888801/visibility")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToManager\": true, \"visibleToEmployee\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.visibleToManager").value(true));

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

        // Restore Acme Global Corp visibility back to default false
        mockMvc.perform(patch("/api/v1/clients/88888888-8888-8888-8888-888888888801/visibility")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToManager\": false, \"visibleToEmployee\": false}"))
                .andExpect(status().isOk());
    }

    @Test
    void clientPaymentProjectCostAndProfitTrackingWorksAndEnforcesRbac() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens manager = login("manager@kygon.com", "Kygon@2026");
        Tokens employee = login("employee@kygon.com", "Kygon@2026");
        Tokens acmeClient = login("client@acme.com", "Kygon@2026");

        String createClientPayload = """
                {
                  "companyName": "Gamma Enterprises",
                  "clientName": "Alice Gamma",
                  "clientWork": "ERP Modernization",
                  "serviceType": "FULL_STACK",
                  "agreedAmount": 100000.00,
                  "email": "gamma@enterprise.example",
                  "createPortalUser": false
                }
                """;
        MvcResult clientRes = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createClientPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.agreedAmount").value(100000.0))
                .andExpect(jsonPath("$.data.remainingBalance").value(100000.0))
                .andReturn();
        String gammaId = objectMapper.readTree(clientRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Record two direct client payments totaling 65,000
        MvcResult pay1Res = mockMvc.perform(post("/api/v1/clients/" + gammaId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "amount": 40000,
                                  "paymentDate": "2026-12-10",
                                  "paymentMethod": "BANK_TRANSFER",
                                  "referenceNumber": "TXN-GAMMA-001",
                                  "notes": "Initial advance"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(40000.0))
                .andReturn();
        String pay1Id = objectMapper.readTree(pay1Res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(post("/api/v1/clients/" + gammaId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "amount": 25000,
                                  "paymentDate": "2026-12-15",
                                  "paymentMethod": "UPI",
                                  "referenceNumber": "TXN-GAMMA-002",
                                  "notes": "Milestone 1 payment"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(25000.0));

        // Record project expenses across all required cost categories totaling 40,000
        MvcResult exp1Res = mockMvc.perform(post("/api/v1/clients/" + gammaId + "/expenses")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Backend & Frontend Engineering",
                                  "category": "DEVELOPMENT",
                                  "amount": 18000,
                                  "expenseDate": "2026-12-11",
                                  "vendor": "Kygon Engineering",
                                  "notes": "Core sprint hours"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.category").value("DEVELOPMENT"))
                .andReturn();
        String exp1Id = objectMapper.readTree(exp1Res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        String[] extraExpenses = {
                """
                {"title":"Managed Postgres & App Cloud","category":"HOSTING","amount":4500,"expenseDate":"2026-12-12","vendor":"AWS","notes":"Prod hosting"}
                """,
                """
                {"title":"Monitoring & Design SaaS","category":"SOFTWARE","amount":2500,"expenseDate":"2026-12-13","vendor":"Figma","notes":"Annual seats"}
                """,
                """
                {"title":"QA Testing Devices","category":"HARDWARE","amount":10000,"expenseDate":"2026-12-14","vendor":"Dell","notes":"Test workstation"}
                """,
                """
                {"title":"SSL & Domain Registrar","category":"OTHER","amount":5000,"expenseDate":"2026-12-16","vendor":"Cloudflare","notes":"Security setup"}
                """
        };
        for (String expenseJson : extraExpenses) {
            mockMvc.perform(post("/api/v1/clients/" + gammaId + "/expenses")
                            .header("Authorization", "Bearer " + admin.accessToken())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(expenseJson))
                    .andExpect(status().isOk());
        }

        // Verify Client Details financial endpoint metrics and histories
        mockMvc.perform(get("/api/v1/clients/" + gammaId + "/financials")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.agreedAmount").value(100000.0))
                .andExpect(jsonPath("$.data.metrics.amountReceived").value(65000.0))
                .andExpect(jsonPath("$.data.metrics.remainingBalance").value(35000.0))
                .andExpect(jsonPath("$.data.metrics.totalProjectCost").value(40000.0))
                .andExpect(jsonPath("$.data.metrics.expectedProfit").value(60000.0))
                .andExpect(jsonPath("$.data.metrics.realizedCashPosition").value(25000.0))
                .andExpect(jsonPath("$.data.metrics.paymentCount").value(2))
                .andExpect(jsonPath("$.data.metrics.expenseCount").value(5))
                .andExpect(jsonPath("$.data.payments.length()").value(2))
                .andExpect(jsonPath("$.data.expenses.length()").value(5));

        // Verify Finance Dashboard client portfolio summary includes exact calculated values
        MvcResult portfolioRes = mockMvc.perform(get("/api/v1/finance/clients-summary")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode portfolioRows = objectMapper.readTree(portfolioRes.getResponse().getContentAsString()).path("data");
        JsonNode gammaRow = null;
        for (JsonNode row : portfolioRows) {
            if (gammaId.equals(row.path("clientId").asText())) {
                gammaRow = row;
                break;
            }
        }
        assertThat(gammaRow).isNotNull();
        assertThat(gammaRow.path("agreedAmount").asDouble()).isEqualTo(100000.0);
        assertThat(gammaRow.path("amountReceived").asDouble()).isEqualTo(65000.0);
        assertThat(gammaRow.path("remainingBalance").asDouble()).isEqualTo(35000.0);
        assertThat(gammaRow.path("totalProjectCost").asDouble()).isEqualTo(40000.0);
        assertThat(gammaRow.path("expectedProfit").asDouble()).isEqualTo(60000.0);
        assertThat(gammaRow.path("realizedCashPosition").asDouble()).isEqualTo(25000.0);

        // RBAC enforcement: only SUPER_ADMIN can record or delete client payments/expenses
        mockMvc.perform(post("/api/v1/clients/" + gammaId + "/payments")
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1000}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/clients/" + gammaId + "/payments")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":1000}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/clients/" + gammaId + "/expenses")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Unauthorized\",\"category\":\"OTHER\",\"amount\":100}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/v1/clients/" + gammaId + "/expenses/" + exp1Id)
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());

        // Cross-client isolation: Acme client cannot view Gamma financial ledger
        mockMvc.perform(get("/api/v1/clients/" + gammaId + "/financials")
                        .header("Authorization", "Bearer " + acmeClient.accessToken()))
                .andExpect(status().isForbidden());

        // Own client access: Acme client can view own backfilled financial ledger
        MvcResult acmeFinRes = mockMvc.perform(get("/api/v1/clients/88888888-8888-8888-8888-888888888801/financials")
                        .header("Authorization", "Bearer " + acmeClient.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode acmeMetrics = objectMapper.readTree(acmeFinRes.getResponse().getContentAsString())
                .path("data").path("metrics");
        assertThat(acmeMetrics.path("amountReceived").asDouble()).isGreaterThanOrEqualTo(25000.0);
        assertThat(acmeMetrics.path("totalProjectCost").asDouble()).isGreaterThanOrEqualTo(1450.0);

        // Delete 1 payment (40,000) and 1 expense (18,000) and confirm automatic recalculation
        mockMvc.perform(delete("/api/v1/clients/" + gammaId + "/payments/" + pay1Id)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/v1/clients/" + gammaId + "/expenses/" + exp1Id)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/clients/" + gammaId + "/financials")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.agreedAmount").value(100000.0))
                .andExpect(jsonPath("$.data.metrics.amountReceived").value(25000.0))
                .andExpect(jsonPath("$.data.metrics.remainingBalance").value(75000.0))
                .andExpect(jsonPath("$.data.metrics.totalProjectCost").value(22000.0))
                .andExpect(jsonPath("$.data.metrics.expectedProfit").value(78000.0))
                .andExpect(jsonPath("$.data.metrics.realizedCashPosition").value(3000.0))
                .andExpect(jsonPath("$.data.metrics.paymentCount").value(1))
                .andExpect(jsonPath("$.data.metrics.expenseCount").value(4));
    }

    @Test
    void adminDashboardComputesExecutiveKpisAndRevenueMetrics() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");

        MvcResult beforeRes = mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("SUPER_ADMIN"))
                .andReturn();
        JsonNode before = objectMapper.readTree(beforeRes.getResponse().getContentAsString())
                .path("data").path("metrics");

        long beforeEmployees = before.path("totalEmployees").asLong();
        long beforeProjects = before.path("totalProjects").asLong();
        BigDecimal beforeClientPay = before.path("totalClientPay").decimalValue();
        BigDecimal beforeProjectBudget = before.path("totalProjectBudget").decimalValue();
        BigDecimal beforeExpenses = before.path("totalExpenses").decimalValue();
        BigDecimal beforeRevenue = before.path("totalRevenue").decimalValue();
        BigDecimal beforeMonthlyAvg = before.path("monthlyRevenueAvg").decimalValue();
        long beforeMonths = before.path("revenueMonthCount").asLong();
        BigDecimal beforeClientPending = before.path("clientPendingPayments").decimalValue();
        BigDecimal beforeCompletedPending = before.path("completedProjectPendingPayments").decimalValue();
        BigDecimal beforeTotalOutstanding = before.path("totalOutstandingClientAmount").decimalValue();

        assertThat(beforeEmployees).isGreaterThanOrEqualTo(3L);
        assertThat(beforeProjects).isGreaterThanOrEqualTo(1L);
        assertThat(beforeMonths).isGreaterThanOrEqualTo(1L);
        assertThat(beforeRevenue.setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeClientPay.subtract(beforeProjectBudget).subtract(beforeExpenses).setScale(2, RoundingMode.HALF_UP));
        assertThat(beforeMonthlyAvg.setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeClientPay.divide(BigDecimal.valueOf(beforeMonths), 2, RoundingMode.HALF_UP));

        // Create a dedicated client, project with budget, direct client payment, and expense
        MvcResult clientRes = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "companyName": "Delta Systems",
                                  "agreedAmount": 80000,
                                  "email": "delta@systems.example",
                                  "createPortalUser": false
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String clientId = objectMapper.readTree(clientRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Delta Platform Rollout",
                                  "clientId": "%s",
                                  "status": "COMPLETED",
                                  "budget": 20000
                                }
                                """.formatted(clientId)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/clients/" + clientId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "amount": 50000,
                                  "paymentMethod": "BANK_TRANSFER",
                                  "notes": "Initial client pay"
                                }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/clients/" + clientId + "/expenses")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Cloud Infra & Licenses",
                                  "category": "OTHER",
                                  "amount": 5000
                                }
                                """))
                .andExpect(status().isOk());

        MvcResult afterRes = mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode after = objectMapper.readTree(afterRes.getResponse().getContentAsString())
                .path("data").path("metrics");

        long afterMonths = after.path("revenueMonthCount").asLong();
        BigDecimal afterClientPay = after.path("totalClientPay").decimalValue();

        assertThat(after.path("totalProjects").asLong()).isEqualTo(beforeProjects + 1L);
        assertThat(afterClientPay.setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeClientPay.add(new BigDecimal("50000.00")));
        assertThat(after.path("totalProjectBudget").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeProjectBudget.add(new BigDecimal("20000.00")));
        assertThat(after.path("totalExpenses").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeExpenses.add(new BigDecimal("5000.00")));
        // Net totalRevenue delta = +50000 (client pay) - 20000 (project budget) - 5000 (expenses) = +25000
        assertThat(after.path("totalRevenue").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeRevenue.add(new BigDecimal("25000.00")));
        assertThat(after.path("monthlyRevenueAvg").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(afterClientPay.divide(BigDecimal.valueOf(afterMonths), 2, RoundingMode.HALF_UP));
        // Delta Systems: agreed 80000 - paid 50000 = 30000 pending on a COMPLETED project
        assertThat(after.path("clientPendingPayments").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeClientPending.add(new BigDecimal("30000.00")));
        assertThat(after.path("completedProjectPendingPayments").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeCompletedPending.add(new BigDecimal("30000.00")));
        assertThat(after.path("totalOutstandingClientAmount").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeTotalOutstanding.add(new BigDecimal("30000.00")));
    }

    @Test
    void ownerControlledTaskAssignmentPaymentAndEmployeeIsolation() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens manager = login("manager@kygon.com", "Kygon@2026");
        Tokens employeeA = login("employee@kygon.com", "Kygon@2026");

        MvcResult beforeOwnerPayRes = mockMvc.perform(get("/api/v1/tasks/owner/payments")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        BigDecimal beforeOwnerPaid = objectMapper.readTree(beforeOwnerPayRes.getResponse().getContentAsString())
                .path("data").path("totalPaidValue").decimalValue();

        // Owner creates a second employee account with individual login credentials
        MvcResult bobEmpRes = mockMvc.perform(post("/api/v1/employees")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "firstName": "Bob",
                                  "lastName": "Worker",
                                  "email": "bob.worker@kygon.com",
                                  "joiningDate": "2026-12-10",
                                  "createUserAccount": true,
                                  "role": "EMPLOYEE",
                                  "initialPassword": "WorkerPass@2026"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String bobEmpId = objectMapper.readTree(bobEmpRes.getResponse().getContentAsString()).path("data").path("id").asText();
        Tokens bob = login("bob.worker@kygon.com", "WorkerPass@2026");

        // Strict employee isolation checks: cannot access other employees, departments, projects, clients, finance, or docs
        mockMvc.perform(get("/api/v1/employees").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/employees/all").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/employees/" + bobEmpId).header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/employees/me").header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("bob.worker@kygon.com"));
        mockMvc.perform(get("/api/v1/departments").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/projects/99999999-9999-9999-9999-999999999901").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/clients/88888888-8888-8888-8888-888888888801").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/clients/88888888-8888-8888-8888-888888888801/financials").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        MvcResult empUnsharedProjRes = mockMvc.perform(get("/api/v1/projects").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(empUnsharedProjRes.getResponse().getContentAsString()).doesNotContain("99999999-9999-9999-9999-999999999901");
        MvcResult empUnsharedClientsRes = mockMvc.perform(get("/api/v1/clients").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(empUnsharedClientsRes.getResponse().getContentAsString()).doesNotContain("88888888-8888-8888-8888-888888888801");
        mockMvc.perform(get("/api/v1/finance/summary").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/documents").header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());

        // Only Owner can create payable standalone tasks or set task amounts
        mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "projectId": "99999999-9999-9999-9999-999999999901",
                                  "title": "Unauthorized Paid Task",
                                  "taskAmount": 2000,
                                  "assigneeIds": ["%s"]
                                }
                                """.formatted(bobEmpId)))
                .andExpect(status().isForbidden());

        // Owner creates Website Homepage Development task for Bob with Rs 2,000 amount
        MvcResult taskRes = mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Website Homepage Development",
                                  "description": "Develop responsive corporate homepage",
                                  "requirements": "Must match Red and White brand guidelines",
                                  "dueDate": "2027-01-31",
                                  "taskAmount": 2000,
                                  "assigneeIds": ["%s"]
                                }
                                """.formatted(bobEmpId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ASSIGNED"))
                .andExpect(jsonPath("$.data.paymentStatus").value("NOT_SUBMITTED"))
                .andExpect(jsonPath("$.data.taskAmount").value(2000.0))
                .andReturn();
        String taskId = objectMapper.readTree(taskRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // Employee A cannot see Bob's assigned task
        MvcResult empAListRes = mockMvc.perform(get("/api/v1/tasks")
                        .header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode empATasks = objectMapper.readTree(empAListRes.getResponse().getContentAsString()).path("data");
        for (JsonNode item : empATasks) {
            assertThat(item.path("id").asText()).isNotEqualTo(taskId);
        }
        mockMvc.perform(get("/api/v1/tasks/" + taskId).header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());

        // Bob sees his task without confidential project/client fields, uploads work, and submits
        mockMvc.perform(get("/api/v1/tasks").header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(taskId))
                .andExpect(jsonPath("$.data[0].taskAmount").value(2000.0))
                .andExpect(jsonPath("$.data[0].projectName").isEmpty());

        MockMultipartFile workFile = new MockMultipartFile("file", "homepage.zip", "application/zip", "zip-bytes".getBytes());
        mockMvc.perform(multipart("/api/v1/tasks/" + taskId + "/attachments")
                        .file(workFile)
                        .header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/submit")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"submissionNotes\": \"Completed homepage hero and footer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.data.paymentStatus").value("SUBMITTED"));

        // Employees & Managers cannot approve submissions, alter task amounts, or authorize payments
        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/review")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"APPROVE\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/review")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"APPROVE\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/tasks/" + taskId + "/payment-status")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PAID\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/v1/tasks/" + taskId)
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Website Homepage Development\", \"taskAmount\": 9999}"))
                .andExpect(status().isForbidden());

        // Owner transitions: Under Review -> Revision Required -> Bob resubmits -> Approved -> Payment Pending -> Paid
        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/review")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"UNDER_REVIEW\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("UNDER_REVIEW"));

        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/review")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"REVISION_REQUIRED\", \"reviewComment\": \"Please add mobile spacing\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REVISION_REQUIRED"))
                .andExpect(jsonPath("$.data.paymentStatus").value("REVISION_REQUIRED"));

        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/submit")
                        .header("Authorization", "Bearer " + bob.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"submissionNotes\": \"Fixed mobile spacing\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("SUBMITTED"));

        mockMvc.perform(post("/api/v1/tasks/" + taskId + "/review")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"APPROVE\", \"reviewComment\": \"Approved cleanly\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.paymentStatus").value("APPROVED"));

        mockMvc.perform(get("/api/v1/tasks/my-payments").header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalApprovedPayable").value(2000.0))
                .andExpect(jsonPath("$.data.totalPaid").value(0.0))
                .andExpect(jsonPath("$.data.payments[0].status").value("APPROVED"));

        mockMvc.perform(patch("/api/v1/tasks/" + taskId + "/payment-status")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PAYMENT_PENDING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("PAYMENT_PENDING"));

        mockMvc.perform(patch("/api/v1/tasks/" + taskId + "/payment-status")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PAID\", \"paymentMethod\": \"UPI\", \"paymentReference\": \"UTR-2000-BOB\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("PAID"));

        mockMvc.perform(get("/api/v1/tasks/my-payments").header("Authorization", "Bearer " + bob.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalApprovedPayable").value(0.0))
                .andExpect(jsonPath("$.data.totalPaid").value(2000.0))
                .andExpect(jsonPath("$.data.payments[0].status").value("PAID"))
                .andExpect(jsonPath("$.data.payments[0].paymentReference").value("UTR-2000-BOB"));

        MvcResult afterOwnerPayRes = mockMvc.perform(get("/api/v1/tasks/owner/payments")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        BigDecimal afterOwnerPaid = objectMapper.readTree(afterOwnerPayRes.getResponse().getContentAsString())
                .path("data").path("totalPaidValue").decimalValue();
        assertThat(afterOwnerPaid.setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeOwnerPaid.add(new BigDecimal("2000.00")));
    }

    @Test
    void monthlyPaidClientBillingCalculatesMonthlyBalancesAndTotals() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");

        MvcResult monthlyClientRes = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "companyName": "Kygon SaaS Retail",
                                  "clientName": "Karthik",
                                  "clientWork": "Retail Product Owner",
                                  "serviceType": "SaaS",
                                  "billingType": "MONTHLY",
                                  "monthlyAmount": 5000,
                                  "email": "karthik@kygonsaas.example",
                                  "createPortalUser": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.billingType").value("MONTHLY"))
                .andExpect(jsonPath("$.data.monthlyAmount").value(5000.0))
                .andExpect(jsonPath("$.data.remainingBalance").value(5000.0))
                .andReturn();
        String clientId = objectMapper.readTree(monthlyClientRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        String thisMonthDate = java.time.LocalDate.now().toString();
        String prevMonthDate = java.time.LocalDate.now().minusMonths(1).withDayOfMonth(15).toString();

        // Record partial current-month payment (2,000) and verify remaining balance due this month is 3,000
        mockMvc.perform(post("/api/v1/clients/" + clientId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount": 2000, "paymentDate": "%s", "paymentMethod": "UPI", "notes": "Part 1"}
                                """.formatted(thisMonthDate)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/clients/" + clientId + "/financials")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.billingType").value("MONTHLY"))
                .andExpect(jsonPath("$.data.metrics.monthlyAmount").value(5000.0))
                .andExpect(jsonPath("$.data.metrics.amountReceived").value(2000.0))
                .andExpect(jsonPath("$.data.metrics.currentMonthReceived").value(2000.0))
                .andExpect(jsonPath("$.data.metrics.remainingBalance").value(3000.0));

        // Record prior month collection (5,000) + remaining current-month (3,000) + expense (1,200)
        mockMvc.perform(post("/api/v1/clients/" + clientId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount": 5000, "paymentDate": "%s", "paymentMethod": "BANK_TRANSFER", "notes": "Previous month fee"}
                                """.formatted(prevMonthDate)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/clients/" + clientId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount": 3000, "paymentDate": "%s", "paymentMethod": "UPI", "notes": "Current month remainder"}
                                """.formatted(thisMonthDate)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/clients/" + clientId + "/expenses")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title": "Product Cloud Server", "category": "HOSTING", "amount": 1200}
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/clients/" + clientId + "/financials")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.amountReceived").value(10000.0))
                .andExpect(jsonPath("$.data.metrics.currentMonthReceived").value(5000.0))
                .andExpect(jsonPath("$.data.metrics.remainingBalance").value(0.0))
                .andExpect(jsonPath("$.data.metrics.totalProjectCost").value(1200.0))
                .andExpect(jsonPath("$.data.metrics.realizedCashPosition").value(8800.0));

        MvcResult summaryRes = mockMvc.perform(get("/api/v1/finance/summary")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        double mrr = objectMapper.readTree(summaryRes.getResponse().getContentAsString())
                .path("data").path("monthlyRecurringTotal").asDouble();
        assertThat(mrr).isGreaterThanOrEqualTo(5000.0);
    }

    @Test
    void clientVisibilityControlsAndManagerAmountRedaction() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens manager = login("manager@kygon.com", "Kygon@2026");
        Tokens employee = login("employee@kygon.com", "Kygon@2026");

        // 1. Admin creates shared-candidate and hidden clients (visibility defaults to false/false)
        MvcResult alphaRes = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "companyName": "Alpha Visible Corp",
                                  "clientName": "Priya Nair",
                                  "clientWork": "FinTech Platform",
                                  "serviceType": "SaaS",
                                  "agreedAmount": 90000,
                                  "email": "priya@alphavisible.example",
                                  "createPortalUser": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.visibleToManager").value(false))
                .andExpect(jsonPath("$.data.visibleToEmployee").value(false))
                .andReturn();
        String alphaId = objectMapper.readTree(alphaRes.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult hiddenRes = mockMvc.perform(post("/api/v1/clients")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "companyName": "Hidden Vault Corp",
                                  "agreedAmount": 150000,
                                  "email": "vault@hiddenvault.example",
                                  "createPortalUser": false
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String hiddenId = objectMapper.readTree(hiddenRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(post("/api/v1/clients/" + alphaId + "/payments")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 20000, \"paymentMethod\": \"BANK_TRANSFER\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clients/" + alphaId + "/expenses")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"Infra Cost\", \"category\": \"HOSTING\", \"amount\": 5000}"))
                .andExpect(status().isOk());

        // Create client-linked projects and an internal project with payable task
        MvcResult alphaProjRes = mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Alpha Shared Portal",
                                  "clientId": "%s",
                                  "projectManagerId": "77777777-7777-7777-7777-777777777702",
                                  "budget": 45000,
                                  "status": "IN_PROGRESS"
                                }
                                """.formatted(alphaId)))
                .andExpect(status().isOk())
                .andReturn();
        String alphaProjId = objectMapper.readTree(alphaProjRes.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult hiddenProjRes = mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Hidden Vault Portal",
                                  "clientId": "%s",
                                  "projectManagerId": "77777777-7777-7777-7777-777777777702",
                                  "budget": 75000,
                                  "status": "IN_PROGRESS"
                                }
                                """.formatted(hiddenId)))
                .andExpect(status().isOk())
                .andReturn();
        String hiddenProjId = objectMapper.readTree(hiddenProjRes.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult internalProjRes = mockMvc.perform(post("/api/v1/projects")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Internal Platform Core",
                                  "projectManagerId": "77777777-7777-7777-7777-777777777702",
                                  "budget": 30000,
                                  "status": "IN_PROGRESS",
                                  "memberIds": ["77777777-7777-7777-7777-777777777703"]
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String internalProjId = objectMapper.readTree(internalProjRes.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult payableTaskRes = mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "projectId": "%s",
                                  "title": "Internal Engine Task",
                                  "taskAmount": 5000,
                                  "assigneeIds": ["77777777-7777-7777-7777-777777777703"]
                                }
                                """.formatted(internalProjId)))
                .andExpect(status().isOk())
                .andReturn();
        String payableTaskId = objectMapper.readTree(payableTaskRes.getResponse().getContentAsString()).path("data").path("id").asText();

        // 2. When visibility is false/false: Manager & Employee cannot access hidden client or client-linked projects; Manager sees no amounts
        String mgrClientsBefore = mockMvc.perform(get("/api/v1/clients").header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(mgrClientsBefore).doesNotContain(alphaId).doesNotContain(hiddenId);

        mockMvc.perform(get("/api/v1/clients/" + alphaId).header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/projects/" + alphaProjId).header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/finance/expenses").header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());

        MvcResult mgrInternalProjRes = mockMvc.perform(get("/api/v1/projects/" + internalProjId)
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrInternalProj = objectMapper.readTree(mgrInternalProjRes.getResponse().getContentAsString()).path("data").path("project");
        assertThat(mgrInternalProj.path("budget").isNull() || mgrInternalProj.path("budget").isMissingNode()).isTrue();

        MvcResult mgrTaskRes = mockMvc.perform(get("/api/v1/tasks/" + payableTaskId)
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrTask = objectMapper.readTree(mgrTaskRes.getResponse().getContentAsString()).path("data");
        assertThat(mgrTask.path("taskAmount").isNull() || mgrTask.path("taskAmount").isMissingNode()).isTrue();
        assertThat(mgrTask.path("paymentStatus").isNull() || mgrTask.path("paymentStatus").isMissingNode()).isTrue();

        // Only Admin can toggle client visibility
        mockMvc.perform(patch("/api/v1/clients/" + alphaId + "/visibility")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToManager\": true}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/clients/" + alphaId + "/visibility")
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToEmployee\": true}"))
                .andExpect(status().isForbidden());

        // 3. Admin grants visibleToManager=true (visibleToEmployee still false)
        mockMvc.perform(patch("/api/v1/clients/" + alphaId + "/visibility")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToManager\": true, \"visibleToEmployee\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.visibleToManager").value(true))
                .andExpect(jsonPath("$.data.visibleToEmployee").value(false));

        MvcResult mgrAlphaRes = mockMvc.perform(get("/api/v1/clients/" + alphaId)
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrAlpha = objectMapper.readTree(mgrAlphaRes.getResponse().getContentAsString()).path("data");
        assertThat(mgrAlpha.path("companyName").asText()).isEqualTo("Alpha Visible Corp");
        assertThat(mgrAlpha.path("agreedAmount").isNull() || mgrAlpha.path("agreedAmount").isMissingNode()).isTrue();
        assertThat(mgrAlpha.path("amountReceived").isNull() || mgrAlpha.path("amountReceived").isMissingNode()).isTrue();
        assertThat(mgrAlpha.path("remainingBalance").isNull() || mgrAlpha.path("remainingBalance").isMissingNode()).isTrue();
        assertThat(mgrAlpha.path("totalProjectCost").isNull() || mgrAlpha.path("totalProjectCost").isMissingNode()).isTrue();
        assertThat(mgrAlpha.path("expectedProfit").isNull() || mgrAlpha.path("expectedProfit").isMissingNode()).isTrue();
        assertThat(mgrAlpha.path("realizedCashPosition").isNull() || mgrAlpha.path("realizedCashPosition").isMissingNode()).isTrue();

        mockMvc.perform(get("/api/v1/clients/" + alphaId + "/financials").header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());

        MvcResult mgrAlphaProjRes = mockMvc.perform(get("/api/v1/projects/" + alphaProjId)
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrAlphaProj = objectMapper.readTree(mgrAlphaProjRes.getResponse().getContentAsString()).path("data").path("project");
        assertThat(mgrAlphaProj.path("name").asText()).isEqualTo("Alpha Shared Portal");
        assertThat(mgrAlphaProj.path("budget").isNull() || mgrAlphaProj.path("budget").isMissingNode()).isTrue();
        mockMvc.perform(get("/api/v1/projects/" + hiddenProjId).header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isForbidden());

        // Employee still cannot see Alpha yet
        mockMvc.perform(get("/api/v1/clients/" + alphaId).header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/projects/" + alphaProjId).header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());

        // 4. Admin grants visibleToEmployee=true -> Employee sees Alpha client & project (without amounts/budgets/mutations)
        mockMvc.perform(patch("/api/v1/clients/" + alphaId + "/visibility")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibleToManager\": true, \"visibleToEmployee\": true}"))
                .andExpect(status().isOk());

        MvcResult empAlphaRes = mockMvc.perform(get("/api/v1/clients/" + alphaId)
                        .header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode empAlpha = objectMapper.readTree(empAlphaRes.getResponse().getContentAsString()).path("data");
        assertThat(empAlpha.path("companyName").asText()).isEqualTo("Alpha Visible Corp");
        assertThat(empAlpha.path("agreedAmount").isNull() || empAlpha.path("agreedAmount").isMissingNode()).isTrue();
        assertThat(empAlpha.path("amountReceived").isNull() || empAlpha.path("amountReceived").isMissingNode()).isTrue();
        mockMvc.perform(get("/api/v1/clients/" + alphaId + "/financials").header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/clients/" + hiddenId).header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());

        MvcResult empAlphaProjRes = mockMvc.perform(get("/api/v1/projects/" + alphaProjId)
                        .header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode empAlphaProj = objectMapper.readTree(empAlphaProjRes.getResponse().getContentAsString()).path("data").path("project");
        assertThat(empAlphaProj.path("name").asText()).isEqualTo("Alpha Shared Portal");
        assertThat(empAlphaProj.path("budget").isNull() || empAlphaProj.path("budget").isMissingNode()).isTrue();
        mockMvc.perform(get("/api/v1/projects/" + internalProjId).header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/projects/" + hiddenProjId).header("Authorization", "Bearer " + employee.accessToken()))
                .andExpect(status().isForbidden());

        // Employee stays read-only on shared client/project
        mockMvc.perform(put("/api/v1/clients/" + alphaId)
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"companyName\": \"Hacked Name\", \"email\": \"priya@alphavisible.example\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/projects/" + alphaProjId + "/comments")
                        .header("Authorization", "Bearer " + employee.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"Unauthorized comment\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void managerDashboardComputesTotalTasksCompletedAndPersonalTaskEarnings() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens manager = login("manager@kygon.com", "Kygon@2026");

        MvcResult beforeRes = mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode before = objectMapper.readTree(beforeRes.getResponse().getContentAsString())
                .path("data").path("metrics");
        long beforeCompleted = before.path("totalTasksCompleted").asLong();
        long beforeMyCompleted = before.path("myCompletedTasks").asLong();
        BigDecimal beforeEarned = before.path("totalEarned").decimalValue();
        BigDecimal beforePaid = before.path("paidAmount").decimalValue();
        BigDecimal beforePendingPayout = before.path("approvedPayableAmount").decimalValue();

        // Admin assigns two paid tasks directly to Manager (KYG-002 = 77777777-7777-7777-7777-777777777702)
        MvcResult t1Res = mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Architecture Blueprint Delivery",
                                  "dueDate": "2027-02-15",
                                  "taskAmount": 3000,
                                  "assigneeIds": ["77777777-7777-7777-7777-777777777702"]
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String t1Id = objectMapper.readTree(t1Res.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult t2Res = mockMvc.perform(post("/api/v1/tasks")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Release Security Signoff",
                                  "dueDate": "2027-02-20",
                                  "taskAmount": 1500,
                                  "assigneeIds": ["77777777-7777-7777-7777-777777777702"]
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String t2Id = objectMapper.readTree(t2Res.getResponse().getContentAsString()).path("data").path("id").asText();

        // Manager sees own assigned paid tasks on /tasks with their own payment amount
        mockMvc.perform(get("/api/v1/tasks/" + t1Id).header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.task.taskAmount").value(3000.0));

        // Manager submits both tasks; Owner approves both and marks Task 1 as PAID (Task 2 stays pending payout)
        mockMvc.perform(post("/api/v1/tasks/" + t1Id + "/submit")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"submissionNotes\": \"Completed architecture docs\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/tasks/" + t1Id + "/review")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"APPROVE\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/tasks/" + t1Id + "/payment-status")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PAID\", \"paymentMethod\": \"UPI\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/tasks/" + t2Id + "/submit")
                        .header("Authorization", "Bearer " + manager.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"submissionNotes\": \"Completed security signoff\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/tasks/" + t2Id + "/review")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\": \"APPROVE\"}"))
                .andExpect(status().isOk());

        MvcResult afterRes = mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + manager.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode after = objectMapper.readTree(afterRes.getResponse().getContentAsString())
                .path("data").path("metrics");

        assertThat(after.path("totalTasksCompleted").asLong()).isEqualTo(beforeCompleted + 2L);
        assertThat(after.path("myCompletedTasks").asLong()).isEqualTo(beforeMyCompleted + 2L);
        assertThat(after.path("paidAmount").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforePaid.add(new BigDecimal("3000.00")));
        assertThat(after.path("approvedPayableAmount").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforePendingPayout.add(new BigDecimal("1500.00")));
        assertThat(after.path("totalEarned").decimalValue().setScale(2, RoundingMode.HALF_UP))
                .isEqualByComparingTo(beforeEarned.add(new BigDecimal("4500.00")));
    }

    @Test
    void employeeDirectoryDirectPayoutsAddEditSendAndDashboardSync() throws Exception {
        Tokens admin = login("admin@kygon.com", "Kygon@2026");
        Tokens employeeA = login("employee@kygon.com", "Kygon@2026");

        MvcResult createdEmp = mockMvc.perform(post("/api/v1/employees")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "firstName": "Sangeetha",
                                  "lastName": "PayoutMgr",
                                  "email": "payout.mgr@kygon.com",
                                  "joiningDate": "2026-12-22",
                                  "createUserAccount": true,
                                  "role": "MANAGER",
                                  "initialPassword": "Kygon@2026"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paidAmount").value(0.0))
                .andExpect(jsonPath("$.data.pendingPayoutAmount").value(0.0))
                .andReturn();
        String empId = objectMapper.readTree(createdEmp.getResponse().getContentAsString()).path("data").path("id").asText();
        Tokens payoutMgr = login("payout.mgr@kygon.com", "Kygon@2026");

        // Non-admin cannot add or view another employee's payouts
        mockMvc.perform(post("/api/v1/employees/" + empId + "/payouts")
                        .header("Authorization", "Bearer " + payoutMgr.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Self Bonus\",\"amount\":1000}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/employees/" + empId + "/payouts")
                        .header("Authorization", "Bearer " + employeeA.accessToken()))
                .andExpect(status().isForbidden());

        // Admin adds 1 Pending Payout (2,500) + 1 already-Paid payout (1,000)
        MvcResult p1Res = mockMvc.perform(post("/api/v1/employees/" + empId + "/payouts")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Caller Monthly Payout",
                                  "amount": 2500,
                                  "status": "PAYMENT_PENDING",
                                  "notes": "Pending transfer"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PAYMENT_PENDING"))
                .andReturn();
        String p1Id = objectMapper.readTree(p1Res.getResponse().getContentAsString()).path("data").path("id").asText();

        MvcResult p2Res = mockMvc.perform(post("/api/v1/employees/" + empId + "/payouts")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Joining Incentive",
                                  "amount": 1000,
                                  "status": "PAID",
                                  "paymentMethod": "UPI",
                                  "paymentReference": "UPI-001"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PAID"))
                .andReturn();
        String p2Id = objectMapper.readTree(p2Res.getResponse().getContentAsString()).path("data").path("id").asText();

        // Admin edits pending payout amount 2500 -> 3000
        mockMvc.perform(put("/api/v1/employees/" + empId + "/payouts/" + p1Id)
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Caller Monthly Payout Updated",
                                  "amount": 3000,
                                  "status": "PAYMENT_PENDING"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(3000.0));

        // Directory & Manager dashboard immediately reflect Paid=1000, PendingPayout=3000, TotalEarned=4000
        mockMvc.perform(get("/api/v1/employees/" + empId + "/payouts")
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paidAmount").value(1000.0))
                .andExpect(jsonPath("$.data.pendingPayoutAmount").value(3000.0))
                .andExpect(jsonPath("$.data.totalEarned").value(4000.0));

        mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + payoutMgr.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.paidAmount").value(1000.0))
                .andExpect(jsonPath("$.data.metrics.approvedPayableAmount").value(3000.0))
                .andExpect(jsonPath("$.data.metrics.totalEarned").value(4000.0));

        // Admin sends all pending payouts -> Pending becomes 0, Paid becomes 4000 on both Employee Directory & Manager Dashboard
        mockMvc.perform(post("/api/v1/employees/" + empId + "/payouts/send-pending")
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentMethod\": \"BANK_TRANSFER\", \"paymentReference\": \"NEFT-888\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paidAmount").value(4000.0))
                .andExpect(jsonPath("$.data.pendingPayoutAmount").value(0.0));

        mockMvc.perform(get("/api/v1/analytics/dashboard")
                        .header("Authorization", "Bearer " + payoutMgr.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics.paidAmount").value(4000.0))
                .andExpect(jsonPath("$.data.metrics.approvedPayableAmount").value(0.0))
                .andExpect(jsonPath("$.data.metrics.totalEarned").value(4000.0));

        // Delete 1 payout record and confirm clean recalculation
        mockMvc.perform(delete("/api/v1/employees/" + empId + "/payouts/" + p2Id)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/employees/" + empId)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paidAmount").value(3000.0))
                .andExpect(jsonPath("$.data.totalEarned").value(3000.0));
    }
}

