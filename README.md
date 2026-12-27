# Fake account detector

![ci](https://github.com/pushpam2404/fake_acc/actions/workflows/ci.yml/badge.svg)

Live: https://fake-acc.vercel.app

A web tool that scores a social media account as real, suspicious or fake. It was built for Smart India Hackathon problem statement 1775 (ITBP / Ministry of Home Affairs). It only analyses accounts; it does not create or operate any.

You give it a profile's numbers (followers, following, posts, account age, bio length, username shape) or a profile URL. A gradient-boosted classifier returns a calibrated risk score, SHAP values say which inputs pushed it, and a PDF case file can be exported. Anything you leave out counts as unknown, not as zero. The same page can batch-score a CSV and track flagged accounts through a small case-review workflow.

![A spam account scored 86.7 out of 100: its shape drawn from its numbers, with the four strongest reasons beside it](docs/screenshots/analysis-1440.png)

## What is in it

- **Two classifiers.** XGBoost on 11 inputs for X and 7 for Instagram and Facebook, listed in `models/features.py`. Each input that should only push one way is held to it: more followers can never make an account look more fake.
- **Explanations.** `models/predict.py` turns the SHAP values into plain sentences, and never gives an unknown input as a reason.
- **Link scan.** `POST /analyze/url` opens the public page in headless Chromium and reads the counts, name, bio and picture. Public Instagram and Facebook pages work without a login. X shows profiles only to logged-in visitors, so it needs a saved login. If followers or following can't be read, there is no score: the form keeps what was read and asks for the rest.
- **Content check.** `backend/scam_signs.py` looks for scam wording in the bio and captions (sure-profit tips, prizes, job offers with a fee, requests for an OTP, sold followers) and for names that borrow a bank, brand or public figure, such as `sbi_help`. Opinions, swearing and politics don't count. Signs raise the risk, but on their own they can only make an account suspicious, never fake. Finding none doesn't lower it.
- **Case workflow.** `backend/cases.py` keeps flagged accounts in SQLite and only lets a case move forward one step: flagged, under review, report sent, takedown confirmed. The cases that appear at first start come from `backend/seed_cases.py` and are made up.
- **Batch CSV.** `demo_batch.csv` shows the expected columns.

## Models and data

`feature_extractor/build_tables.py` builds the training tables from `data/raw/`: 44,717 X accounts and 7,910 Instagram accounts. The files come from public research datasets (the folder names refer to Cresci-2017 and several Kaggle uploads). I could not confirm download locations or licences for them, so check each before reusing it.

Two Instagram sets come from GitHub: [instafake-dataset](https://github.com/fcakyon/instafake-dataset) (1,194 accounts labelled by hand for a 2019 paper) and `ig_PD.csv` from [FakeAccountDatasets](https://github.com/Macerul/FakeAccountDatasets). Neither states a licence, so they are not in this repo, and neither is the table built from them. `python feature_extractor/fetch_instagram.py` downloads both.

Some raw files are left out on purpose. About 22,000 X rows were generated people with random-word bios, one Facebook file has implausible numbers, and one file repeats another with its columns shifted. The LIMFADD file and the other Facebook file turned out to be random numbers too: every LIMFADD bot has at most 48 followers, and the followers of the Facebook accounts labelled real are spread evenly from 0 to 5,000. In the Kaggle Instagram file only the first 576 rows are original accounts, and the other 4,400 or so are copies of them with small random changes. The copies count for half a source in training and are never used as a test.

That leaves no real Facebook data. Facebook profiles are scored by a model that has only seen Instagram accounts.

### Results

`python models/train.py` trains both models and prints this table. Each source is held back in turn and scored by a model trained only on the others, which is closer to real use than a random split, where the test rows come from the same collections as the training rows.

| Model | Held-back source | Accounts | AUC | Accuracy | Right when it says fake | Right when it says real |
|---|---|---|---|---|---|---|
| X | cresci2017 | 4,465 | 0.80 | 85% | 85% | 89% |
| X | genuinefake | 2,818 | 0.99 | 93% | none | 100% |
| X | humanbots | 37,434 | 0.73 | 68% | 53% | 71% |
| X | random 20% split, for comparison | 8,944 | 0.90 | 86% | 95% | 93% |
| Instagram, Facebook | kaggle | 573 | 0.97 | 59% | 100% | 57% |
| Instagram, Facebook | macerul | 1,813 | 0.99 | 73% | 69% | 100% |
| Instagram, Facebook | instafake, final test | 1,159 | 0.98 | 93% | 83% | 99% |
| Instagram, Facebook | random 20% split, for comparison | 478 | 0.99 | 95% | 99% | 97% |

The kaggle and macerul rows have good rankings but poor accuracy. With one of them held back, the only real source left is the other, so the cut-offs are set on a single collection and don't fit the next one.

instafake was kept out of training and out of every choice of inputs and settings. This is the previous Instagram model and the new one on the same 1,159 accounts:

| On instafake | Before | Now |
|---|---|---|
| AUC | 0.971 | 0.979 |
| Real accounts called fake | 5.3% | 3.5% |
| Real accounts called fake or suspicious | 24% | 12% |
| Quiet real accounts called fake or suspicious | 65% | 43% |
| Fakes called fake | 87% | 83% |
| Fakes called fake or suspicious | 99% | 95% |

Quiet means under 200 followers and under 20 posts. My first cut-offs called 7.9% of these real accounts fake. I then set them so that at most 5% of real accounts are called fake in either training source. I had seen the instafake result by then, so the cut-off rows are a little less independent than the AUC.

An account's age is counted up to the day its numbers were collected. cresci2017 records that day for every account. Its fake file was read about a year before its real one, and I kept each account's own date, because its counts are from that day. genuinefake doesn't, so both of its files get the same date, 1 May 2013. Before, I took the newest account in each file as "today", and each file there is all real or all fake. Fixing that barely moved the numbers. Seed to seed, the genuinefake accuracy swings by about 7 points, so don't read much into its second digit.

I also tried to improve the X model with 14 more collections, most of them from the [Bot Repository](https://botometer.osome.iu.edu/bot-repository/datasets.html) (academic research only) and new inputs: how ordinary the handle's letters look, and links, hashtags and mentions in the bio. Over eight held-back collections the mean AUC went from 0.768 to 0.777. On a final test nobody had touched, 41,404 accounts from caverlee-2011, the new model got 0.82 and the current one 0.85, so I kept the current one. That set has no usernames, bio text or verified flag, so it could not test the new inputs, only everything else. The search also showed that humanbots is itself mostly a merge of Bot Repository collections. Quiet real accounts on X are still often called suspicious, and the result now says that there is too little activity to tell.

X's likes given and list memberships do help. Over the same eight held-back collections the mean AUC goes from 0.766 to 0.804. On a final test nobody had touched, 2,483 Cresci-2015 accounts that are in no training file, it is a tie: 0.98 for the current model and 0.98 with the two counts. The real accounts it could not clear there fell from 50% to 37%. I still kept the current model. X's profile answer for logged-out visitors no longer carries either count, and with both left blank the new model is worse: 0.76 against 0.85 on caverlee-2011.

genuinefake is the E13 (real) and INT (fake) part of Cresci-2015, account for account. TwiBot-20 and TwiBot-22 need an email to their authors: the open samples have no labels (TwiBot-20) or no profiles (TwiBot-22).

Before that I tried more inputs (a website link, location and default avatar on X; display-name digits and an external link on Instagram and Facebook), shallower and deeper trees, more regularisation and averaging several seeds. None of it was a clear enough win on unseen sources. The website link came closest: it ranked cresci2017 much better, but it flagged far more quiet real accounts as fake.

The earlier version reported 89.8% and 96.7% accuracy on a random split that included the generated rows. Its ranking on unseen X sources was about the same as now (mean AUC 0.85 then, 0.84 now). What changed is how it treats ordinary cases:

| Account on X | Before | Now |
|---|---|---|
| 2 days old, 12 followers, follows 4,500, 5,000 posts | 44, suspicious | 81, fake |
| 60 days old, 40 followers, follows 90, 15 posts, has a bio | 71, fake | 28, real |

The scam wording and borrowed-name check raised a sign on 9 of 29,965 real X accounts in the training data (only cresci2017 and genuinefake have display names, so the name half is checked less on the rest). I wrote its patterns from scam profiles I made up myself, so how many real scams it catches is not measured.

The held-back scores also calibrate the final models. For Instagram and Facebook the risk is then lowered to keep false alarms down, so 70 there doesn't mean 7 in 10. From 70 up is "likely fake", below 30 is "likely real", and the rest is "suspicious".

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
- Link scans depend on the platforms' pages as they are today and may be against a platform's terms. I checked public Instagram and Facebook pages without a login. X refuses the app's browser without a saved login, and I have not checked the reader with one. It does read a real profile answer from X that I saved.
- The PDF case file follows the layout of a Section 65B certificate, but nobody has reviewed it legally. The escalation workflow is a demo with made-up cases and is not connected to any agency or platform.
- The training data is a mix of public datasets whose labels were not independently checked. Accuracy on accounts from a different period or platform behaviour may be lower.

## License

MIT, see [LICENSE](LICENSE).
