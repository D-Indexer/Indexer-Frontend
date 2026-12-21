# Sandboxed template protocol

Third-party portfolio templates are rendered in a sandboxed iframe, not in the app origin. This keeps
creator code away from wallet state, storage and cookies.

Implementation: `src/features/public-portfolio/templates/SandboxedTemplate.tsx` (host) and
`src/features/public-portfolio/templates/sandboxProtocol.ts` (protocol, validation, CSP, bootstrap).

## Isolation

- The frame is `sandbox="allow-scripts"`. `allow-same-origin` is never set, so the frame has an opaque
  origin. Inside it, `parent.localStorage` and `parent.document` throw a `SecurityError`.
- The frame's document is built from the template HTML and carries a CSP `<meta>` tag placed before any
  template markup (`TEMPLATE_CSP`). It blocks network access (`connect-src 'none'`), nested frames,
  forms and `<base>`, and allows only inline script and style plus `data:`/`blob:` images and fonts.
- The template HTML must be verified against its on-chain CID before it is passed to `SandboxedTemplate`.
  Fetching and verification are the caller's responsibility.

## Protocol

Every message is an object with a `v` field. Version `1` is the only version defined. Receivers ignore
messages with another version or an unknown `type`.

### Frame to host

| `type`   | Fields            | Meaning                                                              |
| -------- | ----------------- | -------------------------------------------------------------------- |
| `ready`  | none              | The document has loaded. The bootstrap sends this on `load`.         |
| `resize` | `height: number`  | Content height in px. Clamped to 20000. Sent after each `render`.    |
| `error`  | `message: string` | A script error occurred. Truncated to 200 characters.                |

### Host to frame

| `type`   | Fields                | Meaning                                                |
| -------- | --------------------- | ------------------------------------------------------ |
| `render` | `content: PortfolioContent` | Sent once the host has received `ready`.        |

### Host checks

The host accepts a message only if:

1. `event.source` is the frame's `contentWindow`, and
2. `event.origin` is `"null"`, the opaque origin of a sandboxed frame, and
3. `parseFrameMessage` returns a non-null result (version, type and field validation).

The host sends with target origin `"*"`. An opaque origin cannot be named as a target, and the source
check above is what restricts delivery.

### Fallback

The host renders `GenericLayout` instead of the frame when any of these happen:

- an `error` message arrives,
- no valid `resize` arrives within `timeoutMs` (`DEFAULT_RENDER_TIMEOUT_MS`, 5 seconds by default).

## Minimal example

A template is a complete HTML document. It listens for `render`, checks the source, and draws the
portfolio. The bootstrap posts `ready` and `resize` on its behalf.

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: system-ui, sans-serif; margin: 0; padding: 24px; }
      h1 { margin: 0 0 8px; }
    </style>
  </head>
  <body>
    <main id="app"></main>
    <script>
      window.addEventListener('message', (event) => {
        // Only the host window may send content.
        if (event.source !== window.parent || event.data?.v !== 1 || event.data?.type !== 'render') return
        const { name, headline, bio, skills } = event.data.content
        const app = document.getElementById('app')
        app.replaceChildren()
        const h1 = document.createElement('h1')
        h1.textContent = name
        const lead = document.createElement('p')
        lead.textContent = headline
        const body = document.createElement('p')
        body.textContent = bio
        const list = document.createElement('ul')
        for (const skill of skills) {
          const item = document.createElement('li')
          item.textContent = skill
          list.append(item)
        }
        app.append(h1, lead, body, list)
      })
    </script>
  </body>
</html>
```

Use `textContent`, not `innerHTML`, for creator-supplied fields. Content is untrusted even inside the sandbox.

## Versioning

`TEMPLATE_PROTOCOL_VERSION` in `sandboxProtocol.ts` is the version this app speaks. Increase it for any
breaking change to a message shape, the CSP, or the sandbox attribute. Frames built for an older version
then fall back to `GenericLayout` instead of misbehaving.
