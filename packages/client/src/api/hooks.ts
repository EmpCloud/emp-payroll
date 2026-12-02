import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPut, apiDelete } from "./client";

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export function useLogin() {
  return useMutation({
    mutationFn: (data: { email: string; password: string }) => apiPost<any>("/auth/login", data),
  });
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------
export function useEmployees(params?: Record<string, any>) {
  return useQuery({
    queryKey: ["employees", params],
    queryFn: () => apiGet<any>("/employees", params),
  });
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ["employee", id],
    queryFn: () => apiGet<any>(`/employees/${id}`),
    enabled: !!id,
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiPost<any>("/employees", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useUpdateEmployee(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiPut<any>(`/employees/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["employee", id] });
    },
  });
}

// ---------------------------------------------------------------------------
// Salary Structures
// ---------------------------------------------------------------------------
export function useSalaryStructures() {
  return useQuery({
    queryKey: ["salary-structures"],
    queryFn: () => apiGet<any>("/salary-structures"),
  });
}

export function useEmployeeSalary(empId: string) {
  return useQuery({
    queryKey: ["employee-salary", empId],
    queryFn: () => apiGet<any>(`/salary-structures/employee/${empId}`),
    enabled: !!empId,
  });
}

export function useBulkAssignSalary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      structureId: string;
      effectiveFrom: string;
      assignments: { employeeId: string; ctc: number }[];
    }) => apiPost<any>("/salary-structures/bulk-assign", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["employee-salary"] });
    },
  });
}

// ---------------------------------------------------------------------------
// Payroll Runs
// ---------------------------------------------------------------------------
export function usePayrollRuns() {
  return useQuery({
    queryKey: ["payroll-runs"],
    queryFn: () => apiGet<any>("/payroll"),
  });
}

export function usePayrollRun(id: string) {
  return useQuery({
    queryKey: ["payroll-run", id],
    queryFn: () => apiGet<any>(`/payroll/${id}`),
    enabled: !!id,
  });
}

export function useCreatePayrollRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiPost<any>("/payroll", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll-runs"] }),
  });
}

export function useComputePayroll(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["compute-payroll", id],
    mutationFn: () => apiPost<any>(`/payroll/${id}/compute`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll-runs"] });
      qc.invalidateQueries({ queryKey: ["payroll-run", id] });
      // Match the key used by `useRunPayslips` ("run-payslips") so the
      // freshly-generated payslips show up immediately after Compute
      // instead of forcing the user to refresh. The DataTable was
      // rendering "Payroll not yet computed" because nothing
      // invalidated this key.
      qc.invalidateQueries({ queryKey: ["run-payslips", id] });
    },
  });
}

export function useApprovePayroll(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<any>(`/payroll/${id}/approve`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll-runs"] });
      qc.invalidateQueries({ queryKey: ["payroll-run", id] });
      qc.invalidateQueries({ queryKey: ["run-payslips", id] });
    },
  });
}

export function usePayPayroll(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<any>(`/payroll/${id}/pay`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll-runs"] });
      qc.invalidateQueries({ queryKey: ["payroll-run", id] });
      qc.invalidateQueries({ queryKey: ["run-payslips", id] });
    },
  });
}

// Re-run an existing payroll. Wipes payslips, resets totals, flips back
// to draft for any status (including paid). The detail page invalidates
// the per-run query so the freshly-zeroed totals render immediately.
export function useRerunPayroll(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<any>(`/payroll/${id}/rerun`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll-runs"] });
      qc.invalidateQueries({ queryKey: ["payroll-run", id] });
      qc.invalidateQueries({ queryKey: ["run-payslips", id] });
    },
  });
}

// Hard-delete a payroll run + its payslips. Returns the deleted row's
// identifying fields so the toast can show what was removed. Refreshes
// only the runs list -- the detail page is unmounting / navigating away.
export function useDeletePayroll(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete<any>(`/payroll/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll-runs"] });
      qc.removeQueries({ queryKey: ["payroll-run", id] });
      qc.removeQueries({ queryKey: ["run-payslips", id] });
    },
  });
}

// ---------------------------------------------------------------------------
// Payslips
// ---------------------------------------------------------------------------
export function usePayslips(params?: Record<string, any>) {
  return useQuery({
    queryKey: ["payslips", params],
    queryFn: () => apiGet<any>("/payslips", params),
  });
}

export function usePayslip(id: string) {
  return useQuery({
    queryKey: ["payslip", id],
    queryFn: () => apiGet<any>(`/payslips/${id}`),
    enabled: !!id,
  });
}

export function useRunPayslips(runId: string) {
  return useQuery({
    queryKey: ["run-payslips", runId],
    queryFn: () => apiGet<any>(`/payroll/${runId}/payslips`),
    enabled: !!runId,
  });
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------
export function useAttendanceBulk(month: number, year: number) {
  return useQuery({
    queryKey: ["attendance-bulk", month, year],
    queryFn: () => apiGet<any>("/attendance/summary/bulk", { month, year }),
    enabled: !!month && !!year,
  });
}

// ---------------------------------------------------------------------------
// Organization
// ---------------------------------------------------------------------------
export function useOrganization(id: string) {
  return useQuery({
    queryKey: ["organization", id],
    queryFn: () => apiGet<any>(`/organizations/${id}`),
    enabled: !!id,
  });
}

export function useOrgSettings(id: string) {
  return useQuery({
    queryKey: ["org-settings", id],
    queryFn: () => apiGet<any>(`/organizations/${id}/settings`),
    enabled: !!id,
  });
}

// ---------------------------------------------------------------------------
// Departments (#48)
// ---------------------------------------------------------------------------
export function useDepartments() {
  return useQuery({
    queryKey: ["departments"],
    queryFn: () => apiGet<any>("/departments"),
  });
}

// ---------------------------------------------------------------------------
// Locations (read-only proxy over EmpCloud organization_locations)
// ---------------------------------------------------------------------------
export function useLocations() {
  return useQuery({
    queryKey: ["locations"],
    queryFn: () => apiGet<any>("/locations"),
  });
}

export function useCreateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string }) => apiPost<any>("/departments", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useDeleteDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete<any>(`/departments/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["departments"] }),
  });
}

// ---------------------------------------------------------------------------
// Self-Service
// ---------------------------------------------------------------------------
export function useSelfDashboard() {
  return useQuery({
    queryKey: ["self-dashboard"],
    queryFn: () => apiGet<any>("/self-service/dashboard"),
  });
}

export function useMyPayslips() {
  return useQuery({
    queryKey: ["my-payslips"],
    queryFn: () => apiGet<any>("/self-service/payslips"),
  });
}

export function useMySalary() {
  return useQuery({
    queryKey: ["my-salary"],
    queryFn: () => apiGet<any>("/self-service/salary"),
  });
}

export function useMyTaxComputation() {
  return useQuery({
    queryKey: ["my-tax"],
    queryFn: () => apiGet<any>("/self-service/tax/computation"),
  });
}

// ---------------------------------------------------------------------------
// Admin Tax Calculator (what-if projections)
// ---------------------------------------------------------------------------
export function useTaxCalculatorPrefill(empId: string) {
  return useQuery({
    queryKey: ["tax-calculator-prefill", empId],
    queryFn: () => apiGet<any>(`/tax/calculator/${empId}/prefill`),
    enabled: !!empId,
  });
}

export function useSimulateTax() {
  return useMutation({
    mutationFn: (payload: {
      employeeId: string;
      regime: "new" | "old";
      annualGross: number;
      basicAnnual: number;
      hraAnnual: number;
      rentPaidAnnual: number;
      isMetroCity: boolean;
      declarations: { section: string; amount: number }[];
      employeePfAnnual: number;
      panNumber?: string | null;
      priorEmployerGross?: number;
      priorEmployerTds?: number;
    }) => apiPost<any>("/tax/calculator/simulate", payload),
  });
}

// Save Form-12B / prior-employer TDS onto the employee profile. Persists
// to tax_info.priorEmployerTds[fy] so future payroll runs net it out.
export function useSavePriorEmployerTds(empId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      financialYear: string;
      grossPaid: number;
      tdsDeducted: number;
      exemptionsClaimed?: number;
      deductionsClaimed?: number;
      source?: string;
    }) => apiPut<any>(`/tax/prior-employer-tds/${empId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tax-calculator-prefill", empId] });
      qc.invalidateQueries({ queryKey: ["employee", empId] });
    },
  });
}

export function useMyProfile() {
  return useQuery({
    queryKey: ["my-profile"],
    queryFn: () => apiGet<any>("/self-service/profile"),
  });
}
