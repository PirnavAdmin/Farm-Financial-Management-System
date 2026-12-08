using FarmManagementApi.DTOs;
using FarmManagementApi.Models;

namespace FarmManagementApi.Services
{
    public interface IBankAccountService
    {
        Task<List<BankAccount>> GetAllAsync(string? search = null, string? accountType = null, string? status = null, string? bankName = null, CancellationToken ct = default, int? page = null, int? pageSize = null);
        Task<BankAccount?> GetByIdAsync(int id, CancellationToken ct = default);
        Task<(BankAccount? Data, int StatusCode, string? Error)> CreateAsync(BankAccountUpsertDto dto, CancellationToken ct = default);
        Task<(BankAccount? Data, int StatusCode, string? Error)> UpdateAsync(int id, BankAccountUpsertDto dto, CancellationToken ct = default);
        Task<(bool Success, int StatusCode, string? Error)> DeleteAsync(int id, CancellationToken ct = default);

        Task<List<PaymentMode>> GetPaymentModesAsync(CancellationToken ct = default, bool activeOnly = true);
        Task<(PaymentMode? Data, int StatusCode, string? Error)> CreatePaymentModeAsync(PaymentModeUpsertDto dto, CancellationToken ct = default);
        Task<(PaymentMode? Data, int StatusCode, string? Error)> UpdatePaymentModeAsync(int id, PaymentModeUpsertDto dto, CancellationToken ct = default);
        Task<(bool Success, int StatusCode, string? Error)> DeletePaymentModeAsync(int id, CancellationToken ct = default);

        Task<List<BankAccountTransaction>> GetTransactionsAsync(int? bankAccountId = null, int? cashAccountId = null, string? accountKind = null, string? accountNumber = null, string? type = null, string? direction = null, DateTime? fromDate = null, DateTime? toDate = null, bool? reconciled = null, string? search = null, CancellationToken ct = default, int? page = null, int? pageSize = null);
        Task<(List<BankAccountTransaction>? Data, int StatusCode, string? Error)> GetTransactionsByAccountIdAsync(int accountId, string? type = null, string? direction = null, DateTime? fromDate = null, DateTime? toDate = null, bool? reconciled = null, CancellationToken ct = default);
        Task<string> ExportTransactionsCsvAsync(int? bankAccountId = null, int? cashAccountId = null, string? accountKind = null, string? accountNumber = null, string? type = null, string? direction = null, DateTime? fromDate = null, DateTime? toDate = null, bool? reconciled = null, string? search = null, CancellationToken ct = default);

        Task<(BankAccountTransaction? Tx, decimal Balance, int StatusCode, string? Error)> RecordMovementAsync(string kind, int accountId, bool isWithdrawal, CreateBankTransactionDto dto, CancellationToken ct = default);
        Task<(BankAccountTransaction? ReversalTx, decimal Balance, int StatusCode, string? Error)> ReverseTransactionAsync(int txId, string? reason = null, CancellationToken ct = default);
        Task<(string TransferRef, decimal FromBalance, decimal ToBalance, BankAccountTransaction? DebitTx, BankAccountTransaction? CreditTx, int StatusCode, string? Error)> RecordTransferAsync(CreateBankTransferDto dto, CancellationToken ct = default);

        Task<(BankAccountTransaction? Tx, int StatusCode, string? Error)> ReconcileTransactionAsync(int txId, bool? reconciled, CancellationToken ct = default);
        Task<(BankReconciliationDto? Data, int StatusCode, string? Error)> SaveReconciliationAsync(int accountId, SaveBankReconciliationDto dto, CancellationToken ct = default);
        Task<(BankReconciliationDto? Data, int StatusCode, string? Error)> UpdateReconciliationAsync(int reconId, SaveBankReconciliationDto dto, CancellationToken ct = default);
        Task<(bool Success, int StatusCode, string? Error)> DeleteReconciliationAsync(int reconId, CancellationToken ct = default);
        Task<List<BankReconciliationDto>> GetReconciliationsAsync(int? accountId = null, CancellationToken ct = default);
        Task<BankAccountSummaryDto> GetSummaryAsync(CancellationToken ct = default);
        Task<string> ExportAccountsCsvAsync(CancellationToken ct = default);
    }
}
