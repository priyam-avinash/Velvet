# Velvet — Store listing & review answers

## Copy
- **Name:** Velvet: Private Dating (App Store limit 30 chars; Play 30)
- **Subtitle (iOS) / short description (Play):** Veiled profiles. Mutual reveals.
- **Category:** Lifestyle / Dating (Play: **Dating**, which puts the app in scope for the Child Safety Standards policy)
- **Description:**
  > Velvet is a private dating app for adults who value discretion. Join under a codename, stay veiled until you both choose to reveal, and share photos, videos and voice notes that vanish after they're opened.
  >
  > • Veiled profiles: your photo is shown only after a mutual reveal
  > • Vanishing media and one-tap Purge to erase a conversation
  > • Screenshot protection in chats
  > • AI Wingman to help you find the right words
  > • Report and block anyone, any time. Every report is reviewed.
  >
  > 18+ only. Velvet has zero tolerance for harassment and for any offer of money or gifts for companionship.
- **Keywords (iOS):** dating,private,discreet,veiled,adults,match,chat,connection
- **Screenshots:** Discovery (veiled card), Chat (vanishing photo), Reveal, Profile privacy. Avoid any wealth or money imagery, and never use the "Lifestyle tier" screen as a hero shot.

## Age rating
- **Apple:** in the questionnaire, answer *Mature/Suggestive Themes: Infrequent/Mild*. *Unrestricted Web Access: No*. Users can contact each other (UGC). That gives **18+**. Also enable *Made for Kids: No*.
- **Google Play (IARC):** Social features *Yes* (users interact, share photos). Dating app *Yes*. Result will be **Mature 17+ / 18**.
- In Play Console → Target audience: **18 and over only**.

## Apple App Privacy (nutrition label)
| Data type | Linked to user | Tracking | Purpose |
|---|---|---|---|
| Email address | Yes | No | App functionality |
| Name / other user content (codename, prompts) | Yes | No | App functionality |
| Photos or videos | Yes | No | App functionality |
| Audio data (voice intro, voice notes) | Yes | No | App functionality |
| Other user content (messages) | Yes | No | App functionality |
| Sensitive info: none | — | — | — |
| Other data: date of birth | Yes | No | App functionality |
| Crash data, performance data | No | No | App functionality (Sentry) |

No tracking, no IDFA, no ATT prompt needed.

## Google Play Data safety
- Collected: Email address; Name (codename); Date of birth (*Personal info → Other*); Photos; Videos; Voice or sound recordings; Messages (*In-app messages*); App interactions; Crash logs; Diagnostics.
- Shared with third parties: **No** (processors such as Supabase or Sentry don't count as sharing). Wingman sends message text to Perplexity as a processor.
- Encrypted in transit: **Yes**.
- Users can request deletion: **Yes**. Web link: your hosted `delete-account` page (required).
- Child Safety Standards (Policy → App content): link the hosted Community Guidelines (it contains the CSAE section), confirm in-app reporting (⋯ → Report), and enter the child-safety point of contact.

## Review notes (paste into both stores)
> Velvet is an 18+ dating app. Sign-in uses a one-time email code. For review, please use:
> Email: [[REVIEW_EMAIL]] · Code: [[6-DIGIT PASSWORD]] (type it into the code boxes)
> The demo account is already onboarded. A second demo profile, "[[CODENAME]]", has liked the demo account, so liking it in Discover creates a connection and opens chat.
> Safety: Report/Block is under "⋯" on every profile card and chat. Account deletion: Profile → Delete account. Moderation reviews reports within 24 hours.
> Decoy Mode (Profile → Activate Decoy Mode) shows an in-app screen styled as a simple finance tracker, so users can quickly cover their chats from onlookers. It's opened and closed only from inside Velvet. It doesn't change the app icon or name and hides no functionality from review.

For the review flow, create the second demo user too. Complete its onboarding, then have it like the review account: insert a `swipes` row as the service role.
