"""Signs of a scam in what an account writes, and of a borrowed identity in its name.

Opinions, swearing and politics are not signs: they say nothing about whether an account is fake.
"""
import re
import unicodedata
from typing import NamedTuple, Optional


class Sign(NamedTuple):
    points: int
    category: str
    sentence: str
    matched: str = ""


def _any(*parts: str) -> re.Pattern:
    return re.compile(r"\b(?:" + "|".join(parts) + r")", re.IGNORECASE)


_AMOUNT = r"(?:rs\.?|inr|₹|\$|€|£)?\s?\d[\d,.]*\s?(?:k|lakhs?|crores?|usd|rupees)?\+?"

TEXT_SIGNS = [
    (45, "easy money", "a promise of sure profit or easy daily money.", _any(
        r"(?:guaranteed|assured|risk[- ]free|fixed\s+daily)\s+(?:\w+\s+)?(?:profits?|returns?|income|earnings?)\b",
        r"earn\s+(?:up\s?to\s+)?" + _AMOUNT + r"\s*(?:\w+\s+){0,2}(?:daily|weekly|per\s+(?:day|week)|a\s+day|/\s?day)\b",
        r"double\s+your\s+(?:money|investment|btc|bitcoin|sol|eth|crypto)\b",
        r"send\s+" + _AMOUNT + r"\s*\w*\s+(?:and\s+)?(?:get|receive)\s+(?:back\s+)?\d",
        r"(?:cash\s?app|paypal)\s+flips?\b", r"\d+x\s+(?:returns?|profits?)\b",
        r"invest\s+" + _AMOUNT + r"\s*(?:and\s+)?(?:get|receive|earn)\s+(?:back\s+)?" + _AMOUNT,
        r"ghar\s+baithe\s+(?:\w+\s+){0,3}(?:kamaye\w*|kamao|kamaiye)\b",
        r"dm\s+me\b[^.!?\n]{0,30}\b(?:make|earn)\s+money\b")),
    (45, "stock and betting tips", "paid stock or betting tips, which often lead to a private group.", _any(
        r"intraday\s+calls\b", r"sure\s?shot\s+(?:calls?|tips?|profit)\b", r"jackpot\s+calls?\b", r"stock\s+tips\b",
        r"(?:trading|forex|crypto)\s+signals?\b", r"satta\s?matka\b", r"matka\s+result\b", r"(?:cricket|ipl)\s+betting\b", r"(?:get|online|best)\s+(?:\w+\s+)?(?:cricket|ipl)\s+id\b")),
    (45, "crypto scams", "an offer of free crypto, or a request for wallet details.", _any(
        r"claim\s+(?:your\s+)?airdrop\b", r"free\s+(?:crypto|btc|bitcoin|eth)\b", r"seed\s+phrase\b",
        r"connect\s+(?:your\s+)?wallet\b", r"presale\s+live\b")),
    (50, "requests for codes", "a request for a password, PIN or one-time code.", _any(
        r"(?:send|share|tell|give|provide|confirm|enter)\s+(?:\w+\s+){0,3}(?:otp|pin|cvv|password|passcode)\b",
        r"otp\s+(?:batay\w+|bataiye|bhej\w+|dijiye)\b")),
    (40, "fake support", "pressure to fix an account, KYC or refund problem.", _any(
        r"kyc\s+(?:\w+\s+){0,2}(?:help|updates?|expired|pending|blocked|suspended|verification)\b",
        r"refund\s+(?:\w+\s+){0,3}(?:help|kyc|whatsapp|call)\b", r"account\s+will\s+be\s+(?:permanently\s+)?(?:deleted|suspended|blocked|disabled)\b",
        r"urgent\s+action\s+required\b", r"click\s+here\s+immediately\b")),
    (45, "paid job offers", "a job offer that asks the applicant to pay first.", _any(
        r"(?:job|jobs|hiring|vacancy|work\s+from\s+home)\b(?:(?!\b(?:no|never|not|without|zero)\b|n[\'’]t\b)[^\n]){0,80}\b(?:registration|joining|security|processing)\s+(?:fees?|charges?|deposit)\b",
        r"(?:registration|joining|security|processing)\s+(?:fees?|charges?|deposit)\b[^.!?\n]{0,60}\b(?:job|jobs|hiring|vacancy)\b",
        r"(?:like|watch)\s+(?:youtube\s+)?videos?\s+(?:and|to|&)\s+earn\b",
        r"part[- ]time\s+(?:job|work)\b[^\n]{0,40}\bdaily\s+(?:payment|payout|salary|income)\b")),
    (45, "prizes", "news of a lottery or prize that has to be claimed.", _any(
        r"(?:lottery|lucky\s+draw|kbc)\b[^.!?\n]{0,50}\b(?:won|winners?|lakhs?|crores?|prize|claim|laga|lagi)\b",
        r"(?:you|u)\s+(?:have\s+|'ve\s+)?won\b[^.!?\n]{0,40}\b(?:prize|lottery|iphone|cash|gift)\b",
        r"claim\s+(?:your\s+)?(?:prize|reward|gift\s?card)\b")),
    (40, "loans and recovery", "a loan with no checks, or a promise to get lost money back.", _any(
        r"(?:instant|easy|urgent)\s+(?:\w+\s+)?loans?\b[^.!?\n]{0,40}\b(?:no|without)\s+(?:cibil|documents?|paperwork|credit\s+check)\b",
        r"recover\s+(?:your\s+)?(?:lost|stolen|scammed|hacked)\s+(?:\w+\s+)?(?:funds?|money|crypto|bitcoin|accounts?|instagram)\b",
        r"sugar\s+(?:daddy|mommy|mummy)\b[^.!?\n]{0,60}\b(?:allowance|pay|weekly|baby)\b")),
    (30, "bought followers", "followers being sold or swapped.", _any(
        r"(?:buy|cheap|sell\w*|gain)\s+(?:\w+\s+)?followers\b", r"\d+k?\s+followers\s+(?:cheap|for\s+" + _AMOUNT + r")",
        r"f4f\b", r"follow\s?4\s?follow\b", r"follow\s+back\s+fast\b")),
]

