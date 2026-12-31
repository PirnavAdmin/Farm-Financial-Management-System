import api from '../../services/api.js'

const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatInr(value) {
  const num = Number(value || 0)
  if (!Number.isFinite(num)) return '₹0'
  const prefix = num < 0 ? '-₹' : '₹'
  return `${prefix}${INR.format(Math.round(Math.abs(num)))}`
}

function extractRows(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.data)) return data.data
  if (Array.isArray(data?.rows)) return data.rows
  if (Array.isArray(data?.crops)) return data.crops
  if (Array.isArray(data?.value)) return data.value
  return []
}

function isRouteUnavailableError(err) {
  const status = err?.response?.status
  return status === 404 || status === 405 || status === 501
}

function isAuthError(err) {
  const status = err?.response?.status
  return status === 401 || status === 403
}

async function safeGet(url) {
  try {
    const res = await api.get(url)
    return res.data
  } catch {
    return null
  }
}

// Quietly check /api/ai-pro/status in the browser once every 60s so missing Module 22
// routes on older servers do not trigger repeated Axios 404 console errors.
const PROBE_TTL_MS = 60_000
let aiProRouteProbe = { available: null, checkedAt: 0 }

async function shouldTryAiProBackend() {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return true
  }
  const now = Date.now()
  if (aiProRouteProbe.available !== null && now - aiProRouteProbe.checkedAt < PROBE_TTL_MS) {
    return aiProRouteProbe.available
  }
  try {
    const res = await fetch('/api/ai-pro/status', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
    })
    const available = res.ok
    aiProRouteProbe = { available, checkedAt: now }
    return available
  } catch {
    aiProRouteProbe = { available: false, checkedAt: now }
    return false
  }
}

function getTodayIso() {
  return new Date().toISOString().slice(0, 10)
}

export function parseChatActionIntent(prompt) {
  const raw = String(prompt || '').trim()
  const lower = raw.toLowerCase()
  if (!raw) return null

  const isActionVerb = /\b(add|record|log|create|register|enter|save|generate|open)\b|నమోదు|జోడించ/i.test(lower)

  if (/\b(expense|spend)\b|ఖర్చు/i.test(lower) && isActionVerb) {
    const amountMatch = raw.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i)
    const amount = amountMatch ? Number(amountMatch[1]) : 0
    const categories = ['Seeds', 'Fertilizers', 'Labour', 'Fuel', 'Repairs']
    const matchedCat =
      categories.find((c) => lower.includes(c.toLowerCase().replace(/s$/, ''))) ||
      (/diesel|petrol/i.test(lower) ? 'Fuel' : /pesticid|spray/i.test(lower) ? 'Seeds' : null)
    const knownCrops = ['Cotton', 'Paddy', 'Rice', 'Chilli', 'Groundnut', 'Maize', 'Corn', 'Tomato', 'Sugarcane']
    const matchedCrop = knownCrops.find((c) => lower.includes(c.toLowerCase()))

    if (amount > 0) {
      const category = matchedCat || 'Fertilizers'
      return {
        workflowKey: 'expense',
        readyToSave: true,
        values: {
          category,
          amount: String(amount),
          date: getTodayIso(),
          crop: matchedCrop || '',
          notes: raw,
        },
        summary: `Add Expense: ${category} — ${formatInr(amount)}${matchedCrop ? ` (${matchedCrop})` : ''} on ${getTodayIso()}`,
      }
    }
    return { workflowKey: 'expense', readyToSave: false }
  }

  if (/\bincome\b|ఆదాయం/i.test(lower) && isActionVerb) {
    const amountMatch = raw.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i)
    const amount = amountMatch ? Number(amountMatch[1]) : 0
    if (amount > 0) {
      const sourceText = raw
        .replace(/\b(add|record|log|create|enter|save|income|for|of|rs\.?|inr)\b/gi, '')
        .replace(/(?:₹)?\s*\d+(?:\.\d+)?/g, '')
        .trim()
      return {
        workflowKey: 'income',
        readyToSave: true,
        values: {
          source: sourceText || 'Crop Sales (via AI Pro Chat)',
          amount: String(amount),
          date: getTodayIso(),
          mode: /upi/i.test(lower) ? 'UPI' : /cash/i.test(lower) ? 'Cash' : 'Bank Transfer',
        },
        summary: `Add Income: ${sourceText || 'Crop Sales'} — ${formatInr(amount)} on ${getTodayIso()}`,
      }
    }
    return { workflowKey: 'income', readyToSave: false }
  }

  if (/\bfarmer\b|రైతు/i.test(lower) && isActionVerb) {
    return { workflowKey: 'farmer', readyToSave: false }
  }
  if (/\bpurchase\b|కొనుగోలు/i.test(lower) && isActionVerb) {
    return { workflowKey: 'purchase', readyToSave: false }
  }
  if (/\bsale\b|అమ్మకం/i.test(lower) && isActionVerb) {
    return { workflowKey: 'sale', readyToSave: false }
  }
  if (/\breport\b|రిపోర్ట్/i.test(lower) && /\b(generate|create|download|export|open|view|show)\b|రిపోర్ట్/i.test(lower)) {
    return { workflowKey: 'report', readyToSave: false }
  }

  return null
}

function resolveRequestedLanguage(message, fallbackLanguage = 'en') {
  const text = String(message || '')
  if (/[\u0C00-\u0C7F]|\b(telugu|తెలుగు)\b/i.test(text)) return 'te'
  if (/\b(in english|english)\b/i.test(text)) return 'en'
  return fallbackLanguage
}

function isAdvisoryQuestion(lower, hasAttachment = false) {
  const hasQuestionCue = /\b(suggest|recommend|recommendation|advice|tips|guide|best|which|what|when|how to|when to|schedule|improve|control|prevent|reduce|increase|manage|use|spray|treat|treatment|cure|remedy|solution|identify|diagnose|in telugu|estimation|estimate|estimated|expected|approx|approximate|average|avg|budget|costing|per acre|yield|returns?|profit for|season|suitable|good|grow|sow|plant)\b|సూచించ|సలహా|ఎలా|ఏ పంట|ఏ మందు|అంచనా|సీజన్|కాలం/i.test(lower)
  const hasDataLookupCue = /\b(my|show|list|pnl|p&l|live|project|actual|recorded|balance|status|report|total|how much|add|record|create|enter|log)\b|నా\s|మొత్తం/i.test(lower)
  const hasAgronomyTopic = /\b(season|winter|rabi|summer|zaid|kharif|monsoon|rainy|crop|crops|paddy|rice|cotton|chilli|mirchi|maize|corn|groundnut|tomato|wheat|sugarcane|turmeric|variety|seed|seeds|product|products|pesticide|pesticides|herbicide|fungicide|insecticide|chemical|medicine|fertilizer|urea|dap|mop|potash|npk|soil|irrigat|water|drip|pest|disease|whitefly|bollworm|armyworm|caterpillar|worm|larva|thrips|blight|fungus|spray|harvest|storage|mandi|selling|profit|cost|yield|income)\b|పంట|రబీ|ఖరీఫ్|ఎరువు|నీరు|పురుగు|తెగులు|వరి|పత్తి|మిర్చి|మొక్కజొన్న|వేరుశనగ|లాభం|ఖర్చు|సీజన్|వేసవి|చలికాలం|వర్షాకాలం/i.test(lower)
  if (hasAttachment && (hasQuestionCue || hasAgronomyTopic || !lower)) return true
  return (hasQuestionCue && hasAgronomyTopic && !hasDataLookupCue) || /\b(suggest|recommend)\b.*\b(crop|crops|product|products|winter|rabi|summer|kharif|season)\b/i.test(lower) || /\b(estimation|estimate|estimated|expected)\b.*\b(profit|cost|yield|income)\b/i.test(lower)
}

