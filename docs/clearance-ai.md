# Gemini clearance pricing

Set a dedicated Gemini API key in the app's .env file:

```env
GEMINI_CLEARANCE_API_KEY=your_gemini_api_key
```

Restart the development server after changing the environment. Open Smart Suggestions → AI Clearance and select Refresh AI to request new recommendations.

Gemini selects a percentage for each batch using days to expiry, quantity, sales velocity and margin. The app supplies these non-overlapping ranges:

| Days remaining | Discount off MRP |
| --- | --- |
| 0–1 | 30–55% |
| 2–3 | 23–29% |
| 4–7 | 15–22% |
| 8–14 | 9–14% |
| 15–30 | 3–8% |

Expired batches are excluded. Prices change only after the operator applies a recommendation. Below-cost prices require confirmation. If Gemini is unavailable or the key is missing, the page displays urgency-based estimates.

A separate key can be used for clearance. Google applies quotas per project, so a key in the same project shares that project's limits.
