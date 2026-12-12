use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use url::Url;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Youtube,
    Instagram,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedLink {
    pub original: String,
    pub normalized: Option<String>,
    pub platform: Option<Platform>,
    pub canonical_id: Option<String>,
    pub valid: bool,
    pub error: Option<String>,
}

const REJECT_MSG: &str =
    "This link isn't YouTube or Instagram. Supported: youtube.com, youtu.be, instagram.com/reel, /p, /tv.";

/// Strip invisible zero-width characters and surrounding whitespace.
fn clean_invisible(input: &str) -> String {
    input
        .chars()
        .filter(|c| !matches!(c, '\u{200B}' | '\u{200C}' | '\u{200D}' | '\u{FEFF}' | '\u{00AD}'))
        .collect::<String>()
        .trim()
        .to_string()
}

static URL_REGEX: OnceLock<Regex> = OnceLock::new();

/// Extract all URL-like tokens from arbitrary text and normalize each one.
pub fn extract_and_parse_links(text: &str) -> Vec<ParsedLink> {
    let cleaned = clean_invisible(text);
    let url_re = URL_REGEX.get_or_init(|| Regex::new(r#"(?i)https?://[^\s<>"'\)\]]+"#).unwrap());
    let matches: Vec<&str> = url_re.find_iter(&cleaned).map(|m| m.as_str()).collect();

    if matches.is_empty() && !cleaned.is_empty() {
        // Treat the trimmed input as a single candidate if it looks like a domain/url
        return vec![parse_single_link(&cleaned)];
    }

    matches.into_iter().map(parse_single_link).collect()
}

/// Parse and normalize a single URL according to 04-link-queue-and-clipboard.md.
pub fn parse_single_link(raw: &str) -> ParsedLink {
    let cleaned = clean_invisible(raw)
        .trim_end_matches(|c: char| matches!(c, '.' | ',' | ';' | '!' | '?'))
        .to_string();

    let lower = cleaned.to_lowercase();
    let with_scheme = if lower.starts_with("http://") || lower.starts_with("https://") {
        cleaned.clone()
    } else if lower.contains("youtube.com")
        || lower.contains("youtu.be")
        || lower.contains("instagram.com")
    {
        format!("https://{}", cleaned)
    } else {
        return ParsedLink {
            original: raw.to_string(),
            normalized: None,
            platform: None,
            canonical_id: None,
            valid: false,
            error: Some(REJECT_MSG.to_string()),
        };
    };

    let Ok(parsed) = Url::parse(&with_scheme) else {
        return ParsedLink {
            original: raw.to_string(),
            normalized: None,
            platform: None,
            canonical_id: None,
            valid: false,
            error: Some(REJECT_MSG.to_string()),
        };
    };

    let host = parsed.host_str().unwrap_or("").to_lowercase();
    let host_no_www = host.strip_prefix("www.").unwrap_or(&host);

    if host_no_www == "youtu.be" {
        let seg = parsed
            .path_segments()
            .and_then(|mut s| s.next())
            .unwrap_or("")
            .trim();
        if seg.is_empty() {
            return invalid_link(raw, REJECT_MSG);
        }
        return ParsedLink {
            original: raw.to_string(),
            normalized: Some(format!("https://youtube.com/watch?v={}", seg)),
            platform: Some(Platform::Youtube),
            canonical_id: Some(seg.to_string()),
            valid: true,
            error: None,
        };
    }

    if host_no_www == "youtube.com" || host_no_www == "m.youtube.com" {
        let path = parsed.path();
        if let Some(rest) = path.strip_prefix("/shorts/") {
            let id = rest.split('/').next().unwrap_or("").trim();
            if id.is_empty() {
                return invalid_link(raw, REJECT_MSG);
            }
            return ParsedLink {
                original: raw.to_string(),
                normalized: Some(format!("https://youtube.com/shorts/{}", id)),
                platform: Some(Platform::Youtube),
                canonical_id: Some(id.to_string()),
                valid: true,
                error: None,
            };
        }

        if path == "/watch" || path == "/watch/" {
            let v_param = parsed
                .query_pairs()
                .find(|(k, _)| k == "v")
                .map(|(_, v)| v.to_string())
                .unwrap_or_default();
            if v_param.is_empty() {
                return invalid_link(raw, REJECT_MSG);
            }
            return ParsedLink {
                original: raw.to_string(),
                normalized: Some(format!("https://youtube.com/watch?v={}", v_param)),
                platform: Some(Platform::Youtube),
                canonical_id: Some(v_param),
                valid: true,
                error: None,
            };
        }

        return invalid_link(raw, REJECT_MSG);
    }

    if host_no_www == "instagram.com" {
        let segments: Vec<&str> = parsed
            .path_segments()
            .map(|s| s.filter(|x| !x.is_empty()).collect())
            .unwrap_or_default();

        if segments.len() >= 2 && matches!(segments[0], "reel" | "p" | "tv") {
            let kind = segments[0];
            let code = segments[1];
            if code.is_empty() {
                return invalid_link(raw, REJECT_MSG);
            }
            return ParsedLink {
                original: raw.to_string(),
                normalized: Some(format!("https://instagram.com/{}/{}", kind, code)),
                platform: Some(Platform::Instagram),
                canonical_id: Some(code.to_string()),
                valid: true,
                error: None,
            };
        }

        return invalid_link(raw, REJECT_MSG);
    }

    invalid_link(raw, REJECT_MSG)
}

fn invalid_link(raw: &str, msg: &str) -> ParsedLink {
    ParsedLink {
        original: raw.to_string(),
        normalized: None,
        platform: None,
        canonical_id: None,
        valid: false,
        error: Some(msg.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_youtu_be_with_si() {
        let res = parse_single_link("https://youtu.be/dQw4w9WgXcQ?si=abc123&t=42");
        assert!(res.valid);
        assert_eq!(res.platform, Some(Platform::Youtube));
        assert_eq!(res.canonical_id.as_deref(), Some("dQw4w9WgXcQ"));
        assert_eq!(
            res.normalized.as_deref(),
            Some("https://youtube.com/watch?v=dQw4w9WgXcQ")
        );
    }

    #[test]
    fn test_youtube_shorts() {
        let res = parse_single_link("https://www.youtube.com/shorts/abc123XYZ?feature=share");
        assert!(res.valid);
        assert_eq!(res.platform, Some(Platform::Youtube));
        assert_eq!(res.canonical_id.as_deref(), Some("abc123XYZ"));
        assert_eq!(
            res.normalized.as_deref(),
            Some("https://youtube.com/shorts/abc123XYZ")
        );
    }

    #[test]
    fn test_instagram_reel_with_igsh() {
        let res = parse_single_link("https://www.instagram.com/reel/C8xYzAbCdEf/?igsh=MzRlODBiNWFlZA==");
        assert!(res.valid);
        assert_eq!(res.platform, Some(Platform::Instagram));
        assert_eq!(res.canonical_id.as_deref(), Some("C8xYzAbCdEf"));
        assert_eq!(
            res.normalized.as_deref(),
            Some("https://instagram.com/reel/C8xYzAbCdEf")
        );
    }

    #[test]
    fn test_url_embedded_in_sentence() {
        let links = extract_and_parse_links(
            "Hey check out this video https://youtu.be/xyz987?si=111 and also https://instagram.com/p/Code123/! Thanks."
        );
        assert_eq!(links.len(), 2);
        assert!(links[0].valid);
        assert_eq!(links[0].canonical_id.as_deref(), Some("xyz987"));
        assert!(links[1].valid);
        assert_eq!(links[1].canonical_id.as_deref(), Some("Code123"));
    }

    #[test]
    fn test_tracking_only_invalid_after_cleaning() {
        let res = parse_single_link("https://www.youtube.com/watch?si=12345&utm_source=ig");
        assert!(!res.valid);
        assert!(res.error.is_some());
    }

    #[test]
    fn test_mixed_case_host() {
        let res = parse_single_link("HTTP://WWW.YouTube.COM/watch?v=Mixed123&list=PL123");
        assert!(res.valid);
        assert_eq!(
            res.normalized.as_deref(),
            Some("https://youtube.com/watch?v=Mixed123")
        );
    }

    #[test]
    fn test_non_supported_domain() {
        let res = parse_single_link("https://vimeo.com/123456");
        assert!(!res.valid);
        assert_eq!(res.error.as_deref(), Some(REJECT_MSG));
    }
}
