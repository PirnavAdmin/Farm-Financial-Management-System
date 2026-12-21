using AgriMan.Api.Data;
using AgriMan.Expenses.Api.Data;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;

namespace AgriMan.Unified.Api.Controllers.System;

[ApiController]
[Route("api/[controller]")]
[Produces("application/json")]
public class HealthController : ControllerBase
{
    private readonly ApplicationDbContext _authDb;
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;

    private readonly IWebHostEnvironment _environment;

    public HealthController(
        ApplicationDbContext authDb,
        FarmDbContext farmDb,
        ExpenseDbContext expenseDb,
        SalesDbContext salesDb,
        MachineryDbContext machineryDb,
        IWebHostEnvironment environment)
    {
        _authDb = authDb;
        _farmDb = farmDb;
        _expenseDb = expenseDb;
        _salesDb = salesDb;
        _machineryDb = machineryDb;
        _environment = environment;
    }

    /// <summary>
    /// Check MySQL agriman_db connectivity (migration details restricted to Development or Admin callers).
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> Check(CancellationToken cancellationToken)
    {
        var canConnect = await _machineryDb.Database.CanConnectAsync(cancellationToken);
        if (!canConnect)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                status = "Unhealthy",
                database = "agriman_db",
                engine = "MySQL 8"
            });
        }

        var includeDetails = _environment.IsDevelopment()
            || (User?.Identity?.IsAuthenticated == true &&
                (User.IsInRole("Super Admin") || User.IsInRole("SuperAdmin") || User.IsInRole("Administrator") || User.IsInRole("Admin")));

        if (!includeDetails)
        {
            return Ok(new
            {
                status = "Healthy",
                timestamp = DateTime.UtcNow,
                database = "agriman_db",
                engine = "MySQL 8"
            });
        }

        var authMigrations = await _authDb.Database.GetAppliedMigrationsAsync(cancellationToken);
        var farmMigrations = await _farmDb.Database.GetAppliedMigrationsAsync(cancellationToken);
        var expenseMigrations = await _expenseDb.Database.GetAppliedMigrationsAsync(cancellationToken);
        var salesMigrations = await _salesDb.Database.GetAppliedMigrationsAsync(cancellationToken);
        var machineryMigrations = await _machineryDb.Database.GetAppliedMigrationsAsync(cancellationToken);

        return Ok(new
        {
            status = "Healthy",
            timestamp = DateTime.UtcNow,
            database = "agriman_db",
            engine = "MySQL 8",
            appliedMigrations = new
            {
                auth = authMigrations,
                farms = farmMigrations,
                expenses = expenseMigrations,
                sales = salesMigrations,
                machinery = machineryMigrations
            }
        });
    }
}
