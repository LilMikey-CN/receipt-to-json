# Receipt to JSON Service

An Express-based microservice that uses Google's Gemini 2.5 Flash model to extract the total amount from a receipt image.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env` to your environment and update as needed (replace `your_gemini_api_key_here` with your Gemini Developer API key).

## Running

```bash
node index.js
```

The service listens on `PORT` (defaults to `3003`). A health check is available at `GET /health`.

Send a POST request to `/extract` with a JSON body that includes `imageUrl`, for example:

```json
{
  "imageUrl": "https://example.com/receipt.jpg"
}
```

The service responds with:

```json
{
  "total": 45.6
}
```

If no valid total is detected (for example, the image is not a receipt or shows no price), the service returns:

```json
{
  "total": null
}
```