# "Never share your OTP" is a bank warning people, not a scam.
WARNING = re.compile(
    r"\b(?:(?:never|don['’]?t|do\s+not)\s+(?:\w+\s+)?(?:share|send|give|tell|pay|click|trust|enter|provide)|beware|we\s+never|avoid|report)\b[^.!?\n]*",
    re.IGNORECASE)
CHAT_APP = re.compile(r"\b(?:telegram|t\.me/|whats\s?app|wa\.me/)", re.IGNORECASE)
CHAT_POINTS = 15


def text_signs(text: Optional[str]) -> list[Sign]:
    text = WARNING.sub(" ", unicodedata.normalize("NFKC", text or ""))
    signs = []
    for points, category, sentence, pattern in TEXT_SIGNS:
        found = pattern.search(text)
        if found:
            signs.append(Sign(points, category, sentence, found.group(0).strip()))
    # Plenty of honest shops take orders on WhatsApp, so a chat app only counts next to another sign.
    chat = CHAT_APP.search(text)
    if signs and chat:
        signs.append(Sign(CHAT_POINTS, "moving people to a chat app", "an invitation to carry on in a private chat.", chat.group(0)))
    return signs


# shortcut: a short list, mostly Indian, extend it when a scan misses a name people copy
BRANDS = {"hdfc", "sbi", "icici", "axisbank", "kotak", "pnb", "rbi", "paytm", "phonepe", "googlepay", "gpay", "bhim", "npci",
          "amazon", "flipkart", "myntra", "meesho", "zomato", "swiggy", "irctc", "airtel", "jio", "uidai", "aadhaar",
          "incometax", "epfo", "lic", "kbc", "itbp", "crpf", "bsf", "cisf", "delhipolice", "mumbaipolice", "cybercell",
          "instagram", "facebook", "whatsapp", "netflix", "paypal", "binance", "coinbase", "wazirx"}
PEOPLE = {"narendramodi", "amitshah", "rahulgandhi", "elonmusk", "viratkohli", "msdhoni", "sachintendulkar", "mrbeast",
          "ratantata", "mukeshambani", "shahrukhkhan", "amitabhbachchan"}
SERVICE_WORDS = {"care", "customercare", "support", "help", "helpdesk", "helpline", "refund", "refunds", "kyc", "service",
                 "hr", "jobs", "job", "recruitment", "careers", "giveaway", "lottery", "prize", "reward", "rewards", "loan", "loans"}
SAYS_SO = re.compile(r"\b(?:parody|fan\s?(?:page|account|club|made)?|unofficial|not\s+affiliated|satire)\b", re.IGNORECASE)
LOOKALIKES = str.maketrans("01345$@", "oieasas")
# An audience this size is an account people already know, not a throwaway copy of one.
KNOWN_FROM = 100_000
IDENTITY_POINTS = 55


def _words(name: str) -> list[str]:
    spaced = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", unicodedata.normalize("NFKC", name))
    return [word for word in re.split(r"[^a-z0-9$@]+", spaced.lower()) if word]


def _swapped(word: str) -> str:
    """The word with look-alike characters inside it undone. Numbers added at the end are left alone."""
    core = word.rstrip("0123456789")
    return core.translate(LOOKALIKES)


def identity_signs(username: Optional[str], display_name: Optional[str] = None, bio: Optional[str] = None,
                   followers: Optional[float] = None, verified: Optional[float] = None) -> list[Sign]:
    """Names that borrow a known brand or person. Accounts with a badge or a large audience are left alone,
    and so are ones that say they are a parody or a fan page."""
    username, display_name = username or "", display_name or ""
    if verified or (followers or 0) >= KNOWN_FROM or SAYS_SO.search(f"{display_name} {bio or ''} {' '.join(_words(username))}"):
        return []

    handle, shown = _words(username), _words(display_name)
    words = {word.rstrip("0123456789") for word in handle + shown}
    joined = "".join(handle)
    known = BRANDS | PEOPLE

    brand = next((b for b in BRANDS if b in words or (len(b) > 3 and joined.startswith(b))), None)
    service = next((s for s in SERVICE_WORDS if s in words or (brand and joined.rstrip("0123456789") == brand + s)), None)
    if brand and service:
        return [Sign(IDENTITY_POINTS, "a borrowed name",
                     f"The name pairs '{brand}' with '{service}', but this is not a known {brand} account.", f"{brand} {service}")]

    copied = next((k for k in known if len(k) > 3 and _swapped(joined).startswith(k) and not joined.startswith(k)), None)
    if copied:
        return [Sign(IDENTITY_POINTS, "a look-alike name",
                     f"The handle swaps in look-alike characters to read as '{copied}'.", username)]

    person = next((p for p in PEOPLE if joined.startswith(p) and joined != p or "".join(shown) == p and p not in joined), None)
    if person:
        return [Sign(35, "a borrowed name", f"It uses the name of a well-known person ('{person}'), and nothing here shows it is theirs.", person)]

    if {"official", "verified"} & set(handle) and display_name:
        theirs = {w for w in shown if len(w) > 2}
        if theirs and not any(w in joined for w in theirs):
            return [Sign(40, "a borrowed name",
                         f"The handle '@{username}' claims to be official, but the name shown is '{display_name}'.", username)]
    return []
