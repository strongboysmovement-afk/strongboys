# Strong Boys multilingual system — setup notes

## Included languages
- Mongolian (mn) — default
- English (en)
- Russian (ru)
- Simplified Chinese (zh-Hans)
- Korean (ko)
- Japanese (ja)
- French (fr)
- Spanish (es)
- Arabic (ar; right-to-left layout)
- Mongolian target translation uses Azure code mn-Cyrl for private messages

## Architecture
- i18n.js adds a language selector to the public homepage, member portal, and school/club portal.
- Visible interface text, form placeholders, and public page content are translated when a visitor selects a language.
- Public/interface translations are cached in public.translation_cache. The cache stores a SHA-256 source hash and translated text, not the original source text.
- Member reports, school/club submissions, group chat messages, and direct messages are excluded from automatic translation. Each item has an explicit Translate button; these requests are not cached.
- The translate-content Supabase Edge Function calls Azure AI Translator. The provider key is kept in Supabase secrets, never in website source code or GitHub.
- A database-backed monthly character budget blocks further uncached translation once the cap is reached.

## Provider and spending guard
Azure Translator supports Mongolian Cyrillic and the other configured languages. Its F0 tier currently includes 2 million standard-translation characters per month at no charge. The Edge Function applies a stricter hard cap of 1,000,000 characters per UTC calendar month by default.

## One-time setup required
A parent, guardian, or authorized organization administrator should create/manage the Azure resource if an account or billing profile is required.

1. In the Azure portal, create an Azure AI Translator resource using the F0 (Free) tier.
2. Copy the resource key and region. Do not put these values in GitHub, website source code, chat messages, or public documents.
3. Open Supabase Dashboard for project Strong Boys Website (project ref: abfqilamcajzdlamrrfs).
4. Go to Project Settings → Edge Functions → Secrets (the exact menu label may vary).
5. Add these secrets:
   - AZURE_TRANSLATOR_KEY = the Translator resource key
   - AZURE_TRANSLATOR_REGION = the resource region
   - TRANSLATION_MONTHLY_CHAR_LIMIT = 1000000 (optional; this is already the default)
6. Save the secrets, then test the language selector on all three site pages.

Do not send the key to ChatGPT or commit it to the repository.

## Privacy
The first time a visitor selects a non-Mongolian language, the site asks for consent before sending visible public text to Microsoft Translator. Private member reports, school/club submissions, and chat messages are only sent when that user clicks Translate for the individual item. These private translations are not stored in the translation cache. Users should avoid translating confidential or highly sensitive information.

## Usage monitoring
Run this query in Supabase SQL Editor to view monthly character usage:

    select month_start, characters_used, monthly_limit, updated_at
    from public.translation_usage
    order by month_start desc
    limit 12;

The monthly cap is enforced server-side by reserve_translation_budget, so browser users cannot raise it. Cached public/interface translations do not consume additional provider characters.

## Current status
The database tables and Edge Function are deployed. The website changes are on branch mobile-redesign-2026-11 in the existing pull request. Live translation will start after the Azure Translator secrets are configured and the website branch is merged into main.
