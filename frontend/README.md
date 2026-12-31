# Aether AI frontend v2

A React 18 and Vite 5 client for the FastAPI contract in the supplied frontend handoff. This is a replacement frontend directory. It has no Python server, model credentials or server-side database migrations.

## Start with your backend

Use Node 22 or 24 and npm. Keep the existing frontend on a branch or in a backup until you've tested your local backend. Extract this directory alongside it and run the following from the new frontend directory.

```sh
npm ci
npm run dev
```

Open http://localhost:5173 with FastAPI running at http://127.0.0.1:8000. Sign in or register a test account. To use a different backend, copy .env.example to .env.local, set VITE_API_BASE_URL and restart Vite. Rebuild after changing the URL in production. Only the API base URL belongs in the client. All VITE_ values are visible in the bundle.

For hosting, run `npm run build` and serve the dist directory. Allow the exact frontend origin in FastAPI CORS, including the port during development. Allow Authorization, Content-Type and the documented HTTP methods. Preserve streaming through any reverse proxy. Use HTTPS for the deployed client and backend. On a physical phone, 127.0.0.1 points to the phone. Use a reachable backend URL and serve the client over HTTPS to enable the microphone.

Browser sessions and visible history are tied to the frontend origin and user ID. To see saved chats from an existing install, use its original origin, including the same hostname and port. Do not use a production account for an unverified integration. The code reads display names as JSON strings, uses the original auth keys and preserves conversation and thread IDs. Existing users get a new greeting on sign-in. A refresh restores the active conversation when local saving is enabled. Turning local saving off leaves previously saved chats intact. Clearing history removes the user's local chats, leaving server-side documents and checkpoints intact.

## Offline walkthrough

Run `npm run demo` or `npm run build:demo` and open demo-dist/index.html. The standalone preview has sample credentials. Choose Sign in and type “How does RAG work?” for a sample answer with two sources. Watch the status change in one line. The timer stops when the answer completes. Select Sources beside Read aloud to reveal the links. Press Escape to collapse them. Try “Teach me Python list comprehensions” for a code block and a citation that arrives after completion. Use the plus button to manage PDFs. Use the sidebar or Ctrl/Cmd + K to find a conversation. Use the gear to change the display name, explore voice preferences or clear local data.

Demo mode accepts sample names and passwords without authenticating. It keeps demo storage separate and never saves the password. Replies, document indexing, language options and transcripts are simulated. The microphone still needs user permission for recording. No audio or PDF content is uploaded in demo mode. The demo uses an installed local English browser voice when one is available. Otherwise it labels and shows a silent waveform preview. The demo does not select a real model or send your messages to Google. Use the normal production build for deployment.

## Implementation notes

- src/components/motion contains the shared controls. The header's New conversation button is the single magnetic action, including on the welcome screen. The composer keeps its placeholder centered and uses the same compact controls on the welcome screen and in chat.
- src/hooks/useChat.js owns the active AbortController. src/services/chatService.js parses POST SSE, filters message IDs, accepts both token aliases, flushes partial text and handles late results. Live text reveals in batches. After completion or interruption the answer renders with Markdown, GFM and lazy code highlighting.
- src/utils/activityLabels.js maps SSE routing, agent, tool, status and source events into one rotating label. For routing without a provider name the label defaults to Google Decision Model as requested. A routed agent implies a supervisor handoff when the stream omits that status. These labels are for display and do not invoke a model. Exact per-stage timing depends on server events. Brief bursts are paced for readability. Completion always takes priority.
- Source cards remain closed until the user selects Sources. Late citations update the count even after completion. Web links open in a new tab. PDF references without a URL retain the document and page information. Ordinary links and inline images in answer Markdown remain usable.
- src/hooks/useKnowledgeBase.js handles thread changes, upload validation and stale request cancellation. Files are sent as repeated files fields. Only server responses can establish indexing success in the normal build.
- src/services/speechService.js uses file_path for STT. Auto-detection omits the language override. TTS sends text, language and voice. Speed and volume apply to browser playback. Playback.jsx samples the amplitude of a decoded copy of the WAV near the current playback time. If browser decoding is unavailable, it uses a playback-state animation. Reduced motion suppresses the animated bars.
- Dark mode is locked as specified. The other theme choices are visible and disabled. Feedback and conversation search stay local. No approval events, temperature controls or server-side history were added.
- Hold a destructive control for 900 ms, or click or press Enter for the confirmation dialog. Turning off confirmation enables immediate deletion. Sign-out has its own confirmation.

## Verification

Run the unit tests and both builds from the frontend directory.

```sh
npm test
npm run build
npm run build:demo
```

Optional Chromium checks use Python Playwright with a virtual microphone and intercepted FastAPI responses. Install the browser once with `python -m pip install playwright` and `python -m playwright install chromium`, or set CHROME_PATH to an existing Chromium executable. Start `npm run preview -- --host 127.0.0.1 --port 5370` in one terminal, then run the following in another.

```sh
python tests/browser_contracts.py
python tests/browser_demo.py
```

The first script checks the production client against mocked requests, including a generated test WAV with varying amplitude and pause, resume and stop checks. The second opens the standalone HTML offline and exercises cancellation, reduced motion, screen widths, late results and hold-to-delete. Do a final pass with the real FastAPI backend before replacing a live deployment. In particular verify your server's exact event payloads, an indexed PDF question after refresh, STT auto-detection, an Arabic voice and microphone permissions on your target mobile browser. A sustained 60 FPS under real model output has not been benchmarked.

# Aether AI frontend

All frontend backend requests are centralized through `VITE_API_BASE_URL` in
`src/services/api.js`. For the deployed EC2 backend, set:

```env
VITE_API_BASE_URL=http://15.252.157.228:7860
```

This setting is used by REST requests, SSE chat streaming, authentication, PDF
uploads, and voice-related API calls. The EC2 backend must allow the frontend
origin through CORS. Because this endpoint currently uses HTTP, an HTTPS-hosted
frontend will be blocked by browser mixed-content rules; use HTTPS on the
backend or a same-origin HTTPS reverse proxy before deploying the frontend over
HTTPS.
