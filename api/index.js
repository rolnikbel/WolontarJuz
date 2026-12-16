const { handleApi } = require('../src/api');

const sseClients = new Set();

function broadcast(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

module.exports = async (req, res) => {
  const urlObj = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  const apiPath = urlObj.searchParams.get('__api_path');
  if (apiPath) {
    urlObj.searchParams.delete('__api_path');
    urlObj.pathname = apiPath;
  }

  if (req.method === 'GET' && urlObj.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('retry: 15000\nevent: connected\ndata: {"ok":true}\n\n');
    res.end();
    return;
  }

  return handleApi(req, res, urlObj, broadcast);
};
