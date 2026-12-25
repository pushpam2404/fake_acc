import { ExternalLink } from 'lucide-react';
import type { ContentAnalysis, PostMediaItem } from './types';
import './scan/media.css';

interface MediaAuditViewProps {
  contentAnalysis?: ContentAnalysis;
  posts?: Array<PostMediaItem>;
  avatarUrl?: string;
  bio?: string;
  externalUrl?: string;
  username?: string;
}

function Meter({ label, value, text, note }: { label: string; value: number; text: string; note: string }) {
  return (
    <div className="media-meter">
      <span>{label}</span>
      <strong className="tnum">{text}</strong>
      <meter min={0} max={100} value={value} aria-label={label} />
      <small>{note}</small>
    </div>
  );
}

export function MediaAuditView({ contentAnalysis, posts, avatarUrl, bio, externalUrl, username }: MediaAuditViewProps) {
  if (!contentAnalysis && (!posts || posts.length === 0)) {
    return null;
  }
  const similarity = contentAnalysis?.caption_similarity?.similarity_score || 0;
  const highRiskLink = contentAnalysis?.outbound_link_audit?.risk_level === 'HIGH';

  return (
    <section className="panel media">
      <header>
        <h2>Posts, links and images</h2>
        {contentAnalysis && <span className="tag">Threat level: {contentAnalysis.phishing_threat_level.toLowerCase()}</span>}
      </header>

      <div className="media-profile">
        {avatarUrl && (
          <img src={avatarUrl} alt={username || 'Avatar'} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        )}
        <div>
          <span className="handle">@{username || 'target_profile'}</span>
          <p>{bio || <i>This profile has no bio.</i>}</p>
          {externalUrl && (
            <p>
              Bio link: <a href={externalUrl} target="_blank" rel="noreferrer">{externalUrl} <ExternalLink size={12} /></a>
              {highRiskLink && <strong> High-risk link shortener.</strong>}
            </p>
          )}
        </div>
      </div>

      {contentAnalysis && (
        <div className="media-meters">
          <Meter
            label="How alike the captions are"
            value={similarity}
            text={`${similarity}%`}
            note={contentAnalysis.caption_similarity?.verdict || 'Analysis completed.'}
          />
          <Meter
            label="Content threat score"
            value={contentAnalysis.content_risk_score}
            text={`${contentAnalysis.content_risk_score} / 100`}
            note="From the text of the bio, posts and links."
          />
        </div>
      )}

      {contentAnalysis && contentAnalysis.phishing_indicators.length > 0 && (
        <div>
          <h3>Phishing and scam signs ({contentAnalysis.phishing_indicators.length})</h3>
          <ul>{contentAnalysis.phishing_indicators.map((sign) => <li key={sign}>{sign}</li>)}</ul>
        </div>
      )}

      {posts && posts.length > 0 && (
        <div>
          <h3>Recent posts ({posts.length})</h3>
          <div className="media-posts">
            {posts.map((post, i) => (
              <figure key={post.id || i}>
                <img src={post.thumbnail_url} alt={`Post ${i + 1}`} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                <figcaption title={post.caption}>
                  <span>{post.caption || 'No caption text.'}</span>
                  <small>{post.timestamp || 'Recent'}</small>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
