require('dotenv').config();
const express = require('express');
const { GoogleGenAI } = require('@google/genai');

const app = express();
app.use(express.json({ limit: '10mb' }));

const PORT = Number(process.env.PORT) || 3003;
const MODEL_NAME = process.env.RECEIPT_MODEL || 'gemini-2.5-flash';
const GEMINI_API_KEY =
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_GENAI_API_KEY ||
  process.env.GOOGLE_API_KEY;
// Prompt string kept as a constant so future edits are isolated and testable.
const RECEIPT_EXTRACTION_PROMPT =
  'The user provided a receipt image. Extract the final total amount from the ' +
  'receipt. Respond with a minified JSON object shaped as {"total": number}. ' +
  'If you cannot find a total, return {"total": null}. No narration.';

// Fail fast during startup if credentials are missing instead of deferring to the first request.
if (!GEMINI_API_KEY) {
  throw new Error('Missing Gemini API key. Set GEMINI_API_KEY in your environment.');
}

const geminiClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

const ensureClient = () => geminiClient;

async function fetchImageData(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    // Network-level errors benefit from a distinct status code to aid debugging.
    const err = new Error(`Unable to reach image URL: ${error.message}`);
    err.status = 502;
    throw err;
  }

  if (!response.ok) {
    const err = new Error(
      `Image fetch failed with status ${response.status} ${response.statusText}`
    );
    err.status = 502;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    const err = new Error(`Unsupported content type: ${contentType}`);
    err.status = 415;
    throw err;
  }

  const arrayBuffer = await response.arrayBuffer();
  return {
    mimeType: contentType.split(';')[0],
    data: Buffer.from(arrayBuffer).toString('base64'),
  };
}

async function extractTotal(imagePart) {
  const client = ensureClient();
  const response = await client.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: imagePart.mimeType,
              data: imagePart.data,
            },
          },
          {
            text: RECEIPT_EXTRACTION_PROMPT,
          },
        ],
      },
    ],
  });

  console.log('Model response:', response);

  const text = typeof response.text === 'function' ? response.text() : response.text;
  if (!text) {
    const err = new Error('Model did not return a response.');
    err.status = 502;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const numericMatch = text.match(/[-+]?\d*\.?\d+/);
    if (numericMatch) {
      parsed = { total: Number(numericMatch[0]) };
    } else {
      const err = new Error(
        `Unable to parse model output. Expected JSON, received: ${text}`
      );
      err.status = 502;
      throw err;
    }
  }

  const numericTotal =
    parsed && typeof parsed.total !== 'undefined'
      ? Number(parsed.total)
      : Number.NaN;

  // Treat non-positive or non-finite outputs as "not found" to avoid false positives.
  if (!Number.isFinite(numericTotal) || numericTotal <= 0) {
    return { total: null };
  }

  return { total: Number(numericTotal.toFixed(2)) };
}

app.post('/extract', async (req, res) => {
  const { imageUrl } = req.body || {};

  if (!imageUrl || typeof imageUrl !== 'string') {
    return res
      .status(400)
      .json({ error: 'Request body must include a valid imageUrl string.' });
  }

  try {
    const imagePart = await fetchImageData(imageUrl);
    const result = await extractTotal(imagePart);
    res.json(result);
  } catch (error) {
    console.error('Receipt extraction error:', error);
    const statusCode = error.status || 500;
    res
      .status(statusCode)
      .json({ error: error.message || 'Unexpected error occurred.' });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Receipt extraction service listening on port ${PORT}`);
});
