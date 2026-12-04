using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// Executes multi-step EF Core database transactions inside the configured execution strategy,
    /// which is required when EnableRetryOnFailure is active on MySQL DbContexts.
    /// </summary>
    public static class EfTransactionHelper
    {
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
                    await dbTx.RollbackAsync();
                    throw;
                }
            });
        }
    }
}
