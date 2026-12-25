"""
================================================================================
DUAL-PLATFORM PREDICTION & EXPLAINABILITY ENGINE (predict.py)
================================================================================

PLAIN ENGLISH SUMMARY:
This module serves as the primary inference engine for detecting fake accounts 
across Twitter/X and Meta/Instagram platforms. It loads trained XGBoost models, 
enforces strict schema alignment (13 features for Twitter, 7 for Meta), calculates 
a continuous risk score (0-100%), assigns a 3-tier classification label (`REAL`, 
`SUSPICIOUS`, or `FAKE`), and uses SHAP to translate decision tree feature impacts 
into human-readable English reasons explaining why an account was flagged.

TECHNICAL SPECIFICATIONS:
1. Canonical Schema Alignment:
   - Twitter Features (13): followers, following, post_count, verified, description_length,
     account_age_days, follower_following_ratio, reputation_score, username_length,
     digits_in_username, digit_ratio_username, has_url, posts_per_day.
   - Meta Features (7): followers, following, post_count, has_profile_pic, bio_length,
     follower_following_ratio, reputation_score.

2. Auto-Derived Ratios:
   - Automatically computes missing derived metrics (`follower_following_ratio`, 
     `reputation_score`, `posts_per_day`, `digit_ratio_username`) if raw inputs are passed.
"""

import os
import joblib
import pandas as pd
import numpy as np
import shap
from typing import Optional, Dict, List, Any

SAVED_MODELS_DIR = os.path.join(os.path.dirname(__file__), "saved")

# Clean Canonical Schemas
TWITTER_EXPECTED_FEATURES = [
    'followers', 'following', 'post_count', 'verified', 
    'description_length', 'account_age_days', 'follower_following_ratio', 
    'reputation_score', 'username_length', 'digits_in_username', 
    'digit_ratio_username', 'has_url', 'posts_per_day'
]

META_EXPECTED_FEATURES = [
    'followers', 'following', 'post_count', 
    'has_profile_pic', 'bio_length', 
    'follower_following_ratio', 'reputation_score'
]

TWITTER_MODEL_PATH = os.path.join(SAVED_MODELS_DIR, "twitter_xgboost_tuned.pkl")
META_MODEL_PATH = os.path.join(SAVED_MODELS_DIR, "meta_xgboost_tuned.pkl")

models = {}
explainers = {}

try:
    if os.path.exists(TWITTER_MODEL_PATH):
        models['twitter'] = joblib.load(TWITTER_MODEL_PATH)
        explainers['twitter'] = shap.TreeExplainer(models['twitter'])
except Exception as e:
    print(f"WARNING: Failed to load Twitter model artifact. {e}")

try:
    if os.path.exists(META_MODEL_PATH):
        models['meta'] = joblib.load(META_MODEL_PATH)
        explainers['meta'] = shap.TreeExplainer(models['meta'])
except Exception as e:
    print(f"WARNING: Failed to load Meta model artifact. {e}")


def preprocess_features(df_input: pd.DataFrame, platform: str) -> pd.DataFrame:
    # Ensure numeric types
    for col in ['followers', 'following', 'post_count']:
        if col not in df_input.columns:
            df_input[col] = 0
        else:
            df_input[col] = pd.to_numeric(df_input[col], errors='coerce').fillna(0)

    # Compute behavioral ratios if missing
    if 'follower_following_ratio' not in df_input.columns:
        df_input['follower_following_ratio'] = df_input['followers'] / (df_input['following'] + 1)
    df_input['follower_following_ratio'] = df_input['follower_following_ratio'].replace([np.inf, -np.inf], 0).fillna(0)

    if 'reputation_score' not in df_input.columns:
        df_input['reputation_score'] = df_input['followers'] / (df_input['followers'] + df_input['following'] + 1)
    df_input['reputation_score'] = df_input['reputation_score'].replace([np.inf, -np.inf], 0).fillna(0)

    if platform == "twitter":
        if 'verified' not in df_input.columns:
            df_input['verified'] = 0
        if 'description_length' not in df_input.columns:
            df_input['description_length'] = 0
        if 'account_age_days' not in df_input.columns:
            df_input['account_age_days'] = -1
        if 'has_url' not in df_input.columns:
            df_input['has_url'] = 0

        if 'posts_per_day' not in df_input.columns:
            df_input['posts_per_day'] = df_input['post_count'] / (df_input['account_age_days'].replace(-1, 0) + 1)
        df_input['posts_per_day'] = df_input['posts_per_day'].replace([np.inf, -np.inf], 0).fillna(0)

        if 'username' in df_input.columns:
            uname_str = df_input['username'].fillna('').astype(str)
            df_input['username_length'] = uname_str.str.len()
            df_input['digits_in_username'] = uname_str.str.count(r'\d').fillna(0).astype(int)
            df_input['digit_ratio_username'] = (df_input['digits_in_username'] / (df_input['username_length'] + 1e-5)).fillna(0)
        else:
            for c in ['username_length', 'digits_in_username', 'digit_ratio_username']:
                if c not in df_input.columns:
                    df_input[c] = 0.0

    elif platform == "meta":
        if 'has_profile_pic' not in df_input.columns:
            df_input['has_profile_pic'] = 0
        if 'bio_length' not in df_input.columns:
            df_input['bio_length'] = 0

    return df_input


