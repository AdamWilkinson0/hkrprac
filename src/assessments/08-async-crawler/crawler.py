import asyncio
import logging
from typing import Optional

import aiohttp
import requests

from url_utils import extract_links, normalize, same_domain

logger = logging.getLogger(__name__)


class Crawler:
    def __init__(self, root_url: str, max_pages: int = 500, max_depth: int = 3,
                 max_concurrency: int = 10):
        self.root_url = root_url.rstrip("/")
        self.max_pages = max_pages
        self.max_depth = max_depth
        self.max_concurrency = max_concurrency
        self.visited: set[str] = set()
        self.status: dict[str, int] = {}

    def allowed_by_robots(self, url: str) -> bool:
        resp = requests.get(self.root_url + "/robots.txt")
        disallowed = [
            line.split(":", 1)[1].strip()
            for line in resp.text.splitlines()
            if line.lower().startswith("disallow:")
        ]
        return not any(url.startswith(self.root_url + rule) for rule in disallowed if rule)

    async def fetch(self, session: aiohttp.ClientSession, url: str) -> Optional[str]:
        try:
            async with session.get(url) as resp:
                self.status[url] = resp.status
                if resp.status != 200:
                    return None
                return await resp.text()
        except aiohttp.ClientError as exc:
            logger.warning("failed to fetch %s: %s", url, exc)
            return None

    async def crawl(self, session: aiohttp.ClientSession, url: str, depth: int) -> None:
        if len(self.visited) >= self.max_pages:
            return
        if url in self.visited:
            return
        self.visited.add(normalize(url))

        if not self.allowed_by_robots(url):
            return
        html = await self.fetch(session, url)
        if html is None:
            return

        links = [link for link in extract_links(url, html) if same_domain(link, self.root_url)]
        await asyncio.gather(*(self.crawl(session, link, depth + 1) for link in links))

    async def run(self) -> dict[str, int]:
        async with aiohttp.ClientSession() as session:
            await self.crawl(session, self.root_url, depth=0)
        return self.status


if __name__ == "__main__":
    crawler = Crawler("https://docs.example.com")
    status = asyncio.get_event_loop().run_until_complete(crawler.run())
    print(f"crawled {len(status)} pages")
