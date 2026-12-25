# The agent

The agent pane on every page but the terminal sends typed questions here: a Cloudflare Worker
(`worker.js`) that answers with a free AI model (Workers AI, Llama 3.1 8B), using only
the live pages' text. The suggestion chips don't use it; they're scripted and instant.

It costs nothing on Cloudflare's free plan. Workers AI gives a free allowance every day;
when it runs out, the Worker answers 503 and the page uses its scripted answers until
the next day. Nothing is ever billed on the free plan.

## Deploy

```
cd agent
npx wrangler@4 login     # once; opens the browser
npx wrangler@4 deploy
```

The deploy prints the Worker's address, like `https://squrl-agent.<you>.workers.dev`.
Put it in these places, then publish the site (`./run.sh pages`):

- `index.html`, `work.html`, `activity.html` and `contact.html`: `<meta name="agent-endpoint" content="https://squrl-agent.<you>.workers.dev">`
- `server/src/portfolio/Server.java`: `AGENT_ORIGIN = "https://squrl-agent.<you>.workers.dev"`

`./run.sh test` checks the two match.

## Safety

- Only my site can use it (the Origin check in `worker.js`, `ALLOWED`).
- Each visitor gets 8 questions a minute (`wrangler.toml`, the rate limit).
- Questions are cut to 200 characters and answers to 220 tokens.
- The page shows the answer as plain text; only links to my own profiles become clickable.
