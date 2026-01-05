// server.js
import express from 'express';
import fetch from 'node-fetch';

const app = express();
const PORT = 3000;

// CORS middleware
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// /proxy endpoint
app.get('/proxy', async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) {
    return res.status(400).json({ error: 'Missing url parameter' });
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        // 🔥 LocalTunnel bypass
        'bypass-tunnel-reminder': 'true',

        // 🔥 Non‑standard User‑Agent (also bypasses LT)
        'User-Agent': 'MyM3U8Proxy/1.0',

        // Normal headers
        'Accept': '*/*',
        'Origin': 'https://player.videasy.net',
        'Referer': 'https://player.videasy.net/',
      },
    });

    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json({ error: `Upstream error: ${upstream.status}` });
    }

    const contentType = upstream.headers.get('content-type') || '';

    // Handle M3U8 playlists
    if (contentType.includes('mpegurl') || targetUrl.endsWith('.m3u8')) {
      let playlist = await upstream.text();
      const baseUrl = new URL(targetUrl);

      playlist = playlist.replace(/^(?!#)(.*)$/gm, (line) => {
        if (!line.trim() || line.startsWith('#')) return line;

        const absUrl = line.startsWith('http')
          ? line
          : new URL(line, baseUrl).href;

        return `${req.protocol}://${req.get('host')}/proxy?url=${encodeURIComponent(absUrl)}`;
      });

      res.setHeader('Content-Type', contentType);
      res.send(playlist);
      return;
    }

    // Stream TS / MP4 / segments
    res.setHeader('Content-Type', contentType);
    upstream.body.pipe(res);

  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Internal server error',
      message: err.message,
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`✅ M3U8 Proxy running on port ${PORT}`);
});