function buildAdvisoryReply(prompt, language, intel, attachmentName = null) {
  const lower = String(prompt || '').toLowerCase()

  if (attachmentName && /use|spray|treat|cure|remedy|pest|worm|caterpillar|insect|leaf|spot|blight|disease|suggest|what|identify|diagnose|analyze/i.test(lower)) {
    return language === 'te'
      ? `మీరు పెట్టిన ఫోటో (${attachmentName}) కోసం సులభమైన సలహాలు:\n• ఆకు లేదా కాయ తినే పురుగులు (గొంగళి పురుగు): ఎకరానికి 80–100 గ్రాముల Emamectin Benzoate 5% SG లేదా 3 మి.లీ/లీటర్ వేప నూనె (Neem Oil) పిచికారీ చేయండి.\n• రసం పీల్చే పురుగులు (తెల్లదోమ / పేనుబంక): Imidacloprid 17.8% SL లేదా Thiamethoxam 25% WG వాడండి, పొలంలో పసుపు జిగురు అట్టలు పెట్టండి.\n• ఆకు మచ్చలు / కుళ్ళు తెగులు: Mancozeb 75% WP (లీటర్ నీటికి 2 గ్రాములు) పిచికారీ చేయండి.`
      : `Simple Care Guide for your photo (${attachmentName}):\n• Leaf or Pod Worms (Caterpillars): Spray Emamectin Benzoate 5% SG (80–100 g/acre) or Neem Oil (3 ml/litre of water) in the morning or evening.\n• Small Sap-Sucking Insects (Whitefly / Thrips): Use Yellow sticky traps and spray Imidacloprid 17.8% SL or Thiamethoxam 25% WG.\n• Leaf Spots or Fungus: Spray Mancozeb 75% WP (2 g/litre of water).`
  }

  if (/more profit|most profit|high profit|best profit|profitable crop|highest profit|ఎక్కువ లాభం|లాభదాయకమైన పంట/i.test(lower)) {
    return language === 'te'
      ? `సాధారణంగా ఎక్కువ లాభం ఇచ్చే పంటలు (ఎకరానికి అంచనా):\n• మిర్చి (Chilli): ₹1,20,000 – ₹2,50,000 / ఎకరం (అత్యధిక లాభం, పురుగులు & నీటి నిర్వహణ అవసరం).\n• పసుపు (Turmeric): ₹80,000 – ₹1,50,000 / ఎకరం (210–240 రోజుల పంట).\n• కూరగాయలు (టమాటో, ఉల్లిపాయ, బెండకాయ): ₹50,000 – ₹1,20,000 / ఎకరం (డ్రిప్ నీటితో 80–110 రోజుల్లో త్వరగా ఆదాయం).\n• పత్తి (Cotton): ₹25,000 – ₹50,000 / ఎకరం (ఖరీఫ్ నల్ల నేలలకు ఉత్తమం).\n• వరి (Paddy) & మొక్కజొన్న (Maize): ₹25,000 – ₹50,000 / ఎకరం (తక్కువ రిస్క్, స్థిరమైన మార్కెట్ ధర).`
      : `Crops That Generally Give More Profit (Per Acre Estimate):\n• Chilli: ₹1,20,000 – ₹2,50,000 / acre (highest profit, needs good pest & water care).\n• Turmeric: ₹80,000 – ₹1,50,000 / acre (210–240 day spice crop).\n• Vegetables (Tomato, Onion, Okra): ₹50,000 – ₹1,20,000 / acre (quick 80–110 day income with drip water).\n• Cotton: ₹25,000 – ₹50,000 / acre (best in Kharif black soils).\n• Paddy & Maize: ₹25,000 – ₹50,000 / acre (lower risk and steady market demand).`
  }

  if (/estimation|estimate|estimated|expected|approx|approximate|budget|costing|per acre|profit for|average profit|yield estimate|అంచనా/i.test(lower)) {
    if (/paddy|rice|వరి/i.test(lower)) {
      return language === 'te'
        ? `వరి (Paddy) ఎకరానికి అంచనా లాభం:\n• మొత్తం ఖర్చు: ₹25,000 – ₹32,000 / ఎకరం\n• అంచనా దిగుబడి: 25 – 32 క్వింటాళ్లు / ఎకరం\n• అంచనా మార్కెట్ ధర: ₹2,200 – ₹2,500 / క్వింటాల్\n• అంచనా నికర లాభం: ₹25,000 – ₹46,000 / ఎకరం`
        : `Estimated Profit for Paddy (Per Acre — General Estimate):\n• Total Cost: ₹25,000 – ₹32,000 / acre\n• Expected Yield: 25 – 32 quintals / acre\n• Average Selling Price: ₹2,200 – ₹2,500 / quintal\n• Estimated Net Profit: ₹25,000 – ₹46,000 / acre`
    }
    if (/cotton|పత్తి/i.test(lower)) {
      return language === 'te'
        ? `పత్తి (Cotton) ఎకరానికి అంచనా లాభం:\n• మొత్తం ఖర్చు: ₹30,000 – ₹40,000 / ఎకరం\n• అంచనా దిగుబడి: 8 – 12 క్వింటాళ్లు / ఎకరం\n• అంచనా నికర లాభం: ₹22,000 – ₹50,000 / ఎకరం`
        : `Estimated Profit for Cotton (Per Acre — General Estimate):\n• Total Cost: ₹30,000 – ₹40,000 / acre\n• Expected Yield: 8 – 12 quintals / acre\n• Estimated Net Profit: ₹22,000 – ₹50,000 / acre`
    }
  }

  if (/product|products|pesticide|pesticides|herbicide|fungicide|insecticide|chemical|medicine/i.test(lower)) {
    if (/paddy|rice|వరి/i.test(lower)) {
      return language === 'te'
        ? `వరి పంటకు అవసరమైన ముఖ్యమైన మందులు & ఎరువులు:\n• విత్తనాలు: BPT 5204 (సాంబ మసూరి), MTU 1010, స్వర్ణ (MTU 7029).\n• ఎరువులు: నాట్లు వేసేటప్పుడు DAP + పొటాష్, తర్వాత 3 సార్లుగా యూరియా మరియు ఎకరానికి 10 కిలోల జింక్ సల్ఫేట్.\n• కలుపు మందు: Pretilachlor 50% EC లేదా Bispyribac Sodium 10% SC.\n• పురుగు & తెగులు మందులు: మొవ్వు పురుగుకు Chlorantraniliprole, దోమపోటుకు Pymetrozine, అగ్గితెగులుకు Tricyclazole.`
        : `Simple Products Guide for Paddy (Rice):\n• Seeds: BPT 5204 (Samba Mahsuri), MTU 1010, Swarna.\n• Fertilizers: DAP + Potash at planting, Urea in 3 small doses, plus Zinc Sulphate (10 kg/acre).\n• Weed Control: Pretilachlor (early) or Bispyribac Sodium (after weeds appear).\n• Pest & Disease: Chlorantraniliprole for stem borer, Pymetrozine for hoppers, Tricyclazole for leaf blast.`
    }
    if (/cotton|పత్తి/i.test(lower)) {
      return language === 'te'
        ? `పత్తి పంటకు అవసరమైన మందులు & ఎరువులు:\n• విత్తనాలు: BT Cotton-2 హైబ్రిడ్ విత్తనాలు.\n• ఎరువులు: DAP + యూరియా + మెగ్నీషియం సల్ఫేట్.\n• రసం పీల్చే పురుగులకు: Imidacloprid 17.8% SL లేదా Thiamethoxam 25% WG, పసుపు జిగురు అట్టలు.\n• కాయతొలుచు పురుగుకు: Emamectin Benzoate 5% SG లేదా Spinosad 45% SC.`
        : `Simple Products Guide for Cotton:\n• Seeds: BT Cotton-2 hybrid seeds.\n• Fertilizers: DAP, split Urea, and Magnesium Sulphate + Boron spray at flowering.\n• Sucking Pests: Imidacloprid or Thiamethoxam + Yellow sticky traps.\n• Bollworms: Emamectin Benzoate 5% SG or Spinosad 45% SC.`
    }
    return language === 'te'
      ? `పంటలకు సాధారణంగా వాడే ముఖ్యమైన పురుగుమందులు & ఎరువులు:\n• గొంగళి పురుగులకు: Emamectin Benzoate 5% SG, Chlorantraniliprole, లేదా వేప నూనె (Neem Oil 1500 ppm).\n• రసం పీల్చే పురుగులకు (తెల్లదోమ, తామర పురుగు): Imidacloprid 17.8% SL లేదా Thiamethoxam 25% WG.\n• శిలీంధ్ర / ఆకు మచ్చ తెగుళ్లకు: Mancozeb 75% WP లేదా Copper Oxychloride.\n• ఎరువులు: DAP, యూరియా (46% N), పొటాష్ (MOP), మరియు జింక్ సల్ఫేట్.`
      : `Essential Farm Products (Easy Guide):\n• For Worms & Caterpillars: Emamectin Benzoate 5% SG, Chlorantraniliprole, or Neem Oil (1500 ppm).\n• For Whitefly, Thrips & Aphids: Imidacloprid 17.8% SL or Thiamethoxam 25% WG.\n• For Leaf Spot & Fungus: Mancozeb 75% WP or Copper Oxychloride.\n• Basic Fertilizers: DAP, Urea (46% N), Potash (MOP), and Zinc Sulphate.`
  }

  if (/winter|rabi|cold|november|december|january|రబీ|చలికాలం/i.test(lower)) {
    return language === 'te'
      ? `చలికాలం (రబీ సీజన్) కోసం మంచి పంటలు:\n• శనగ (JG-11): 95–105 రోజులు, తక్కువ నీటితో మంచి దిగుబడి వస్తుంది.\n• మొక్కజొన్న (Pioneer 3396): 105–115 రోజులు, మార్కెట్ డిమాండ్ బాగుంటుంది.\n• వేరుశనగ (TAG-24): 105–115 రోజులు, ఎర్ర నేలలకు చాలా మంచిది.\n• కూరగాయలు (టమాటో, ఉల్లిపాయ, బంగాళదుంప): 85–120 రోజుల్లో త్వరగా ఆదాయం వస్తుంది.`
      : `Best Crops for Winter (Rabi Season):\n• Bengal Gram (JG-11): Ready in 95–105 days, needs very little water, sells well.\n• Maize / Corn (Pioneer 3396): Ready in 105–115 days, good market demand.\n• Groundnut (TAG-24): Ready in 105–115 days, great for light/red soils.\n• Vegetables (Tomato, Onion, Potato): Ready in 85–120 days for quick cash.`
  }

  if (/summer|zaid|hot|march|april|may|వేసవి/i.test(lower)) {
    return language === 'te'
      ? `వేసవి కాలం కోసం మంచి పంటలు:\n• పెసర (Green Gram): 60–65 రోజులు, తక్కువ నీటితో పండుతుంది.\n• మినుము (Black Gram): 70–75 రోజులు, మంచి ధర వస్తుంది.\n• నువ్వులు (Sesame): 80–90 రోజులు, ఎండను తట్టుకుంటాయి.\n• బెండకాయ లేదా పుచ్చకాయ: డ్రిప్ నీరు ఉంటే 60–80 రోజుల్లో మంచి ఆదాయం.`
      : `Best Crops for Summer:\n• Green Gram (Moong): Ready in 60–65 days, needs little water.\n• Black Gram (Urad): Ready in 70–75 days, steady market price.\n• Sesame (Til): Ready in 80–90 days, handles heat well.\n• Okra (Bhendi) or Watermelon: Ready in 60–80 days if drip water is available.`
  }

  if (/kharif|monsoon|rainy|june|july|ఖరీఫ్|వర్షాకాలం/i.test(lower)) {
    return language === 'te'
      ? `వర్షాకాలం (ఖరీఫ్) కోసం మంచి పంటలు:\n• వరి (BPT 5204 / MTU 1010): 135–145 రోజులు, నీటి వసతి ఉన్న నేలలకు మంచిది.\n• పత్తి (BT Cotton): 150–165 రోజులు, నల్ల నేలలకు ఉత్తమం.\n• సోయాబీన్ లేదా వేరుశనగ: 95–110 రోజులు, వర్షాధార నేలలకు అనుకూలం.\n• పసుపు: 210–240 రోజులు, మంచి ధర వచ్చే పంట.`
      : `Best Crops for Monsoon (Kharif Season):\n• Paddy / Rice (BPT 5204 / MTU 1010): 135–145 days, best with good water supply.\n• Cotton (BT Cotton): 150–165 days, suits black cotton soils.\n• Soybean or Groundnut: 95–110 days, good for rain-fed farms.\n• Turmeric: 210–240 days, high-value spice crop.`
  }

  if (/fertilizer|urea|dap|mop|potash|npk|soil|nutrient|manure|compost|ఎరువు|నేల/i.test(lower)) {
    return language === 'te'
      ? `ఎరువులు & నేల సంరక్షణ చిట్కాలు:\n• విత్తే సమయంలో: పశువుల ఎరువు (ఎకరానికి 4–5 టన్నులు) + DAP మరియు పొటాష్ వేయండి.\n• యూరియాను ఒకేసారి వేయకండి: 3 చిన్న భాగాలుగా విడగొట్టి వేస్తే పంటకు బాగా పడుతుంది.\n• వరి & మొక్కజొన్నకు జింక్ సల్ఫేట్ (10 కిలోలు/ఎకరం) వేయండి.`
      : `Simple Fertilizer & Soil Tips:\n• At Sowing: Mix farmyard manure (4–5 tons/acre) with DAP and Potash in the soil.\n• Split Urea: Never put all Urea at once — split it into 3 small doses so the crop absorbs it better.\n• Micronutrients: Add Zinc Sulphate (10 kg/acre) for Paddy and Maize.`
  }

  if (/irrigat|water|drip|sprinkler|moisture|నీరు/i.test(lower)) {
    return language === 'te'
      ? `నీటి యాజమాన్య చిట్కాలు:\n• పూత మరియు గింజ కట్టే దశలో పంటకు నీరు తప్పకుండా ఉండాలి.\n• వరి పొలంలో ఎప్పుడూ నీరు నిల్వ ఉంచకుండా, తడి ఆరిన తర్వాత మళ్ళీ నీరు పెడితే 20% నీరు ఆదా అవుతుంది మరియు దోమపోటు తగ్గుతుంది.\n• కూరగాయలు, పత్తి, మిర్చి పంటలకు డ్రిప్ వాడితే నీరు తక్కువ ఖర్చవుతుంది.`
      : `Simple Water & Irrigation Tips:\n• Never skip water when the crop is flowering or forming grains/fruits.\n• In Paddy, let excess water dry slightly before re-irrigating to save 20% water and reduce pests.\n• Use drip irrigation for Cotton, Chilli, and Vegetables to save water and cut weeds.`
  }

  if (/pest|disease|whitefly|bollworm|armyworm|thrips|blight|spray|పురుగు|తెగులు/i.test(lower)) {
    return language === 'te'
      ? `పురుగులు & తెగుళ్ల నివారణ (సులభ పద్ధతి):\n• ముందుగా ఎకరానికి 5–8 పసుపు/నీలం జిగురు అట్టలు లేదా లింగాకర్షక బుట్టలు పెట్టండి.\n• ప్రారంభ దశలో వేప నూనె (Neem Oil 1500 ppm) పిచికారీ చేయండి.\n• పురుగు ఎక్కువగా ఉంటే ఉదయం లేదా సాయంత్రం చల్లటి వేళల్లో తగిన మందు పిచికారీ చేయండి.`
      : `Simple Pest & Disease Control:\n• Put up 5–8 yellow/blue sticky traps or pheromone traps per acre to catch insects early.\n• Start with Neem Oil (1500 ppm) spray when pests first appear.\n• Spray medicines only in the cool morning or evening hours.`
  }

  return language === 'te'
    ? `సాధారణ వ్యవసాయ సూచనలు:\n• మీ దగ్గర ఉన్న నీటి వసతికి తగ్గట్టుగా పంట కాలాన్ని (65–145 రోజులు) ఎంచుకోండి.\n• విత్తనాలు, ఎరువుల ఖర్చును ముందుగానే లెక్కించుకుని, మార్కెట్ ధర చూసి పంట అమ్మండి.`
    : `Simple Farm Planning Tips:\n• Pick a crop duration (65–145 days) that matches your water supply.\n• Buy seeds and fertilizers before peak season and check mandi prices before selling.`
}

