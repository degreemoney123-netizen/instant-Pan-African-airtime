<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Data checkout uses the shared order input/row mapper and server-only insert helper; derive ownership from verified authentication, and return safe error codes while keeping database diagnostics server-side.
- Order insert uses hardcoded public backend URL + publishable key: Vercel lacks server env vars, and these values are not secret.
- Signed-in data checkout requires a caller bearer verified by the order RPC instead of environment-dependent auth middleware; this preserves verified ownership on external hosts. Strip publishable-key Authorization headers while retaining caller bearers.
- Admin analytics uses the caller bearer and the admin-checking database function; never expose platform-wide rows through public demo constants or privileged reads without a server-side role check.
- Vendor endpoints verify the caller's protected vendor/admin role before wallet or referral operations; single-order reads use the matching-order database function rather than privileged phone-wide queries.
