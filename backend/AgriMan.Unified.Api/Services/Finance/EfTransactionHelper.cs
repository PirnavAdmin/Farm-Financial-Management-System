using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// Executes multi-step EF Core database transactions inside the configured execution strategy,
    /// which is required when EnableRetryOnFailure is active on MySQL DbContexts.
    /// Also provides atomic duplicate-key and optimistic-concurrency retry helpers.
    /// </summary>
    public static class EfTransactionHelper
    {
        public static bool IsDuplicateKeyException(DbUpdateException ex)
        {
            var msg = ex.InnerException?.Message ?? ex.Message;
            return msg.Contains("Duplicate entry", StringComparison.OrdinalIgnoreCase)
                || msg.Contains("UNIQUE constraint", StringComparison.OrdinalIgnoreCase)
                || msg.Contains("duplicate key", StringComparison.OrdinalIgnoreCase)
                || msg.Contains("1062", StringComparison.OrdinalIgnoreCase);
        }

        public static bool IsTransientConcurrencyOrUniqueError(Exception ex)
            => ex is DbUpdateConcurrencyException
               || (ex is DbUpdateException dbEx && IsDuplicateKeyException(dbEx));

        public static Task<IActionResult> ExecuteAsync(
            DbContext context,
            Func<Task<(bool Commit, IActionResult Result)>> operation)
            => ExecuteCoreAsync(context, operation);

        public static Task<ActionResult> ExecuteActionResultAsync(
            DbContext context,
            Func<Task<(bool Commit, ActionResult Result)>> operation)
            => ExecuteCoreAsync(context, operation);

        public static Task<ActionResult<T>> ExecuteAsync<T>(
            DbContext context,
            Func<Task<(bool Commit, ActionResult<T> Result)>> operation)
            => ExecuteCoreAsync(context, operation);

        public static Task<TResult> ExecuteAsync<TResult>(
            DbContext context,
            Func<Task<(bool Commit, TResult Result)>> operation)
            => ExecuteCoreAsync(context, operation);

        public static async Task ExecuteInTransactionAsync(
            DbContext context,
            Func<Task> operation)
        {
            await ExecuteCoreAsync(context, async () =>
            {
                await operation();
                return (true, true);
            });
        }

        public static Task<TResult> ExecuteInTransactionAsync<TResult>(
            DbContext context,
            Func<Task<TResult>> operation)
            => ExecuteCoreAsync(context, async () => (true, await operation()));

        /// <summary>
        /// Generic transactional retry helper for service-layer methods (e.g., returning ServiceResult&lt;T&gt;)
        /// that retries on DbUpdateConcurrencyException or duplicate-key DbUpdateException.
        /// </summary>
        public static async Task<TResult> ExecuteWithRetryAsync<TResult>(
            DbContext context,
            Func<int, Task<(bool Commit, TResult Result)>> operation,
            Func<string, TResult> onConflictExhausted,
            int maxAttempts = 5)
        {
            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    return await ExecuteCoreAsync(context, () => operation(attempt));
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex) && attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateConcurrencyException)
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted("The record was modified concurrently. Please retry.");
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted("A concurrent duplicate key conflict occurred. Please retry.");
                }
            }

            return onConflictExhausted("Unable to complete operation due to a concurrent conflict. Please retry.");
        }

        /// <summary>
        /// Executes a transactional operation with automatic retries on DbUpdateConcurrencyException
        /// or duplicate-key DbUpdateException (e.g., concurrent voucher/sequence generation).
        /// </summary>
        public static async Task<IActionResult> ExecuteWithRetryAsync(
            DbContext context,
            Func<int, Task<(bool Commit, IActionResult Result)>> operation,
            int maxAttempts = 5,
            Func<IActionResult>? onConflictExhausted = null)
        {
            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    return await ExecuteCoreAsync(context, () => operation(attempt));
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex) && attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateConcurrencyException)
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted?.Invoke()
                        ?? new ConflictObjectResult(new { message = "The record was modified concurrently. Please retry." });
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted?.Invoke()
                        ?? new ConflictObjectResult(new { message = "A concurrent duplicate key conflict occurred. Please retry." });
                }
            }

            return onConflictExhausted?.Invoke()
                ?? new ConflictObjectResult(new { message = "Unable to complete operation due to a concurrent conflict. Please retry." });
        }

        public static async Task<ActionResult<T>> ExecuteWithRetryAsync<T>(
            DbContext context,
            Func<int, Task<(bool Commit, ActionResult<T> Result)>> operation,
            int maxAttempts = 5,
            Func<ActionResult<T>>? onConflictExhausted = null)
        {
            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    return await ExecuteCoreAsync(context, () => operation(attempt));
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex) && attempt < maxAttempts)
                {
                    context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15);
                }
                catch (DbUpdateConcurrencyException)
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted?.Invoke()
                        ?? new ConflictObjectResult(new { message = "The record was modified concurrently. Please retry." });
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
                {
                    context.ChangeTracker.Clear();
                    return onConflictExhausted?.Invoke()
                        ?? new ConflictObjectResult(new { message = "A concurrent duplicate key conflict occurred. Please retry." });
                }
            }

            return onConflictExhausted?.Invoke()
                ?? new ConflictObjectResult(new { message = "Unable to complete operation due to a concurrent conflict. Please retry." });
        }

        private static async Task<TResult> ExecuteCoreAsync<TResult>(
            DbContext context,
            Func<Task<(bool Commit, TResult Result)>> operation)
        {
            if (!context.Database.IsRelational())
            {
                var (_, result) = await operation();
                return result;
            }

            var strategy = context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                context.ChangeTracker.Clear();
                await using var dbTx = await context.Database.BeginTransactionAsync();
                try
                {
                    var (commit, result) = await operation();
                    if (commit)
                        await dbTx.CommitAsync();
                    else
                        await dbTx.RollbackAsync();

                    return result;
                }
                catch
                {
                    try { await dbTx.RollbackAsync(); } catch { /* preserve original exception */ }
                    throw;
                }
            });
        }
    }
}