function detectTopic(prompt, crops = [], hasAttachment = false) {
  const lower = String(prompt || '').trim().toLowerCase()
  if (!lower && !hasAttachment) return 'overview'
  if (/^(hi|hello|hey|namaste|good morning|good afternoon|good evening|హలో|నమస్తే)(\s+guys|\s+team|\s+all|\s+agriman|\s+bot|\s+ai)?[!.\s]*$/i.test(lower)) {
    return 'greeting'
  }
  if (/^(thanks|thank you|ok|okay|nice|great|cool|thnx|ధన్యవాదాలు)[!.\s]*$/i.test(lower)) {
    return 'thanks'
  }
  if (/\b(help|what can you do|capabilities|features|how to use|commands)\b|సహాయం|ఏమి చేయగలవు/i.test(lower)) {
    return 'help'
  }
  const actionIntent = parseChatActionIntent(prompt)
  if (actionIntent) {
    return 'action'
  }
  if (isAdvisoryQuestion(lower, hasAttachment)) {
    return 'advisory'
  }
  if (crops.some((c) => c?.crop && lower.includes(String(c.crop).split('(')[0].trim().toLowerCase()))) {
    return 'profitability'
  }
  if (/farmer|farmers|రైతు|రైతులు/i.test(lower)) return 'farmers'
  if (/farms\b|my farm|farm area|farm list|acres|land|ఫామ్|భూమి/i.test(lower) && !/overview|summary|profit|income|expense|stock|sales/i.test(lower)) {
    return 'farms'
  }
  if (/roi|profit\/acre|cost\/acre|income\/acre|cost\/kg|selling price|profitability|లాభం|ఎకరా/i.test(lower)) return 'profitability'
  if (/pest|disease|leaf|folder|whitefly|bollworm|armyworm|spray|పురుగు|తెగులు/i.test(lower)) return 'pest'
  if (/purchase|purchases|supplier|suppliers|dealer|vendor|కొనుగోలు/i.test(lower)) return 'purchases'
  if (/stock|inventory|urea|reorder|warehouse|godown|product|స్టాక్|నిల్వ/i.test(lower)) return 'inventory'
  if (/sale|sales|buyer|customer|receivable|mandi|collection|అమ్మకా|బకాయి/i.test(lower)) return 'sales'
  if (/labour|labor|worker|wage|attendance|machinery|tractor|diesel|కూలీ|యంత్ర/i.test(lower)) return 'operations'
  if (/loan|loans|emi|borrowing|credit|రుణ/i.test(lower)) return 'loans'
  if (/expense|expenses|spending|cost|ఖర్చు/i.test(lower) && !/income|profit/i.test(lower)) return 'expenses'
  if (/report|reports|p&l|cash flow|రిపోర్ట్/i.test(lower)) return 'reports'
  if (/income|profit|loss|cash|finance|bank|revenue|ఆదాయం|ఆర్థిక/i.test(lower)) return 'finance'
  if (/crop|crops|kharif|rabi|variety|soil|irrigat|sowing|harvest|పంట|ఖరీఫ్|రబీ/i.test(lower)) return 'crop'
  return 'overview'
}

function buildFallbackPestAdvisories(cropNames = []) {
  const all = [
    { name: 'Whitefly & Bollworm', crop: 'Cotton', signs: 'Honeydew on leaves, curling, bored squares/bolls', action: 'Install yellow sticky & pheromone traps; monitor ETL before neem or recommended spray.' },
    { name: 'Leaf Folder & BPH', crop: 'Paddy (Rice)', signs: 'Folded leaves with white streaks, hopperburn patches', action: 'Avoid excess nitrogen, maintain alternate wetting/drying, use light traps.' },
    { name: 'Thrips & Mites', crop: 'Chilli', signs: 'Upward/downward leaf curl and silvering', action: 'Maintain field sanitation, blue/yellow sticky traps, scout apical shoots weekly.' },
    { name: 'Fall Armyworm', crop: 'Maize', signs: 'Windowpane feeding and ragged whorl leaves', action: 'Scout 20 plants/acre weekly at whorl stage; apply targeted biocontrol early.' },
  ]
  const normalized = cropNames.map((n) => String(n || '').toLowerCase())
  const matched = all.filter((a) => normalized.some((n) => n.includes(a.crop.split('(')[0].trim().toLowerCase())))
  return matched.length > 0 ? matched : all.slice(0, 3)
}

function buildChatActionsForTopic(topic, actionIntent = null) {
  if (actionIntent) {
    const labelMap = {
      income: 'Open Add Income Form',
      expense: 'Open Add Expense Form',
      farmer: 'Open Register Farmer Form',
      purchase: 'Open Record Purchase Form',
      sale: 'Open Record Sale Form',
      report: 'Open Report Generator',
    }
    return [
      {
        type: 'navigate',
        target: 'actions',
        workflowKey: actionIntent.workflowKey,
        label: labelMap[actionIntent.workflowKey] || 'Open Action Form',
      },
    ]
  }

  switch (topic) {
    case 'profitability':
    case 'crop':
    case 'farmers':
    case 'farms':
      return [{ type: 'navigate', target: 'intelligence', subTab: 'agri', label: 'Open Crop Intelligence' }]
    case 'finance':
    case 'expenses':
    case 'loans':
      return [
        { type: 'navigate', target: 'intelligence', subTab: 'finance', label: 'Open Financial Charts' },
        { type: 'navigate', target: 'actions', workflowKey: topic === 'expenses' ? 'expense' : 'income', label: topic === 'expenses' ? 'Add Expense' : 'Add Income' },
      ]
    case 'inventory':
    case 'purchases':
      return [
        { type: 'navigate', target: 'intelligence', subTab: 'inventory', label: 'Open Inventory Alerts' },
        { type: 'navigate', target: 'actions', workflowKey: 'purchase', label: 'Record Purchase' },
      ]
    case 'sales':
      return [
        { type: 'navigate', target: 'intelligence', subTab: 'sales', label: 'Open Sales & Receivables' },
        { type: 'navigate', target: 'actions', workflowKey: 'sale', label: 'Record Sale' },
      ]
    case 'reports':
      return [{ type: 'navigate', target: 'actions', workflowKey: 'report', label: 'Open Report Generator' }]
    default:
      return [{ type: 'navigate', target: 'intelligence', subTab: 'agri', label: 'Open Intelligence Dashboard' }]
  }
}

