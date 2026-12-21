import { apiClient } from './apiClient';
import type {
  ApiResponse,
  ClientFinancialOverviewRow,
  Expense,
  FinanceSummary,
  Invoice,
  InvoiceDetail,
  Payment,
} from '@/types';

export const financeService = {
  async summary(): Promise<FinanceSummary> {
    const res = await apiClient.get<ApiResponse<FinanceSummary>>('/finance/summary');
    return res.data.data;
  },

  async clientPortfolioSummary(): Promise<ClientFinancialOverviewRow[]> {
    const res = await apiClient.get<ApiResponse<ClientFinancialOverviewRow[]>>('/finance/clients-summary');
    return res.data.data;
  },

  async listInvoices(params?: { status?: string; clientId?: string }): Promise<Invoice[]> {
    const res = await apiClient.get<ApiResponse<Invoice[]>>('/finance/invoices', { params });
    return res.data.data;
  },

  async getInvoice(id: string): Promise<InvoiceDetail> {
    const res = await apiClient.get<ApiResponse<InvoiceDetail>>(`/finance/invoices/${id}`);
    return res.data.data;
  },

  async createInvoice(payload: Record<string, unknown>): Promise<InvoiceDetail> {
    const res = await apiClient.post<ApiResponse<InvoiceDetail>>('/finance/invoices', payload);
    return res.data.data;
  },

  async updateInvoice(id: string, payload: Record<string, unknown>): Promise<InvoiceDetail> {
    const res = await apiClient.put<ApiResponse<InvoiceDetail>>(`/finance/invoices/${id}`, payload);
    return res.data.data;
  },

  async recordPayment(invoiceId: string, payload: Record<string, unknown>): Promise<Payment> {
    const res = await apiClient.post<ApiResponse<Payment>>(`/finance/invoices/${invoiceId}/payments`, payload);
    return res.data.data;
  },

  async listPayments(): Promise<Payment[]> {
    const res = await apiClient.get<ApiResponse<Payment[]>>('/finance/payments');
    return res.data.data;
  },

  async listExpenses(params?: { clientId?: string; projectId?: string; departmentId?: string }): Promise<Expense[]> {
    const res = await apiClient.get<ApiResponse<Expense[]>>('/finance/expenses', { params });
    return res.data.data;
  },

  async createExpense(payload: Record<string, unknown>): Promise<Expense> {
    const res = await apiClient.post<ApiResponse<Expense>>('/finance/expenses', payload);
    return res.data.data;
  },
};

