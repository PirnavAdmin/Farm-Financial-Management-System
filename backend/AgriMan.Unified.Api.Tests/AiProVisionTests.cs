using System.Net;
using System.Text;
using System.Text.Json;
using AgriMan.Expenses.Api.Data;
using AgriMan.Unified.Api.Controllers.AiPro;
using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.Services.AiPro;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Reports;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Data;
using SalesApi.Services;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

[Collection("AiProEnvVars")]
public class AiProVisionTests : IDisposable
{
    private static readonly string SamplePngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

    private static readonly string SampleJpegBase64 =
        Convert.ToBase64String(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0xFF, 0xD9 });

    private static readonly string SampleWebpBase64 =
        Convert.ToBase64String(new byte[]
        {
            0x52, 0x49, 0x46, 0x46, 0x0C, 0x00, 0x00, 0x00,
            0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20
        });

    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly HttpContextAccessor _httpContextAccessor;

    public AiProVisionTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"aipro_vis_farm_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"aipro_vis_exp_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"aipro_vis_sales_{key}").Options);
        _machineryDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"aipro_vis_mach_{key}").Options);
        _httpContextAccessor = new HttpContextAccessor();

        _farmDb.Crops.Add(new Crop { Id = 1, CropCode = "CRP-001", CropName = "Cotton", CropType = "Cash Crop", DefaultUnit = "kg", Status = "Active" });
        _farmDb.SaveChanges();
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private AiProService CreateService(Dictionary<string, string?> configValues, HttpMessageHandler handler)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        return new AiProService(
            _farmDb,
            _expenseDb,
            _salesDb,
            _machineryDb,
            new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor),
            new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor),
            new SalesService(_salesDb, NullLogger<SalesService>.Instance, _httpContextAccessor),
            _httpContextAccessor,
            new StubHttpClientFactory(handler),
            config,
            NullLogger<AiProService>.Instance);
    }

    [Fact]
    public async Task Scenario1_TextOnlyChat_BackwardCompatibleWithGemini()
    {
        var geminiResponse = JsonSerializer.Serialize(new
        {
            candidates = new[]
            {
                new { content = new { parts = new[] { new { text = "Cotton net profit is ₹60,000." } } } }
            }
        });

        var handler = new RecordingHttpHandler(HttpStatusCode.OK, geminiResponse);
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:Model"] = "gemini-2.5-flash",
            ["AiPro:ApiKey"] = "test-secret-key"
        }, handler);

        var response = await service.ChatAsync(new AiProChatRequest
        {
            Message = "What is my Cotton profit?",
            Language = "en",
            PersistHistory = false
        });

        Assert.Equal("ai-grounded-live-database", response.DataSource);
        Assert.Contains("60,000", response.Reply);
        Assert.DoesNotContain("test-secret-key", response.Reply);

        using var doc = JsonDocument.Parse(handler.LastRequestBody!);
        var parts = doc.RootElement.GetProperty("contents")[0].GetProperty("parts");
        Assert.Equal(1, parts.GetArrayLength());
    }

    [Fact]
    public async Task Scenario2_CropLeafImage_GeminiNativeSendsInlineData()
    {
        var geminiResponse = JsonSerializer.Serialize(new
        {
            candidates = new[]
            {
                new { content = new { parts = new[] { new { text = "Crop: Cotton. Likely early leaf spot." } } } }
            }
        });

        var handler = new RecordingHttpHandler(HttpStatusCode.OK, geminiResponse);
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:Model"] = "gemini-2.5-flash",
            ["AiPro:Endpoint"] = "https://generativelanguage.googleapis.com/v1beta/models",
            ["AiPro:ApiKey"] = "test-gemini-key"
        }, handler);

        var response = await service.ChatAsync(new AiProChatRequest
        {
            Message = "Inspect this Cotton leaf",
            Language = "en",
            PersistHistory = false,
            AttachmentName = "cotton-leaf.png",
            AttachmentMimeType = "image/png",
            AttachmentData = $"data:image/png;base64,{SamplePngBase64}",
            History = new List<AiProChatHistoryItemDto>
            {
                new() { Role = "assistant", Text = "Welcome!" },
                new() { Role = "user", Text = "Hi" },
                new() { Role = "assistant", Text = "Hello, how can I help?" }
            }
        });

        Assert.Equal("ai-vision-grounded-live-database", response.DataSource);
        Assert.Contains("Cotton", response.Reply);
        Assert.DoesNotContain("test-gemini-key", response.Reply);
        Assert.Equal(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            handler.LastRequestUri!.ToString());
        Assert.Equal("test-gemini-key", handler.LastHeaders["x-goog-api-key"]);

        using var doc = JsonDocument.Parse(handler.LastRequestBody!);
        var contents = doc.RootElement.GetProperty("contents");
        Assert.Equal("user", contents[0].GetProperty("role").GetString());
        Assert.Equal("model", contents[1].GetProperty("role").GetString());

        var inlineData = contents[contents.GetArrayLength() - 1].GetProperty("parts")[1].GetProperty("inline_data");
        Assert.Equal("image/png", inlineData.GetProperty("mime_type").GetString());
        Assert.Equal(SamplePngBase64, inlineData.GetProperty("data").GetString());
    }

    [Fact]
    public async Task Scenario3_PestImage_IncludesFullAgriculturalDiagnosisPrompt()
    {
        var openAiResponse = JsonSerializer.Serialize(new
        {
            choices = new[]
            {
                new { message = new { content = "Detected whitefly infestation." } }
            }
        });

        var handler = new RecordingHttpHandler(HttpStatusCode.OK, openAiResponse);
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "OpenAI",
            ["AiPro:Endpoint"] = "https://api.openai.com/v1/chat/completions",
            ["AiPro:Model"] = "gpt-4o-mini",
            ["AiPro:ApiKey"] = "test-openai-key"
        }, handler);

        var response = await service.ChatAsync(new AiProChatRequest
        {
            Message = "What pest is damaging this plant?",
            Language = "en",
            PersistHistory = false,
            AttachmentName = "whitefly.jpg",
            AttachmentMimeType = "image/jpg",
            AttachmentData = SampleJpegBase64
        });

        Assert.Equal("ai-vision-grounded-live-database", response.DataSource);
        Assert.Equal("Bearer test-openai-key", handler.LastAuthorization);

        using var doc = JsonDocument.Parse(handler.LastRequestBody!);
        var messages = doc.RootElement.GetProperty("messages");
        var systemPrompt = messages[0].GetProperty("content").GetString()!;
        Assert.Contains("Crop identification", systemPrompt);
        Assert.Contains("Plant disease identification", systemPrompt);
        Assert.Contains("Pest identification", systemPrompt);
        Assert.Contains("Organic and chemical treatment", systemPrompt);
        Assert.Contains("safety precautions", systemPrompt);
        Assert.Contains("confident diagnosis cannot be made", systemPrompt);

        var userContent = messages[messages.GetArrayLength() - 1].GetProperty("content");
        Assert.Equal($"data:image/jpeg;base64,{SampleJpegBase64}", userContent[1].GetProperty("image_url").GetProperty("url").GetString());
    }

    [Fact]
    public void ValidateAndNormalizeImageAttachment_AcceptsJpegJpgPngWebp()
    {
        var jpg = AiProService.ValidateAndNormalizeImageAttachment(SampleJpegBase64, "image/jpg", "a.jpg");
        Assert.True(jpg.IsValid);
        Assert.Equal("image/jpeg", jpg.MimeType);

        var png = AiProService.ValidateAndNormalizeImageAttachment($"data:image/png;base64,{SamplePngBase64}", null, "b.png");
        Assert.True(png.IsValid);
        Assert.Equal("image/png", png.MimeType);

        var webp = AiProService.ValidateAndNormalizeImageAttachment(SampleWebpBase64, null, "c.webp");
        Assert.True(webp.IsValid);
        Assert.Equal("image/webp", webp.MimeType);
    }

    [Fact]
    public async Task Scenario4_UnsupportedFileFormat_RejectedWithBadRequest()
    {
        var handler = new RecordingHttpHandler(HttpStatusCode.OK, "{}");
        var service = CreateService(new Dictionary<string, string?>(), handler);
        var controller = new AiProController(service, NullLogger<AiProController>.Instance);

        var pdfResult = await controller.Chat(new AiProChatRequest
        {
            Message = "Inspect this",
            AttachmentName = "doc.pdf",
            AttachmentMimeType = "application/pdf",
            AttachmentData = SamplePngBase64
        }, CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(pdfResult.Result);

        var gifResult = AiProService.ValidateAndNormalizeImageAttachment(SamplePngBase64, "image/gif", "anim.gif");
        Assert.False(gifResult.IsValid);

        var spoofed = AiProService.ValidateAndNormalizeImageAttachment(SamplePngBase64, "image/jpeg", "fake.jpg");
        Assert.False(spoofed.IsValid);
        Assert.Contains("signature", spoofed.Error);
    }

    [Fact]
    public void Scenario5_InvalidBase64Data_RejectedWithMeaningfulError()
    {
        Assert.False(AiProService.ValidateAndNormalizeImageAttachment("not-valid-base64!!!", "image/png", "bad.png").IsValid);
        Assert.False(AiProService.ValidateAndNormalizeImageAttachment("data:image/svg+xml,<svg></svg>", null, "x.svg").IsValid);
        Assert.False(AiProService.ValidateAndNormalizeImageAttachment("data:image/png;base64,   ", "image/png", "empty.png").IsValid);
    }

    [Fact]
    public async Task Scenario6_MissingApiKey_ReturnsHonestFallbackWithoutHttpCall()
    {
        var prevAipro = Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        var prevGemini = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        var prevOpenAi = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", null);
        Environment.SetEnvironmentVariable("GEMINI_API_KEY", null);
        Environment.SetEnvironmentVariable("OPENAI_API_KEY", null);

        try
        {
            var handler = new RecordingHttpHandler(HttpStatusCode.OK, "{}");
            var service = CreateService(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "Gemini",
                ["AiPro:ApiKey"] = ""
            }, handler);

            var response = await service.ChatAsync(new AiProChatRequest
            {
                Message = "",
                Language = "en",
                PersistHistory = false,
                AttachmentName = "crop-photo.png",
                AttachmentData = $"data:image/png;base64,{SamplePngBase64}"
            });

            Assert.Equal("live-database", response.DataSource);
            Assert.Equal("pest", response.Topic);
            Assert.Contains("AiPro:ApiKey", response.Reply);
            Assert.Null(handler.LastRequestUri);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", prevAipro);
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", prevGemini);
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", prevOpenAi);
        }
    }

    [Fact]
    public async Task Scenario6b_EmptyApiKey_FallsBackToEnvironmentVariable()
    {
        var prev = Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", "env-gemini-key");
        try
        {
            var geminiResponse = JsonSerializer.Serialize(new
            {
                candidates = new[]
                {
                    new { content = new { parts = new[] { new { text = "Env key worked." } } } }
                }
            });
            var handler = new RecordingHttpHandler(HttpStatusCode.OK, geminiResponse);
            var service = CreateService(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "Gemini",
                ["AiPro:ApiKey"] = ""
            }, handler);

            var response = await service.ChatAsync(new AiProChatRequest
            {
                Message = "Hello",
                Language = "en",
                PersistHistory = false
            });

            Assert.Equal("ai-grounded-live-database", response.DataSource);
            Assert.Equal("Env key worked.", response.Reply);
            Assert.Equal("env-gemini-key", handler.LastHeaders["x-goog-api-key"]);
            Assert.DoesNotContain("env-gemini-key", response.Reply);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", prev);
        }
    }

    [Fact]
    public async Task Scenario7_InvalidApiKey_ReturnsSpecificNoticeWithoutLeakingKey()
    {
        var errorBody = """{"error":{"code":400,"message":"API key not valid.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}""";
        var handler = new RecordingHttpHandler(HttpStatusCode.BadRequest, errorBody);
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:ApiKey"] = "bad-secret-api-key"
        }, handler);

        var response = await service.ChatAsync(new AiProChatRequest
        {
            Message = "Analyze leaf",
            PersistHistory = false,
            AttachmentName = "leaf.png",
            AttachmentData = SamplePngBase64,
            AttachmentMimeType = "image/png"
        });

        Assert.Equal("live-database", response.DataSource);
        Assert.Contains("rejected by the provider", response.Reply);
        Assert.DoesNotContain("bad-secret-api-key", response.Reply);
    }

    [Fact]
    public void Scenario8_LargeImageUpload_RejectedOver10Mb()
    {
        var oversizedBytes = new byte[(10 * 1024 * 1024) + 100];
        oversizedBytes[0] = 0xFF;
        oversizedBytes[1] = 0xD8;
        oversizedBytes[2] = 0xFF;
        var oversizedBase64 = Convert.ToBase64String(oversizedBytes);

        var result = AiProService.ValidateAndNormalizeImageAttachment(oversizedBase64, "image/jpeg", "huge.jpg");
        Assert.False(result.IsValid);
        Assert.Contains("10 MB", result.Error);
    }

    [Fact]
    public async Task Scenario9_ProviderTimeoutAndFailure_FallBackGracefully()
    {
        var timeoutService = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:ApiKey"] = "valid-looking-key"
        }, new ThrowingHttpHandler(new TaskCanceledException("Timed out")));

        var timeoutResponse = await timeoutService.ChatAsync(new AiProChatRequest
        {
            Message = "Analyze leaf",
            PersistHistory = false,
            AttachmentName = "leaf.png",
            AttachmentData = SamplePngBase64,
            AttachmentMimeType = "image/png"
        });
        Assert.Equal("live-database", timeoutResponse.DataSource);
        Assert.Contains("timed out", timeoutResponse.Reply, StringComparison.OrdinalIgnoreCase);

        var failureService = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:ApiKey"] = "valid-looking-key"
        }, new RecordingHttpHandler(HttpStatusCode.InternalServerError, "{\"error\":\"upstream failure\"}"));

        var failureResponse = await failureService.ChatAsync(new AiProChatRequest
        {
            Message = "Analyze leaf",
            PersistHistory = false,
            AttachmentName = "leaf.png",
            AttachmentData = SamplePngBase64,
            AttachmentMimeType = "image/png"
        });
        Assert.Equal("live-database", failureResponse.DataSource);
        Assert.Contains("returned an error", failureResponse.Reply, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Scenario10_DefaultGeminiModelUses35FlashLiteAndSkipsThoughtParts()
    {
        var geminiResponse = JsonSerializer.Serialize(new
        {
            candidates = new[]
            {
                new
                {
                    content = new
                    {
                        parts = new object[]
                        {
                            new { thought = true, text = "Internal reasoning that should not leak." },
                            new { text = "Detected mild leaf curl; scout for whitefly." }
                        }
                    }
                }
            }
        });

        var handler = new RecordingHttpHandler(HttpStatusCode.OK, geminiResponse);
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:Endpoint"] = "https://generativelanguage.googleapis.com/v1beta/models",
            ["AiPro:ApiKey"] = "AQ.test-auth-key"
        }, handler);

        var response = await service.ChatAsync(new AiProChatRequest
        {
            Message = "Analyze this leaf",
            PersistHistory = false,
            AttachmentName = "leaf.png",
            AttachmentMimeType = "image/png",
            AttachmentData = SamplePngBase64
        });

        Assert.Equal("ai-vision-grounded-live-database", response.DataSource);
        Assert.Contains("gemini-3.5-flash-lite:generateContent", handler.LastRequestUri!.ToString());
        Assert.Equal("Detected mild leaf curl; scout for whitefly.", response.Reply);
        Assert.DoesNotContain("Internal reasoning", response.Reply);
    }

    [Fact]
    public async Task GetStatusAsync_SupportsVisionReflectsLlmConfigured()
    {
        var prevAipro = Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        var prevGemini = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        var prevOpenAi = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", null);
        Environment.SetEnvironmentVariable("GEMINI_API_KEY", null);
        Environment.SetEnvironmentVariable("OPENAI_API_KEY", null);

        try
        {
            var unconfigured = CreateService(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "Gemini",
                ["AiPro:ApiKey"] = ""
            }, new RecordingHttpHandler(HttpStatusCode.OK, "{}"));

            var statusOff = await unconfigured.GetStatusAsync();
            Assert.False(statusOff.LlmConfigured);
            Assert.False(statusOff.SupportsVision);
            Assert.DoesNotContain("vision", statusOff.Features);

            var configured = CreateService(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "Gemini",
                ["AiPro:ApiKey"] = "configured-test-key"
            }, new RecordingHttpHandler(HttpStatusCode.OK, "{}"));

            var statusOn = await configured.GetStatusAsync();
            Assert.True(statusOn.LlmConfigured);
            Assert.True(statusOn.SupportsVision);
            Assert.Contains("vision", statusOn.Features);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", prevAipro);
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", prevGemini);
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", prevOpenAi);
        }
    }

    [Fact]
    public async Task PersistedImageUrl_ReturnedInConversationsListAndById_AndScopedByTenant()
    {
        var geminiResponse = JsonSerializer.Serialize(new
        {
            candidates = new[]
            {
                new { content = new { parts = new[] { new { text = "Healthy Cotton leaf." } } } }
            }
        });
        var service = CreateService(new Dictionary<string, string?>
        {
            ["AiPro:Provider"] = "Gemini",
            ["AiPro:ApiKey"] = "test-key"
        }, new RecordingHttpHandler(HttpStatusCode.OK, geminiResponse));

        _httpContextAccessor.HttpContext = new DefaultHttpContext
        {
            User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(new[]
            {
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.NameIdentifier, "10"),
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, "Admin"),
                new System.Security.Claims.Claim("TenantId", "tenant-a")
            }, "TestAuth"))
        };

        var chatRes = await service.ChatAsync(new AiProChatRequest
        {
            ConversationId = "conv-img-persist-1",
            Message = "Check this leaf",
            Language = "en",
            PersistHistory = true,
            AttachmentName = "leaf.png",
            AttachmentMimeType = "image/png",
            AttachmentData = $"data:image/png;base64,{SamplePngBase64}"
        });

        var expectedDataUrl = $"data:image/png;base64,{SamplePngBase64}";
        Assert.NotNull(chatRes.MessageId);

        var list = await service.GetConversationsAsync();
        var fromList = Assert.Single(list, c => c.Id == "conv-img-persist-1");
        Assert.Equal(2, fromList.Messages.Count);
        Assert.Equal(expectedDataUrl, fromList.Messages[0].ImageUrl);
        Assert.Equal("leaf.png", fromList.Messages[0].AttachmentName);
        Assert.Null(fromList.Messages[1].ImageUrl);

        var byId = await service.GetConversationByIdAsync("conv-img-persist-1");
        Assert.NotNull(byId);
        Assert.Equal(expectedDataUrl, byId!.Messages[0].ImageUrl);
        Assert.Null(byId.Messages[1].ImageUrl);

        // Ensure another tenant cannot access persisted image
        _httpContextAccessor.HttpContext = new DefaultHttpContext
        {
            User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(new[]
            {
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.NameIdentifier, "20"),
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, "Admin"),
                new System.Security.Claims.Claim("TenantId", "tenant-b")
            }, "TestAuth"))
        };
        Assert.Empty(await service.GetConversationsAsync());
        Assert.Null(await service.GetConversationByIdAsync("conv-img-persist-1"));
    }

    [Fact]
    public async Task ImageAttachmentTopicOverride_AdvisoryPromptTaggedAdvisory_GreetingTaggedPest()
    {
        var prevAipro = Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        var prevGemini = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        var prevOpenAi = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", null);
        Environment.SetEnvironmentVariable("GEMINI_API_KEY", null);
        Environment.SetEnvironmentVariable("OPENAI_API_KEY", null);

        try
        {
            var service = CreateService(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "Gemini",
                ["AiPro:ApiKey"] = ""
            }, new RecordingHttpHandler(HttpStatusCode.OK, "{}"));

            var advisoryRes = await service.ChatAsync(new AiProChatRequest
            {
                Message = "Suggest care steps for this photo",
                PersistHistory = false,
                AttachmentName = "plant.png",
                AttachmentMimeType = "image/png",
                AttachmentData = SamplePngBase64
            });
            Assert.Equal("advisory", advisoryRes.Topic);

            var greetingRes = await service.ChatAsync(new AiProChatRequest
            {
                Message = "Hi",
                PersistHistory = false,
                AttachmentName = "plant.png",
                AttachmentMimeType = "image/png",
                AttachmentData = SamplePngBase64
            });
            Assert.Equal("pest", greetingRes.Topic);

            var emptyRes = await service.ChatAsync(new AiProChatRequest
            {
                Message = "",
                PersistHistory = false,
                AttachmentName = "plant.png",
                AttachmentMimeType = "image/png",
                AttachmentData = SamplePngBase64
            });
            Assert.Equal("pest", emptyRes.Topic);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", prevAipro);
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", prevGemini);
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", prevOpenAi);
        }
    }

    private sealed class ThrowingHttpHandler : HttpMessageHandler
    {
        private readonly Exception _ex;
        public ThrowingHttpHandler(Exception ex) => _ex = ex;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromException<HttpResponseMessage>(_ex);
    }

    private sealed class RecordingHttpHandler : HttpMessageHandler
    {
        private readonly HttpStatusCode _statusCode;
        private readonly string _responseBody;

        public Uri? LastRequestUri { get; private set; }
        public string? LastRequestBody { get; private set; }
        public string? LastAuthorization { get; private set; }
        public Dictionary<string, string> LastHeaders { get; } = new(StringComparer.OrdinalIgnoreCase);

        public RecordingHttpHandler(HttpStatusCode statusCode, string responseBody)
        {
            _statusCode = statusCode;
            _responseBody = responseBody;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastRequestUri = request.RequestUri;
            LastAuthorization = request.Headers.Authorization?.ToString();
            LastHeaders.Clear();
            foreach (var header in request.Headers)
            {
                LastHeaders[header.Key] = string.Join(",", header.Value);
            }
            LastRequestBody = request.Content != null
                ? await request.Content.ReadAsStringAsync(cancellationToken)
                : null;

            return new HttpResponseMessage(_statusCode)
            {
                Content = new StringContent(_responseBody, Encoding.UTF8, "application/json")
            };
        }
    }

    private sealed class StubHttpClientFactory : IHttpClientFactory
    {
        private readonly HttpMessageHandler _handler;
        public StubHttpClientFactory(HttpMessageHandler handler) => _handler = handler;
        public HttpClient CreateClient(string name) => new(_handler, disposeHandler: false);
    }
}
