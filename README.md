# Fake account detector

![ci](https://github.com/pushpam2404/fake_acc/actions/workflows/ci.yml/badge.svg)

Live: https://fake-acc.vercel.app

A web tool that scores a social media account as real, suspicious or fake. It was built for Smart India Hackathon problem statement 1775 (ITBP / Ministry of Home Affairs). It only analyses accounts; it does not create or operate any.

You give it a profile's numbers (followers, following, posts, account age, bio length, username shape) or a profile URL. A gradient-boosted classifier returns a calibrated risk score, SHAP values say which inputs pushed it, and a PDF case file can be exported. Anything you leave out counts as unknown, not as zero. The same page can batch-score a CSV and track flagged accounts through a small case-review workflow.

![Result page at 1440 px: sample profiles, telemetry form, risk score and the SHAP reasons](docs/screenshots/analysis-1440.png)

## What is in it

- **Two classifiers.** XGBoost on 11 inputs for X and 7 for Instagram and Facebook, listed in `models/features.py`. Each input that should only push one way is held to it: more followers can never make an account look more fake.
- **Explanations.** `models/predict.py` turns the SHAP values into plain sentences, and never gives an unknown input as a reason.
- **Link scan.** `POST /analyze/url` opens the public page in headless Chromium and reads the counts, name, bio and picture. Public Instagram and Facebook pages work without a login. X shows profiles only to logged-in visitors, so it needs a saved login. If followers or following can't be read, there is no score: the form keeps what was read and asks for the rest.
- **Content check.** `backend/scam_signs.py` looks for scam wording in the bio and captions (sure-profit tips, prizes, job offers with a fee, requests for an OTP, sold followers) and for names that borrow a bank, brand or public figure, such as `sbi_help`. Opinions, swearing and politics don't count. Signs raise the risk, but on their own they can only make an account suspicious, never fake. Finding none doesn't lower it.
- **Case workflow.** `backend/cases.py` keeps flagged accounts in SQLite and only lets a case move forward one step: flagged, under review, report sent, takedown confirmed. The cases that appear at first start come from `backend/seed_cases.py` and are made up.
- **Batch CSV.** `demo_batch.csv` shows the expected columns.

## Models and data

`feature_extractor/build_tables.py` builds the training tables from `data/raw/`: 44,717 X accounts and 29,869 Instagram and Facebook accounts. The files come from public research datasets (the folder names refer to Cresci-2017, LIMFADD and several Kaggle uploads). I could not confirm download locations or licences for them, so check each before reusing it.

Some raw files are left out on purpose. About 22,000 X rows were generated people with random-word bios, one Facebook file has implausible numbers, and one file repeats another with its columns shifted. The first two were in the earlier models and made their scores look better than they were.

### Results

`python models/train.py` trains both models and prints this table. Each source is held back in turn and scored by a model trained only on the others, which is closer to real use than a random split, where the test rows come from the same collections as the training rows.

| Model | Held-back source | Accounts | AUC | Accuracy | Right when it says fake | Right when it says real |
|---|---|---|---|---|---|---|
| X | cresci2017 | 4,465 | 0.80 | 85% | 85% | 89% |
| X | genuinefake | 2,818 | 0.99 | 93% | none | 100% |
| X | humanbots | 37,434 | 0.73 | 68% | 53% | 71% |
| X | random 20% split, for comparison | 8,944 | 0.90 | 86% | 95% | 93% |
| Instagram, Facebook | limfadd | 14,940 | 0.87 | 75% | 100% | 50% |
| Instagram, Facebook | instagram | 4,929 | 0.94 | 82% | 92% | 83% |
| Instagram, Facebook | facebook | 10,000 | 0.94 | 94% | 94% | 94% |
| Instagram, Facebook | random 20% split, for comparison | 5,974 | 0.98 | 95% | 98% | 97% |

An account's age is counted up to the day its numbers were collected. cresci2017 records that day for every account. Its fake file was read about a year before its real one, and I kept each account's own date, because its counts are from that day. genuinefake doesn't, so both of its files get the same date, 1 May 2013. Before, I took the newest account in each file as "today", and each file there is all real or all fake. Fixing that barely moved the numbers. Seed to seed, the genuinefake accuracy swings by about 7 points, so don't read much into its second digit.

I also tried more inputs (a website link, location and default avatar on X; display-name digits and an external link on Instagram and Facebook), shallower and deeper trees, more regularisation and averaging several seeds. None of it was a clear enough win on unseen sources. The website link came closest: it ranked cresci2017 much better, but it flagged far more quiet real accounts as fake.

The earlier version reported 89.8% and 96.7% accuracy on a random split that included the generated rows. Its ranking on unseen X sources was about the same as now (mean AUC 0.85 then, 0.84 now). What changed is how it treats ordinary cases:

| Account on X | Before | Now |
|---|---|---|
| 2 days old, 12 followers, follows 4,500, 5,000 posts | 44, suspicious | 81, fake |
| 60 days old, 40 followers, follows 90, 15 posts, has a bio | 71, fake | 28, real |

The scam wording and borrowed-name check raised a sign on 9 of 29,965 real X accounts in the training data (only cresci2017 and genuinefake have display names, so the name half is checked less on the rest). I wrote its patterns from scam profiles I made up myself, so how many real scams it catches is not measured.

The held-back scores also calibrate the final models. From 70 up is "likely fake", below 30 is "likely real", and the rest is "suspicious".

## Layout

```
backend/            FastAPI app: main.py (routes), cases.py, schemas.py, scrapers, content_analyser.py,
                    scam_signs.py, report_generator.py, session_manager.py
models/             features.py (model inputs), train.py, predict.py (score + reasons), saved/ (models and calibration)
feature_extractor/  build_tables.py builds the training tables from data/raw
data/               processed/ (tables used for training) and raw/ (source CSVs)
frontend/           React 18 + TypeScript + Vite single-page app
tests/              API and workflow tests
notebooks/          small scripts for inspecting data and sanity-checking predictions
```

## Run it locally

Python 3.12 and Node 20.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt     # torch is a large download
.venv/bin/uvicorn backend.main:app --port 8000    # API docs at /docs, health check at /health

cd frontend && npm install && npm run dev         # http://localhost:5173
```

The frontend calls `http://localhost:8000` in dev. For a deployed frontend set `VITE_API_BASE` (see `frontend/.env.example`). After `npm run build`, the backend also serves `frontend/dist` itself.

For a URL scan you also need `playwright install chromium`.

### API

```bash
curl -X POST localhost:8000/analyze -H 'content-type: application/json' -d '{
  "platform": "twitter", "followers": 12, "following": 4500, "post_count": 5000,
  "verified": 0, "description_length": 0, "account_age_days": 2, "has_url": 1 }'
```

Other routes: `POST /analyze/batch`, `POST /analyze/batch/csv`, `POST /analyze/url`, `POST /analyze/report` (PDF), `/cases`, `/session/*`.

## Deployment

The frontend is the Vite app in `frontend/`, which `frontend/vercel.json` configures for Vercel. `render.yaml` describes the backend as a Render web service and the `Dockerfile` builds the whole app (frontend and backend) for a container host. Both install Chromium, which reading links needs. On a hosted copy, saved logins are switched off, because every visitor would share them, and on Render's free plan captions are compared with TF-IDF because the language model does not fit in 512 MB.

## Tests

```bash
.venv/bin/python -m pytest tests
cd frontend && npm run build
```

The tests cover plain fake and real accounts, unread profiles, the page readers, the health check, scoring on both platforms (an obvious bot scores above an obvious human), request validation, CSV batch scoring and the case state machine (no skipping, no reopening a closed case, run against an in-memory database). CI runs these and the frontend build.

## Limitations

- The models see only account counts, age, picture, bio and username shape. A well-kept fake looks real to them, and a quiet real account with no bio and no posts can look fake. Treat the score as a reason to look closer.
- The borrowed-name check knows a short list of banks, brands and public figures, mostly Indian. A copy of anyone else goes unnoticed.
- The models do worst on collections unlike the ones they learned from, as the table shows. The bot labels in the largest X source also include harmless automated accounts.
- "Verified" in the X data means the old badge, from before it could be bought.
- Link scans depend on the platforms' pages as they are today and may be against a platform's terms. I checked public Instagram and Facebook pages without a login. The X reader needs a saved login and I have not checked it against a live profile.
- The PDF case file follows the layout of a Section 65B certificate, but nobody has reviewed it legally. The escalation workflow is a demo with made-up cases and is not connected to any agency or platform.
- The training data is a mix of public datasets whose labels were not independently checked. Accuracy on accounts from a different period or platform behaviour may be lower.

## License

MIT, see [LICENSE](LICENSE).
