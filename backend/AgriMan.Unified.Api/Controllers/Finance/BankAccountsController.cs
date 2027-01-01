using System.Text;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace FarmManagementApi.Controllers
{
    public class AccountMovementRequest
    {
        public string AccountKind { get; set; } = "Bank"; // Bank | Cash
        public int AccountId { get; set; }
        public decimal Amount { get; set; }
        public DateTime? TransactionDate { get; set; }
        public string? Category { get; set; }
        public string? Mode { get; set; }
        public string? Description { get; set; }
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
        public string? IdempotencyKey { get; set; }
    }

    public class AccountTransferRequest
    {
        public string FromKind { get; set; } = "Bank"; // Bank | Cash
        public int FromAccountId { get; set; }
        public string ToKind { get; set; } = "Bank"; // Bank | Cash
        public int ToAccountId { get; set; }
        public decimal Amount { get; set; }
        public DateTime? TransactionDate { get; set; }
        public string? Description { get; set; }
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
        public string? IdempotencyKey { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Produces("application/json")]
    [Tags("11. Finance, Bank Accounts & Reports (Module 11)")]
    public class BankAccountsController : ControllerBase
    {
        private readonly IBankAccountService _service;

        public BankAccountsController(IBankAccountService service)
        {
            _service = service;
        }

        // =====================================================================
        // A. BANK ACCOUNT CRUD
        // =====================================================================

        [HttpGet]
        [ProducesResponseType(typeof(IEnumerable<BankAccount>), StatusCodes.Status200OK)]
        public async Task<ActionResult<IEnumerable<BankAccount>>> GetBankAccounts(
            [FromQuery] string? search,
            [FromQuery] string? accountType,
            [FromQuery] string? status,
            [FromQuery] string? bankName,
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null,
            CancellationToken ct = default)
        {
            var list = await _service.GetAllAsync(search, accountType, status, bankName, ct, page, pageSize);
            return Ok(list);
        }

        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(BankAccount), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<BankAccount>> GetBankAccount(int id, CancellationToken ct)
        {
            var account = await _service.GetByIdAsync(id, ct);
            if (account == null)
                return NotFound(new { message = $"Bank account with ID {id} was not found." });
            return Ok(account);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost]
        [ProducesResponseType(typeof(BankAccount), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<ActionResult<BankAccount>> CreateBankAccount([FromBody] BankAccountUpsertDto dto, CancellationToken ct)
        {
            var (data, statusCode, error) = await _service.CreateAsync(dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return CreatedAtAction(nameof(GetBankAccount), new { id = data!.Id }, data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:int}")]
        [ProducesResponseType(typeof(BankAccount), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> UpdateBankAccount(int id, [FromBody] BankAccountUpsertDto dto, CancellationToken ct)
        {
            var (data, statusCode, error) = await _service.UpdateAsync(id, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:int}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> DeleteBankAccount(int id, CancellationToken ct)
        {
            var (success, statusCode, error) = await _service.DeleteAsync(id, ct);
            if (!success)
                return StatusCode(statusCode, new { message = error });
            return NoContent();
        }

        // =====================================================================
        // B & C. PAYMENT MODES, TRANSACTIONS, DEPOSITS, WITHDRAWALS & TRANSFERS
        // =====================================================================

        [HttpGet("payment-modes")]
        [ProducesResponseType(typeof(IEnumerable<PaymentMode>), StatusCodes.Status200OK)]
        public async Task<ActionResult<IEnumerable<PaymentMode>>> GetPaymentModes([FromQuery] bool activeOnly = true, CancellationToken ct = default)
        {
            var modes = await _service.GetPaymentModesAsync(ct, activeOnly);
            return Ok(modes);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("payment-modes")]
        [ProducesResponseType(typeof(PaymentMode), StatusCodes.Status201Created)]
        public async Task<ActionResult<PaymentMode>> CreatePaymentMode([FromBody] PaymentModeUpsertDto dto, CancellationToken ct = default)
        {
            var (data, statusCode, error) = await _service.CreatePaymentModeAsync(dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return StatusCode(StatusCodes.Status201Created, data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("payment-modes/{id:int}")]
        [ProducesResponseType(typeof(PaymentMode), StatusCodes.Status200OK)]
        public async Task<ActionResult<PaymentMode>> UpdatePaymentMode(int id, [FromBody] PaymentModeUpsertDto dto, CancellationToken ct = default)
        {
            var (data, statusCode, error) = await _service.UpdatePaymentModeAsync(id, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("payment-modes/{id:int}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        public async Task<IActionResult> DeletePaymentMode(int id, CancellationToken ct = default)
        {
            var (success, statusCode, error) = await _service.DeletePaymentModeAsync(id, ct);
            if (!success)
                return StatusCode(statusCode, new { message = error });
            return NoContent();
        }

        [HttpGet("transactions")]
        [ProducesResponseType(typeof(IEnumerable<BankAccountTransaction>), StatusCodes.Status200OK)]
        public async Task<ActionResult<IEnumerable<BankAccountTransaction>>> GetTransactions(
            [FromQuery] int? bankAccountId,
            [FromQuery] int? cashAccountId,
            [FromQuery] string? accountKind,
            [FromQuery] string? accountNumber,
            [FromQuery] string? type,
            [FromQuery] string? direction,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] bool? reconciled,
            [FromQuery] string? search,
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null,
            CancellationToken ct = default)
        {
            var txns = await _service.GetTransactionsAsync(bankAccountId, cashAccountId, accountKind, accountNumber, type, direction, fromDate, toDate, reconciled, search, ct, page, pageSize);
            return Ok(txns);
        }

        [HttpGet("transactions/export/csv")]
        [Produces("text/csv")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        public async Task<IActionResult> ExportTransactionsCsv(
            [FromQuery] int? bankAccountId,
            [FromQuery] int? cashAccountId,
            [FromQuery] string? accountKind,
            [FromQuery] string? accountNumber,
            [FromQuery] string? type,
            [FromQuery] string? direction,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] bool? reconciled,
            [FromQuery] string? search,
            CancellationToken ct = default)
        {
            var csv = await _service.ExportTransactionsCsvAsync(bankAccountId, cashAccountId, accountKind, accountNumber, type, direction, fromDate, toDate, reconciled, search, ct);
            var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv)).ToArray();
            return File(bytes, "text/csv", $"bank_transactions_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv");
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpPost("transactions/{txId:int}/reverse")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        public async Task<IActionResult> ReverseTransaction(
            int txId,
            [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ReverseBankTransactionDto? dto = null,
            CancellationToken ct = default)
        {
            var (tx, balance, statusCode, error) = await _service.ReverseTransactionAsync(txId, dto?.Reason, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(new { message = "Transaction reversed successfully.", balance, transaction = tx });
        }

        [HttpGet("{id:int}/transactions")]
        [ProducesResponseType(typeof(IEnumerable<BankAccountTransaction>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<IEnumerable<BankAccountTransaction>>> GetTransactionsByAccountId(
            int id,
            [FromQuery] string? type,
            [FromQuery] string? direction,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] bool? reconciled,
            CancellationToken ct)
        {
            var (data, statusCode, error) = await _service.GetTransactionsByAccountIdAsync(id, type, direction, fromDate, toDate, reconciled, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("deposit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Deposit([FromBody] AccountMovementRequest req, CancellationToken ct)
        {
            var dto = new CreateBankTransactionDto
            {
                TransactionDate = req.TransactionDate,
                Amount = req.Amount,
                Category = req.Category,
                Mode = req.Mode,
                Description = req.Description,
                ReferenceNo = req.ReferenceNo,
                Remarks = req.Remarks,
                IdempotencyKey = req.IdempotencyKey
            };

            var (tx, balance, statusCode, error) = await _service.RecordMovementAsync(req.AccountKind, req.AccountId, isWithdrawal: false, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });

            return Ok(new { message = "Transaction recorded successfully.", balance, transaction = tx });
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("{id:int}/deposit")]
        [ProducesResponseType(typeof(BankAccountTransaction), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<ActionResult<BankAccountTransaction>> DepositByAccountId(int id, [FromBody] CreateBankTransactionDto dto, CancellationToken ct)
        {
            var (tx, _, statusCode, error) = await _service.RecordMovementAsync("Bank", id, isWithdrawal: false, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return StatusCode(StatusCodes.Status201Created, tx);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("withdraw")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Withdraw([FromBody] AccountMovementRequest req, CancellationToken ct)
        {
            var dto = new CreateBankTransactionDto
            {
                TransactionDate = req.TransactionDate,
                Amount = req.Amount,
                Category = req.Category,
                Mode = req.Mode,
                Description = req.Description,
                ReferenceNo = req.ReferenceNo,
                Remarks = req.Remarks,
                IdempotencyKey = req.IdempotencyKey
            };

            var (tx, balance, statusCode, error) = await _service.RecordMovementAsync(req.AccountKind, req.AccountId, isWithdrawal: true, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });

            return Ok(new { message = "Transaction recorded successfully.", balance, transaction = tx });
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("{id:int}/withdraw")]
        [ProducesResponseType(typeof(BankAccountTransaction), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<ActionResult<BankAccountTransaction>> WithdrawByAccountId(int id, [FromBody] CreateBankTransactionDto dto, CancellationToken ct)
        {
            var (tx, _, statusCode, error) = await _service.RecordMovementAsync("Bank", id, isWithdrawal: true, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return StatusCode(StatusCodes.Status201Created, tx);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("transfer")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Transfer([FromBody] AccountTransferRequest req, CancellationToken ct)
        {
            var dto = new CreateBankTransferDto
            {
                FromKind = req.FromKind,
                FromAccountId = req.FromAccountId,
                ToKind = req.ToKind,
                ToAccountId = req.ToAccountId,
                TransactionDate = req.TransactionDate,
                Amount = req.Amount,
                Description = req.Description,
                ReferenceNo = req.ReferenceNo,
                Remarks = req.Remarks,
                IdempotencyKey = req.IdempotencyKey
            };

            var (transferRef, fromBal, toBal, debitTx, creditTx, statusCode, error) = await _service.RecordTransferAsync(dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });

            return Ok(new
            {
                message = "Transfer completed successfully.",
                transferRef,
                fromAccountNewBalance = fromBal,
                toAccountNewBalance = toBal,
                debitTransaction = debitTx,
                creditTransaction = creditTx
            });
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("transfers")]
        [ProducesResponseType(StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> CreateTransfer([FromBody] CreateBankTransferDto dto, CancellationToken ct)
        {
            var (transferRef, fromBal, toBal, debitTx, creditTx, statusCode, error) = await _service.RecordTransferAsync(dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });

            return StatusCode(StatusCodes.Status201Created, new
            {
                message = "Transfer completed successfully.",
                referenceNo = debitTx?.ReferenceNo ?? transferRef,
                transferRef,
                amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero),
                fromAccountNewBalance = fromBal,
                toAccountNewBalance = toBal,
                debitTransaction = debitTx,
                creditTransaction = creditTx
            });
        }

        // =====================================================================
        // D. BANK RECONCILIATION
        // =====================================================================

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPatch("transactions/{txId:int}/reconcile")]
        [ProducesResponseType(typeof(BankAccountTransaction), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> ToggleReconcile(
            int txId,
            [FromQuery] bool? reconciled,
            [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ReconcileTransactionDto? dto = null,
            CancellationToken ct = default)
        {
            var desired = reconciled ?? dto?.Reconciled;
            var (tx, statusCode, error) = await _service.ReconcileTransactionAsync(txId, desired, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(tx);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("{id:int}/reconcile")]
        [ProducesResponseType(typeof(BankReconciliationDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<BankReconciliationDto>> SaveReconciliation(int id, [FromBody] SaveBankReconciliationDto dto, CancellationToken ct)
        {
            var (data, statusCode, error) = await _service.SaveReconciliationAsync(id, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return StatusCode(StatusCodes.Status201Created, data);
        }

        [HttpGet("reconciliations")]
        [ProducesResponseType(typeof(List<BankReconciliationDto>), StatusCodes.Status200OK)]
        public async Task<ActionResult<List<BankReconciliationDto>>> GetReconciliations([FromQuery] int? accountId, CancellationToken ct)
        {
            var list = await _service.GetReconciliationsAsync(accountId, ct);
            return Ok(list);
        }

        [HttpGet("{id:int}/reconciliations")]
        [ProducesResponseType(typeof(List<BankReconciliationDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<List<BankReconciliationDto>>> GetReconciliationsByAccount(int id, CancellationToken ct)
        {
            var account = await _service.GetByIdAsync(id, ct);
            if (account == null)
                return NotFound(new { message = $"Bank account with ID {id} was not found." });

            var list = await _service.GetReconciliationsAsync(id, ct);
            return Ok(list);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("reconciliations/{reconId:int}")]
        [ProducesResponseType(typeof(BankReconciliationDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<BankReconciliationDto>> UpdateReconciliation(int reconId, [FromBody] SaveBankReconciliationDto dto, CancellationToken ct = default)
        {
            var (data, statusCode, error) = await _service.UpdateReconciliationAsync(reconId, dto, ct);
            if (error != null)
                return StatusCode(statusCode, new { message = error });
            return Ok(data);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("reconciliations/{reconId:int}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteReconciliation(int reconId, CancellationToken ct = default)
        {
            var (success, statusCode, error) = await _service.DeleteReconciliationAsync(reconId, ct);
            if (!success)
                return StatusCode(statusCode, new { message = error });
            return NoContent();
        }

        // =====================================================================
        // E. ACCOUNT SUMMARY & CSV EXPORT
        // =====================================================================

        [HttpGet("summary")]
        [ProducesResponseType(typeof(BankAccountSummaryDto), StatusCodes.Status200OK)]
        public async Task<ActionResult<BankAccountSummaryDto>> GetSummary(CancellationToken ct)
        {
            var summary = await _service.GetSummaryAsync(ct);
            return Ok(summary);
        }

        [HttpGet("export/csv")]
        [Produces("text/csv")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        public async Task<IActionResult> ExportCsv(CancellationToken ct)
        {
            var csv = await _service.ExportAccountsCsvAsync(ct);
            return File(Encoding.UTF8.GetBytes(csv), "text/csv", $"bank_accounts_{DateTime.UtcNow:yyyyMMdd}.csv");
        }
    }
}
