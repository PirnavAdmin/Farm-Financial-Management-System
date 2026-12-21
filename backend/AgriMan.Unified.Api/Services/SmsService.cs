using System.Net.Http.Json;

namespace AgriMan.Api.Services
{
    public interface ISmsService
    {
        Task<bool> SendOtpSmsAsync(string phoneNumber, string userName, string otp, CancellationToken cancellationToken = default);
    }

    public class SmsService : ISmsService
    {
        private readonly IConfiguration _config;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly ILogger<SmsService> _logger;

        public SmsService(IConfiguration config, IHttpClientFactory httpClientFactory, ILogger<SmsService> logger)
        {
            _config = config;
            _httpClientFactory = httpClientFactory;
            _logger = logger;
        }

        public async Task<bool> SendOtpSmsAsync(string phoneNumber, string userName, string otp, CancellationToken cancellationToken = default)
        {
            var webhookUrl = _config["SmsSettings:WebhookUrl"] ?? _config["SmsSettings:EndpointUrl"];
            var apiKey = _config["SmsSettings:ApiKey"];

            if (string.IsNullOrWhiteSpace(phoneNumber) || string.IsNullOrWhiteSpace(webhookUrl))
            {
                _logger.LogWarning("SMS provider not configured (SmsSettings:WebhookUrl missing). OTP SMS not dispatched for {Phone}.", phoneNumber);
                return false;
            }

            try
            {
                var client = _httpClientFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(10);
                using var req = new HttpRequestMessage(HttpMethod.Post, webhookUrl);
                if (!string.IsNullOrWhiteSpace(apiKey))
                {
                    req.Headers.TryAddWithoutValidation("Authorization", $"Bearer {apiKey}");
                    req.Headers.TryAddWithoutValidation("X-API-Key", apiKey);
                }
                req.Content = JsonContent.Create(new
                {
                    to = phoneNumber,
                    message = $"Dear {userName}, your AGRIMAN verification OTP is {otp}. Do not share this code."
                });
                using var resp = await client.SendAsync(req, cancellationToken);
                if (resp.IsSuccessStatusCode)
                {
                    _logger.LogInformation("OTP SMS dispatched to {Phone}.", phoneNumber);
                    return true;
                }
                _logger.LogWarning("SMS gateway returned HTTP {StatusCode} for {Phone}.", (int)resp.StatusCode, phoneNumber);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to dispatch OTP SMS to {Phone}.", phoneNumber);
                return false;
            }
        }
    }
}