async function buildLiveIntelligenceFromExistingApis() {
  const [
    summaryRes,
    monthlyRes,
    lowStockRes,
    cropProfRes,
    seasonsRes,
    inventoryRes,
    productsRes,
    salesAnalyticsRes,
    receivablesRes,
    purchasesRes,
    loanSummaryRes,
  ] = await Promise.all([
    safeGet('/api/Dashboard/summary'),
    safeGet('/api/Dashboard/monthly-income-expense'),
    safeGet('/api/Dashboard/low-stock-items'),
    safeGet('/api/crop-profitability'),
    safeGet('/api/CropSeason'),
    safeGet('/api/Inventory?page=1&pageSize=100'),
    safeGet('/api/Products?page=1&pageSize=100'),
    safeGet('/api/Sales/analytics'),
    safeGet('/api/Sales/receivables'),
    safeGet('/api/Purchases'),
    safeGet('/api/Loan/summary'),
  ])

  const anyLiveSuccess = Boolean(
    summaryRes || monthlyRes || lowStockRes || cropProfRes || seasonsRes || inventoryRes || salesAnalyticsRes
  )
  if (!anyLiveSuccess) {
    throw new Error('AGRIMAN backend APIs could not be reached.')
  }

  const cropsList = Array.isArray(cropProfRes?.crops) ? cropProfRes.crops : []
  const seasonsList = extractRows(seasonsRes)
  const lowStockList = extractRows(lowStockRes)
  const stockList = extractRows(inventoryRes)
  const productList = extractRows(productsRes)
  const purchaseList = extractRows(purchasesRes)
  const monthlyRaw = extractRows(monthlyRes)

  const totalIncome = Number(summaryRes?.totalIncome ?? 0)
  const totalExpenses = Number(summaryRes?.totalExpenditure ?? summaryRes?.totalExpenses ?? 0)
  const netProfit = Number(summaryRes?.netProfit ?? (totalIncome - totalExpenses))
  const margin = totalIncome > 0 ? Number(((netProfit / totalIncome) * 100).toFixed(2)) : 0

  const areaFromSummary = Array.isArray(summaryRes?.totalFarmArea) && summaryRes.totalFarmArea[0]
    ? Number(summaryRes.totalFarmArea[0].totalArea ?? 0)
    : 0
  const totalCultivatedAcres = Number(cropProfRes?.summary?.totalAreaAcres ?? 0) || areaFromSummary

  const activeSeason = seasonsList.find((s) => String(s.status || '').toLowerCase() !== 'cancelled')?.seasonName || 'Current Season'

  const cropPerformance = cropsList.slice(0, 12).map((c) => ({
    cropId: c.cropId ?? null,
    crop: c.crop || 'Crop',
    season: (Array.isArray(c.seasons) && c.seasons[0]) || c.cropType || 'Kharif',
    areaAcres: Number(c.areaAcres ?? 0),
    totalIncome: Number(c.totalIncome ?? 0),
    totalExpenses: Number(c.totalExpenses ?? 0),
    netProfit: Number(c.netProfit ?? 0),
    profitPerAcre: Number(c.metrics?.profitPerAcre ?? 0),
    roiPercent: Number(c.metrics?.roiPercent ?? 0),
    status: c.profitStatus || 'Active',
  }))

  const pestAdvisories = buildFallbackPestAdvisories(cropPerformance.map((c) => c.crop))

  const monthlyData = monthlyRaw.map((m) => ({
    month: m.monthName || String(m.month || ''),
    income: Number(m.totalIncome ?? m.income ?? 0),
    expense: Number(m.totalExpenses ?? m.expense ?? 0),
    cashFlow: Number(m.netProfit ?? ((m.totalIncome ?? 0) - (m.totalExpenses ?? 0))),
  }))

  const lowStockItems = lowStockList.slice(0, 10).map((item) => ({
    productId: item.productId || item.id || 0,
    item: item.productName || item.itemName || 'Product',
    category: item.category || 'Farm Supplies',
    unit: item.unit || 'Units',
    stock: Number(item.currentStock ?? 0),
    reorder: Number(item.reorderLevel ?? item.minThreshold ?? 0),
    status: Number(item.currentStock ?? 0) <= 0 ? 'Critical' : (item.status || 'Low Stock'),
  }))

  const movementMap = new Map()
  stockList.forEach((s) => {
    const cat = s.categoryName || s.product?.category?.name || 'General'
    const curr = movementMap.get(cat) || { category: cat, purchased: 0, used: 0 }
    curr.purchased += Number(s.currentStock ?? 0)
    movementMap.set(cat, curr)
  })

  const salesSummary = salesAnalyticsRes?.summary || {}
  const salesTrend = (Array.isArray(salesAnalyticsRes?.monthlyTrend) ? salesAnalyticsRes.monthlyTrend : []).map((m) => ({
    month: m.monthLabel || `${m.month}/${m.year}`,
    sales: Number(m.netAmount ?? m.grossAmount ?? 0),
  }))

  const byBuyer = Array.isArray(salesAnalyticsRes?.byBuyer) ? salesAnalyticsRes.byBuyer : []
  const customers = byBuyer.slice(0, 10).map((b) => {
    const pending = Number(b.outstandingAmount ?? 0)
    const received = Number(b.amountReceived ?? 0)
    const total = Number(b.netAmount ?? 0)
    return {
      name: b.key || 'Buyer',
      orders: Number(b.salesCount ?? 0),
      totalAmount: total,
      pendingAmount: pending,
      total: formatInr(total),
      pending: formatInr(pending),
      status: pending <= 0.01 ? 'Paid' : received > 0 ? 'Partial' : 'Pending',
    }
  })

  const totalSales = Number(salesSummary.totalNetAmount ?? summaryRes?.totalSales ?? 0)
  const collected = Number(receivablesRes?.totalReceived ?? salesSummary.paidAmount ?? 0)
  const pendingReceivables = Number(receivablesRes?.totalOutstanding ?? salesSummary.pendingAmount ?? summaryRes?.outstandingReceivables ?? 0)
  const collectionRate = totalSales > 0 ? Number(((collected / totalSales) * 100).toFixed(1)) : 0

  const outstandingLoans = Number(
    loanSummaryRes?.totalOutstandingPrincipal ?? loanSummaryRes?.totalOutstanding ?? loanSummaryRes?.outstandingAmount ?? 0
  )
  const activeLoansCount = Number(loanSummaryRes?.activeLoansCount ?? loanSummaryRes?.activeCount ?? 0)

  return {
    generatedAtUtc: new Date().toISOString(),
    isLiveData: true,
    dataSource: 'live-api-aggregation',
    agricultural: {
      activeSeason,
      totalCrops: Number(cropProfRes?.summary?.totalCrops ?? summaryRes?.activeCrops ?? summaryRes?.activeCropsCount ?? cropPerformance.length),
      activeSeasonsCount: seasonsList.filter((s) => String(s.status || '').toLowerCase() !== 'cancelled').length,
      totalCultivatedAcres,
      pestAdvisoriesCount: pestAdvisories.length,
      cropPerformance,
      pestAdvisories,
    },
    financial: {
      totalIncome,
      totalExpenses,
      netProfit,
      profitMarginPercent: margin,
      outstandingLoans,
      activeLoansCount,
      monthlyData,
    },
    inventory: {
      trackedProducts: productList.length || stockList.length,
      lowStockCount: Number(summaryRes?.lowStockCount ?? lowStockItems.length),
      totalPurchases: Number(summaryRes?.totalPurchases ?? purchaseList.reduce((sum, p) => sum + Number(p.totalAmount ?? 0), 0)),
      stockValue: Number(summaryRes?.inventoryValuation ?? 0),
      lowStockItems,
      movementData: [...movementMap.values()].slice(0, 8),
    },
    sales: {
      totalSales,
      totalOrders: Number(salesSummary.totalSalesCount ?? 0),
      activeCustomers: customers.length,
      collectedAmount: collected,
      pendingReceivables,
      collectionRatePercent: collectionRate,
      salesTrend,
      customers,
    },
  }
}

