exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) {
    return { statusCode: 500, body: JSON.stringify({ error: 'HF_TOKEN not set in Netlify environment variables.' }) };
  }

  let body;
  try { body = JSON.parse(event.body); }
  catch { return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON body' }) }; }

  const { model, inputs } = body;
  if (!model || !inputs) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing model or inputs' }) };
  }

  // Correct URL per HF docs: https://router.huggingface.co/fal-ai/fal-ai/<model>
  // model = full HF model ID e.g. "black-forest-labs/FLUX.1-schnell"
  const url = `https://router.huggingface.co/fal-ai/fal-ai/${model}`;

  console.log(`Fetching: ${url}`);

  let hfRes;
  try {
    hfRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${HF_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ prompt: inputs })
    });
  } catch (err) {
    return { statusCode: 502, body: JSON.stringify({ error: `Network error: ${err.message}` }) };
  }

  const status = hfRes.status;
  const rawText = await hfRes.text();
  console.log(`Status: ${status}, Body: ${rawText.substring(0, 300)}`);

  if (!hfRes.ok) {
    return {
      statusCode: status,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: rawText, status, url_called: url })
    };
  }

  let result;
  try { result = JSON.parse(rawText); }
  catch { return { statusCode: 500, body: JSON.stringify({ error: 'Non-JSON response', raw: rawText.substring(0, 300) }) }; }

  // fal-ai returns { images: [{ url, content_type }] }
  const imageUrl = result?.images?.[0]?.url || result?.image?.url || result?.url || null;

  if (!imageUrl) {
    return { statusCode: 500, body: JSON.stringify({ error: 'No image URL in response', raw: JSON.stringify(result).substring(0, 300) }) };
  }

  const imgRes = await fetch(imageUrl);
  const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
  const buffer = await imgRes.arrayBuffer();
  const base64 = Buffer.from(buffer).toString('base64');

  return {
    statusCode: 200,
    headers: { 'Content-Type': contentType },
    body: base64,
    isBase64Encoded: true
  };
};
