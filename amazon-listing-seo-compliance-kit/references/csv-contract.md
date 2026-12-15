# Amazon catalog CSV contract

Use a UTF-8 comma-delimited file, with one row per SKU and ASIN in one marketplace. Multiple SKUs can share an ASIN. The first row contains column names. The audit accepts an optional UTF-8 BOM, CRLF or LF line endings, quoted commas, doubled quotes, and line breaks inside quoted fields. Column order is flexible. Headings are matched without regard to case or surrounding spaces. Extra columns are ignored. Empty, duplicate, or unsafe headings and records with incorrect field counts are rejected.

## Required headings

| Column | What to enter |
| --- | --- |
| `asin` | Ten letters or digits. Lowercase ASINs are converted to uppercase. |
| `sku` | Your seller SKU. Keep it as text to preserve leading zeros and symbols. |
| `title` | Current listing title. |
| `bullet_1` through `bullet_5` | Current feature bullets in display order. Leave absent bullets blank. |
| `backend_keywords` | The exact current generic search terms. Preserve spaces and punctuation for byte accounting. |
| `main_image_px` | Longest side of the main image in whole pixels. |
| `aplus_enabled` | `yes`, `true`, `1`, or `enabled` if live. Use `no`, `false`, `0`, or `disabled` if inactive. |

Keep all required headings when a value is unavailable. Leave the cell blank so it can be flagged as missing or unconfirmed. A valid ASIN is required on every data row.

## Optional headings

| Column | What to enter |
| --- | --- |
| `category` | A category label to display in the dashboard. |
| `primary_keyword` | The main product phrase shoppers should see in the first 80 characters, such as `pour over coffee dripper`. |
| `competitor_brands` | Known competitor names to remove, separated by pipes, such as `Cedar Peak \| Alta Union`. Supply relevant names for each listing. |
| `epa_registration` | A registration number as printed on the label, such as `12345-67` or `12345-67-890`. The audit checks the number’s format and asks for label verification. |

## Score and risk

- **Title (25 points)** uses a 200-character ceiling and an 80–150-character target. A supplied primary phrase must appear as complete words in the first 80 characters. With a blank phrase, the audit looks for at least three distinct meaningful words in that opening. The audit checks all-caps wording, promotional claims, specified symbols, and any word used more than twice.
- **Bullets (25 points)** assigns five points per bullet, with a 500-character ceiling and a 250-character target. It compares normalized full bullets, five-word openings, and shared eight-word phrases. It also checks missing bullets and all-caps paragraphs.
- **Search terms (25 points)** count exact UTF-8 bytes in the original field. The rewrite removes words already in the title or bullets, punctuation, common English stop words, repeated terms, ASIN-shaped terms beginning with B0, the listing ASIN, known competitor names, and flagged claims. It keeps only whole terms that fit the 249-byte budget. A later short term can still fit after an earlier long term is skipped. For example, `café über naïve` uses 18 bytes across 15 characters.
- **Claim and content readiness (25 points)** checks the title, bullets, and original search terms for medical and pesticide wording. The image target is 1,600 px. The audit also checks A+ Content status.

Grades use A for 90–100, B for 80–89, C for 70–79, D for 60–69, and F below 60. The highest-severity issue sets the suppression risk. Medical claims and pesticide claims without a registration number are high; hard copy, search-term, and image problems are medium; improvement suggestions are low. Listings with no flagged issues are low risk. Verify any flagged wording in context.

## Use the rewrite sheet

The sheet has one row per input listing in the same order. It includes `asin`, `sku`, `current_bytes`, `optimized_bytes`, `suppression_risk`, `optimized_backend_keywords`, `removed_terms`, and `top_compliance_fix`. Check the removed terms and confirm that the suggestions describe your product. Copy approved search terms to the corresponding SKU in the Seller Central template for your marketplace and category. The other sheet columns are for review.

The CSV uses quotation where needed and prefixes potentially executable cell text with an apostrophe. Import the SKU column as text. If a SKU was escaped, match it against the original SKU in the input file or the JSON report.