async function buildLiveChatFromExistingApis({ message, language = 'en', attachmentName, variantIndex = 0 }) {
  language = resolveRequestedLanguage(message, language)
  const [intel, cropProfRes, farmersRes, farmsRes] = await Promise.all([
    buildLiveIntelligenceFromExistingApis(),
    safeGet('/api/crop-profitability'),
    safeGet('/api/Farmers'),
    safeGet('/api/Farms'),
  ])

  const crops = Array.isArray(cropProfRes?.crops) ? cropProfRes.crops : []
  const farmers = extractRows(farmersRes)
  const farms = extractRows(farmsRes)
  const actionIntent = parseChatActionIntent(message)
  const topic = detectTopic(message, crops, Boolean(attachmentName))
  const lower = String(message || '').toLowerCase()
  const prefix = attachmentName ? `[Attached: ${attachmentName}] ` : ''

  const highlights = [
    { label: 'Total Income', value: formatInr(intel.financial.totalIncome), tone: 'positive' },
    { label: 'Total Expenses', value: formatInr(intel.financial.totalExpenses), tone: 'neutral' },
    { label: 'Net Profit', value: formatInr(intel.financial.netProfit), tone: intel.financial.netProfit >= 0 ? 'positive' : 'warning' },
    { label: 'Low Stock', value: String(intel.inventory.lowStockCount), tone: intel.inventory.lowStockCount > 0 ? 'warning' : 'positive' },
  ]

  let reply = ''
  let pendingAction = null
  let suggestedFollowUps = language === 'te'
    ? ['మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి', 'తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?', 'Cotton పంట లాభం ఎంత?']
    : ['Show Cotton profitability & ROI', 'How many farmers do we have?', 'Which inventory items are low in stock?']

  if (topic === 'thanks') {
    reply = language === 'te'
      ? `${prefix}మీకు ఎల్లప్పుడూ సహాయం చేయడానికి సిద్ధంగా ఉన్నాను! పంటలు, ఆదాయం, ఖర్చులు లేదా స్టాక్ గురించి ఏదైనా అడగండి.`
      : `${prefix}You're welcome! Ask anytime about crops, farmers, income, expenses, loans, inventory, or quick actions like "add expense Fertilizer 4500".`
  } else if (topic === 'help') {
    reply = language === 'te'
      ? `${prefix}నేను AGRIMAN AI Pro Chatbot. మీ లైవ్ డేటాతో ఇవి చేయగలను:\n• ఫామ్, రైతులు & పంటల వివరాలు (Cotton, Paddy, Chilli P&L & ROI)\n• ఆదాయం, ఖర్చులు, రుణాలు & సేల్స్ బకాయిలు\n• లో-స్టాక్ అలర్ట్స్, కొనుగోళ్లు & సప్లయర్స్\n• డైరెక్ట్ చాట్ యాక్షన్స్: ఉదా. "add expense Fertilizer 4500"`
      : `${prefix}I'm your live AGRIMAN AI Pro Chatbot! Here's what I can do right here in chat:\n• Farm & People: farmers list, farms & cultivated acres\n• Crops & P&L: profitability, cost/acre, profit/acre, ROI %\n• Finance: live income, expenses breakdown, loans & reports\n• Inventory & Sales: low stock alerts, suppliers, buyers & receivables\n• Direct Chat Actions: type "add expense Fertilizer 4500" or "add income Cotton Sales 50000" to save directly!`
    suggestedFollowUps = language === 'te'
      ? ['ఎంత మంది రైతులు ఉన్నారు?', 'పంటల లాభాలు & ROI చూపండి', 'అమ్మకాలు & బకాయిలు చూపండి']
      : ['How many farmers do we have?', 'Show crop profitability & ROI', 'Show loans summary']
  } else if (topic === 'action' && actionIntent) {
    if (actionIntent.readyToSave) {
      pendingAction = actionIntent
      reply = language === 'te'
        ? `${prefix}మీ వివరాలను సిద్ధం చేశాను:\n• ${actionIntent.summary}\nక్రింద ఉన్న "Confirm & Save" బటన్ నొక్కితే AGRIMAN డేటాబేస్ లో సేవ్ అవుతుంది.`
        : `${prefix}Ready to save this to your live AGRIMAN database:\n• ${actionIntent.summary}\nClick "Confirm & Save to AGRIMAN" below, or open the full form to edit more fields.`
    } else {
      const exampleMap = {
        expense: 'add expense Fertilizer 4500 Cotton',
        income: 'add income Cotton Sales 50000',
        farmer: 'Click "Open Register Farmer Form" below',
        purchase: 'Click "Open Record Purchase Form" below',
        sale: 'Click "Open Record Sale Form" below',
        report: 'Click "Open Report Generator" below',
      }
      reply = language === 'te'
        ? `${prefix}${actionIntent.workflowKey} నమోదు చేయడానికి క్రింది ఫారమ్ బటన్ నొక్కండి, లేదా చాట్ లో ఇలా టైప్ చేయండి:\n• "${exampleMap[actionIntent.workflowKey] || ''}"`
        : `${prefix}You can open the guided "${actionIntent.workflowKey}" workflow directly using the button below, or type it in chat like:\n• "${exampleMap[actionIntent.workflowKey] || ''}"`
    }
    suggestedFollowUps = ['Give me a live farm overview', 'Summarize farm income vs expenses']
  } else if (topic === 'farmers') {
    const farmerLines = farmers.slice(0, 8).map((f) => {
      const name = f.farmerName || f.name || f.fullName || 'Farmer'
      const rawAddr = typeof f.address === 'object' && f.address !== null
        ? (f.address.village || f.address.city || f.address.district || '')
        : (f.address || '')
      const village = String(f.village || f.city || rawAddr || '—').trim() || '—'
      const land = Number(f.totalLand ?? f.landAcres ?? 0)
      return `• ${name} (${village}${land > 0 ? `, ${land} Acres` : ''})`
    })
    reply = language === 'te'
      ? `${prefix}లైవ్ రైతుల వివరాలు: మొత్తం ${farmers.length} మంది రైతులు నమోదయ్యారు.\n${farmerLines.length ? farmerLines.join('\n') : '• రైతుల వివరాలు ఇంకా లేవు.'}`
      : `${prefix}Live Farmers Registry: ${farmers.length} registered farmer(s) across ${farms.length} farm(s):\n${farmerLines.length ? farmerLines.join('\n') : '• No farmer records found yet.'}`
    suggestedFollowUps = ['List registered farms', 'Show crop profitability & ROI', 'Register a farmer']
  } else if (topic === 'farms') {
    const farmLines = farms.slice(0, 8).map((f) => {
      const name = f.farmName || f.name || 'Farm'
      const locObj = typeof f.location === 'object' && f.location !== null
        ? (f.location.village || f.location.city || f.location.district || '')
        : (f.location || '')
      const loc = String(f.village || locObj || '').trim()
      const acres = Number(f.totalArea ?? f.totalAcres ?? f.area ?? 0)
      return `• ${name}${loc ? ` (${loc})` : ''}${acres > 0 ? ` — ${acres} Acres` : ''}`
    })
    reply = language === 'te'
      ? `${prefix}లైవ్ ఫామ్స్ వివరాలు (${farms.length} ఫామ్స్, సాగు భూమి ${intel.agricultural.totalCultivatedAcres} ఎకరాలు):\n${farmLines.length ? farmLines.join('\n') : '• ఫామ్స్ వివరాలు ఇంకా లేవు.'}`
      : `${prefix}Live Farms Summary (${farms.length} farm(s), ${intel.agricultural.totalCultivatedAcres} cultivated acres):\n${farmLines.length ? farmLines.join('\n') : '• No farm records found yet.'}`
    suggestedFollowUps = ['How many farmers do we have?', 'Show crop profitability & ROI']
  } else if (topic === 'loans') {
    reply = language === 'te'
      ? `${prefix}లైవ్ రుణాల (Loans) సారాంశం:\n• బాకీ ఉన్న మొత్తం రుణం: ${formatInr(intel.financial.outstandingLoans)}\n• యాక్టివ్ రుణాలు: ${intel.financial.activeLoansCount}\n• మొత్తం నికర లాభం: ${formatInr(intel.financial.netProfit)}`
      : `${prefix}Live Loans Summary:\n• Outstanding Loan Principal: ${formatInr(intel.financial.outstandingLoans)}\n• Active Loans: ${intel.financial.activeLoansCount}\n• Current Net Profit: ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin)`
    suggestedFollowUps = ['Summarize farm income vs expenses', 'Summarize sales & pending receivables']
  } else if (topic === 'expenses') {
    const expRes = await safeGet('/api/expenses')
    const expRows = extractRows(expRes)
    const byCat = new Map()
    expRows.forEach((e) => {
      const cat = e.expenseCategory || e.categoryName || e.category || 'Other'
      byCat.set(cat, (byCat.get(cat) || 0) + Number(e.amount ?? e.totalAmount ?? 0))
    })
    const catLines = [...byCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([cat, amt]) => `• ${cat}: ${formatInr(amt)}`)
    reply = language === 'te'
      ? `${prefix}లైవ్ ఖర్చుల సారాంశం (మొత్తం ${formatInr(intel.financial.totalExpenses)}):\n${catLines.length ? catLines.join('\n') : '• ఇటీవలి ఖర్చులు లేవు.'}`
      : `${prefix}Live Expenses Summary (Total: ${formatInr(intel.financial.totalExpenses)} across ${expRows.length} entries):\n${catLines.length ? catLines.join('\n') : '• Check dashboard or Action Centre to record expenses.'}`
    suggestedFollowUps = ['add expense Fertilizer 4500', 'Show crop profitability & ROI', 'Summarize farm income vs expenses']
  } else if (topic === 'purchases') {
    const [purchasesRes, suppliersRes] = await Promise.all([safeGet('/api/Purchases'), safeGet('/api/Suppliers')])
    const purchases = extractRows(purchasesRes)
    const suppliers = extractRows(suppliersRes)
    const supNames = suppliers.slice(0, 5).map((s) => s.supplierName || s.name).filter(Boolean)
    reply = language === 'te'
      ? `${prefix}లైవ్ కొనుగోళ్లు & సప్లయర్స్:\n• మొత్తం కొనుగోళ్లు: ${formatInr(intel.inventory.totalPurchases)} (${purchases.length} బిల్లులు)\n• నమోదైన సప్లయర్స్: ${suppliers.length}${supNames.length ? ` (${supNames.join(', ')})` : ''}`
      : `${prefix}Live Purchases & Suppliers:\n• Total Purchases: ${formatInr(intel.inventory.totalPurchases)} (${purchases.length} order(s))\n• Registered Suppliers: ${suppliers.length}${supNames.length ? ` — ${supNames.join(', ')}` : ''}`
    suggestedFollowUps = ['Which inventory items are low in stock?', 'Record Purchase']
  } else if (topic === 'operations') {
    const [labourRes, machineryRes] = await Promise.all([safeGet('/api/Labour'), safeGet('/api/Machinery')])
    const labourers = extractRows(labourRes)
    const machines = extractRows(machineryRes)
    reply = language === 'te'
      ? `${prefix}లైవ్ కూలీలు & యంత్రాల (Labour & Machinery) వివరాలు:\n• నమోదైన కూలీలు: ${labourers.length}\n• యంత్రాలు/పరికరాలు: ${machines.length}\n• మొత్తం ఖర్చులు: ${formatInr(intel.financial.totalExpenses)}`
      : `${prefix}Live Operations Summary (Labour & Machinery):\n• Workforce: ${labourers.length} labour record(s)\n• Machinery & Equipment: ${machines.length} unit(s)\n• Overall Farm Expenses: ${formatInr(intel.financial.totalExpenses)}`
    suggestedFollowUps = ['Show expenses breakdown', 'Show crop profitability & ROI']
  } else if (topic === 'reports') {
    reply = language === 'te'
      ? `${prefix}లైవ్ రిపోర్ట్ సారాంశం:\n• P&L: ఆదాయం ${formatInr(intel.financial.totalIncome)} − ఖర్చులు ${formatInr(intel.financial.totalExpenses)} = నికర లాభం ${formatInr(intel.financial.netProfit)}\n• స్టాక్ విలువ: ${formatInr(intel.inventory.stockValue)} | రావాల్సిన బకాయిలు: ${formatInr(intel.sales.pendingReceivables)}`
      : `${prefix}Live AGRIMAN Report Snapshot:\n• Profit & Loss: Income ${formatInr(intel.financial.totalIncome)} − Expenses ${formatInr(intel.financial.totalExpenses)} = Net Profit ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin)\n• Crop P&L: ${intel.agricultural.totalCrops} tracked crops across ${intel.agricultural.totalCultivatedAcres} acres\n• Receivables: ${formatInr(intel.sales.pendingReceivables)} pending | Stock Value: ${formatInr(intel.inventory.stockValue)}`
    suggestedFollowUps = ['Open Report Generator', 'Show crop profitability & ROI']
  } else if (topic === 'greeting' || topic === 'overview') {
    const topCrop = crops.find((c) => c.totalIncome > 0 || c.totalExpenses > 0)
    if (language === 'te') {
      reply = `${prefix}నమస్తే! AGRIMAN AI Pro లైవ్ డేటాతో కనెక్ట్ అయ్యింది (${farms.length} ఫామ్స్, ${farmers.length} మంది రైతులు):\n• మొత్తం ఆదాయం: ${formatInr(intel.financial.totalIncome)} | ఖర్చులు: ${formatInr(intel.financial.totalExpenses)} | నికర లాభం: ${formatInr(intel.financial.netProfit)}\n• అమ్మకాలు: ${formatInr(intel.sales.totalSales)} | రావాల్సిన బకాయిలు: ${formatInr(intel.sales.pendingReceivables)}\n• స్టాక్ అలర్ట్స్: ${intel.inventory.lowStockCount} వస్తువులు తక్కువగా ఉన్నాయి` +
        (topCrop ? `\n• టాప్ పంట: ${topCrop.crop} (నికర లాభం ${formatInr(topCrop.netProfit)}, ROI ${topCrop.metrics?.roiPercent ?? 0}%)` : '')
    } else if (variantIndex % 2 === 1) {
      reply = `${prefix}Hello! Here is your live AGRIMAN snapshot across ${farms.length} farm(s) and ${farmers.length} farmer(s):\n• Net Profit: ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin) from ${formatInr(intel.financial.totalIncome)} income and ${formatInr(intel.financial.totalExpenses)} expenses\n• Sales: ${intel.sales.totalOrders} orders totaling ${formatInr(intel.sales.totalSales)} (${formatInr(intel.sales.pendingReceivables)} pending)\n• Inventory: ${intel.inventory.trackedProducts} products, ${intel.inventory.lowStockCount} low-stock alert(s).`
    } else {
      reply = `${prefix}Hello! AGRIMAN AI Pro is connected to your live farm data (${farms.length} farm(s), ${farmers.length} farmer(s), ${intel.agricultural.totalCrops} crops):\n• Financial Summary: Income ${formatInr(intel.financial.totalIncome)} | Expenses ${formatInr(intel.financial.totalExpenses)} | Net Profit ${formatInr(intel.financial.netProfit)}\n• Sales & Receivables: ${formatInr(intel.sales.totalSales)} total sales (${formatInr(intel.sales.pendingReceivables)} pending)\n• Inventory Alerts: ${intel.inventory.lowStockCount} low-stock item(s) (Stock value ${formatInr(intel.inventory.stockValue)})` +
        (topCrop ? `\n• Top Crop: ${topCrop.crop} — Net Profit ${formatInr(topCrop.netProfit)}, ROI ${topCrop.metrics?.roiPercent ?? 0}%.` : '')
    }
  } else if (topic === 'advisory') {
    reply = buildAdvisoryReply(message, language, intel, attachmentName)
    suggestedFollowUps = ['Suggest fertilizer & soil tips', 'Suggest best crops for winter']
  } else if (topic === 'profitability' || topic === 'crop') {
    const matched = crops.find((c) => lower.includes(String(c.crop || '').split('(')[0].trim().toLowerCase()))
    if (matched) {
      reply = language === 'te'
        ? `${prefix}${matched.crop} లైవ్ P&L (${matched.areaDisplay || `${matched.areaAcres} Acres`}):\n• ఆదాయం: ${formatInr(matched.totalIncome)} | ఖర్చులు: ${formatInr(matched.totalExpenses)} | నికర లాభం: ${formatInr(matched.netProfit)}\n• Cost/Acre: ${formatInr(matched.metrics?.costPerAcre)} | Profit/Acre: ${formatInr(matched.metrics?.profitPerAcre)} | ROI: ${matched.metrics?.roiPercent ?? 0}%`
        : `${prefix}${matched.crop} — Live Crop P&L (${matched.areaDisplay || `${matched.areaAcres} Acres`}):\n• Income: ${formatInr(matched.totalIncome)} | Expenses: ${formatInr(matched.totalExpenses)} | Net Profit: ${formatInr(matched.netProfit)}\n• Breakdown: Seeds ${formatInr(matched.expensesByCategory?.seeds)}, Fertilizer ${formatInr(matched.expensesByCategory?.fertilizer)}, Pesticides ${formatInr(matched.expensesByCategory?.pesticides)}, Labour ${formatInr(matched.expensesByCategory?.labour)}, Diesel ${formatInr(matched.expensesByCategory?.diesel)}, Machinery ${formatInr(matched.expensesByCategory?.machinery)}, Transport ${formatInr(matched.expensesByCategory?.transport)}\n• Metrics: Cost/Acre ${formatInr(matched.metrics?.costPerAcre)} | Income/Acre ${formatInr(matched.metrics?.incomePerAcre)} | Profit/Acre ${formatInr(matched.metrics?.profitPerAcre)} | ROI ${matched.metrics?.roiPercent ?? 0}%`
    } else {
      const topLines = intel.agricultural.cropPerformance.slice(0, 5)
        .map((c) => `• ${c.crop} (${c.areaAcres} Acres): Income ${formatInr(c.totalIncome)}, Expenses ${formatInr(c.totalExpenses)}, Net Profit ${formatInr(c.netProfit)}, ROI ${c.roiPercent}%`)
      reply = `${prefix}${language === 'te' ? 'లైవ్ పంటల లాభాలు:' : 'Live Crop Performance:'}\n${topLines.length ? topLines.join('\n') : '• No crop financial records found yet.'}`
    }
  } else if (topic === 'inventory') {
    const lowLines = intel.inventory.lowStockItems.slice(0, 6)
      .map((i) => `• ${i.item}: ${i.stock} ${i.unit} left (Reorder ${i.reorder} — ${i.status})`)
    reply = `${prefix}${language === 'te' ? 'లైవ్ ఇన్వెంటరీ సారాంశం' : 'Live Inventory Summary'} (${intel.inventory.trackedProducts} products, Stock Value ${formatInr(intel.inventory.stockValue)}, Low Stock: ${intel.inventory.lowStockCount}):\n${lowLines.length ? lowLines.join('\n') : '• All inventory items are sufficiently stocked.'}`
  } else if (topic === 'sales') {
    const custLines = intel.sales.customers.slice(0, 5)
      .map((c) => `• ${c.name}: ${c.orders} order(s), Total ${c.total}, Pending ${c.pending} (${c.status})`)
    reply = `${prefix}${language === 'te' ? 'లైవ్ అమ్మకాలు & బకాయిలు' : 'Live Sales & Receivables'}: Total ${formatInr(intel.sales.totalSales)} (${intel.sales.totalOrders} orders) | Collected ${formatInr(intel.sales.collectedAmount)} (${intel.sales.collectionRatePercent}%) | Pending ${formatInr(intel.sales.pendingReceivables)}\n${custLines.length ? custLines.join('\n') : '• No buyer sales recorded yet.'}`
  } else if (topic === 'finance') {
    reply = language === 'te'
      ? `${prefix}లైవ్ ఆర్థిక సారాంశం: ఆదాయం ${formatInr(intel.financial.totalIncome)} | ఖర్చులు ${formatInr(intel.financial.totalExpenses)} | నికర లాభం ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}%) | యాక్టివ్ రుణాలు: ${formatInr(intel.financial.outstandingLoans)}`
      : `${prefix}Live Financial Summary: Total Income ${formatInr(intel.financial.totalIncome)} | Total Expenses ${formatInr(intel.financial.totalExpenses)} | Net Profit ${formatInr(intel.financial.netProfit)} (${intel.financial.profitMarginPercent}% margin) | Outstanding Loans: ${formatInr(intel.financial.outstandingLoans)}.`
  } else {
    const pestLines = intel.agricultural.pestAdvisories.slice(0, 3)
      .map((p) => `• ${p.name} (${p.crop}): ${p.action}`)
    reply = `${prefix}${language === 'te' ? 'పంట సంరక్షణ & పురుగుల సూచనలు:' : 'AGRIMAN Pest & Crop Care Guidance:'}\n${pestLines.join('\n')}`
  }

  return {
    reply,
    topic,
    dataSource: 'live-api-aggregation',
    isLiveData: true,
    language,
    generatedAtUtc: new Date().toISOString(),
    highlights: topic === 'advisory' ? [] : highlights,
    actions: topic === 'advisory' ? [] : buildChatActionsForTopic(topic, actionIntent),
    pendingAction,
    suggestedFollowUps,
  }
}

