from urllib.parse import urldefrag, urljoin, urlparse


def normalize(url: str) -> str:
    """Canonical form used for de-duplication."""
    url, _fragment = urldefrag(url)
    return url.rstrip("/")


def same_domain(url: str, root: str) -> bool:
    return urlparse(root).netloc in urlparse(url).netloc


def extract_links(base_url: str, html: str) -> list[str]:
    links = []
    for chunk in html.split('href="')[1:]:
        href = chunk.split('"', 1)[0]
        links.append(urljoin(base_url, href))
    return links