def translate_shap_to_english(
    feature_name: str, 
    feature_value, 
    shap_value, 
    is_fake: bool = True,
    all_features: Optional[dict] = None
) -> str:
    """
    Translates mathematical SHAP values into rich, context-aware forensic explanations.
    Uses value thresholds, direction, magnitude, and context to generate nuanced descriptions.
    """
    fval = float(feature_value)
    val = round(fval, 2)
    int_val = int(fval) if fval.is_integer() or abs(fval - round(fval)) < 1e-4 else val

    feats = all_features or {}
    total_followers = int(float(feats.get('followers', 0)))
    total_following = int(float(feats.get('following', 0)))
    
    # 1. Negative SHAP impact (evidence supporting AUTHENTIC HUMAN behavior)
    if not is_fake or shap_value < 0:
        if feature_name == 'follower_following_ratio':
            if total_followers >= 500000 and val >= 50.0:
                return f"It has far more followers ({total_followers:,}) than it follows ({total_following:,}), as well-known real accounts do."
            elif total_followers >= 5000 and val >= 5.0:
                return f"It has {total_followers:,} followers, far more than it follows, like many creator accounts run by real people."
            elif total_followers < 5000 and val >= 3.0:
                return f"It has {total_followers:,} followers and follows {total_following:,}, like a real person's own circle."
            elif val >= 0.3:
                return f"Its followers and follows are balanced ({val}), as with most real people."
            else:
                return f"The balance of followers and follows ({val}) is normal for real accounts."

        human_translations = {
            'posts_per_day': f"It posts {val} times a day, a normal pace for real people.",
            'account_age_days': f"The account is {int_val} days old, the kind of history real accounts have.",
            'reputation_score': f"Its follower reputation score is high ({val}), as with real accounts.",
            'digits_in_username': f"The username has {int_val} digits, which is normal for real people.",
            'digit_ratio_username': f"Few of the characters in the username are digits ({val}), as with most real accounts.",
            'username_length': f"The username is {int_val} characters long, a normal length for real people.",
            'verified': "It is a verified account, a strong sign of a real account.",
            'has_url': "It has a web link (URL) in its bio, as many real accounts do.",
            'has_profile_pic': "It has a profile picture, as real accounts usually do.",
            'bio_length': f"The bio is filled in ({int_val} characters), as real people often do.",
            'post_count': f"It has {int_val} posts in total, a normal amount for real accounts.",
            'following': f"It follows {int_val} accounts, a normal number for real people.",
            'followers': f"It has {int_val:,} followers, an audience real accounts build over time."
        }
        return human_translations.get(feature_name, f"The value of {feature_name.replace('_', ' ')} ({val}) is normal for real accounts.")

    # 2. Positive SHAP impact (evidence indicating BOT / SUSPICIOUS behavior)
    if feature_name == 'follower_following_ratio':
        if val < 0.1:
            return f"It has very few followers for how many it follows (ratio {val}). Many fake accounts look like this."
        elif val > 50.0:
            return f"It has unusually many followers for the number it follows (ratio {val})."
        return f"Its balance of followers and follows (ratio {val}) is unusual."

    elif feature_name == 'posts_per_day':
        if val > 30.0:
            return f"It posts {val} times a day, more than a person could write by hand."
        elif val == 0:
            return "It posts 0 times a day. Some fake accounts sit quiet like this."
        return f"It posts {val} times a day, in an unusual pattern."

    elif feature_name == 'account_age_days':
        if int_val <= 7:
            return f"The account is only {int_val} days old. Many fake accounts are new."
        elif int_val <= 30:
            return f"The account is new, only {int_val} days old."
        return f"The account age, {int_val} days, is unusual."

    elif feature_name == 'reputation_score':
        if val < 0.15:
            return f"Its follower reputation score is very low ({val}): it follows many and few follow back."
        return f"Its follower reputation score is low ({val})."

    elif feature_name == 'digits_in_username':
        if int_val >= 4:
            return f"The username has {int_val} digits. Many fake accounts get numbers added automatically."
        return f"The username has {int_val} digits, which counts against it."

    elif feature_name == 'digit_ratio_username':
        return f"{round(val * 100, 1)}% of the username is digits. Many fake accounts look like this."

    elif feature_name == 'username_length':
        if int_val > 15:
            return f"The username is long ({int_val} characters), as machine-made names often are."
        return f"The username length ({int_val} characters) is unusual."

    elif feature_name == 'verified':
        return "It is an unverified account, which counts against it here."

    elif feature_name == 'has_url':
        return "The web link (URL) in the bio looks risky. Links like this are often used to scam people."

    elif feature_name == 'has_profile_pic':
        return "It has no profile picture. Many fake accounts never add one."

    elif feature_name == 'bio_length':
        if int_val == 0:
            return "The bio is empty. Many fake accounts skip it."
        elif int_val < 15:
            return f"The bio is very short ({int_val} characters), as on many fake accounts."
        return f"The bio ({int_val} characters) is unusual."

    elif feature_name == 'post_count':
        if int_val == 0:
            return "It has 0 posts in total, yet it follows other accounts."
        elif int_val > 20000:
            return f"It has {int_val:,} posts in total, more than people usually write."
        return f"Its post count ({int_val}) is unusual."

    elif feature_name == 'following':
        if int_val > 2000:
            return f"It follows {int_val:,} accounts. Fake accounts often follow many to get followed back."
        elif int_val < 5:
            return f"It follows only {int_val} accounts, which is unusual."
        return f"It follows {int_val:,} accounts, which is unusual."

    elif feature_name == 'followers':
        if int_val < 20:
            return f"It has only {int_val} followers."
        return f"Its follower count ({int_val:,}) is unusual."

    return f"The value of {feature_name.replace('_', ' ')} ({val}) is unusual."