function enrichResponseWithChatCapabilities(message, response) {
  const actionIntent = parseChatActionIntent(message)
  const topic = response?.topic || detectTopic(message)
  return {
    ...response,
    actions: Array.isArray(response?.actions) && response.actions.length > 0
      ? response.actions
      : buildChatActionsForTopic(topic, actionIntent),
    pendingAction: response?.pendingAction || (actionIntent?.readyToSave ? actionIntent : null),
    suggestedFollowUps: Array.isArray(response?.suggestedFollowUps) && response.suggestedFollowUps.length > 0
      ? response.suggestedFollowUps
      : ['Show crop profitability & ROI', 'How many farmers do we have?', 'Which inventory items are low in stock?'],
  }
}

export const aiProService = {
  async sendChatMessage({
    message,
    language = 'en',
    conversationId,
    attachmentName,
    attachmentData,
    attachmentMimeType,
    variantIndex = 0,
    history = [],
    persistHistory = true,
    signal,
  }) {
    const effectiveLang = resolveRequestedLanguage(message, language)
    const actionIntent = parseChatActionIntent(message)
    const localTopic = detectTopic(message, [], Boolean(attachmentName))
    const canTryAiPro = await shouldTryAiProBackend()

    if (canTryAiPro) {
      try {
        const payload = { message, language: effectiveLang, conversationId, attachmentName, variantIndex, persistHistory, history }
        if (attachmentData) {
          payload.attachmentData = attachmentData
          if (attachmentMimeType) {
            payload.attachmentMimeType = attachmentMimeType
          }
        }
        const res = await api.post('/api/ai-pro/chat', payload, {
          signal,
          timeout: attachmentData ? 60000 : 30000,
        })
        const backendTopic = String(res.data?.topic || '').toLowerCase()
        const isAiLlmReply = String(res.data?.dataSource || '').startsWith('ai-')
        const replyText = String(res.data?.reply || '')
        const teluguChars = (replyText.match(/[\u0C00-\u0C7F]/g) || []).length
        const missingRequestedTelugu = effectiveLang === 'te' && teluguChars < replyText.length * 0.25
        if (localTopic === 'advisory' && !isAiLlmReply && (backendTopic !== 'advisory' || missingRequestedTelugu)) {
          const directAdvisory = buildAdvisoryReply(message, effectiveLang, null, attachmentName)
          return {
            ...res.data,
            reply: directAdvisory,
            topic: 'advisory',
            dataSource: 'agriman-advisory-guide',
            isLiveData: false,
            language: effectiveLang,
            highlights: [],
            actions: [],
            pendingAction: null,
            suggestedFollowUps:
              effectiveLang === 'te'
                ? ['వేసవి పంటలు తెలుగులో', 'ఏ పంట ఎక్కువ లాభం ఇస్తుంది?']
                : ['Estimation profit for cotton', 'Which crop gives more profit?'],
          }
        }
        return enrichResponseWithChatCapabilities(message, res.data)
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          throw err
        }
        if (isAuthError(err)) {
          return {
            reply: language === 'te'
              ? 'మీ లైవ్ ఫామ్ డేటా చూడటానికి దయచేసి ముందుగా AGRIMAN లో లాగిన్ అవ్వండి.'
              : 'Please sign in to AGRIMAN to access your live farm chatbot and database metrics.',
            topic: 'auth',
            dataSource: 'auth-required',
            isLiveData: false,
            language,
            generatedAtUtc: new Date().toISOString(),
            highlights: [],
            actions: [],
            pendingAction: null,
            suggestedFollowUps: [],
          }
        }
        if (!isRouteUnavailableError(err) && err?.response && err?.response?.status < 502) {
          throw new Error(err?.response?.data?.message || err.message || 'AI Pro request failed.')
        }
      }
    }

    // Handle chat-specific rich queries & action intents cleanly against live AGRIMAN endpoints
    try {
      const result = await buildLiveChatFromExistingApis({ message, language, attachmentName, variantIndex })
      return result
    } catch (fallbackErr) {
      if (actionIntent || localTopic === 'help') {
        return {
          reply: language === 'te'
            ? 'ప్రస్తుతం బ్యాకెండ్ కనెక్షన్ అందడం లేదు, కానీ మీరు చాట్ బటన్ల ద్వారా ఫారమ్స్ తెరవవచ్చు.'
            : 'Live backend metrics are temporarily unreachable. Ensure you are logged in and the AGRIMAN API server is online.',
          topic: localTopic,
          dataSource: 'connection-notice',
          isLiveData: false,
          language,
          generatedAtUtc: new Date().toISOString(),
          highlights: [],
          actions: buildChatActionsForTopic(localTopic, actionIntent),
          pendingAction: actionIntent?.readyToSave ? actionIntent : null,
          suggestedFollowUps: language === 'te'
            ? ['లైవ్ ఫామ్ సారాంశం చూపండి', 'సహాయం']
            : ['Give me a live farm overview', 'Help'],
          error: fallbackErr?.message,
        }
      }
      return {
        reply: language === 'te'
          ? 'ప్రస్తుతం AGRIMAN సర్వర్ నుండి లైవ్ డేటా అందడం లేదు. దయచేసి మీరు లాగిన్ అయ్యారో లేదో మరియు సర్వర్ ఆన్‌లో ఉందో చెక్ చేయండి.'
          : 'Unable to reach live AGRIMAN farm data right now. Please make sure you are signed in and the backend API server is running, then try again.',
        topic: 'offline',
        dataSource: 'connection-notice',
        isLiveData: false,
        language,
        generatedAtUtc: new Date().toISOString(),
        highlights: [],
        actions: [],
        pendingAction: null,
        suggestedFollowUps: ['Give me a live farm overview', 'Help'],
      }
    }
  },

  async getIntelligenceData() {
    const canTryAiPro = await shouldTryAiProBackend()
    if (canTryAiPro) {
      try {
        const res = await api.get('/api/ai-pro/intelligence')
        return res.data
      } catch (err) {
        if (!isRouteUnavailableError(err) && err?.response && err?.response?.status < 502) {
          throw new Error(err?.response?.data?.message || err.message || 'Failed to load AI Pro intelligence data.')
        }
      }
    }
    return await buildLiveIntelligenceFromExistingApis()
  },

  async getActionLookups() {
    const canTryAiPro = await shouldTryAiProBackend()
    if (canTryAiPro) {
      try {
        const res = await api.get('/api/ai-pro/action-lookups')
        return res.data
      } catch (err) {
        if (!isRouteUnavailableError(err) && err?.response && err?.response?.status < 502) {
          throw new Error(err?.response?.data?.message || 'Failed to load action lookups.')
        }
      }
    }

    const [farmers, farms, crops, incomeCats, expenseCats, suppliers, buyers, products, units] = await Promise.all([
      safeGet('/api/Farmers'),
      safeGet('/api/Farms'),
      safeGet('/api/Crop'),
      safeGet('/api/Income/categories'),
      safeGet('/api/expense-categories'),
      safeGet('/api/Suppliers'),
      safeGet('/api/Buyers'),
      safeGet('/api/Products?page=1&pageSize=100'),
      safeGet('/api/Units'),
    ])

    return {
      farmers: extractRows(farmers).map((f) => ({ id: f.id, name: f.farmerName || f.name, code: f.farmerCode })),
      farms: extractRows(farms).map((f) => ({ id: f.id, name: f.farmName || f.name })),
      crops: extractRows(crops).map((c) => ({ id: c.id, name: c.cropName || c.name, extra: c.defaultUnit || 'kg' })),
      incomeCategories: extractRows(incomeCats).map((c) => ({ id: c.id, name: c.name })),
      expenseCategories: extractRows(expenseCats).map((c) => ({ id: c.id, name: c.name })),
      suppliers: extractRows(suppliers).map((s) => ({ id: s.id, name: s.supplierName || s.name })),
      buyers: extractRows(buyers).map((b) => ({ id: b.id, name: b.buyerName || b.name })),
      products: extractRows(products).map((p) => ({ id: p.id, name: p.productName || p.name, extra: p.unitShortCode || 'unit' })),
      units: extractRows(units).map((u) => ({ id: u.id, name: u.name, code: u.shortCode })),
    }
  },

  async getConversations(limit = 20) {
    const canTryAiPro = await shouldTryAiProBackend()
    if (!canTryAiPro) return null
    try {
      const res = await api.get(`/api/ai-pro/conversations?limit=${encodeURIComponent(limit)}`)
      const list = Array.isArray(res.data) ? res.data : []
      return list.map((conv) => ({
        id: conv.id,
        title: conv.title || 'Live Farm Assistant',
        language: conv.language || 'en',
        updatedAt: conv.updatedAtUtc
          ? new Date(conv.updatedAtUtc).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
          : 'Today',
        messages: Array.isArray(conv.messages)
          ? conv.messages.map((m) => ({
              id: `srv-${m.id}`,
              serverMessageId: m.id,
              role: m.role || 'assistant',
              text: m.text || '',
              timestamp: m.createdAtUtc
                ? new Date(m.createdAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '',
              isLiveData: m.isLiveData !== false,
              imageUrl: m.imageUrl || null,
              imageName: m.attachmentName || null,
              highlights: Array.isArray(m.highlights) ? m.highlights : [],
              actions: Array.isArray(m.actions) ? m.actions : [],
              pendingAction: m.pendingAction || null,
              suggestedFollowUps: Array.isArray(m.suggestedFollowUps) ? m.suggestedFollowUps : [],
              feedback: m.feedback || null,
            }))
          : [],
      }))
    } catch {
      return null
    }
  },

  async deleteConversation(conversationId) {
    if (!conversationId) return false
    const canTryAiPro = await shouldTryAiProBackend()
    if (!canTryAiPro) return false
    try {
      await api.delete(`/api/ai-pro/conversations/${encodeURIComponent(conversationId)}`)
      return true
    } catch {
      return false
    }
  },

  async clearConversations() {
    const canTryAiPro = await shouldTryAiProBackend()
    if (!canTryAiPro) return false
    try {
      await api.delete('/api/ai-pro/conversations')
      return true
    } catch {
      return false
    }
  },

  async submitMessageFeedback(serverMessageId, feedback) {
    const numericId = Number(serverMessageId)
    if (!Number.isFinite(numericId) || numericId <= 0) return false
    const canTryAiPro = await shouldTryAiProBackend()
    if (!canTryAiPro) return false
    try {
      await api.post(`/api/ai-pro/messages/${numericId}/feedback`, { feedback: feedback || null })
      return true
    } catch {
      return false
    }
  },

  async executeActionWorkflow(workflowKey, values, lookups = {}) {
    const farmers = lookups.farmers || []
    const farms = lookups.farms || []
    const crops = lookups.crops || []
    const incomeCats = lookups.incomeCategories || []
    const expenseCats = lookups.expenseCategories || []
    const suppliers = lookups.suppliers || []
    const buyers = lookups.buyers || []
    const products = lookups.products || []

    const defaultFarmer = farmers[0]
    const defaultFarm = farms[0]

    switch (workflowKey) {
      case 'income': {
        const matchedCat =
          incomeCats.find((c) => c.name.toLowerCase() === String(values.category || '').toLowerCase()) ||
          incomeCats.find((c) => c.name.toLowerCase().includes('crop')) ||
          incomeCats[0]

        if (!matchedCat?.id) {
          throw new Error('No Income Category found in backend. Create an income category first.')
        }

        const matchedCrop = crops.find((c) => c.name.toLowerCase() === String(values.crop || '').toLowerCase())
        const amount = Number(values.amount)
        const payload = {
          incomeDate: `${values.date}T00:00:00`,
          categoryId: Number(matchedCat.id),
          farmerId: values.farmerId ? Number(values.farmerId) : (defaultFarmer?.id ? Number(defaultFarmer.id) : null),
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop || matchedCrop?.name || values.source || 'General',
          buyer: values.buyer || values.source || 'Direct Buyer',
          quantity: 1,
          unit: matchedCrop?.extra || 'Lot',
          rate: amount,
          discount: 0,
          otherCharges: 0,
          paymentMode: values.mode || 'Bank Transfer',
          status: 'Completed',
          remarks: values.source || 'Recorded via AGRIMAN AI Pro',
        }
        const res = await api.post('/api/Income', payload)
        return {
          title: 'Income Recorded',
          reference: res.data?.incomeNo || `ID #${res.data?.id ?? ''}`,
          summary: `${formatInr(amount)} saved under ${matchedCat.name} (${payload.farm}).`,
          data: res.data,
        }
      }

      case 'expense': {
        const matchedCat = expenseCats.find((c) => c.name.toLowerCase().includes(String(values.category || '').toLowerCase()))
        const amount = Number(values.amount)
        const payload = {
          expenseDate: `${values.date}T00:00:00`,
          farmer: values.farmer || defaultFarmer?.name || 'Farm Admin',
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop || crops[0]?.name || 'General',
          expenseCategory: matchedCat?.name || values.category,
          categoryId: matchedCat?.id ? Number(matchedCat.id) : null,
          supplier: values.supplier || suppliers[0]?.name || 'General Supplier',
          description: values.notes?.trim() || `${values.category} expense via AI Pro`,
          amount,
          paymentMode: values.mode || 'Cash',
          status: 'Paid',
        }
        const res = await api.post('/api/expenses', payload)
        return {
          title: 'Expense Recorded',
          reference: res.data?.expenseNo || `ID #${res.data?.id ?? ''}`,
          summary: `${formatInr(amount)} saved for ${payload.expenseCategory} (${payload.crop}).`,
          data: res.data,
        }
      }

      case 'farmer': {
        const payload = {
          farmerName: values.name.trim(),
          mobile: values.mobile.trim(),
          village: values.village.trim(),
          totalLand: values.landAcres ? Number(values.landAcres) : 0,
          status: 'Active',
        }
        const res = await api.post('/api/Farmers', payload)
        const created = res.data?.data || res.data
        return {
          title: 'Farmer Registered',
          reference: created?.farmerCode || `ID #${created?.id ?? ''}`,
          summary: `${payload.farmerName} (${payload.village}) saved to Farmers Registry.`,
          data: created,
        }
      }

      case 'purchase': {
        const matchedFarmer = farmers.find((f) => String(f.id) === String(values.farmerId)) || defaultFarmer
        const matchedSupplier =
          suppliers.find((s) => s.name.toLowerCase() === String(values.supplier || '').toLowerCase()) ||
          suppliers[0]

        if (!matchedFarmer?.id) throw new Error('Please register at least one Farmer before recording a purchase.')
        if (!matchedSupplier?.id) throw new Error('No Supplier found in backend. Register a supplier first.')

        const matchedProduct = products.find((p) => p.name.toLowerCase().includes(String(values.product || '').toLowerCase()))
        const qty = Number(values.qty)
        const totalAmount = Number(values.amount)
        const rate = qty > 0 ? Number((totalAmount / qty).toFixed(2)) : totalAmount

        const payload = {
          farmerId: Number(matchedFarmer.id),
          supplierId: Number(matchedSupplier.id),
          purchaseDate: new Date().toISOString(),
          notes: `Recorded via AGRIMAN AI Pro (${values.supplier})`,
          items: [
            {
              productId: matchedProduct?.id ? Number(matchedProduct.id) : null,
              productName: values.product.trim(),
              unit: matchedProduct?.extra || 'unit',
              quantity: qty,
              rate,
              discount: 0,
              taxRate: 0,
            },
          ],
        }
        const res = await api.post('/api/Purchases', payload)
        return {
          title: 'Purchase Recorded',
          reference: res.data?.purchaseNo || `ID #${res.data?.id ?? ''}`,
          summary: `${values.product} (${qty} × ${formatInr(rate)} = ${formatInr(totalAmount)}) saved for ${matchedSupplier.name}.`,
          data: res.data,
        }
      }

      case 'sale': {
        const matchedBuyer = buyers.find((b) => b.name.toLowerCase() === String(values.customer || '').toLowerCase())
        const qty = Number(values.qty)
        const totalAmount = Number(values.amount)
        const rate = qty > 0 ? Number((totalAmount / qty).toFixed(2)) : totalAmount

        const payload = {
          salesDate: new Date().toISOString(),
          buyerId: matchedBuyer?.id ? Number(matchedBuyer.id) : null,
          buyer: values.customer.trim(),
          farm: values.farm || defaultFarm?.name || 'Main Farm',
          crop: values.crop.trim(),
          quantity: qty,
          unit: 'Quintals',
          rate,
          grossAmount: totalAmount,
          commission: 0,
          transport: 0,
          netAmount: totalAmount,
          paymentStatus: 'Pending',
          remarks: 'Recorded via AGRIMAN AI Pro',
        }
        const res = await api.post('/api/Sales', payload)
        return {
          title: 'Sale Recorded',
          reference: res.data?.salesNo || `ID #${res.data?.id ?? ''}`,
          summary: `${values.crop} (${qty} Qtl, ${formatInr(totalAmount)}) sold to ${payload.buyer}.`,
          data: res.data,
        }
      }

      case 'report': {
        const map = {
          'Profit & Loss': { url: '/api/Reports/financial/profit-and-loss', csv: '/api/Reports/export/profit-and-loss', label: 'Profit & Loss' },
          'Crop Profitability': { url: '/api/crop-profitability', csv: '/api/crop-profitability/export/csv', label: 'Crop Profitability' },
          'Cash Flow': { url: '/api/Reports/financial/cash-flow', csv: '/api/Reports/export/cash-flow', label: 'Cash Flow' },
          'Stock Summary': { url: '/api/Reports/inventory/stock', csv: '/api/Reports/export/stock', label: 'Stock Summary' },
          Receivables: { url: '/api/Reports/financial/receivables', csv: '/api/Reports/export/receivables', label: 'Receivables' },
        }
        const target = map[values.reportType] || map['Profit & Loss']
        const qs = new URLSearchParams()
        if (values.fromDate) qs.set('fromDate', values.fromDate)
        if (values.toDate) qs.set('toDate', values.toDate)
        const query = qs.toString() ? `?${qs.toString()}` : ''

        const res = await api.get(`${target.url}${query}`)
        let csvDownloaded = false
        if (String(values.format || '').toLowerCase().includes('csv')) {
          try {
            const csvRes = await api.get(`${target.csv}${query}`, { responseType: 'blob' })
            const blobUrl = URL.createObjectURL(csvRes.data)
            const link = document.createElement('a')
            link.href = blobUrl
            link.download = `agriman_${target.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`
            link.click()
            URL.revokeObjectURL(blobUrl)
            csvDownloaded = true
          } catch {
            // CSV export optional; JSON report still retrieved
          }
        }

        const reportData = res.data
        let summaryText = `${target.label} report generated from live database.`
        if (reportData?.netProfit !== undefined) {
          summaryText = `Revenue ${formatInr(reportData.totalRevenue)} | Expenses ${formatInr(reportData.totalExpenses)} | Net Profit ${formatInr(reportData.netProfit)}.`
        } else if (reportData?.summary?.totalNetProfit !== undefined) {
          summaryText = `${reportData.summary.totalCrops} crops | Income ${formatInr(reportData.summary.totalIncome)} | Net Profit ${formatInr(reportData.summary.totalNetProfit)}.`
        } else if (reportData?.netCashFlow !== undefined) {
          summaryText = `Cash Inflow ${formatInr(reportData.totalCashInflow)} | Outflow ${formatInr(reportData.totalCashOutflow)} | Net ${formatInr(reportData.netCashFlow)}.`
        } else if (reportData?.summary?.totalStockValuation !== undefined) {
          summaryText = `${reportData.summary.distinctProducts} products | Valuation ${formatInr(reportData.summary.totalStockValuation)} | Low Stock ${reportData.summary.lowStockCount}.`
        } else if (reportData?.summary?.totalOutstanding !== undefined) {
          summaryText = `Billed ${formatInr(reportData.summary.totalBilled)} | Collected ${formatInr(reportData.summary.totalCollected)} | Pending ${formatInr(reportData.summary.totalOutstanding)}.`
        }

        return {
          title: `${target.label} Report Ready`,
          reference: csvDownloaded ? 'CSV Downloaded' : 'Live Report',
          summary: summaryText,
          data: reportData,
        }
      }

      default:
        throw new Error(`Unsupported workflow '${workflowKey}'.`)
    }
  },
}
