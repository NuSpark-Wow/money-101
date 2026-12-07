// Money 101 — ElevenLabs voice (Vercel serverless function)
// Needs env var: ELEVENLABS_API_KEY   Optional: ELEVENLABS_MODEL

// Only these hand-picked voices can be used (keeps personal/cloned voices private).
const ALLOWED = new Set([
  // Professor (female)
  '5MxhuJFpo9hpzbxa88y6', // Megan
  'umwdC76NumBsGtudno3p', // Claire
  'Xb7hH8MSUJpSbSDYk0k2', // Alice
  'XrExE9yKIg1WjnnlVkGX', // Matilda
  'c1uwEpPUcC16tq1udqxk', // Harper Lawson
  'EXAVITQu4vr4xnSDxMaL', // Sarah
  // Dean (male)
  'pqHfZKP75CvOlQylNhV4', // Bill
  'FzF9ACIefsb6wbrYVjf1', // Thomas
  'nPczCjzI2devNBz1zQrb', // Brian
  'onwK4e9ZLuTAKqWW03F9', // Daniel
  'cjVigY5qzO86Huf0OWal', // Eric
  'HKFOb9iktHA85uKXydRT'  // Russ
]);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { text, voiceId } = req.body || {};
  if (!ALLOWED.has(voiceId)) return res.status(400).json({ error: 'Voice not available' });
  const clean = String(text || '').replace(/\*\*/g, '').slice(0, 2500);
  if (!clean.trim()) return res.status(400).json({ error: 'No text' });

  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: clean,
        model_id: process.env.ELEVENLABS_MODEL || 'eleven_turbo_v2_5',
        voice_settings: { stability: 0.5, similarity_boost: 0.75 }
      })
    });
    if (!r.ok) return res.status(502).json({ error: 'Voice service error' });
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(500).json({ error: 'Voice service error' });
  }
};
