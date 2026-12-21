using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Controllers
{
    [ApiController]
    [Authorize(Policy = "SettingsCompanyRead")]
    [Route("api/company")]
    [Route("api/v1/company")]
    [Produces("application/json")]
    public class CompanyController : ControllerBase
    {
        private static readonly SemaphoreSlim _updateLock = new(1, 1);
        private readonly ApplicationDbContext _context;
        private readonly IAuditService _auditService;

        public CompanyController(ApplicationDbContext context, IAuditService auditService)
        {
            _context = context;
            _auditService = auditService;
        }

        /// <summary>
        /// Get organization profile and company settings (tenant-scoped via Companies table when TenantId is present)
        /// </summary>
        [HttpGet]
        [ProducesResponseType(typeof(CompanySettingResponseDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetSettings()
        {
            var tenantId = User?.FindFirst("TenantId")?.Value ?? User?.FindFirst("tenant_id")?.Value;
            if (!string.IsNullOrWhiteSpace(tenantId))
            {
                var company = await _context.Companies.AsNoTracking()
                    .FirstOrDefaultAsync(c => c.Code == tenantId.Trim());
                if (company != null)
                {
                    return Ok(new CompanySettingResponseDto
                    {
                        Id = company.Id,
                        CompanyName = company.Name,
                        BusinessType = company.Type,
                        Email = company.Email,
                        Phone = company.Phone,
                        Address = company.Address,
                        Village = company.Village,
                        City = company.District,
                        State = company.State,
                        Country = company.Country,
                        PostalCode = company.PinCode,
                        TaxNumber = company.TaxNumber,
                        FinancialYear = company.FinancialYear,
                        Currency = company.Currency,
                        Timezone = company.Timezone,
                        Website = company.LogoUrl,
                        UpdatedAt = company.UpdatedAt ?? company.CreatedAt
                    });
                }
            }

            var settings = await _context.CompanySettings
                .AsNoTracking()
                .OrderBy(c => c.Id)
                .FirstOrDefaultAsync();

            return Ok(MapResponse(settings ?? CreateDefaultSettingsTemplate()));
        }

        /// <summary>
        /// Update organization profile and company settings
        /// </summary>
        [HttpPut]
        [Authorize(Policy = "SettingsCompanyWrite")]
        [ProducesResponseType(typeof(CompanySettingResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> UpdateSettings([FromBody] UpdateCompanySettingDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var tenantId = User?.FindFirst("TenantId")?.Value ?? User?.FindFirst("tenant_id")?.Value;
            if (!string.IsNullOrWhiteSpace(tenantId))
            {
                var company = await _context.Companies.FirstOrDefaultAsync(c => c.Code == tenantId.Trim());
                if (company != null)
                {
                    company.Name = dto.CompanyName.Trim();
                    if (dto.BusinessType != null) company.Type = string.IsNullOrWhiteSpace(dto.BusinessType) ? "Organization" : dto.BusinessType.Trim();
                    if (dto.Email != null) company.Email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim();
                    if (dto.Phone != null) company.Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim();
                    if (dto.Address != null) company.Address = string.IsNullOrWhiteSpace(dto.Address) ? null : dto.Address.Trim();
                    if (dto.Village != null) company.Village = string.IsNullOrWhiteSpace(dto.Village) ? null : dto.Village.Trim();
                    if (dto.City != null) company.District = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim();
                    if (dto.State != null) company.State = string.IsNullOrWhiteSpace(dto.State) ? null : dto.State.Trim();
                    if (dto.Country != null) company.Country = string.IsNullOrWhiteSpace(dto.Country) ? null : dto.Country.Trim();
                    if (dto.PostalCode != null) company.PinCode = string.IsNullOrWhiteSpace(dto.PostalCode) ? null : dto.PostalCode.Trim();
                    if (dto.TaxNumber != null) company.TaxNumber = string.IsNullOrWhiteSpace(dto.TaxNumber) ? null : dto.TaxNumber.Trim();
                    if (!string.IsNullOrWhiteSpace(dto.FinancialYear)) company.FinancialYear = dto.FinancialYear.Trim();
                    if (!string.IsNullOrWhiteSpace(dto.Currency)) company.Currency = dto.Currency.Trim();
                    if (!string.IsNullOrWhiteSpace(dto.Timezone)) company.Timezone = dto.Timezone.Trim();
                    company.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    var tenantIp = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
                    var (tenantActorId, tenantActorName) = _auditService.GetActorFromPrincipal(User);
                    await _auditService.LogActionAsync(tenantActorId, tenantActorName, "UPDATE", "Company", company.Id.ToString(), $"Updated tenant company settings for '{company.Name}'.", tenantIp);

                    return Ok(new CompanySettingResponseDto
                    {
                        Id = company.Id,
                        CompanyName = company.Name,
                        BusinessType = company.Type,
                        Email = company.Email,
                        Phone = company.Phone,
                        Address = company.Address,
                        Village = company.Village,
                        City = company.District,
                        State = company.State,
                        Country = company.Country,
                        PostalCode = company.PinCode,
                        TaxNumber = company.TaxNumber,
                        FinancialYear = company.FinancialYear,
                        Currency = company.Currency,
                        Timezone = company.Timezone,
                        Website = company.LogoUrl,
                        UpdatedAt = company.UpdatedAt.Value
                    });
                }
            }

            CompanySetting settings;
            await _updateLock.WaitAsync();
            try
            {
                try
                {
                    settings = await UpsertSingletonSettingsAsync(dto);
                }
                catch (DbUpdateException)
                {
                    // Another instance may have inserted the singleton row simultaneously; detach and update it.
                    _context.ChangeTracker.Clear();
                    settings = await UpsertSingletonSettingsAsync(dto);
                }
            }
            finally
            {
                _updateLock.Release();
            }

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "Company", settings.Id.ToString(), $"Updated company settings for '{settings.CompanyName}'.", ip);

            return Ok(MapResponse(settings));
        }

        private Task<CompanySetting> UpsertSingletonSettingsAsync(UpdateCompanySettingDto dto)
        {
            return SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var settings = await _context.CompanySettings
                    .OrderBy(c => c.Id)
                    .FirstOrDefaultAsync();

                if (settings == null)
                {
                    settings = new CompanySetting { SingletonKey = 1 };
                    _context.CompanySettings.Add(settings);
                }
                else
                {
                    settings.SingletonKey = 1;
                }

                ApplySettings(settings, dto);
                await _context.SaveChangesAsync();
                return settings;
            });
        }

        private static void ApplySettings(CompanySetting settings, UpdateCompanySettingDto dto)
        {
            settings.CompanyName = dto.CompanyName.Trim();
            if (dto.BusinessType != null) settings.BusinessType = string.IsNullOrWhiteSpace(dto.BusinessType) ? null : dto.BusinessType.Trim();
            if (dto.Email != null) settings.Email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim();
            if (dto.Phone != null) settings.Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim();
            if (dto.Address != null) settings.Address = string.IsNullOrWhiteSpace(dto.Address) ? null : dto.Address.Trim();
            if (dto.Village != null) settings.Village = string.IsNullOrWhiteSpace(dto.Village) ? null : dto.Village.Trim();
            if (dto.City != null) settings.City = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim();
            if (dto.State != null) settings.State = string.IsNullOrWhiteSpace(dto.State) ? null : dto.State.Trim();
            if (dto.Country != null) settings.Country = string.IsNullOrWhiteSpace(dto.Country) ? null : dto.Country.Trim();
            if (dto.PostalCode != null) settings.PostalCode = string.IsNullOrWhiteSpace(dto.PostalCode) ? null : dto.PostalCode.Trim();
            if (dto.TaxNumber != null) settings.TaxNumber = string.IsNullOrWhiteSpace(dto.TaxNumber) ? null : dto.TaxNumber.Trim();
            if (!string.IsNullOrWhiteSpace(dto.FinancialYear)) settings.FinancialYear = dto.FinancialYear.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Currency)) settings.Currency = dto.Currency.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Timezone)) settings.Timezone = dto.Timezone.Trim();
            if (dto.Website != null) settings.Website = string.IsNullOrWhiteSpace(dto.Website) ? null : dto.Website.Trim();
            settings.UpdatedAt = DateTime.UtcNow;
        }

        private static CompanySetting CreateDefaultSettingsTemplate() => new()
        {
            Id = 0,
            CompanyName = "AGRIMAN Farms Pvt Ltd",
            BusinessType = "Agriculture",
            Email = "contact@agriman.in",
            Phone = "+91 98765 00000",
            Address = "Plot 42, Green Agro Tech Park, Farm City",
            Village = "Serilingampally",
            City = "Hyderabad",
            State = "Telangana",
            Country = "India",
            PostalCode = "500081",
            TaxNumber = "GSTIN36AABCA1234F1Z5",
            FinancialYear = "2026-2027",
            Currency = "INR",
            Timezone = "Asia/Kolkata",
            Website = "https://agriman.in",
            UpdatedAt = DateTime.UtcNow
        };

        private static CompanySettingResponseDto MapResponse(CompanySetting s) => new()
        {
            Id = s.Id,
            CompanyName = s.CompanyName,
            BusinessType = s.BusinessType,
            Email = s.Email,
            Phone = s.Phone,
            Address = s.Address,
            Village = s.Village,
            City = s.City,
            State = s.State,
            Country = s.Country,
            PostalCode = s.PostalCode,
            TaxNumber = s.TaxNumber,
            FinancialYear = s.FinancialYear,
            Currency = s.Currency,
            Timezone = s.Timezone,
            Website = s.Website,
            UpdatedAt = s.UpdatedAt
        };
    }
}
