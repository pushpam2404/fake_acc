"""Download the real Instagram accounts the Instagram/Facebook model learns from.

    python feature_extractor/fetch_instagram.py

Neither repository states a licence, so the files stay out of git. Each link is pinned
to the version the saved model was trained on.
"""
from pathlib import Path
from urllib.request import urlretrieve

FOLDER = Path(__file__).resolve().parents[1] / "data" / "raw" / "instagram_real"
MACERUL = "https://raw.githubusercontent.com/Macerul/FakeAccountDatasets/7b5b716a72e4513200ca765a0349e4f707d892c7"
INSTAFAKE = "https://raw.githubusercontent.com/fcakyon/instafake-dataset/cf669b27283aa3bc0fa6b8d185d4e611e9061ac1/data/fake-v1.0"
FILES = [f"{MACERUL}/ig_PD.csv", f"{INSTAFAKE}/fakeAccountData.json", f"{INSTAFAKE}/realAccountData.json"]

if __name__ == "__main__":
    FOLDER.mkdir(exist_ok=True)
    for url in FILES:
        urlretrieve(url, FOLDER / url.rsplit("/", 1)[1])
        print("saved", url.rsplit("/", 1)[1])
