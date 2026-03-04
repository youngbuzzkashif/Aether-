exports.handler = async function (event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }, body: '' };
  }
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) return { statusCode: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'HF_TOKEN not configured' }) };

  let body;
  try { body = JSON.parse(event.body); }
  catch (e) { return { statusCode: 400, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'Invalid JSON' }) }; }

  const { model, inputs } = body;
  if (!model || !inputs) return { statusCode: 400, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'Missing model or inputs' }) };

  // Use hf-inference provider (FREE) instead of fal-ai (paid)
  const url = `https://router.huggingface.co/hf-inference/models/${model}`;
  console.log('Calling:', url);

  let hfRes;
  try {
    hfRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${HF_TOKEN}`,
        'Content-Type': 'application/json',
        'x-wait-for-model': 'true'
      },
      body: JSON.stringify({ inputs })
    });
  } catch (err) {
    return { statusCode: 502, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'Fetch failed: ' + err.message, url_called: url }) };
  }

  const status = hfRes.status;
  const contentType = hfRes.headers.get('content-type') || '';
  console.log('Status:', status, 'Content-Type:', contentType);

  if (!hfRes.ok) {
    const errText = await hfRes.text();
    console.log('Error body:', errText.substring(0, 500));
    return { statusCode: status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: errText, status, url_called: url }) };
  }

  // hf-inference returns image binary directly
  const buffer = await hfRes.arrayBuffer();
  const base64 = Buffer.from(buffer).toString('base64');

  return {
    statusCode: 200,
    headers: { 'Content-Type': contentType || 'image/jpeg', 'Access-Control-Allow-Origin': '*' },
    body: base64,
    isBase64Encoded: true
  };
};