def resolve_platform(features_dict: dict, platform: str = "auto") -> str:
    if platform == "auto":
        return "meta" if 'has_profile_pic' in features_dict or 'bio_length' in features_dict else "twitter"
    return platform


def predict(features_dict: dict, platform: str = "auto") -> dict:
    platform = resolve_platform(features_dict, platform).lower()
    if platform not in models or models[platform] is None:
        return {"error": f"Model artifact for platform '{platform}' is not loaded."}

    model = models[platform]
    explainer = explainers.get(platform)

    expected_features = META_EXPECTED_FEATURES if platform == "meta" else TWITTER_EXPECTED_FEATURES

    # 1. Prepare & Preprocess Input Data
    df_input = pd.DataFrame([features_dict])
    df_input = preprocess_features(df_input, platform)

    for col in expected_features:
        if col not in df_input.columns:
            df_input[col] = 0

    df_input = df_input[expected_features]
    df_input = df_input.replace([np.inf, -np.inf], np.nan).fillna(0)
    X_ready = df_input.to_numpy()

    # 2. Extract Predictions & Probabilities
    proba = model.predict_proba(X_ready)[0]
    risk_score_raw = proba[1]
    risk_score = round(risk_score_raw * 100, 2)

    # 3. Apply 3-Class Categorization Thresholds
    if risk_score_raw < 0.30:
        classification = "REAL"
    elif risk_score_raw <= 0.70:
        classification = "SUSPICIOUS"
    else:
        classification = "FAKE"

    # 4. Generate Comprehensive SHAP Explainability Reasons
    reasons = []
    if explainer is not None:
        try:
            shap_values = explainer.shap_values(X_ready)
            if isinstance(shap_values, list):
                instance_shap = shap_values[1][0]
            elif len(shap_values.shape) == 3:
                instance_shap = shap_values[0, :, 1]
            else:
                instance_shap = shap_values[0]

            feature_impacts = []
            features_list = df_input.columns.tolist()
            for i, feature_name in enumerate(features_list):
                feature_impacts.append({
                    'feature': feature_name,
                    'original_value': df_input.iloc[0, i],
                    'shap_value': float(instance_shap[i])
                })

            if classification in ["FAKE", "SUSPICIOUS"]:
                # Sort features pushing toward FAKE descending
                feature_impacts.sort(key=lambda x: x['shap_value'], reverse=True)
                for impact in feature_impacts:
                    if impact['shap_value'] > 0 and len(reasons) < 4:
                        english_reason = translate_shap_to_english(
                            impact['feature'], 
                            impact['original_value'], 
                            impact['shap_value'],
                            is_fake=True,
                            all_features=features_dict
                        )
                        reasons.append(english_reason)
            else:
                # For REAL accounts, sort features proving authenticity (most negative SHAP values)
                feature_impacts.sort(key=lambda x: x['shap_value'])
                for impact in feature_impacts:
                    if impact['shap_value'] < 0 and len(reasons) < 3:
                        english_reason = translate_shap_to_english(
                            impact['feature'], 
                            impact['original_value'], 
                            impact['shap_value'],
                            is_fake=False,
                            all_features=features_dict
                        )
                        reasons.append(english_reason)

        except Exception:
            pass

    if not reasons:
        if classification == "REAL":
            reasons = [
                "Overall, followers and follows look like a real account's.",
                "Overall, how it posts looks like a real account.",
                "Overall, a real person seems to run it."
            ]
        else:
            reasons = ["Several numbers together look unusual."]

    # Compute continuous dynamic confidence from exact probability
    if classification == "FAKE":
        conf_raw = risk_score_raw
    elif classification == "REAL":
        conf_raw = 1.0 - risk_score_raw
    else:  # SUSPICIOUS
        conf_raw = 0.50 + abs(risk_score_raw - 0.50)

    dynamic_confidence = float(round(float(np.clip(conf_raw, 0.51, 0.9999)), 4))

    return {
        "platform": platform,
        "risk_score": risk_score,
        "classification": classification,
        "confidence": dynamic_confidence,
        "reasons": reasons
    }
