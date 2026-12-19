// The kiosk the Playwright page's scenario opens at /kiosk: Cancel returns what was inserted.
import { createServer } from 'node:http';

const kiosk = `<!doctype html>
<meta charset="utf-8" />
<title>Coffee kiosk</title>
<button onclick="inserted += 1">Insert 1 €</button>
<button onclick="returned.textContent = 'Returned ' + inserted + ' €'">Cancel</button>
<p role="status" id="returned"></p>
<script>
  let inserted = 0;
</script>`;

createServer((_, response) => {
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(kiosk);
}).listen(5317);
